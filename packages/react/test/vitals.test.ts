import { afterEach, describe, expect, it, vi } from 'vitest'
import type { VitalSnapshot } from '@foggle/core'
import { observeVitals } from '../src/vitals.js'

class FakeObserver {
  static supportedEntryTypes = [
    'largest-contentful-paint',
    'layout-shift',
    'event',
    'longtask',
    'paint',
    'navigation',
  ]
  static instances: FakeObserver[] = []
  callback: (list: { getEntries(): PerformanceEntry[] }) => void
  init: { type?: string } | undefined
  disconnected = false

  constructor(callback: (list: { getEntries(): PerformanceEntry[] }) => void) {
    this.callback = callback
    FakeObserver.instances.push(this)
  }

  observe(init: { type?: string }): void {
    this.init = init
  }

  disconnect(): void {
    this.disconnected = true
  }

  emit(entries: Array<Record<string, unknown>>): void {
    this.callback({ getEntries: () => entries as unknown as PerformanceEntry[] })
  }
}

function listeners() {
  const map = new Map<string, Set<(event?: unknown) => void>>()
  return {
    add(type: string, fn: (event?: unknown) => void) {
      const set = map.get(type) ?? new Set()
      set.add(fn)
      map.set(type, set)
    },
    remove(type: string, fn: (event?: unknown) => void) {
      map.get(type)?.delete(fn)
    },
    fire(type: string, event?: unknown) {
      for (const fn of map.get(type) ?? []) fn(event)
    },
    count(type: string) {
      return map.get(type)?.size ?? 0
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeObserver.instances = []
})

describe('observeVitals', () => {
  it('collects metrics from observers and reports them once on pagehide', () => {
    const docEvents = listeners()
    const winEvents = listeners()
    const fakeDocument = {
      visibilityState: 'visible',
      addEventListener: docEvents.add,
      removeEventListener: docEvents.remove,
    }
    const fakeWindow = { addEventListener: winEvents.add, removeEventListener: winEvents.remove }

    vi.stubGlobal('window', fakeWindow)
    vi.stubGlobal('document', fakeDocument)
    vi.stubGlobal('PerformanceObserver', FakeObserver)
    vi.stubGlobal('performance', {
      getEntriesByType(type: string) {
        if (type === 'paint') return [{ name: 'first-contentful-paint', startTime: 900 }]
        if (type === 'navigation') return [{ responseStart: 120 }]
        return []
      },
    })

    const snapshots: VitalSnapshot[] = []
    const stop = observeVitals((snapshot) => snapshots.push(snapshot))

    const byType = new Map(FakeObserver.instances.map((o) => [o.init?.type, o]))
    byType.get('largest-contentful-paint')!.emit([{ startTime: 2100 }])
    byType.get('layout-shift')!.emit([
      { startTime: 100, value: 0.05, hadRecentInput: false },
      { startTime: 150, value: 0.08, hadRecentInput: false },
      { startTime: 200, value: 0.5, hadRecentInput: true },
    ])
    byType.get('event')!.emit([{ duration: 240, interactionId: 7 }])
    byType.get('longtask')!.emit([{ duration: 130 }])

    expect(snapshots).toHaveLength(0)
    winEvents.fire('pagehide')
    expect(snapshots.map((s) => s.name).sort()).toEqual([
      'CLS',
      'FCP',
      'INP',
      'LCP',
      'TBT',
      'TTFB',
    ])
    const byName = new Map(snapshots.map((s) => [s.name, s]))
    expect(byName.get('LCP')).toMatchObject({ value: 2100, rating: 'good' })
    expect(byName.get('CLS')!.value).toBeCloseTo(0.13)
    expect(byName.get('INP')).toMatchObject({ value: 240, rating: 'needs-improvement' })
    expect(byName.get('TBT')).toMatchObject({ value: 80, rating: 'good' })
    expect(byName.get('FCP')).toMatchObject({ value: 900, rating: 'good' })
    expect(byName.get('TTFB')).toMatchObject({ value: 120, rating: 'good' })

    // A second pagehide does not report the same session twice.
    winEvents.fire('pagehide')
    expect(snapshots).toHaveLength(6)

    stop()
    expect(FakeObserver.instances.every((o) => o.disconnected)).toBe(true)
    expect(docEvents.count('visibilitychange')).toBe(0)
    expect(winEvents.count('pagehide')).toBe(0)
  })

  it('reports on visibilitychange hidden and resets after bfcache restore', () => {
    const docEvents = listeners()
    const winEvents = listeners()
    const fakeDocument = {
      visibilityState: 'visible' as 'visible' | 'hidden',
      addEventListener: docEvents.add,
      removeEventListener: docEvents.remove,
    }
    const fakeWindow = { addEventListener: winEvents.add, removeEventListener: winEvents.remove }

    vi.stubGlobal('window', fakeWindow)
    vi.stubGlobal('document', fakeDocument)
    vi.stubGlobal('PerformanceObserver', FakeObserver)
    vi.stubGlobal('performance', { getEntriesByType: () => [] })

    const snapshots: VitalSnapshot[] = []
    const stop = observeVitals((snapshot) => snapshots.push(snapshot))

    const shift = FakeObserver.instances.find((o) => o.init?.type === 'layout-shift')!
    shift.emit([{ startTime: 100, value: 0.2, hadRecentInput: false }])
    fakeDocument.visibilityState = 'hidden'
    docEvents.fire('visibilitychange')
    expect(snapshots.map((s) => s.name)).toEqual(['CLS'])

    // Restored from bfcache: a fresh tracker reports the next hidden event.
    fakeDocument.visibilityState = 'visible'
    winEvents.fire('pageshow', { persisted: true })
    fakeDocument.visibilityState = 'hidden'
    docEvents.fire('visibilitychange')
    expect(snapshots).toHaveLength(1)

    fakeDocument.visibilityState = 'visible'
    winEvents.fire('pageshow', { persisted: true })
    shift.emit([{ startTime: 500, value: 0.05, hadRecentInput: false }])
    fakeDocument.visibilityState = 'hidden'
    docEvents.fire('visibilitychange')
    expect(snapshots.map((s) => s.name)).toEqual(['CLS', 'CLS'])
    expect(snapshots[1].value).toBe(0.05)
    stop()
  })

  it('does nothing when PerformanceObserver is unavailable', () => {
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener() {},
      removeEventListener() {},
    })
    vi.stubGlobal('PerformanceObserver', undefined)
    const snapshots: VitalSnapshot[] = []
    const stop = observeVitals((snapshot) => snapshots.push(snapshot))
    stop()
    expect(snapshots).toHaveLength(0)
  })
})
