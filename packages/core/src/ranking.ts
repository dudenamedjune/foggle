import type { RankingConfig, StatsMap, WidgetConfig, WidgetStats } from './types.js'

const MIN_PRIOR_STRENGTH = 0.001

export const RANKING_DEFAULTS = {
  halfLifeDays: 14,
  priorStrength: 20,
  priorRate: 0.05,
  explorationRate: 0.1,
  minImpressions: 20,
  maxMovePerWeek: 2,
} satisfies Required<RankingConfig>

/**
 * Decayed, prior-smoothed interaction rate. Kept for callers that compute
 * engagement rates; ranking no longer uses it, because its denominator is
 * view impressions.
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
 * Decayed interaction count, smoothed by the prior.
 *
 * Counts decay with age so a widget that was clicked a month ago does not
 * outrank one that is clicked now. View impressions are deliberately not an
 * input: seeing a widget never changes its score, so only click or Enter
 * engagement can move it.
 */
export function decayedInteractions(
  stats: WidgetStats,
  now: number,
  config: RankingConfig = {},
): number {
  const { halfLifeDays, priorStrength, priorRate } = { ...RANKING_DEFAULTS, ...config }
  const ageDays = stats.lastInteractionAt ? Math.max(0, now - stats.lastInteractionAt) / 86_400_000 : 0
  const decay = Math.pow(0.5, ageDays / Math.max(halfLifeDays, 0.001))
  // A priorStrength of 0 would divide by zero; keep at least a tiny prior.
  const strength = Math.max(priorStrength, MIN_PRIOR_STRENGTH)
  return (stats.interactions * decay + strength * priorRate) / strength
}

/**
 * Cold-start score. Declared order is the prior, so a user with no data sees
 * exactly the order the team shipped.
 */
export function priorScore(widget: WidgetConfig): number {
  return RANKING_DEFAULTS.priorRate / (1 + Math.max(widget.order, 0))
}

/** A widget ranks on its own engagement once it has one click or Enter. */
export function scoreWidget(
  widget: WidgetConfig,
  stats: StatsMap | undefined,
  now: number,
  config: RankingConfig = {},
): number {
  const s = stats?.[widget.id]
  if (s && s.interactions > 0) return decayedInteractions(s, now, config)
  return priorScore(widget)
}
