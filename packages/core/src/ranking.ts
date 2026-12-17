import type { RankingConfig, StatsMap, WidgetConfig, WidgetStats } from './types.js'

export const RANKING_DEFAULTS = {
  halfLifeDays: 14,
  priorStrength: 20,
  priorRate: 0.05,
  explorationRate: 0.1,
  minImpressions: 20,
  maxMovePerWeek: 2,
} satisfies Required<RankingConfig>

/**
 * Decayed, prior-smoothed interaction rate.
 *
 * Counts decay with age so a widget that was useful a month ago does not
 * outrank one that is useful now. The prior pulls small samples toward
 * `priorRate`, which is why a widget needs `minImpressions` before it can
 * be trusted.
 */
export function decayedRate(
  stats: WidgetStats,
  now: number,
  config: RankingConfig = {},
): number {
  const { halfLifeDays, priorStrength, priorRate } = { ...RANKING_DEFAULTS, ...config }
  const ageDays = stats.lastSeenAt ? Math.max(0, now - stats.lastSeenAt) / 86_400_000 : 0
  const decay = Math.pow(0.5, ageDays / Math.max(halfLifeDays, 0.001))
  const impressions = stats.impressions * decay
  const interactions = stats.interactions * decay
  return (interactions + priorStrength * priorRate) / (impressions + priorStrength)
}

/**
 * Cold-start score. Declared order is the prior, so a user with no data sees
 * exactly the order the team shipped.
 */
export function priorScore(widget: WidgetConfig): number {
  return RANKING_DEFAULTS.priorRate / (1 + Math.max(widget.order, 0))
}

export function scoreWidget(
  widget: WidgetConfig,
  stats: StatsMap | undefined,
  now: number,
  config: RankingConfig = {},
): number {
  const { minImpressions } = { ...RANKING_DEFAULTS, ...config }
  const s = stats?.[widget.id]
  if (s && s.impressions >= minImpressions) return decayedRate(s, now, config)
  return priorScore(widget)
}
