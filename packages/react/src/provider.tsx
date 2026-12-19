"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import {
  STORAGE_KEYS,
  applyImpression,
  applyInteraction,
  createEmitter,
  ranksEngagement,
  rankingStatsFrom,
  createSource,
  historySource,
  localStorageSafe,
  memoryStorage,
  resolveProfile,
} from '@foggle/core'
import type {
  FoggleConfig,
  FoggleSink,
  FoggleStatsSync,
  FoggleStorage,
  LocationSource,
  Profile,
  StatsMap,
  VitalSnapshot,
} from '@foggle/core'
import { FoggleContext } from './context.js'
import { resolveAutoTrack } from './autoTrack.js'
import type { AutoTrackOptions } from './autoTrack.js'
import type { FoggleRuntime, LoadResultInfo } from './context.js'
import { observeVitals } from './vitals.js'

export interface FoggleProviderProps {
  config: FoggleConfig
  /** Stable pseudonymous key. Never a raw email or id. */
  userId: string
  /** Server-resolved profile. When absent, the profile is resolved on device. */
  profile?: Profile
  /** Router adapter or manual source. Defaults to the History API. */
  source?: LocationSource
  storage?: FoggleStorage
  sinks?: FoggleSink[]
  /** Event sampling, 0..1. Defaults to 1. */
  sample?: number
  /** Build identifier attached to every event so beacons join the byte report. */
  buildId?: string
  /**
   * Consent gate for event collection. When false, no event is buffered or
   * sent. A function is read live, so a consent platform can flip it at any
   * time. Local stats still resolve the profile on device.
   */
  consent?: boolean | (() => boolean)
  /** Cross-device stats store. Loaded once after mount; saves follow stats changes. */
  statsSync?: FoggleStatsSync
  /** Capture Core Web Vitals and emit them as `vital` events. Defaults to true. */
  vitals?: boolean
  /** Route used during SSR before any location source is available. */
  initialLocation?: string
  /** Resolves a federated widget by id. Wire this to loadRemote. */
  loadWidget?: (id: string) => Promise<ComponentType<Record<string, unknown>>>
  /**
   * Automatic interaction tracking for slot content. Defaults to clicks only.
   * Pass an object to also record keyboard activation or attach a structural
   * clickstream descriptor. Pass false to disable it; manual
   * `recordInteraction` calls keep working.
   */
  autoTrack?: boolean | AutoTrackOptions
  /** How often buffered events are flushed, in ms. Defaults to 5000. */
  flushIntervalMs?: number
  now?: () => number
  children?: ReactNode
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : 'unknown error'
}

function seedRemoteStats(
  sync: FoggleStatsSync,
  userId: string,
  savedStats: StatsMap | undefined,
): void {
  if (!savedStats) return
  try {
    void Promise.resolve(sync.saveStats(userId, savedStats)).catch(() => undefined)
  } catch {
    // A failed seed leaves sync ready for the next local change.
  }
}

export function FoggleProvider(props: FoggleProviderProps): ReactNode {
  const {
    config,
    userId,
    profile,
    source: sourceProp,
    storage,
    sinks,
    sample,
    buildId,
    consent,
    statsSync,
    vitals,
    initialLocation,
    loadWidget,
    autoTrack: autoTrackProp,
    flushIntervalMs,
    now,
    children,
  } = props

  // Normalise the public option once at the boundary; the runtime carries the
  // resolved shape so the slot does no option parsing.
  const autoTrack = useMemo(() => resolveAutoTrack(autoTrackProp), [autoTrackProp])

  const nowFn = useMemo(() => now ?? Date.now, [now])
  const store = useMemo<FoggleStorage>(
    () => storage ?? (typeof window === 'undefined' ? memoryStorage() : localStorageSafe()),
    [storage],
  )
  const source = useMemo<LocationSource>(
    () =>
      sourceProp ??
      (typeof window === 'undefined' ? createSource(initialLocation ?? '/') : historySource()),
    [sourceProp, initialLocation],
  )

  // Stats start empty so server and first client render agree. Persisted stats
  // load after mount and may reorder; reserve space in the layout for that.
  const [stats, setStats] = useState<StatsMap>({})
  // Engagement stats the order is resolved from. Only click and Enter
  // interactions update them, so view impressions never change the order.
  const [rankingStats, setRankingStats] = useState<StatsMap>({})
  const [previousOrder, setPreviousOrder] = useState<Record<string, string[]> | undefined>(undefined)
  const [hydrated, setHydrated] = useState(false)
  const syncReady = useRef(false)
  // Read through a ref so an inline statsSync object does not re-run the load.
  const statsSyncRef = useRef(statsSync)
  statsSyncRef.current = statsSync

  useEffect(() => {
    let alive = true
    const savedStats = store.get<StatsMap>(STORAGE_KEYS.stats)
    if (savedStats) setStats(savedStats)
    const savedRankingStats = store.get<StatsMap>(STORAGE_KEYS.rankingStats)
    const loadedRankingStats = savedRankingStats ?? (savedStats ? rankingStatsFrom(savedStats) : undefined)
    if (loadedRankingStats) setRankingStats(loadedRankingStats)
    const savedProfile = store.get<Profile>(STORAGE_KEYS.profile)
    if (savedProfile?.order) setPreviousOrder(savedProfile.order)

    const sync = statsSyncRef.current
    syncReady.current = !sync
    setHydrated(true)
    if (!sync) return () => undefined

    Promise.resolve()
      .then(() => sync.loadStats(userId))
      .then((remote) => {
        if (!alive) return
        if (!remote) {
          syncReady.current = true
          seedRemoteStats(sync, userId, savedStats)
          return
        }
        // The synced snapshot is authoritative across devices.
        setStats(remote)
        store.set(STORAGE_KEYS.stats, remote)
        // Synced stats mix every engagement type, so they seed ranking only
        // when this device has no click/Enter snapshot yet.
        if (!savedRankingStats) setRankingStats(rankingStatsFrom(remote))
        syncReady.current = true
      })
      .catch(() => {
        if (alive) syncReady.current = true
      })

    return () => {
      alive = false
    }
  }, [store, userId])

  // Persist the engagement stats used for ranking once hydration has settled.
  useEffect(() => {
    if (!hydrated) return
    store.set(STORAGE_KEYS.rankingStats, rankingStats)
  }, [hydrated, rankingStats, store])

  // Persist local stats and mirror them to statsSync once hydration and the
  // initial remote load have settled.
  useEffect(() => {
    if (!hydrated) return
    store.set(STORAGE_KEYS.stats, stats)
    const sync = statsSyncRef.current
    if (!sync || !syncReady.current) return
    try {
      void Promise.resolve(sync.saveStats(userId, stats)).catch(() => undefined)
    } catch {
      // Persistence failures must not break rendering.
    }
  }, [hydrated, stats, store, userId])

  const resolved = useMemo(
    () =>
      profile ?? resolveProfile(config, { userId, stats: rankingStats, previousOrder, now: nowFn() }),
    [profile, config, userId, rankingStats, previousOrder, nowFn],
  )

  useEffect(() => {
    if (!profile) store.set(STORAGE_KEYS.profile, resolved)
  }, [profile, resolved, store])

  const session = useMemo(() => `s_${Math.random().toString(36).slice(2, 10)}`, [])

  // Consent is read live from a ref so the emitter survives prop changes.
  const consentRef = useRef<boolean | (() => boolean)>(consent ?? true)
  consentRef.current = consent ?? true

  const emitter = useMemo(
    () =>
      createEmitter({
        sinks: sinks ?? [],
        sample,
        now: nowFn,
        redact: config.privacy?.redact ?? ['url.query'],
        buildId,
        consent: () => {
          const gate = consentRef.current
          return typeof gate === 'function' ? gate() : gate
        },
      }),
    [sinks, sample, nowFn, config, buildId],
  )

  // Revoking consent clears anything already buffered without sending it.
  useEffect(() => {
    if (consent === false) void emitter.flush()
  }, [consent, emitter])

  useEffect(() => {
    const stop = emitter.start({ flushIntervalMs: flushIntervalMs ?? 5000 })
    const flush = () => void emitter.flush()
    if (typeof window !== 'undefined') window.addEventListener('pagehide', flush)
    return () => {
      stop()
      if (typeof window !== 'undefined') window.removeEventListener('pagehide', flush)
      void emitter.flush()
    }
  }, [emitter, flushIntervalMs])

  // Mobile browsers can background a tab without firing pagehide.
  useEffect(() => {
    if (typeof document === 'undefined') return
    const onHidden = () => {
      if (document.visibilityState === 'hidden') void emitter.flush()
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => document.removeEventListener('visibilitychange', onHidden)
  }, [emitter])

  const [route, setRoute] = useState(() => source.getLocation().pathname)
  useEffect(() => {
    setRoute(source.getLocation().pathname)
    return source.subscribe(() => setRoute(source.getLocation().pathname))
  }, [source])

  // A navigation event is a page-view signal, not a profile event. Re-resolving
  // the profile after an impression or interaction (which can reorder widgets
  // and mint a new profile id) must not emit a spurious navigation.
  const navigationProfile = useRef({ profile: resolved.profileId, bucket: resolved.bucket })
  navigationProfile.current = { profile: resolved.profileId, bucket: resolved.bucket }

  useEffect(() => {
    emitter.emit({
      kind: 'navigation',
      route,
      user: userId,
      session,
      profile: navigationProfile.current.profile,
      bucket: navigationProfile.current.bucket,
    })
  }, [emitter, route, session, userId])

  const seen = useRef(new Set<string>())

  const recordImpression = useCallback(
    (id: string, position: number) => {
      if (seen.current.has(id)) return
      seen.current.add(id)
      const widget = config.widgets.find((w) => w.id === id)
      setStats((current) => applyImpression(current, id, position, nowFn()))
      emitter.emit({
        kind: 'impression',
        widget: id,
        slot: widget?.slot,
        position,
        loadMode: resolved.load[id],
        remote: widget?.remote,
        bytes: widget?.bytes,
        route,
        user: userId,
        session,
        profile: resolved.profileId,
        bucket: resolved.bucket,
      })
    },
    [config, emitter, nowFn, resolved, route, session, userId],
  )

  // One emit path for interactions. Engagement types also move stats; only
  // click and Enter also move the engagement stats that decide rank. Captured
  // stream events (pointerdown, focusin, ...) are activity only.
  const emitInteraction = useCallback(
    (
      id: string,
      type: string,
      position: number | undefined,
      meta: Record<string, unknown> | undefined,
      engage: boolean,
    ) => {
      const widget = config.widgets.find((w) => w.id === id)
      const ranks = ranksEngagement(engage, type, meta?.key)
      if (engage) setStats((current) => applyInteraction(current, id, { position, now: nowFn(), ranks }))
      if (ranks) {
        setRankingStats((current) =>
          applyInteraction(current, id, { position, now: nowFn(), ranks: true }),
        )
      }
      emitter.emit({
        kind: 'interaction',
        widget: id,
        slot: widget?.slot,
        position,
        interactionType: type,
        interacted: true,
        route,
        user: userId,
        session,
        profile: resolved.profileId,
        bucket: resolved.bucket,
        ...(meta ? { meta } : {}),
      })
    },
    [config, emitter, nowFn, resolved, route, session, userId],
  )

  const recordInteraction = useCallback(
    (id: string, type = 'click', position?: number, meta?: Record<string, unknown>) =>
      emitInteraction(id, type, position, meta, true),
    [emitInteraction],
  )

  const recordActivity = useCallback(
    (id: string, type: string, position?: number, meta?: Record<string, unknown>) =>
      emitInteraction(id, type, position, meta, false),
    [emitInteraction],
  )

  const recordLoad = useCallback(
    (id: string, info: LoadResultInfo) => {
      const widget = config.widgets.find((w) => w.id === id)
      emitter.emit({
        kind: 'load',
        widget: id,
        slot: widget?.slot,
        loadMode: resolved.load[id] ?? widget?.loadMode,
        remote: widget?.remote,
        remoteStatus: info.status,
        loadMs: info.loadMs,
        error: info.error,
        bytes: widget?.bytes,
        route,
        user: userId,
        session,
        profile: resolved.profileId,
        bucket: resolved.bucket,
      })
    },
    [config, emitter, resolved, route, session, userId],
  )

  const recordError = useCallback(
    (id: string, error: unknown) => {
      const widget = config.widgets.find((w) => w.id === id)
      emitter.emit({
        kind: 'error',
        widget: id,
        slot: widget?.slot,
        loadMode: resolved.load[id] ?? widget?.loadMode,
        remote: widget?.remote,
        remoteStatus: 'error',
        error: errorMessage(error),
        route,
        user: userId,
        session,
        profile: resolved.profileId,
        bucket: resolved.bucket,
      })
    },
    [config, emitter, resolved, route, session, userId],
  )

  const recordVital = useCallback(
    (snapshot: VitalSnapshot) => {
      emitter.emit({
        kind: 'vital',
        metric: snapshot.name,
        value: snapshot.value,
        rating: snapshot.rating,
        widget: snapshot.widget,
        route,
        user: userId,
        session,
        profile: resolved.profileId,
        bucket: resolved.bucket,
      })
    },
    [emitter, resolved, route, session, userId],
  )

  // Keep the observer attached across route changes so measuring stays continuous.
  const recordVitalRef = useRef(recordVital)
  recordVitalRef.current = recordVital
  useEffect(() => {
    if (vitals === false) return
    return observeVitals((snapshot) => {
      recordVitalRef.current(snapshot)
      // Vitals are reported while the page hides or unloads; flush in the same turn.
      void Promise.resolve().then(() => emitter.flush())
    })
  }, [vitals, emitter])

  const runtime = useMemo<FoggleRuntime>(
    () => ({
      config,
      profile: resolved,
      route,
      session,
      recordImpression,
      recordInteraction,
      recordActivity,
      recordLoad,
      recordError,
      recordVital,
      loadWidget,
      autoTrack,
    }),
    [
      config,
      resolved,
      route,
      session,
      recordImpression,
      recordInteraction,
      recordActivity,
      recordLoad,
      recordError,
      recordVital,
      loadWidget,
      autoTrack,
    ],
  )

  return <FoggleContext.Provider value={runtime}>{children}</FoggleContext.Provider>
}
