import type { SignalStats, StatsMap, WidgetStats } from './types.js'

export function emptyStats(): WidgetStats {
  return { impressions: 0, interactions: 0, dwellMs: 0, positions: {} }
}

export function statsFor(stats: StatsMap, id: string): WidgetStats {
  return stats[id] ?? emptyStats()
}

function withFirstSeen(stats: WidgetStats, now: number): WidgetStats {
  if (stats.firstSeenAt !== undefined) return stats
  return { ...stats, firstSeenAt: now }
}

function nextSignal(current: SignalStats | undefined, value: number, now: number): SignalStats {
  return {
    count: (current?.count ?? 0) + 1,
    value: (current?.value ?? 0) + value,
    firstAt: current?.firstAt ?? now,
    lastAt: now,
  }
}

/**
 * Records one named signal on a widget. Count increments by 1. Value adds
 * `opts.value` (default 1). firstSeenAt is set on the first signal if unset.
 */
export function applySignal(
  stats: StatsMap,
  id: string,
  signal: string,
  opts: { value?: number; now?: number } = {},
): StatsMap {
  const current = statsFor(stats, id)
  const now = opts.now ?? Date.now()
  const value = opts.value ?? 1
  const previous = current.signals?.[signal]
  const signals = { ...(current.signals ?? {}), [signal]: nextSignal(previous, value, now) }
  const dwellMs = signal === 'dwell' ? current.dwellMs + Math.max(0, value) : current.dwellMs
  return {
    ...stats,
    [id]: withFirstSeen(
      {
        ...current,
        signals,
        dwellMs,
        lastSeenAt: now,
      },
      now,
    ),
  }
}

export function applyImpression(
  stats: StatsMap,
  id: string,
  position: number,
  now: number,
): StatsMap {
  const current = statsFor(stats, id)
  const positions = { ...(current.positions ?? {}) }
  const at = positions[position] ?? { impressions: 0, interactions: 0 }
  positions[position] = { ...at, impressions: at.impressions + 1 }
  const withImpression: StatsMap = {
    ...stats,
    [id]: withFirstSeen(
      {
        ...current,
        impressions: current.impressions + 1,
        positions,
        lastSeenAt: now,
        sessionsSinceShown: 0,
      },
      now,
    ),
  }
  return applySignal(withImpression, id, 'impression', { now })
}

function signalForInteraction(opts: {
  ranks?: boolean
  signal?: string
  key?: unknown
}): string | undefined {
  if (opts.signal) return opts.signal
  if (opts.ranks) return 'click'
  return undefined
}

function withEnsuredSignals(stats: WidgetStats): WidgetStats {
  if (stats.signals) return stats
  return { ...stats, signals: {} }
}

export function applyInteraction(
  stats: StatsMap,
  id: string,
  opts: {
    position?: number
    dwellMs?: number
    now?: number
    ranks?: boolean
    signal?: string
    key?: unknown
  } = {},
): StatsMap {
  const current = statsFor(stats, id)
  const positions = { ...(current.positions ?? {}) }
  if (typeof opts.position === 'number') {
    const at = positions[opts.position] ?? { impressions: 0, interactions: 0 }
    positions[opts.position] = { ...at, interactions: at.interactions + 1 }
  }
  const now = opts.now ?? current.lastSeenAt ?? Date.now()
  const updated: WidgetStats = withFirstSeen(
    withEnsuredSignals({
      ...current,
      interactions: current.interactions + 1,
      dwellMs: current.dwellMs + (opts.dwellMs ?? 0),
      positions,
      lastSeenAt: opts.now ?? current.lastSeenAt,
      // Only click or Enter refresh the ranking timestamp, so a later Space,
      // submit, change or dblclick cannot make an old click look fresh.
      lastInteractionAt: opts.ranks ? (opts.now ?? current.lastInteractionAt) : current.lastInteractionAt,
    }),
    now,
  )
  const next: StatsMap = { ...stats, [id]: updated }
  const signal = signalForInteraction(opts)
  if (!signal) return next
  return applySignal(next, id, signal, { value: opts.dwellMs ?? 1, now })
}

/** True for the engagement types that may change rank: click, or Enter on a non-native target. */
export function isRankingEngagement(type: string, key?: unknown): boolean {
  if (type === 'click') return true
  if (type !== 'keydown') return false
  return key === 'Enter'
}

/**
 * Maps a recorded engagement to a ranking or telemetry signal name.
 * Click becomes `click`. Enter becomes `enter`. Other types keep their name.
 */
export function signalNameForInteraction(type: string, key?: unknown): string {
  if (type === 'click') return 'click'
  if (type === 'keydown' && key === 'Enter') return 'enter'
  if (type === 'keydown') return 'space'
  return type
}

/**
 * The provider's ranking decision for one captured event. Only recorded
 * engagements (engage) of a ranking type update the ranking snapshot:
 * click, or Enter on a non-native target. Activity events, Space, submit,
 * change and dblclick never do.
 */
export function ranksEngagement(
  engage: boolean,
  type: string,
  key?: unknown,
): boolean {
  if (!engage) return false
  return isRankingEngagement(type, key)
}

function statsHaveSignals(stats: StatsMap): boolean {
  return Object.values(stats).some((entry) => entry.signals !== undefined)
}

/**
 * Seeds click signals from a legacy ranking snapshot when stored stats have
 * no signals map yet. Impression counts stay on the full stats snapshot.
 */
export function mergeLegacyRankingStats(
  stats: StatsMap,
  rankingStats: StatsMap | undefined,
): StatsMap {
  if (!rankingStats) return stats
  if (statsHaveSignals(stats)) return stats
  const ids = new Set([...Object.keys(stats), ...Object.keys(rankingStats)])
  const next: StatsMap = {}
  for (const id of ids) {
    const current = stats[id] ?? emptyStats()
    const ranking = rankingStats[id]
    if (!ranking || ranking.interactions <= 0) {
      next[id] = current
      continue
    }
    const lastAt = ranking.lastInteractionAt ?? ranking.lastSeenAt
    next[id] = {
      ...current,
      interactions: ranking.interactions,
      lastInteractionAt: lastAt ?? current.lastInteractionAt,
      signals: {
        click: {
          count: ranking.interactions,
          value: ranking.interactions,
          firstAt: lastAt,
          lastAt,
        },
      },
    }
  }
  return next
}

/**
 * Engagement stats the order is resolved from, taken once from stored stats
 * when no ranking snapshot exists yet. Only interaction counts and their
 * timing are carried, so view impressions never move a widget.
 * sessionsSinceShown is carried over for the exposure floor. Stats saved
 * before lastInteractionAt existed fall back to lastSeenAt for decay.
 */
export function rankingStatsFrom(stats: StatsMap): StatsMap {
  return Object.fromEntries(
    Object.entries(stats).map(([id, s]) => [
      id,
      {
        impressions: 0,
        interactions: s.interactions,
        dwellMs: 0,
        lastInteractionAt: s.lastInteractionAt ?? (s.interactions > 0 ? s.lastSeenAt : undefined),
        sessionsSinceShown: s.sessionsSinceShown,
      },
    ]),
  )
}

/** Marks every widget not seen this session as one session further from exposure. */
export function advanceSessions(stats: StatsMap, seen: Set<string>): StatsMap {
  const next: StatsMap = {}
  for (const [id, s] of Object.entries(stats)) {
    next[id] = seen.has(id)
      ? { ...s, sessionsSinceShown: 0 }
      : { ...s, sessionsSinceShown: (s.sessionsSinceShown ?? 0) + 1 }
  }
  return next
}
