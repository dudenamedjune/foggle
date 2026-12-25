import { describe, expect, it } from 'vitest'
import { assertProfile, resolveProfile } from '../src/order.js'
import {
  applyInteraction,
  applySignal,
  mergeLegacyRankingStats,
  statsFor,
} from '../src/stats.js'
import type { FoggleConfig, Profile, StatsMap, WidgetConfig } from '../src/types.js'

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
    ranking: {
      explorationRate: 0,
      maxMovePerWeek: 10,
      cadence: { cooldownMs: 10_000 },
      ...patch.ranking,
    },
    rollout: { enabled: true, holdout: 0, seed: 'test', ...patch.rollout },
    ...patch,
  }
}

function previousProfile(order: unknown): Pick<Profile, 'order' | 'reorderedAt' | 'createdAt'> {
  return {
    order: { home: order as string[] },
    createdAt: NOW,
    reorderedAt: NOW,
  }
}

function resolveCooldown(cfg: FoggleConfig, order: unknown) {
  return resolveProfile(cfg, {
    userId: 'user-1',
    now: NOW + 100,
    previousProfile: previousProfile(order),
  })
}

describe('F01 cooldown order validation', () => {
  it('falls through when a stored id was renamed but the length matches', () => {
    const cfg = config()
    const profile = resolveCooldown(cfg, ['a', 'b', 'renamed'])
    expect(() => assertProfile(cfg, profile)).not.toThrow()
    expect(profile.order.home).toEqual(['a', 'b', 'c'])
  })

  it('falls through when stored ids contain duplicates', () => {
    const cfg = config()
    const profile = resolveCooldown(cfg, ['a', 'a', 'c'])
    expect(() => assertProfile(cfg, profile)).not.toThrow()
    expect(new Set(profile.order.home).size).toBe(3)
  })

  it('falls through when the stored slot order is a string of the same length', () => {
    const cfg = config()
    const profile = resolveCooldown(cfg, 'abc')
    expect(() => assertProfile(cfg, profile)).not.toThrow()
    expect(profile.order.home).toEqual(['a', 'b', 'c'])
  })

  it('falls through when a pinned widget was moved in the stored order', () => {
    const w = widgets()
    w[2].alwaysShow = true
    const cfg = config({ widgets: w })
    const profile = resolveCooldown(cfg, ['a', 'b', 'c'])
    expect(profile.order.home[0]).toBe('c')
    expect(assertProfile(cfg, profile)).toBe(true)
  })

  it('falls through when a neverPersonalize widget was moved in the stored order', () => {
    const w = widgets()
    w[1].neverPersonalize = true
    const cfg = config({ widgets: w })
    const profile = resolveCooldown(cfg, ['b', 'a', 'c'])
    expect(profile.order.home.indexOf('b')).toBe(1)
    expect(assertProfile(cfg, profile)).toBe(true)
  })

  it('falls through when the stored order violates rank.min or rank.max', () => {
    const w = widgets()
    w[0].rank = { max: 0 }
    const cfg = config({ widgets: w })
    const profile = resolveCooldown(cfg, ['b', 'a', 'c'])
    expect(profile.order.home.indexOf('a')).toBe(0)
    expect(assertProfile(cfg, profile)).toBe(true)
  })
})

describe('F02 corrupted stats maps', () => {
  it('drops null and primitive entries in mergeLegacyRankingStats', () => {
    const stats = { a: null, b: 3, c: { impressions: 2, interactions: 0, dwellMs: 0 } } as unknown as StatsMap
    const ranking = { a: 'nope', c: { impressions: 0, interactions: 2, dwellMs: 0 } } as unknown as StatsMap
    const merged = mergeLegacyRankingStats(stats, ranking)
    expect(merged.a).toBeUndefined()
    expect(merged.b).toBeUndefined()
    expect(merged.c.signals?.click?.count).toBe(2)
  })

  it('returns an empty map when the stored stats value is not an object', () => {
    expect(mergeLegacyRankingStats('bad' as unknown as StatsMap, undefined)).toEqual({})
    expect(mergeLegacyRankingStats(null as unknown as StatsMap, undefined)).toEqual({})
  })
})

describe('F04 prototype widget ids', () => {
  it('returns empty stats for inherited Object keys', () => {
    for (const id of ['toString', 'constructor', '__proto__']) {
      const stats = statsFor({}, id)
      expect(stats).toEqual({ impressions: 0, interactions: 0, dwellMs: 0, positions: {} })
      expect(Number.isFinite(stats.impressions)).toBe(true)
    }
  })

  it('records interactions and signals for prototype-like ids without NaN counters', () => {
    for (const id of ['toString', 'constructor', '__proto__']) {
      const interacted = applyInteraction({}, id, { now: NOW, ranks: true, signal: 'click' })
      const signaled = applySignal(interacted, id, 'purchase', { value: 4, now: NOW })
      const entry = statsFor(signaled, id)
      expect(entry.interactions).toBe(1)
      expect(entry.signals?.click?.count).toBe(1)
      expect(entry.signals?.purchase?.value).toBe(4)
      expect(Number.isNaN(entry.interactions)).toBe(false)
    }
  })
})

describe('F05 custom scoreWidget hardening', () => {
  it('falls back to defaultScore when the custom scorer throws', () => {
    const stats = applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' })
    const cfg = config({ ranking: { explorationRate: 0, maxMovePerWeek: 10 } })
    const fallback = resolveProfile(cfg, { userId: 'user-1', now: NOW, stats })
    const thrown = resolveProfile(cfg, {
      userId: 'user-1',
      now: NOW,
      stats,
      scoreWidget: () => {
        throw new Error('scorer failed')
      },
    })
    expect(thrown.order).toEqual(fallback.order)
    expect(assertProfile(cfg, thrown)).toBe(true)
  })

  it('does not let a custom scorer mutate widget or config state', () => {
    const w = widgets()
    w[1].neverPersonalize = true
    const cfg = config({ widgets: w, ranking: { explorationRate: 0, maxMovePerWeek: 10 } })
    const profile = resolveProfile(cfg, {
      userId: 'user-1',
      now: NOW,
      stats: applyInteraction({}, 'c', { now: NOW, ranks: true, signal: 'click' }),
      scoreWidget: (ctx) => {
        try {
          ;(ctx.widget as { alwaysShow?: boolean }).alwaysShow = true
          ;(ctx.config.widgets[1] as { neverPersonalize?: boolean }).neverPersonalize = false
        } catch {
          // Frozen snapshots reject writes. Original config must stay intact.
        }
        return ctx.widget.id === 'c' ? 100 : ctx.defaultScore
      },
    })
    expect(cfg.widgets[0].alwaysShow).toBeUndefined()
    expect(cfg.widgets[1].neverPersonalize).toBe(true)
    expect(profile.order.home.indexOf('b')).toBe(1)
    expect(assertProfile(cfg, profile)).toBe(true)
  })
})

describe('F06 bounds after stability', () => {
  it('reapplies rank bounds after maxMove keeps a previous out-of-bounds order', () => {
    const w = widgets()
    w[0].rank = { max: 0 }
    const cfg = config({
      widgets: w,
      ranking: { explorationRate: 0, maxMovePerWeek: 10, cadence: { maxMove: 0 } },
    })
    const profile = resolveProfile(cfg, {
      userId: 'user-1',
      now: NOW,
      previousOrder: { home: ['b', 'a', 'c'] },
    })
    expect(profile.order.home.indexOf('a')).toBe(0)
    expect(assertProfile(cfg, profile)).toBe(true)
  })
})

describe('F07 applySignal value validation', () => {
  it('falls back to 1 for NaN, Infinity, and non-numeric values', () => {
    const cases: unknown[] = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '9']
    for (const value of cases) {
      const next = applySignal({}, 'a', 'purchase', { value: value as number, now: NOW })
      expect(next.a.signals?.purchase?.value).toBe(1)
      expect(Number.isFinite(next.a.signals?.purchase?.value)).toBe(true)
    }
  })
})
