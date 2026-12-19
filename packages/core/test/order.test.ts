import { describe, expect, it } from 'vitest'
import { hashUnit } from '../src/hash.js'
import { assertProfile, isHoldout, resolveProfile } from '../src/order.js'
import type { FoggleConfig, Profile, StatsMap, WidgetConfig } from '../src/types.js'

const NOW = 1_700_000_000_000

const widgets = (): WidgetConfig[] => [
  { id: 'a', slot: 'home', order: 0, bytes: 10_000, loadMode: 'eager' },
  { id: 'b', slot: 'home', order: 1, bytes: 10_000, loadMode: 'eager' },
  { id: 'c', slot: 'home', order: 2, bytes: 10_000, loadMode: 'eager' },
]

function config(patch: Partial<FoggleConfig> = {}): FoggleConfig {
  return {
    version: 1,
    widgets: patch.widgets ?? widgets(),
    ranking: { explorationRate: 0, minImpressions: 10, maxMovePerWeek: 10, ...patch.ranking },
    guards: { aboveFoldMaxBytes: 1_000_000, maxConcurrentRemotes: 10, ...patch.guards },
    rollout: { enabled: true, holdout: 0, seed: 'test', ...patch.rollout },
    ...patch,
  }
}

function stats(entries: Record<string, [impressions: number, interactions: number]>): StatsMap {
  return Object.fromEntries(
    Object.entries(entries).map(([id, [impressions, interactions]]) => [
      id,
      { impressions, interactions, dwellMs: 0 },
    ]),
  )
}

function resolve(patch: Partial<FoggleConfig> = {}, statsMap?: StatsMap, previousOrder?: Record<string, string[]>) {
  const cfg = config(patch)
  const profile = resolveProfile(cfg, {
    userId: 'user-1',
    now: NOW,
    stats: statsMap,
    previousOrder,
  })
  return { cfg, profile }
}

describe('resolveProfile', () => {
  it('cold start returns the declared order', () => {
    const { profile } = resolve()
    expect(profile.order.home).toEqual(['a', 'b', 'c'])
    expect(profile.bucket).toBe('treatment')
    expect(profile.reasons.a).toBe('cold-start')
  })

  it('moves an engaged widget up', () => {
    const { profile } = resolve({}, stats({ a: [100, 1], b: [100, 1], c: [100, 30] }))
    expect(profile.order.home[0]).toBe('c')
    expect(profile.reasons.c).toBe('ranked')
  })

  it('keeps the holdout on the declared order', () => {
    const { profile } = resolve({ rollout: { enabled: true, holdout: 1, seed: 'test' } }, stats({ c: [100, 50] }))
    expect(profile.bucket).toBe('holdout')
    expect(profile.order.home).toEqual(['a', 'b', 'c'])
  })

  it('pins alwaysShow widgets to the front', () => {
    const w = widgets()
    w[2].alwaysShow = true
    const { profile } = resolve({ widgets: w })
    expect(profile.order.home[0]).toBe('c')
    expect(profile.reasons.c).toBe('pinned')
  })

  it('keeps neverPersonalize widgets at their declared index', () => {
    const w = widgets()
    w[1].neverPersonalize = true
    const { profile } = resolve({ widgets: w }, stats({ c: [100, 40], a: [100, 1] }))
    expect(profile.order.home.indexOf('b')).toBe(1)
    expect(profile.order.home[0]).toBe('c')
  })

  it('clamps widgets into rank bounds', () => {
    const w = widgets()
    w[0].rank = { min: 1 }
    const { profile } = resolve({ widgets: w })
    expect(profile.order.home.indexOf('a')).toBe(1)
  })

  it('demotes eager widgets that would exceed the byte budget', () => {
    const { profile } = resolve({ guards: { aboveFoldMaxBytes: 15_000, maxConcurrentRemotes: 10 } })
    expect(profile.load.a).toBe('eager')
    expect(profile.load.b).toBe('visible')
    expect(profile.reasons.b).toBe('guard:byte-budget')
    expect(assertProfile(config({ guards: { aboveFoldMaxBytes: 15_000 } }), profile)).toBe(true)
  })

  it('demotes eager remotes past the concurrency cap', () => {
    const w = widgets().map((widget) => ({ ...widget, remote: 'r' }))
    const { profile } = resolve({
      widgets: w,
      guards: { aboveFoldMaxBytes: 1_000_000, maxConcurrentRemotes: 1 },
    })
    expect(profile.load.a).toBe('eager')
    expect(profile.load.b).toBe('visible')
    expect(profile.reasons.b).toBe('guard:concurrency')
  })

  it('limits how far a widget may move per week', () => {
    const { profile } = resolve(
      { ranking: { explorationRate: 0, minImpressions: 10, maxMovePerWeek: 1 } },
      stats({ a: [100, 1], b: [100, 1], c: [100, 30] }),
      { home: ['a', 'b', 'c'] },
    )
    expect(profile.order.home.indexOf('c')).toBe(1)
    expect(profile.reasons.c).toBe('guard:stability')
  })

  it('forces under-exposed widgets back into view', () => {
    const w = widgets()
    w[2].exposureFloor = 0.5
    const statsMap: StatsMap = {
      c: { impressions: 0, interactions: 0, dwellMs: 0, sessionsSinceShown: 2 },
    }
    const { profile } = resolve({ widgets: w }, statsMap)
    expect(profile.order.home[0]).toBe('c')
    expect(profile.reasons.c).toBe('guard:exposure')
  })

  it('is deterministic for the same user and week', () => {
    const one = resolve({}, stats({ c: [100, 30] })).profile
    const two = resolve({}, stats({ c: [100, 30] })).profile
    expect(one.order).toEqual(two.order)
    expect(one.profileId).toBe(two.profileId)
  })

  it('produces profiles that satisfy the guard invariants', () => {
    const cases: Array<Partial<FoggleConfig>> = [
      {},
      { rollout: { enabled: true, holdout: 1 } },
      { guards: { aboveFoldMaxBytes: 15_000 } },
      { guards: { maxConcurrentRemotes: 0 } },
    ]
    for (const patch of cases) {
      const { cfg, profile } = resolve(patch, stats({ c: [100, 30] }))
      expect(assertProfile(cfg, profile)).toBe(true)
    }
  })
})

describe('rollout.enabled default', () => {
  const engaged = stats({ a: [100, 1], b: [100, 1], c: [100, 30] })

  function omittedRollout(patch: Partial<FoggleConfig> = {}): FoggleConfig {
    return {
      version: 1,
      widgets: patch.widgets ?? widgets(),
      ranking: { explorationRate: 0, minImpressions: 10, maxMovePerWeek: 10, ...patch.ranking },
      guards: { aboveFoldMaxBytes: 1_000_000, maxConcurrentRemotes: 10, ...patch.guards },
      ...patch,
    }
  }

  it('keeps the declared order when rollout is omitted, even with interactions', () => {
    const cfg = omittedRollout()
    const profile = resolveProfile(cfg, { userId: 'user-1', now: NOW, stats: engaged })
    expect(profile.bucket).toBe('holdout')
    expect(profile.order.home).toEqual(['a', 'b', 'c'])
    expect(profile.reasons.a).toBe('holdout')
    expect(profile.reasons.b).toBe('holdout')
    expect(profile.reasons.c).toBe('holdout')
    expect(assertProfile(cfg, profile)).toBe(true)
  })

  it('still applies load-mode guards when rollout is omitted', () => {
    const cfg = omittedRollout({ guards: { aboveFoldMaxBytes: 15_000, maxConcurrentRemotes: 10 } })
    const profile = resolveProfile(cfg, { userId: 'user-1', now: NOW, stats: engaged })
    expect(profile.bucket).toBe('holdout')
    expect(profile.order.home).toEqual(['a', 'b', 'c'])
    expect(profile.load.a).toBe('eager')
    expect(profile.load.b).toBe('visible')
    expect(profile.reasons.b).toBe('guard:byte-budget')
    expect(assertProfile(cfg, profile)).toBe(true)
  })

  it('reorders when rollout.enabled is true', () => {
    const cfg = omittedRollout({ rollout: { enabled: true, holdout: 0, seed: 'test' } })
    const profile = resolveProfile(cfg, { userId: 'user-1', now: NOW, stats: engaged })
    expect(profile.bucket).toBe('treatment')
    expect(profile.order.home[0]).toBe('c')
    expect(profile.reasons.c).toBe('ranked')
  })

  it('still buckets holdout users when rollout.enabled is true', () => {
    const cfg = omittedRollout({ rollout: { enabled: true, holdout: 1, seed: 'test' } })
    const profile = resolveProfile(cfg, { userId: 'user-1', now: NOW, stats: engaged })
    expect(profile.bucket).toBe('holdout')
    expect(profile.order.home).toEqual(['a', 'b', 'c'])
  })

  it('assigns some users to holdout and others to treatment', () => {
    const cfg = omittedRollout({ rollout: { enabled: true, holdout: 0.5, seed: 'test' } })
    const holdoutUser = Array.from({ length: 200 }, (_, index) => `user-${index}`).find(
      (userId) => hashUnit('bucket', userId, 'test') < 0.5,
    )
    const treatmentUser = Array.from({ length: 200 }, (_, index) => `user-${index}`).find(
      (userId) => hashUnit('bucket', userId, 'test') >= 0.5,
    )
    expect(holdoutUser).toBeDefined()
    expect(treatmentUser).toBeDefined()
    expect(isHoldout(cfg, holdoutUser!)).toBe(true)
    expect(isHoldout(cfg, treatmentUser!)).toBe(false)
    expect(resolveProfile(cfg, { userId: holdoutUser!, now: NOW, stats: engaged }).bucket).toBe(
      'holdout',
    )
    expect(resolveProfile(cfg, { userId: treatmentUser!, now: NOW, stats: engaged }).bucket).toBe(
      'treatment',
    )
  })
})

describe('assertProfile', () => {
  it('rejects a profile that moves a locked widget', () => {
    const w = widgets()
    w[1].neverPersonalize = true
    const cfg = config({ widgets: w })
    const { profile } = resolve({ widgets: w })
    const broken: Profile = { ...profile, order: { home: ['b', 'a', 'c'] } }
    expect(() => assertProfile(cfg, broken)).toThrow(/declared position/)
  })

  it('rejects a profile that exceeds the byte budget', () => {
    const cfg = config({ guards: { aboveFoldMaxBytes: 5_000 } })
    const profile = resolveProfile(cfg, { userId: 'u', now: NOW })
    const broken: Profile = { ...profile, load: { a: 'eager', b: 'eager', c: 'eager' } }
    expect(() => assertProfile(cfg, broken)).toThrow(/exceed budget/)
  })
})
