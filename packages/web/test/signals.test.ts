import { describe, expect, it } from 'vitest'
import { applyCurve, priorScore, scoreWidget } from '../src/ranking.js'
import { applyImpression, applyInteraction, applySignal, mergeLegacyRankingStats } from '../src/stats.js'
import { assertProfile, resolveCadence, resolveProfile } from '../src/order.js'
import type { FoggleConfig, StatsMap, WidgetConfig } from '../src/types.js'

const NOW = 1_700_000_000_000

const widgets = (): WidgetConfig[] => [
  { id: 'a', slot: 'home', order: 0 },
  { id: 'b', slot: 'home', order: 1 },
  { id: 'c', slot: 'home', order: 2 },
]

function config(patch: Partial<FoggleConfig> = {}): FoggleConfig {
  return {
    version: 1,
    widgets: patch.widgets ?? widgets(),
    ranking: { explorationRate: 0, maxMovePerWeek: 10, ...patch.ranking },
    rollout: { enabled: true, holdout: 0, seed: 'test', ...patch.rollout },
    ...patch,
  }
}

function resolve(
  stats: StatsMap | undefined,
  patch: Partial<FoggleConfig> = {},
  extra: Parameters<typeof resolveProfile>[1] extends infer T ? Omit<T, 'userId' | 'now' | 'stats'> : never = {},
) {
  const cfg = config(patch)
  return resolveProfile(cfg, { userId: 'user-1', now: NOW, stats, ...extra })
}

describe('applySignal', () => {
  it('creates a signal bucket and sets firstSeenAt', () => {
    const next = applySignal({}, 'a', 'purchase', { value: 12, now: NOW })
    expect(next.a.signals?.purchase).toEqual({
      count: 1,
      value: 12,
      firstAt: NOW,
      lastAt: NOW,
    })
    expect(next.a.firstSeenAt).toBe(NOW)
  })

  it('accumulates count and value on later signals', () => {
    const once = applySignal({}, 'a', 'click', { now: NOW })
    const twice = applySignal(once, 'a', 'click', { value: 2, now: NOW + 10 })
    expect(twice.a.signals?.click).toEqual({
      count: 2,
      value: 3,
      firstAt: NOW,
      lastAt: NOW + 10,
    })
    expect(twice.a.firstSeenAt).toBe(NOW)
  })

  it('adds dwell milliseconds onto dwellMs', () => {
    const next = applySignal({}, 'a', 'dwell', { value: 1500, now: NOW })
    expect(next.a.dwellMs).toBe(1500)
    expect(next.a.signals?.dwell?.value).toBe(1500)
  })
})

describe('applyImpression and applyInteraction signals', () => {
  it('records impression signals and firstSeenAt', () => {
    const next = applyImpression({}, 'b', 1, NOW)
    expect(next.b.impressions).toBe(1)
    expect(next.b.signals?.impression?.count).toBe(1)
    expect(next.b.firstSeenAt).toBe(NOW)
  })

  it('records click and enter signals from ranking engagements', () => {
    const clicked = applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' })
    const entered = applyInteraction(clicked, 'c', { now: NOW + 1, ranks: true, signal: 'enter' })
    expect(entered.c.signals?.click?.count).toBe(1)
    expect(entered.c.signals?.enter?.count).toBe(1)
    expect(entered.c.lastInteractionAt).toBe(NOW + 1)
  })

  it('records submit and change without treating them as click or enter', () => {
    const submitted = applyInteraction({}, 'a', { now: NOW, signal: 'submit' })
    const changed = applyInteraction(submitted, 'a', { now: NOW + 1, signal: 'change' })
    expect(changed.a.signals?.submit?.count).toBe(1)
    expect(changed.a.signals?.change?.count).toBe(1)
    expect(changed.a.signals?.click).toBeUndefined()
    expect(changed.a.lastInteractionAt).toBeUndefined()
  })
})

describe('legacy ranking snapshot merge', () => {
  it('seeds click signals from ranking stats when stored stats have no signals', () => {
    const stats: StatsMap = {
      a: { impressions: 8, interactions: 4, dwellMs: 0, lastSeenAt: NOW },
    }
    const ranking: StatsMap = {
      a: { impressions: 0, interactions: 2, dwellMs: 0, lastInteractionAt: NOW },
    }
    const merged = mergeLegacyRankingStats(stats, ranking)
    expect(merged.a.impressions).toBe(8)
    expect(merged.a.signals?.click?.count).toBe(2)
    expect(merged.a.lastInteractionAt).toBe(NOW)
  })

  it('leaves stats alone when a signals map is already present', () => {
    const stats = applySignal({}, 'a', 'click', { now: NOW })
    const ranking: StatsMap = {
      a: { impressions: 0, interactions: 9, dwellMs: 0 },
    }
    expect(mergeLegacyRankingStats(stats, ranking).a.signals?.click?.count).toBe(1)
  })
})

describe('signal scoring', () => {
  it('ranks on default click and enter counts', () => {
    const stats = applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' })
    const profile = resolve(stats)
    expect(profile.order.home[0]).toBe('c')
    expect(profile.reasons.c).toBe('ranked')
  })

  it('falls back to legacy interactions when no signals map exists', () => {
    const stats: StatsMap = {
      c: { impressions: 10, interactions: 20, dwellMs: 0, lastInteractionAt: NOW },
    }
    expect(resolve(stats).order.home[0]).toBe('c')
  })

  it('scores count, rate and value measures', () => {
    const counted = applySignal(applyImpression({}, 'c', 2, NOW), 'c', 'purchase', { now: NOW })
    const countScore = scoreWidget(
      widgets()[2],
      counted,
      NOW,
      { signals: [{ signal: 'purchase', weight: 1, measure: { kind: 'count' } }] },
    )
    const rateScore = scoreWidget(
      widgets()[2],
      counted,
      NOW,
      { signals: [{ signal: 'purchase', weight: 1, measure: { kind: 'rate', per: 'impression' } }] },
    )
    const valued = applySignal({}, 'c', 'purchase', { value: 20, now: NOW })
    const valueScore = scoreWidget(
      widgets()[2],
      valued,
      NOW,
      { signals: [{ signal: 'purchase', weight: 1, measure: { kind: 'value', unit: 10 } }] },
    )
    expect(countScore).toBe(1)
    expect(rateScore).toBe(1)
    expect(valueScore).toBe(2)
  })

  it('lets a negative weight demote a widget', () => {
    const stats = applySignal(applySignal({}, 'a', 'click', { now: NOW }), 'c', 'click', { now: NOW })
    const profile = resolve(stats, {
      ranking: {
        explorationRate: 0,
        maxMovePerWeek: 10,
        signals: [
          { signal: 'click', weight: 1 },
          { signal: 'impression', weight: -5 },
        ],
      },
    })
    expect(profile.order.home.indexOf('a')).toBeLessThan(profile.order.home.indexOf('c') + 3)
    const demoted = applyImpression(stats, 'c', 2, NOW)
    const after = resolve(demoted, {
      ranking: {
        explorationRate: 0,
        maxMovePerWeek: 10,
        signals: [
          { signal: 'click', weight: 1 },
          { signal: 'impression', weight: -5 },
        ],
      },
    })
    expect(after.order.home.at(-1)).toBe('c')
  })

  it('blends composite signal rules', () => {
    const stats = applySignal(applySignal({}, 'b', 'click', { now: NOW }), 'b', 'dwell', {
      value: 4,
      now: NOW,
    })
    const score = scoreWidget(widgets()[1], stats, NOW, {
      signals: [
        { signal: 'click', weight: 2 },
        { signal: 'dwell', weight: 0.5, measure: { kind: 'value' } },
      ],
    })
    expect(score).toBe(4)
  })

  it('applies per-widget weight, baseline and signal overrides', () => {
    const w: WidgetConfig = {
      id: 'c',
      slot: 'home',
      order: 2,
      ranking: {
        weight: 2,
        baseline: 2,
        signals: [{ signal: 'purchase', weight: 1 }],
      },
    }
    const stats = applySignal({}, 'c', 'purchase', { value: 1, now: NOW })
    expect(scoreWidget(w, stats, NOW)).toBe(1)
  })

  it('applies linear, log, sqrt and cap curves', () => {
    expect(applyCurve(4, { kind: 'linear' })).toBe(4)
    expect(applyCurve(4, { kind: 'sqrt' })).toBe(2)
    expect(applyCurve(9, { kind: 'cap', max: 3 })).toBe(3)
    expect(applyCurve(Math.E - 1, { kind: 'log' })).toBeCloseTo(1)
    expect(applyCurve(3, { kind: 'log', base: 1 })).toBeCloseTo(Math.log(4))
  })

  it('corrects impression rates when positionBias is true', () => {
    const stats: StatsMap = {
      a: {
        impressions: 100,
        interactions: 10,
        dwellMs: 0,
        positions: { 0: { impressions: 100, interactions: 10 } },
        signals: { click: { count: 10, value: 10, lastAt: NOW } },
      },
      c: {
        impressions: 100,
        interactions: 2,
        dwellMs: 0,
        positions: { 1: { impressions: 100, interactions: 2 } },
        signals: { click: { count: 2, value: 2, lastAt: NOW } },
      },
    }
    const raw = scoreWidget(widgets()[2], stats, NOW, {
      positionBias: false,
      signals: [{ signal: 'click', weight: 1, measure: { kind: 'rate', per: 'impression' } }],
    })
    const corrected = scoreWidget(widgets()[2], stats, NOW, {
      positionBias: true,
      signals: [{ signal: 'click', weight: 1, measure: { kind: 'rate', per: 'impression' } }],
    })
    expect(raw).toBeCloseTo(0.02)
    expect(corrected).toBeGreaterThan(raw)
  })
})

describe('cadence gates', () => {
  it('defaults cadence mode to session', () => {
    expect(resolveCadence(config()).mode).toBe('session')
  })

  it('keeps the previous order while cooldown is active', () => {
    const stats = applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' })
    const previous = resolve(undefined)
    const cooled = resolveProfile(
      config({ ranking: { explorationRate: 0, maxMovePerWeek: 10, cadence: { cooldownMs: 10_000 } } }),
      {
        userId: 'user-1',
        now: NOW + 100,
        stats,
        previousProfile: previous,
      },
    )
    expect(cooled.order.home).toEqual(previous.order.home)
    expect(cooled.reasons.c).toBe('guard:cooldown')
    expect(cooled.reorderedAt).toBe(previous.reorderedAt)
  })

  it('holds ineligible widgets on the cold-start prior', () => {
    const stats = applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' })
    const aged = resolve(stats, {
      ranking: { explorationRate: 0, maxMovePerWeek: 10, cadence: { minAgeMs: 10_000 } },
    })
    expect(aged.reasons.c).toBe('cold-start')
    expect(aged.order.home).toEqual(['a', 'b', 'c'])

    const fewSignals = resolve(stats, {
      ranking: { explorationRate: 0, maxMovePerWeek: 10, cadence: { minSignals: 2 } },
    })
    expect(fewSignals.reasons.c).toBe('cold-start')

    const viewed = applyImpression(stats, 'c', 2, NOW)
    const needViews = resolve(viewed, {
      ranking: { explorationRate: 0, maxMovePerWeek: 10, cadence: { minImpressions: 5 } },
    })
    expect(needViews.reasons.c).toBe('cold-start')
  })

  it('requires a hysteresis margin before displacing an earlier widget', () => {
    const previousOrder = { home: ['a', 'b', 'c'] }
    const stats: StatsMap = {
      a: {
        impressions: 0,
        interactions: 0,
        dwellMs: 0,
        signals: { click: { count: 10, value: 10, lastAt: NOW } },
      },
      c: {
        impressions: 0,
        interactions: 0,
        dwellMs: 0,
        signals: { click: { count: 11, value: 11, lastAt: NOW } },
      },
    }
    const held = resolve(
      stats,
      { ranking: { explorationRate: 0, maxMovePerWeek: 10, cadence: { hysteresis: 0.15 } } },
      { previousOrder },
    )
    expect(held.order.home.indexOf('a')).toBeLessThan(held.order.home.indexOf('c'))

    const moved = resolve(
      {
        ...stats,
        c: {
          impressions: 0,
          interactions: 0,
          dwellMs: 0,
          signals: { click: { count: 20, value: 20, lastAt: NOW } },
        },
      },
      { ranking: { explorationRate: 0, maxMovePerWeek: 10, cadence: { hysteresis: 0.15 } } },
      { previousOrder },
    )
    expect(moved.order.home[0]).toBe('c')
  })

  it('honours maxMove from cadence over maxMovePerWeek', () => {
    const stats = applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' })
    const profile = resolve(
      stats,
      { ranking: { explorationRate: 0, maxMovePerWeek: 10, cadence: { maxMove: 1 } } },
      { previousOrder: { home: ['a', 'b', 'c'] } },
    )
    expect(profile.order.home.indexOf('c')).toBe(1)
    expect(profile.reasons.c).toBe('guard:stability')
  })

  it('sets reorderedAt only when the order actually changes', () => {
    const first = resolve(undefined)
    expect(first.reorderedAt).toBe(NOW)
    const same = resolveProfile(config(), {
      userId: 'user-1',
      now: NOW + 50,
      previousProfile: first,
    })
    expect(same.order).toEqual(first.order)
    expect(same.reorderedAt).toBe(first.reorderedAt)
    const stats = applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' })
    const changed = resolveProfile(config(), {
      userId: 'user-1',
      now: NOW + 80,
      stats,
      previousProfile: first,
    })
    expect(changed.order.home[0]).toBe('c')
    expect(changed.reorderedAt).toBe(NOW + 80)
  })
})

describe('scoreWidget runtime hook', () => {
  it('uses a custom scorer and still enforces guards', () => {
    const w = widgets()
    w[1].neverPersonalize = true
    const cfg = config({ widgets: w })
    const profile = resolveProfile(cfg, {
      userId: 'user-1',
      now: NOW,
      stats: applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' }),
      scoreWidget: (ctx) => (ctx.widget.id === 'c' ? 100 : ctx.defaultScore),
    })
    expect(profile.order.home.indexOf('b')).toBe(1)
    expect(assertProfile(cfg, profile)).toBe(true)
  })

  it('falls back to defaultScore when the custom scorer returns NaN', () => {
    const stats = applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' })
    const fallback = resolve(stats)
    const nan = resolveProfile(config(), {
      userId: 'user-1',
      now: NOW,
      stats,
      scoreWidget: () => Number.NaN,
    })
    expect(nan.order).toEqual(fallback.order)
  })

  it('keeps priorScore as the cold-start defaultScore', () => {
    expect(priorScore(widgets()[0])).toBeGreaterThan(priorScore(widgets()[2]))
  })
})
