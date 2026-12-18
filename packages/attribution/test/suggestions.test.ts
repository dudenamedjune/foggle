import { describe, expect, it } from 'vitest'
import { suggestWidgets } from '../src/suggestions.js'
import type { AttributionReport, WidgetReport } from '../src/types.js'

function widget(
  overrides: Partial<WidgetReport> & {
    id: string
    allocatedBytes: number
    verdict: WidgetReport['verdict']
  },
): WidgetReport {
  return {
    ownBytes: overrides.allocatedBytes,
    sharedBytes: 0,
    shareOfBundle: 0,
    modules: [],
    sharedModules: [],
    outputs: ['dist/app.js'],
    coBundledWith: [],
    split: true,
    reasons: [],
    ...overrides,
  }
}

function report(widgets: WidgetReport[], overrides: Partial<AttributionReport> = {}): AttributionReport {
  const outputBytes = widgets.reduce((n, w) => n + w.allocatedBytes, 0)
  return {
    v: 1,
    generatedAt: 0,
    minBytes: 20_000,
    minImpressions: 100,
    minCtr: 0.02,
    totals: {
      outputBytes,
      widgetBytes: outputBytes,
      sharedBytes: 0,
      infraBytes: 0,
      unownedBytes: 0,
    },
    widgets,
    shared: [],
    infra: [],
    unowned: [],
    outputs: [],
    ...overrides,
  }
}

describe('suggestWidgets', () => {
  it('tells co-bundled widgets to split first', () => {
    const tips = widget({
      id: 'tip.survey',
      allocatedBytes: 47_300,
      split: false,
      coBundledWith: ['quick.tip'],
      verdict: 'split',
      reasons: ['not-code-split: bundled with quick.tip'],
    })
    const suggestions = suggestWidgets(report([tips]))
    expect(suggestions).toHaveLength(1)
    expect(suggestions[0]).toMatchObject({
      widget: 'tip.survey',
      kind: 'split',
      priority: 'high',
    })
    expect(suggestions[0].detail).toContain('quick.tip')
    expect(suggestions[0].detail).toContain('Split it out first')
    expect(suggestions[0].detail).not.toMatch(/federat/i)
    expect(suggestions[0].savingBytes).toBeUndefined()
  })

  it('defers heavy low-engagement widgets once, with intent loading above the threshold', () => {
    const promo = widget({
      id: 'promo.carousel',
      allocatedBytes: 159_300,
      verdict: 'defer',
      impressions: 1180,
      effectiveImpressions: 1180,
      interactions: 6,
      correctedCtr: 0.0082,
    })
    const suggestions = suggestWidgets(report([promo]))
    // The defer suggestion already carries the loading strategy; no duplicate lazy-load card.
    expect(suggestions.map((s) => s.kind)).toEqual(['defer'])

    const [defer] = suggestions
    expect(defer).toMatchObject({
      priority: 'high',
      loadMode: 'intent',
      savingBytes: 159_300,
      title: 'Defer promo.carousel',
    })
    expect(defer.detail).toContain('0.82%')
    expect(defer.detail).toContain('below 2.00%')
    expect(defer.detail).toContain('1180 impressions')
    expect(defer.detail).toContain('hover or focus')
    expect(defer.detail).not.toMatch(/federat/i)
  })

  it('describes zero interactions explicitly and uses visible loading under the intent threshold', () => {
    const rewards = widget({
      id: 'rewards.banner',
      allocatedBytes: 93_300,
      verdict: 'defer',
      impressions: 860,
      effectiveImpressions: 860,
      interactions: 0,
      correctedCtr: 0,
    })
    const suggestions = suggestWidgets(report([rewards]))
    expect(suggestions.map((s) => s.kind)).toEqual(['defer'])
    expect(suggestions[0].detail).toContain('0 interactions across 860 impressions')
    expect(suggestions[0].loadMode).toBe('visible')
    expect(suggestions[0].detail).toContain('scrolls into view')
  })

  it('keeps engaged and small widgets, adding lazy loading only when large', () => {
    const small = widget({
      id: 'help.link',
      allocatedBytes: 2_000,
      verdict: 'keep',
      reasons: ['below-threshold: 2000 < 20000'],
    })
    const engaged = widget({
      id: 'wallet.balance',
      allocatedBytes: 130_000,
      verdict: 'keep',
      impressions: 1240,
      effectiveImpressions: 1240,
      interactions: 136,
      correctedCtr: 0.128,
      reasons: ['engaged: corrected CTR 12.80% over 1240 impressions'],
    })
    const suggestions = suggestWidgets(report([small, engaged]))
    const smallSuggestions = suggestions.filter((s) => s.widget === 'help.link')
    expect(smallSuggestions).toHaveLength(1)
    expect(smallSuggestions[0]).toMatchObject({ kind: 'keep', priority: 'low' })
    expect(smallSuggestions[0].detail).toContain('20.0 kB')
    expect(smallSuggestions[0].detail).toContain('not worth splitting')

    const engagedSuggestions = suggestions.filter((s) => s.widget === 'wallet.balance')
    expect(engagedSuggestions.map((s) => s.kind)).toEqual(['lazy-load', 'keep'])
    expect(engagedSuggestions[0]).toMatchObject({ loadMode: 'visible', priority: 'medium' })
    expect(engagedSuggestions[0].detail).toContain('130.0 kB')
    expect(engagedSuggestions[0].detail).toContain('scrolls into view')
    expect(engagedSuggestions[1].detail).toContain('12.80%')
    expect(engagedSuggestions[1].detail).toContain('1240 impressions')
  })

  it('asks for more data and suggests visible lazy loading for large widgets still collecting data', () => {
    const chart = widget({
      id: 'insights.chart',
      allocatedBytes: 113_300,
      verdict: 'insufficient-data',
      impressions: 42,
      effectiveImpressions: 10,
      interactions: 3,
      correctedCtr: 0.08,
    })
    const fish = widget({
      id: 'fish.widget',
      allocatedBytes: 30_000,
      verdict: 'insufficient-data',
      impressions: 10,
      interactions: 0,
    })
    const suggestions = suggestWidgets(report([chart, fish]))

    const chartSuggestions = suggestions.filter((s) => s.widget === 'insights.chart')
    expect(chartSuggestions.map((s) => s.kind)).toEqual(['collect-data', 'lazy-load'])
    expect(chartSuggestions[0].detail).toContain('10 effective impressions (42 raw) so far')
    expect(chartSuggestions[0].detail).toContain('100 effective impressions needed')
    expect(chartSuggestions[0].detail).not.toMatch(/federat/i)
    expect(chartSuggestions[1]).toMatchObject({ loadMode: 'visible', priority: 'medium' })
    expect(chartSuggestions[1].detail).toContain('Not enough data')
    expect(chartSuggestions[1].detail).toContain('10 effective impressions (42 raw)')
    expect(chartSuggestions[1].detail).toContain('scrolls into view')

    const fishSuggestions = suggestions.filter((s) => s.widget === 'fish.widget')
    expect(fishSuggestions.map((s) => s.kind)).toEqual(['collect-data'])
  })

  it('uses intent loading for large widgets still collecting data above intentBytes', () => {
    const huge = widget({
      id: 'huge.widget',
      allocatedBytes: 180_000,
      verdict: 'insufficient-data',
      impressions: 5,
    })
    const suggestions = suggestWidgets(report([huge]))
    const lazy = suggestions.find((s) => s.kind === 'lazy-load')!
    expect(lazy.loadMode).toBe('intent')
    expect(lazy.detail).toContain('hover or focus')
  })

  it('honours custom lazy and intent thresholds', () => {
    const widgetReport = widget({
      id: 'wallet.balance',
      allocatedBytes: 70_000,
      verdict: 'keep',
      impressions: 500,
      effectiveImpressions: 500,
      interactions: 60,
      correctedCtr: 0.12,
      reasons: ['engaged'],
    })
    expect(suggestWidgets(report([widgetReport]))).toHaveLength(1)
    const suggestions = suggestWidgets(report([widgetReport]), {
      lazyBytes: 50_000,
      intentBytes: 60_000,
    })
    expect(suggestions.map((s) => s.kind)).toEqual(['lazy-load', 'keep'])
    expect(suggestions[0].loadMode).toBe('intent')
    expect(suggestions[0].detail).toContain('hover or focus')
  })

  it('uses the report minCtr when describing low corrected CTR', () => {
    const widgetReport = widget({
      id: 'promo.carousel',
      allocatedBytes: 40_000,
      verdict: 'defer',
      impressions: 500,
      effectiveImpressions: 500,
      interactions: 10,
      correctedCtr: 0.02,
    })
    const suggestions = suggestWidgets(report([widgetReport], { minCtr: 0.03 }))
    expect(suggestions[0].detail).toContain('2.00% corrected CTR (below 3.00%)')
  })

  it('sorts high before medium before low, then by allocated bytes', () => {
    const widgets = [
      widget({ id: 'tiny.keep', allocatedBytes: 2_000, verdict: 'keep', reasons: ['below-threshold: 2000 < 20000'] }),
      widget({ id: 'small.split', allocatedBytes: 30_000, split: false, coBundledWith: ['x'], verdict: 'split', reasons: ['not-code-split'] }),
      widget({ id: 'big.split', allocatedBytes: 90_000, split: false, coBundledWith: ['x'], verdict: 'split', reasons: ['not-code-split'] }),
      widget({ id: 'big.defer', allocatedBytes: 80_000, verdict: 'defer', impressions: 300, interactions: 0 }),
      widget({
        id: 'big.keep',
        allocatedBytes: 120_000,
        verdict: 'keep',
        impressions: 500,
        interactions: 50,
        correctedCtr: 0.1,
        reasons: ['engaged'],
      }),
    ]
    const suggestions = suggestWidgets(report(widgets))
    expect(suggestions.map((s) => `${s.widget}:${s.kind}`)).toEqual([
      'big.split:split',
      'big.defer:defer',
      'small.split:split',
      'big.keep:lazy-load',
      'big.keep:keep',
      'tiny.keep:keep',
    ])
    expect(suggestions.map((s) => s.priority)).toEqual([
      'high',
      'high',
      'high',
      'medium',
      'low',
      'low',
    ])
  })

  it('falls back to default report thresholds for legacy reports', () => {
    const widgetReport = widget({
      id: 'old.widget',
      allocatedBytes: 10_000,
      verdict: 'insufficient-data',
    })
    const legacy = report([widgetReport])
    delete legacy.minCtr
    delete legacy.minImpressions
    const suggestions = suggestWidgets(legacy)
    expect(suggestions).toHaveLength(1)
    expect(suggestions[0].detail).toContain('100 effective impressions needed')
  })
})
