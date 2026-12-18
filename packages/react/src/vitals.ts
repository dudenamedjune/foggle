"use client";

import { createVitalsTracker } from '@foggle/core'
import type { VitalSnapshot, VitalsTracker } from '@foggle/core'

interface LayoutShiftLike extends PerformanceEntry {
  value: number
  hadRecentInput: boolean
  sources?: Array<{ node?: Node | null }>
}

interface EventTimingLike extends PerformanceEntry {
  interactionId?: number
  target?: EventTarget | null
}

interface LargestContentfulPaintLike extends PerformanceEntry {
  element?: Element | null
  renderTime?: number
  loadTime?: number
}

interface NavigationLike extends PerformanceEntry {
  responseStart?: number
}

function isSupported(type: string): boolean {
  if (typeof PerformanceObserver === 'undefined') return false
  const supported = (
    PerformanceObserver as unknown as { supportedEntryTypes?: readonly string[] }
  ).supportedEntryTypes
  return !supported || supported.includes(type)
}

/** Finds the innermost element carrying foggle's widget marker. */
function widgetFor(target: unknown): string | undefined {
  if (typeof Element === 'undefined') return undefined
  let element: Element | null = null
  if (target instanceof Element) element = target
  else if (typeof Node !== 'undefined' && target instanceof Node) element = target.parentElement
  return element?.closest('[data-foggle-widget]')?.getAttribute('data-foggle-widget') ?? undefined
}

/**
 * Observes Core Web Vitals in the browser and reports snapshots once the page
 * is hidden or unloaded. The widget comes from the nearest
 * [data-foggle-widget] ancestor, which FoggleSlot sets.
 *
 * Returns a cleanup function. Safe to call where PerformanceObserver does not
 * exist: it then does nothing.
 */
export function observeVitals(onSnapshot: (snapshot: VitalSnapshot) => void): () => void {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof PerformanceObserver === 'undefined'
  ) {
    return () => undefined
  }

  let tracker: VitalsTracker = createVitalsTracker()
  let reported = false
  const observers: PerformanceObserver[] = []

  const observe = (
    type: string,
    init: PerformanceObserverInit,
    handle: (entry: PerformanceEntry) => void,
  ): void => {
    if (!isSupported(type)) return
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) handle(entry)
      })
      observer.observe(init)
      observers.push(observer)
    } catch {
      // The entry type is not observable here; skip it.
    }
  }

  const typedInit = (type: string, extra: Record<string, unknown> = {}) =>
    ({ type, buffered: true, ...extra }) as unknown as PerformanceObserverInit

  observe('largest-contentful-paint', typedInit('largest-contentful-paint'), (entry) => {
    const lcp = entry as LargestContentfulPaintLike
    const value = lcp.renderTime || lcp.loadTime || lcp.startTime
    tracker.lcp(value, widgetFor(lcp.element))
  })

  observe('layout-shift', typedInit('layout-shift'), (entry) => {
    const shift = entry as LayoutShiftLike
    if (shift.hadRecentInput) return
    tracker.cls(shift.value, shift.startTime, widgetFor(shift.sources?.[0]?.node))
  })

  observe('event', typedInit('event', { durationThreshold: 40 }), (entry) => {
    const timing = entry as EventTimingLike
    if (typeof timing.interactionId !== 'number') return
    tracker.interaction(timing.duration, timing.interactionId, widgetFor(timing.target))
  })

  observe('longtask', typedInit('longtask'), (entry) => {
    tracker.tbt(entry.duration)
  })

  const onPaint = (entry: PerformanceEntry) => {
    if (entry.name === 'first-contentful-paint') tracker.fcp(entry.startTime)
  }
  observe('paint', typedInit('paint'), onPaint)

  const onNavigation = (entry: PerformanceEntry) => {
    const navigation = entry as NavigationLike
    if (typeof navigation.responseStart === 'number') tracker.ttfb(navigation.responseStart)
  }
  observe('navigation', typedInit('navigation'), onNavigation)

  // Entries that finished before observers attached are still in the timeline.
  try {
    for (const entry of performance.getEntriesByType('paint')) onPaint(entry)
    for (const entry of performance.getEntriesByType('navigation')) onNavigation(entry)
  } catch {
    // Older engines may not expose these entry types.
  }

  // Browsers without Event Timing can still report the first interaction.
  if (!isSupported('event')) {
    observe('first-input', typedInit('first-input'), (entry) => {
      tracker.interaction(entry.duration, 0, widgetFor((entry as EventTimingLike).target))
    })
  }

  const report = (): void => {
    if (reported) return
    reported = true
    for (const snapshot of tracker.snapshot()) onSnapshot(snapshot)
  }

  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') report()
  }
  const onPageShow = (event: PageTransitionEvent): void => {
    if (event.persisted) {
      // Restored from the back/forward cache: start a fresh measurement.
      tracker = createVitalsTracker()
      reported = false
    }
  }

  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', report)
  window.addEventListener('pageshow', onPageShow)

  return () => {
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', report)
    window.removeEventListener('pageshow', onPageShow)
    for (const observer of observers) observer.disconnect()
  }
}
