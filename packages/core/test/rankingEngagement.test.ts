import { describe, expect, it } from 'vitest'
import { resolveProfile } from '../src/order.js'
import {
  applyImpression,
  applyInteraction,
  isRankingEngagement,
  rankingStatsFrom,
} from '../src/stats.js'
import type { FoggleConfig, StatsMap, WidgetConfig } from '../src/types.js'

const NOW = 1_700_000_000_000

const widgets: WidgetConfig[] = [
  { id: 'a', slot: 'home', order: 0 },
  { id: 'b', slot: 'home', order: 1 },
  { id: 'c', slot: 'home', order: 2 },
  { id: 'd', slot: 'home', order: 3 },
]

const config: FoggleConfig = {
  version: 1,
  widgets,
  ranking: { explorationRate: 0, minImpressions: 1, maxMovePerWeek: 10 },
  rollout: { enabled: true, holdout: 0, seed: 'test' },
}

const orderOf = (stats: StatsMap): string[] =>
  resolveProfile(config, { userId: 'user-1', now: NOW, stats }).order.home

const viewTimes = (stats: StatsMap, id: string, count: number): StatsMap =>
  Array.from({ length: count }).reduce<StatsMap>(
    (current, _, index) => applyImpression(current, id, 3, NOW + index * 60_000),
    stats,
  )

describe('rank only on click or Enter', () => {
  it('keeps the order when view impressions are recorded', () => {
    const engaged = applyInteraction({}, 'c', { position: 2, now: NOW, ranks: true })
    const ranking = rankingStatsFrom(engaged)
    const before = orderOf(ranking)
    const viewed = ['a', 'b', 'd', 'a', 'b'].reduce<StatsMap>(
      (current, id) => viewTimes(current, id, 5),
      engaged,
    )
    expect(viewed.a.impressions).toBe(10)
    expect(orderOf(viewed)).toEqual(before)
    expect(orderOf(ranking)).toEqual(before)
    expect(before[0]).toBe('c')
  })

  it('keeps the declared order when only impressions exist', () => {
    const viewed = widgets.reduce<StatsMap>((current, w) => viewTimes(current, w.id, 30), {})
    expect(orderOf(rankingStatsFrom(viewed))).toEqual(['a', 'b', 'c', 'd'])
  })

  it('resolves the same order whatever the impression counts are', () => {
    const clicked = applyInteraction({}, 'd', { position: 3, now: NOW, ranks: true })
    const fewViews = viewTimes(clicked, 'a', 1)
    const manyViews = viewTimes(viewTimes(clicked, 'a', 40), 'b', 25)
    expect(orderOf(rankingStatsFrom(fewViews))).toEqual(orderOf(rankingStatsFrom(manyViews)))
    expect(orderOf(fewViews)).toEqual(orderOf(manyViews))
  })

  it('moves a widget up after a click engagement', () => {
    const before = orderOf({})
    const afterClick = applyInteraction({}, 'd', { position: 3, now: NOW, ranks: true })
    expect(isRankingEngagement('click')).toBe(true)
    expect(before.indexOf('d')).toBe(3)
    expect(orderOf(afterClick).indexOf('d')).toBe(0)
    expect(orderOf(afterClick)).not.toEqual(before)
  })

  it('moves a widget up after an Enter key engagement', () => {
    const before = orderOf({})
    expect(isRankingEngagement('keydown', 'Enter')).toBe(true)
    const afterEnter = applyInteraction({}, 'c', { position: 2, now: NOW, ranks: true })
    expect(orderOf(afterEnter).indexOf('c')).toBe(0)
    expect(orderOf(afterEnter)).not.toEqual(before)
  })

  it('does not rank on Space, submit, change or dblclick', () => {
    expect(isRankingEngagement('keydown', ' ')).toBe(false)
    expect(isRankingEngagement('keydown')).toBe(false)
    expect(isRankingEngagement('submit')).toBe(false)
    expect(isRankingEngagement('change')).toBe(false)
    expect(isRankingEngagement('dblclick')).toBe(false)
  })

  it('keeps the click time when a later Space, submit, change or dblclick is recorded', () => {
    const later = NOW + 30 * 86_400_000
    const clicked = applyInteraction({}, 'd', { position: 3, now: NOW, ranks: true })
    const afterSpace = applyInteraction(clicked, 'd', { position: 3, now: later })
    expect(afterSpace.d.interactions).toBe(2)
    expect(afterSpace.d.lastSeenAt).toBe(later)
    expect(afterSpace.d.lastInteractionAt).toBe(NOW)
    expect(rankingStatsFrom(afterSpace).d.lastInteractionAt).toBe(NOW)
  })

  it('leaves the ranking time unset when only non-ranking engagements are recorded', () => {
    const spaced = applyInteraction({}, 'b', { position: 1, now: NOW })
    expect(spaced.b.interactions).toBe(1)
    expect(spaced.b.lastInteractionAt).toBeUndefined()
  })

  it('still records impressions for the widget audit and telemetry', () => {
    const once = applyImpression({}, 'b', 1, NOW)
    const twice = applyImpression(once, 'b', 1, NOW + 1)
    expect(twice.b.impressions).toBe(2)
    expect(twice.b.positions?.[1]?.impressions).toBe(2)
    expect(twice.b.lastSeenAt).toBe(NOW + 1)
  })

  it('builds ranking stats from interactions only', () => {
    const stored: StatsMap = {
      a: { impressions: 50, interactions: 2, dwellMs: 900, lastSeenAt: NOW, sessionsSinceShown: 3 },
    }
    expect(rankingStatsFrom(stored).a).toEqual({
      impressions: 0,
      interactions: 2,
      dwellMs: 0,
      lastInteractionAt: NOW,
      sessionsSinceShown: 3,
    })
  })
})
