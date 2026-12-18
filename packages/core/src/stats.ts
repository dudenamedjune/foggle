import type { StatsMap, WidgetStats } from './types.js'

export function emptyStats(): WidgetStats {
  return { impressions: 0, interactions: 0, dwellMs: 0, positions: {} }
}

export function statsFor(stats: StatsMap, id: string): WidgetStats {
  return stats[id] ?? emptyStats()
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
  return {
    ...stats,
    [id]: {
      ...current,
      impressions: current.impressions + 1,
      positions,
      lastSeenAt: now,
      sessionsSinceShown: 0,
    },
  }
}

export function applyInteraction(
  stats: StatsMap,
  id: string,
  opts: { position?: number; dwellMs?: number; now?: number; ranks?: boolean } = {},
): StatsMap {
  const current = statsFor(stats, id)
  const positions = { ...(current.positions ?? {}) }
  if (typeof opts.position === 'number') {
    const at = positions[opts.position] ?? { impressions: 0, interactions: 0 }
    positions[opts.position] = { ...at, interactions: at.interactions + 1 }
  }
  return {
    ...stats,
    [id]: {
      ...current,
      interactions: current.interactions + 1,
      dwellMs: current.dwellMs + (opts.dwellMs ?? 0),
      positions,
      lastSeenAt: opts.now ?? current.lastSeenAt,
      // Only click or Enter refresh the ranking timestamp, so a later Space,
      // submit, change or dblclick cannot make an old click look fresh.
      lastInteractionAt: opts.ranks ? (opts.now ?? current.lastInteractionAt) : current.lastInteractionAt,
    },
  }
}

/** True for the engagement types that may change rank: click, or Enter on a non-native target. */
export function isRankingEngagement(type: string, key?: unknown): boolean {
  if (type === 'click') return true
  if (type !== 'keydown') return false
  return key === 'Enter'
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
