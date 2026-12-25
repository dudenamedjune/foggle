import { examinationCurve } from './positionBias.js'
import type { PositionSample } from './positionBias.js'
import type {
  Curve,
  RankingConfig,
  SignalMeasure,
  SignalRule,
  SignalStats,
  StatsMap,
  WidgetConfig,
  WidgetStats,
} from './types.js'

const MIN_PRIOR_STRENGTH = 0.001
const DAY_MS = 86_400_000

export const RANKING_DEFAULTS = {
  halfLifeDays: 14,
  priorStrength: 20,
  priorRate: 0.05,
  explorationRate: 0.1,
  minImpressions: 20,
  maxMovePerWeek: 2,
} satisfies Required<
  Pick<
    RankingConfig,
    | 'halfLifeDays'
    | 'priorStrength'
    | 'priorRate'
    | 'explorationRate'
    | 'minImpressions'
    | 'maxMovePerWeek'
  >
>

export const DEFAULT_SIGNAL_RULES: readonly SignalRule[] = [
  { signal: 'click', weight: 1, measure: { kind: 'count' }, curve: { kind: 'linear' }, halfLifeDays: 14 },
  { signal: 'enter', weight: 1, measure: { kind: 'count' }, curve: { kind: 'linear' }, halfLifeDays: 14 },
]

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
  const ageDays = stats.lastSeenAt ? Math.max(0, now - stats.lastSeenAt) / DAY_MS : 0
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
  const ageDays = stats.lastInteractionAt ? Math.max(0, now - stats.lastInteractionAt) / DAY_MS : 0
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

export function signalRulesFor(
  widget: WidgetConfig,
  config: RankingConfig = {},
): readonly SignalRule[] {
  if (widget.ranking?.signals) return widget.ranking.signals
  if (config.signals) return config.signals
  return DEFAULT_SIGNAL_RULES
}

export function applyCurve(x: number, curve: Curve = { kind: 'linear' }): number {
  switch (curve.kind) {
    case 'linear':
      return x
    case 'log': {
      const requested = curve.base ?? Math.E
      const base = requested <= 1 ? Math.E : requested
      return Math.log(1 + Math.max(0, x)) / Math.log(base)
    }
    case 'sqrt':
      return Math.sqrt(Math.max(0, x))
    case 'cap':
      return Math.min(x, curve.max)
    default: {
      const exhaustive: never = curve
      return exhaustive
    }
  }
}

function decayFactor(lastAt: number | undefined, now: number, halfLifeDays: number): number {
  const ageDays = lastAt ? Math.max(0, now - lastAt) / DAY_MS : 0
  return Math.pow(0.5, ageDays / Math.max(halfLifeDays, 0.001))
}

function positionSamples(allStats: StatsMap): PositionSample[] {
  return Object.entries(allStats).flatMap(([widget, stats]) =>
    Object.entries(stats.positions ?? {}).map(([position, at]) => ({
      widget,
      position: Number(position),
      impressions: at.impressions,
      interactions: at.interactions,
    })),
  )
}

function examinedImpressions(stats: WidgetStats, allStats: StatsMap): number {
  const samples = positionSamples(allStats)
  if (samples.length === 0) return stats.impressions
  const curve = examinationCurve(samples)
  const weighted = Object.entries(stats.positions ?? {}).reduce((sum, [position, at]) => {
    return sum + at.impressions * (curve[Number(position)] ?? 1)
  }, 0)
  if (weighted > 0) return weighted
  return stats.impressions
}

function measureSignal(
  stats: WidgetStats,
  signal: SignalStats | undefined,
  measure: SignalMeasure,
  allStats: StatsMap,
  positionBias: boolean,
): number {
  const count = signal?.count ?? 0
  const value = signal?.value ?? 0
  switch (measure.kind) {
    case 'count':
      return count
    case 'rate': {
      const impressions = positionBias ? examinedImpressions(stats, allStats) : stats.impressions
      if (impressions <= 0) return 0
      return count / impressions
    }
    case 'value': {
      const unit = measure.unit !== undefined && measure.unit > 0 ? measure.unit : 1
      return value / unit
    }
    default: {
      const exhaustive: never = measure
      return exhaustive
    }
  }
}

function scoreRule(
  rule: SignalRule,
  stats: WidgetStats,
  now: number,
  config: RankingConfig,
  allStats: StatsMap,
): number {
  const signal = stats.signals?.[rule.signal]
  const measure = rule.measure ?? { kind: 'count' }
  const measured = measureSignal(stats, signal, measure, allStats, config.positionBias === true)
  const curved = applyCurve(measured, rule.curve ?? { kind: 'linear' })
  const halfLife = rule.halfLifeDays ?? config.halfLifeDays ?? RANKING_DEFAULTS.halfLifeDays
  return rule.weight * curved * decayFactor(signal?.lastAt, now, halfLife)
}

function applyWidgetScale(score: number, widget: WidgetConfig): number {
  const baseline = widget.ranking?.baseline
  const scaled = baseline !== undefined && baseline > 0 ? score / baseline : score
  const weight = widget.ranking?.weight
  if (weight === undefined) return scaled
  return scaled * weight
}

function hasQualifyingSignals(stats: WidgetStats, rules: readonly SignalRule[]): boolean {
  return rules.some((rule) => (stats.signals?.[rule.signal]?.count ?? 0) > 0)
}

function scoreFromSignals(
  widget: WidgetConfig,
  stats: WidgetStats,
  allStats: StatsMap,
  now: number,
  config: RankingConfig,
): number {
  const rules = signalRulesFor(widget, config)
  if (!hasQualifyingSignals(stats, rules)) return priorScore(widget)
  const composite = rules.reduce(
    (sum, rule) => sum + scoreRule(rule, stats, now, config, allStats),
    0,
  )
  return applyWidgetScale(composite, widget)
}

/**
 * A widget ranks on its own engagement once it has one qualifying signal.
 * Legacy stats without a signals map fall back to interactions and
 * lastInteractionAt so stored snapshots keep ranking.
 */
export function scoreWidget(
  widget: WidgetConfig,
  stats: StatsMap | undefined,
  now: number,
  config: RankingConfig = {},
): number {
  const s = stats?.[widget.id]
  if (!s) return priorScore(widget)
  if (!s.signals && s.interactions > 0) {
    return applyWidgetScale(decayedInteractions(s, now, config), widget)
  }
  if (!s.signals) return priorScore(widget)
  return scoreFromSignals(widget, s, stats ?? {}, now, config)
}

export function qualifyingSignalCount(
  stats: WidgetStats | undefined,
  rules: readonly SignalRule[],
): number {
  if (!stats) return 0
  if (!stats.signals) return stats.interactions
  return rules.reduce((sum, rule) => sum + (stats.signals?.[rule.signal]?.count ?? 0), 0)
}
