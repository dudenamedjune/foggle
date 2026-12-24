import { startTransition, useCallback, useMemo, useRef, useState } from 'react'
import type { FoggleEvent } from '@foggle/core'
import { DEMO_BUILD_ID } from './config'
import {
  clearCollectedEvents,
  clearDemoStorage,
  loadCollectedEvents,
  loadDemoMode,
  saveCollectedEvents,
  saveDemoMode,
} from './eventStore'

export type DemoMode = 'personalized' | 'holdout' | 'refresh'

export interface DemoController {
  events: FoggleEvent[]
  addEvents: (batch: FoggleEvent[]) => void
  mode: DemoMode
  setMode: (mode: DemoMode) => void
  consent: boolean
  setConsent: (value: boolean) => void
  /** Bumped on every consent off → on transition so the provider can remount. */
  consentEpoch: number
  failRemote: boolean
  setFailRemote: (value: boolean) => void
  sessionKey: number
  reset: () => void
}

export function useLiveDemo(): DemoController {
  const [events, setEvents] = useState<FoggleEvent[]>(() => loadCollectedEvents(DEMO_BUILD_ID))
  const [mode, setModeState] = useState<DemoMode>(() => loadDemoMode())
  const [consent, setConsentState] = useState(true)
  const [consentEpoch, setConsentEpoch] = useState(0)
  const [failRemote, setFailRemote] = useState(false)
  const [sessionKey, setSessionKey] = useState(0)
  // A reset clears storage while the old provider is still unmounting; its
  // final flush lands afterwards and must not repopulate the fresh log.
  const resetAt = useRef(0)
  // Monotonic counter so an event-append transition queued before a reset can
  // tell that the reset won and discard itself instead of repopulating the log.
  const resetEpoch = useRef(0)
  // Previous consent value, so only a false → true transition starts a new
  // collection epoch (turning consent off keeps the current provider mounted).
  const previousConsent = useRef(true)

  const addEvents = useCallback((batch: FoggleEvent[]) => {
    if (batch.length === 0) return
    const cutoff = resetAt.current
    const fresh = cutoff > 0 ? batch.filter((event) => event.ts >= cutoff) : batch
    if (fresh.length === 0) return
    const epoch = resetEpoch.current
    // Flushes arrive every 300ms while the feed is being scrolled. Marking the
    // append as a transition lets React interrupt/defer the render that follows
    // it, so a flush never blocks the next scroll frame.
    startTransition(() => {
      setEvents((previous) => {
        if (resetEpoch.current !== epoch) return previous
        const next = [...previous, ...fresh].slice(-800)
        saveCollectedEvents(next)
        return next
      })
    })
  }, [])

  const setMode = useCallback((next: DemoMode) => {
    saveDemoMode(next)
    setModeState(next)
  }, [])

  const setConsent = useCallback((value: boolean) => {
    const previous = previousConsent.current
    previousConsent.current = value
    setConsentState(value)
    if (!previous && value) {
      setConsentEpoch((epoch) => epoch + 1)
    }
  }, [])

  const freshWindow = useCallback(() => {
    resetEpoch.current += 1
    resetAt.current = Date.now()
    clearCollectedEvents()
    setEvents([])
    setSessionKey((value) => value + 1)
  }, [])

  const reset = useCallback(() => {
    clearDemoStorage()
    freshWindow()
    setModeState('personalized')
    previousConsent.current = true
    setConsentState(true)
    setFailRemote(false)
  }, [freshWindow])

  return useMemo(
    () => ({
      events,
      addEvents,
      mode,
      setMode,
      consent,
      setConsent,
      consentEpoch,
      failRemote,
      setFailRemote,
      sessionKey,
      reset,
    }),
    [events, addEvents, mode, consent, setConsent, consentEpoch, failRemote, sessionKey, reset],
  )
}
