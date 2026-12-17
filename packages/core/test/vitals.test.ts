import { describe, expect, it } from 'vitest'
import { createVitalsTracker, rateVital } from '../src/vitals.js'
import type { VitalName } from '../src/types.js'

describe('rateVital', () => {
  it('classifies values into Core Web Vitals bands', () => {
    const cases: Array<[VitalName, number, string]> = [
      ['LCP', 2000, 'good'],
      ['LCP', 3000, 'needs-improvement'],
      ['LCP', 4500, 'poor'],
      ['INP', 150, 'good'],
      ['INP', 300, 'needs-improvement'],
      ['INP', 600, 'poor'],
      ['CLS', 0.05, 'good'],
      ['CLS', 0.15, 'needs-improvement'],
      ['CLS', 0.3, 'poor'],
    ]
    for (const [name, value, rating] of cases) {
      expect(rateVital(name, value)).toBe(rating)
    }
  })
})

describe('createVitalsTracker', () => {
  it('returns nothing before any measurement', () => {
    expect(createVitalsTracker().snapshot()).toEqual([])
  })

  it('reports each metric with value, rating, and widget attribution', () => {
    const tracker = createVitalsTracker()
    tracker.ttfb(900)
    tracker.fcp(1000)
    tracker.lcp(2000, 'wallet.balance')
    tracker.cls(0.05, 1000, 'promo.carousel')
    tracker.cls(0.04, 1500, 'wallet.balance')
    tracker.interaction(100, 1, 'wallet.balance')
    tracker.interaction(300, 2, 'promo.carousel')
    tracker.interaction(180, 2, 'promo.carousel')
    tracker.tbt(80)
    tracker.tbt(40)
    tracker.tbt(120)

    const byName = new Map(tracker.snapshot().map((s) => [s.name, s]))
    expect(byName.get('TTFB')).toMatchObject({ value: 900, rating: 'needs-improvement' })
    expect(byName.get('FCP')).toMatchObject({ value: 1000, rating: 'good' })
    expect(byName.get('LCP')).toMatchObject({
      value: 2000,
      rating: 'good',
      widget: 'wallet.balance',
    })
    // CLS takes the worst session window (1s gap, 5s max), not the total.
    expect(byName.get('CLS')).toMatchObject({ value: 0.09, rating: 'good' })
    // INP uses the slowest interaction duration across entries.
    expect(byName.get('INP')).toMatchObject({
      value: 300,
      rating: 'needs-improvement',
      widget: 'promo.carousel',
    })
    // TBT sums the portion of long tasks over 50 ms.
    expect(byName.get('TBT')).toMatchObject({ value: 100, rating: 'good' })
  })

  it('splits CLS into a new session window after a one-second gap', () => {
    const tracker = createVitalsTracker()
    tracker.cls(0.04, 1000)
    tracker.cls(0.03, 1800)
    tracker.cls(0.12, 3500)
    tracker.cls(0.02, 3700)
    const snapshot = tracker.snapshot().find((s) => s.name === 'CLS')!
    expect(snapshot.value).toBe(0.14)
    expect(snapshot.rating).toBe('needs-improvement')
  })

  it('keeps a zero CLS when layout shifts were observed and zero', () => {
    const tracker = createVitalsTracker()
    tracker.cls(0, 100)
    const snapshot = tracker.snapshot().find((s) => s.name === 'CLS')
    expect(snapshot).toMatchObject({ name: 'CLS', value: 0, rating: 'good' })
  })

  it('picks the 98th percentile of interaction durations', () => {
    const tracker = createVitalsTracker()
    for (let id = 1; id <= 50; id++) tracker.interaction(100, id)
    tracker.interaction(700, 51)
    const inp = tracker.snapshot().find((s) => s.name === 'INP')!
    // 98th percentile of 51 entries lands on index 49 (0-based) of the sorted list.
    expect(inp.value).toBe(100)
    expect(inp.rating).toBe('good')
  })
})
