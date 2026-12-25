import { STORAGE_KEYS, sessionStorageSafe } from '@foggle/core'
import type { FoggleEvent } from '@foggle/core'
import type { FoggleStatsSync, StatsMap } from '@foggle/web'

const EVENTS_KEY = 'foggle:events:v1'
const MODE_KEY = 'foggle:demo-mode:v1'
const SYNC_PREFIX = 'foggle:sync:v1:'
const MAX_EVENTS = 800

function local(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadCollectedEvents(buildId: string): FoggleEvent[] {
  const store = local()
  if (!store) return []
  try {
    const raw = JSON.parse(store.getItem(EVENTS_KEY) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return (raw as FoggleEvent[]).filter(
      (event) => event && typeof event === 'object' && (event.buildId === undefined || event.buildId === buildId),
    )
  } catch {
    return []
  }
}

export function saveCollectedEvents(events: FoggleEvent[]): void {
  local()?.setItem(EVENTS_KEY, JSON.stringify(events.slice(-MAX_EVENTS)))
}

export function clearCollectedEvents(): void {
  local()?.removeItem(EVENTS_KEY)
}

export type StoredDemoMode = 'personalized' | 'holdout' | 'refresh'

export function loadDemoMode(): StoredDemoMode {
  const store = local()
  if (!store) return 'personalized'
  try {
    const raw = store.getItem(MODE_KEY)
    if (raw === 'holdout' || raw === 'refresh') return raw
    return 'personalized'
  } catch {
    return 'personalized'
  }
}

export function saveDemoMode(mode: StoredDemoMode): void {
  try {
    local()?.setItem(MODE_KEY, mode)
  } catch {
    // Storage may be unavailable in private mode; the mode still applies in memory.
  }
}

/** A browser-local stand-in for a cross-device store, used by the demo's statsSync. */
export function createDemoStatsSync(): FoggleStatsSync {
  return {
    loadStats(userId: string): Promise<StatsMap | undefined> {
      const store = local()
      if (!store) return Promise.resolve(undefined)
      try {
        const raw = store.getItem(SYNC_PREFIX + userId)
        return Promise.resolve(raw ? (JSON.parse(raw) as StatsMap) : undefined)
      } catch {
        return Promise.resolve(undefined)
      }
    },
    saveStats(userId: string, stats: StatsMap): void {
      local()?.setItem(SYNC_PREFIX + userId, JSON.stringify(stats))
    },
  }
}

export function clearDemoStorage(): void {
  sessionStorageSafe().remove(STORAGE_KEYS.session)
  const store = local()
  if (!store) return
  try {
    const keys: string[] = []
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      if (key && (key.startsWith('foggle:') || key.startsWith('northstar:'))) keys.push(key)
    }
    for (const key of keys) store.removeItem(key)
    store.removeItem(EVENTS_KEY)
  } catch {
    // Storage may be unavailable in private mode; reset still remounts.
  }
}
