import { hashUnit, shortId } from '@foggle/core'
import {
  RANKING_DEFAULTS,
  priorScore,
  qualifyingSignalCount,
  scoreWidget as defaultScoreWidget,
  signalRulesFor,
} from './ranking.js'
import type {
  CadenceConfig,
  CadenceMode,
  FoggleConfig,
  GuardsConfig,
  LoadMode,
  Profile,
  RankingConfig,
  StatsMap,
  WidgetConfig,
  WidgetScorer,
} from './types.js'

export const GUARD_DEFAULTS = {
  aboveFoldMaxBytes: 120_000,
  maxConcurrentRemotes: 3,
} satisfies Required<GuardsConfig>

const WEEK_MS = 7 * 86_400_000

export function weekKey(now: number): number {
  return Math.floor(now / WEEK_MS)
}

export function resolveGuards(config: FoggleConfig): Required<GuardsConfig> {
  return { ...GUARD_DEFAULTS, ...config.guards }
}

export const CADENCE_DEFAULTS = {
  mode: 'session',
  cooldownMs: 0,
  minAgeMs: 0,
  minSignals: 1,
  minImpressions: 0,
  hysteresis: 0,
} satisfies Required<
  Pick<
    CadenceConfig,
    'mode' | 'cooldownMs' | 'minAgeMs' | 'minSignals' | 'minImpressions' | 'hysteresis'
  >
>

export interface ResolvedCadence {
  readonly mode: CadenceMode
  readonly cooldownMs: number
  readonly minAgeMs: number
  readonly minSignals: number
  readonly minImpressions: number
  readonly hysteresis: number
  readonly maxMove?: number
}

export function resolveCadence(config: FoggleConfig): ResolvedCadence {
  const cadence = config.ranking?.cadence ?? {}
  return {
    mode: cadence.mode ?? CADENCE_DEFAULTS.mode,
    cooldownMs: cadence.cooldownMs ?? CADENCE_DEFAULTS.cooldownMs,
    minAgeMs: cadence.minAgeMs ?? CADENCE_DEFAULTS.minAgeMs,
    minSignals: cadence.minSignals ?? CADENCE_DEFAULTS.minSignals,
    minImpressions: cadence.minImpressions ?? CADENCE_DEFAULTS.minImpressions,
    hysteresis: cadence.hysteresis ?? CADENCE_DEFAULTS.hysteresis,
    maxMove: cadence.maxMove,
  }
}

export function resolveRanking(config: FoggleConfig): RankingConfig & typeof RANKING_DEFAULTS {
  return { ...RANKING_DEFAULTS, ...config.ranking }
}

export interface ResolveInput {
  /** Stable pseudonymous user key. */
  userId: string
  now?: number
  stats?: StatsMap
  /** Last resolved order, used to bound how far a widget may move. */
  previousOrder?: Record<string, string[]>
  /** Last resolved profile. Preferred over previousOrder when both are set. */
  previousProfile?: Pick<Profile, 'order' | 'reorderedAt' | 'createdAt'>
  /** Runtime score override. Invariants still run after this returns. */
  scoreWidget?: WidgetScorer
}

export function isHoldout(config: FoggleConfig, userId: string): boolean {
  const rollout = { enabled: true, holdout: 0, seed: 'foggle', ...config.rollout }
  if (!rollout.enabled) return true
  return hashUnit('bucket', userId, rollout.seed) < rollout.holdout
}

export function groupBySlot(widgets: readonly WidgetConfig[]): Record<string, WidgetConfig[]> {
  const slots: Record<string, WidgetConfig[]> = {}
  for (const w of widgets) {
    ;(slots[w.slot] ??= []).push(w)
  }
  return slots
}

export function declaredOrder(widgets: readonly WidgetConfig[]): WidgetConfig[] {
  return [...widgets].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

function swapped<T>(list: readonly T[], a: number, b: number): T[] {
  if (a === b) return [...list]
  return list.map((item, idx) => {
    if (idx === a) return list[b]
    if (idx === b) return list[a]
    return item
  })
}

function defaultLoad(widget: WidgetConfig): LoadMode {
  return widget.loadMode ?? (widget.criticality === 'high' ? 'eager' : 'visible')
}

export function resolveProfile(config: FoggleConfig, input: ResolveInput): Profile {
  const now = input.now ?? Date.now()
  const week = weekKey(now)
  const ranking = resolveRanking(config)
  const cadence = resolveCadence(config)
  const guards = resolveGuards(config)
  const holdout = isHoldout(config, input.userId)
  const previousOrder = input.previousProfile?.order ?? input.previousOrder

  let order: Record<string, string[]> = {}
  let load: Record<string, LoadMode> = {}
  let reasons: Record<string, string> = {}

  for (const [slot, widgets] of Object.entries(groupBySlot(config.widgets))) {
    const declared = declaredOrder(widgets)
    const slotResult = holdout
      ? {
          ids: declared.map((w) => w.id),
          reasons: Object.fromEntries(declared.map((w) => [w.id, 'holdout'])),
        }
      : personalise(declared, input, now, week, ranking, cadence, previousOrder, config)
    const guarded = applyLoadGuards(declared, slotResult.ids, guards)
    order = { ...order, [slot]: slotResult.ids }
    load = { ...load, ...guarded.load }
    reasons = { ...reasons, ...slotResult.reasons, ...guarded.reasons }
  }

  const profileId = shortId('profile', input.userId, week, JSON.stringify(order))
  const previous = input.previousProfile
  const orderChanged = !previous || JSON.stringify(previous.order) !== JSON.stringify(order)
  const reorderedAt = orderChanged
    ? now
    : (previous.reorderedAt ?? previous.createdAt)

  return {
    v: 1,
    profileId,
    bucket: holdout ? 'holdout' : 'treatment',
    order,
    load,
    reasons,
    createdAt: now,
    expiresAt: (week + 1) * WEEK_MS,
    reorderedAt,
  }
}

interface SlotResolution {
  readonly ids: string[]
  readonly reasons: Readonly<Record<string, string>>
}

function previousStamp(
  previous: Pick<Profile, 'reorderedAt' | 'createdAt'> | undefined,
): number | undefined {
  if (!previous) return undefined
  return previous.reorderedAt ?? previous.createdAt
}

function isExactPermutation(
  previous: unknown,
  declared: readonly WidgetConfig[],
): previous is string[] {
  if (!Array.isArray(previous)) return false
  if (previous.length !== declared.length) return false
  if (!previous.every((id) => typeof id === 'string')) return false
  const expected = new Set(declared.map((widget) => widget.id))
  if (expected.size !== declared.length) return false
  const seen = new Set<string>()
  for (const id of previous) {
    if (!expected.has(id) || seen.has(id)) return false
    seen.add(id)
  }
  return seen.size === declared.length
}

function cooldownInvariantsHold(
  declared: readonly WidgetConfig[],
  previous: readonly string[],
): boolean {
  const pinned = declared.filter((widget) => widget.alwaysShow)
  for (let i = 0; i < pinned.length; i++) {
    if (previous[i] !== pinned[i].id) return false
  }
  for (let i = 0; i < declared.length; i++) {
    const widget = declared[i]
    if (widget.neverPersonalize && !widget.alwaysShow && previous.indexOf(widget.id) !== i) {
      return false
    }
  }
  const byId = new Map(declared.map((widget) => [widget.id, widget]))
  for (let i = 0; i < previous.length; i++) {
    const widget = byId.get(previous[i])
    if (!widget) return false
    if (widget.rank?.min !== undefined && i < widget.rank.min) return false
    if (widget.rank?.max !== undefined && i > widget.rank.max) return false
  }
  return true
}

function cooldownOrder(
  declared: readonly WidgetConfig[],
  previousProfile: Pick<Profile, 'order' | 'reorderedAt' | 'createdAt'> | undefined,
  slot: string | undefined,
  now: number,
  cooldownMs: number,
): SlotResolution | undefined {
  if (!inCooldown(previousProfile, slot, now, cooldownMs)) return undefined
  const previous = slot ? previousProfile?.order[slot] : undefined
  if (!isExactPermutation(previous, declared)) return undefined
  if (!cooldownInvariantsHold(declared, previous)) return undefined
  return {
    ids: [...previous],
    reasons: Object.fromEntries(previous.map((id) => [id, 'guard:cooldown'])),
  }
}

function inCooldown(
  previous: Pick<Profile, 'order' | 'reorderedAt' | 'createdAt'> | undefined,
  slot: string | undefined,
  now: number,
  cooldownMs: number,
): boolean {
  if (!previous || !slot || cooldownMs <= 0) return false
  const stamp = previousStamp(previous)
  if (stamp === undefined) return false
  if (!previous.order[slot]) return false
  return now - stamp < cooldownMs
}

function isEligible(
  widget: WidgetConfig,
  stats: StatsMap | undefined,
  now: number,
  ranking: RankingConfig,
  cadence: ResolvedCadence,
): boolean {
  const current = stats?.[widget.id]
  if (!current) return false
  if (cadence.minImpressions > 0 && current.impressions < cadence.minImpressions) return false
  if (cadence.minAgeMs > 0 && current.firstSeenAt === undefined) return false
  if (cadence.minAgeMs > 0 && now - (current.firstSeenAt ?? now) < cadence.minAgeMs) return false
  const rules = signalRulesFor(widget, ranking)
  return qualifyingSignalCount(current, rules) >= cadence.minSignals
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  if (Object.isFrozen(value)) return value
  Object.values(value as object).forEach((child) => {
    deepFreeze(child)
  })
  return Object.freeze(value)
}

function snapshot<T>(value: T): T {
  return deepFreeze(structuredClone(value))
}

function customScore(
  scorer: NonNullable<ResolveInput['scoreWidget']>,
  widget: WidgetConfig,
  input: ResolveInput,
  now: number,
  config: FoggleConfig,
  fallback: number,
): number {
  try {
    const custom = scorer({
      widget: snapshot(widget),
      stats: input.stats?.[widget.id] === undefined ? undefined : snapshot(input.stats[widget.id]),
      allStats: snapshot(input.stats ?? {}),
      now,
      config: snapshot(config),
      defaultScore: fallback,
    })
    if (!Number.isFinite(custom)) return fallback
    return custom
  } catch {
    return fallback
  }
}

function scoreOne(
  widget: WidgetConfig,
  input: ResolveInput,
  now: number,
  ranking: RankingConfig,
  cadence: ResolvedCadence,
  config: FoggleConfig,
): { score: number; eligible: boolean } {
  const eligible = isEligible(widget, input.stats, now, ranking, cadence)
  if (!eligible) return { score: priorScore(widget), eligible: false }
  const fallback = defaultScoreWidget(widget, input.stats, now, ranking)
  if (!input.scoreWidget) return { score: fallback, eligible: true }
  return { score: customScore(input.scoreWidget, widget, input, now, config, fallback), eligible: true }
}

function hysteresisAllows(
  moverScore: number,
  incumbentScore: number,
  hysteresis: number,
): boolean {
  if (incumbentScore <= 0) return moverScore > incumbentScore
  return moverScore >= incumbentScore * (1 + hysteresis)
}

function applyHysteresis(
  scored: Array<{ w: WidgetConfig; score: number }>,
  previousIds: readonly string[] | undefined,
  hysteresis: number,
): Array<{ w: WidgetConfig; score: number }> {
  if (hysteresis <= 0 || !previousIds || previousIds.length === 0) return scored
  const previousIndex = new Map(previousIds.map((id, index) => [id, index]))
  const next = [...scored]
  for (let i = 0; i < next.length; i++) {
    for (let j = i + 1; j < next.length; j++) {
      const front = next[i]
      const back = next[j]
      const frontPrev = previousIndex.get(front.w.id)
      const backPrev = previousIndex.get(back.w.id)
      if (frontPrev === undefined || backPrev === undefined) continue
      if (backPrev >= frontPrev) continue
      if (hysteresisAllows(front.score, back.score, hysteresis)) continue
      next[i] = back
      next[j] = front
    }
  }
  return next
}

function personalise(
  declared: readonly WidgetConfig[],
  input: ResolveInput,
  now: number,
  week: number,
  ranking: RankingConfig & typeof RANKING_DEFAULTS,
  cadence: ResolvedCadence,
  previousOrder: Record<string, string[]> | undefined,
  config: FoggleConfig,
): SlotResolution {
  const n = declared.length
  if (n === 0) return { ids: [], reasons: {} }
  if (n === 1) {
    return { ids: [declared[0].id], reasons: { [declared[0].id]: 'single' } }
  }

  const slot = declared[0]?.slot
  const cooled = cooldownOrder(declared, input.previousProfile, slot, now, cadence.cooldownMs)
  if (cooled) return cooled

  const reasons: Record<string, string> = {}
  const pinned = declared.filter((w) => w.alwaysShow)
  const locked = declared.filter((w) => !w.alwaysShow && w.neverPersonalize)
  const free = declared.filter((w) => !w.alwaysShow && !w.neverPersonalize)
  const slots: Array<WidgetConfig | null> = new Array(n).fill(null)

  pinned.forEach((w, i) => {
    slots[i] = w
    reasons[w.id] = 'pinned'
  })

  for (const w of locked) {
    const start = Math.min(Math.max(declared.indexOf(w), pinned.length), n - 1)
    let idx = start
    while (idx < n && slots[idx]) idx++
    if (idx >= n) {
      idx = pinned.length
      while (idx < n && slots[idx]) idx++
    }
    if (idx < n) {
      slots[idx] = w
      reasons[w.id] = 'locked'
    }
  }

  const placed = new Set(slots.filter((w): w is WidgetConfig => w !== null).map((w) => w.id))
  const scoredRaw = free
    .filter((w) => !placed.has(w.id))
    .map((w) => {
      const ranked = scoreOne(w, input, now, ranking, cadence, config)
      if (!ranked.eligible) reasons[w.id] = 'cold-start'
      return { w, score: ranked.score }
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.w.order - b.w.order ||
        a.w.id.localeCompare(b.w.id),
    )
  const previousIds = slot && previousOrder ? previousOrder[slot] : undefined
  const scored = applyHysteresis(scoredRaw, previousIds, cadence.hysteresis)

  if (
    scored.length >= 2 &&
    hashUnit('explore', input.userId, week) < ranking.explorationRate
  ) {
    const pick = 1 + Math.floor(hashUnit('explore-pick', input.userId, week) * (scored.length - 1))
    const [moved] = scored.splice(pick, 1)
    scored.splice(pick - 1, 0, moved)
    reasons[moved.w.id] = 'explore'
  }

  const due = scored
    .filter(({ w }) => {
      if (!w.exposureFloor || w.exposureFloor <= 0) return false
      const needed = Math.ceil(1 / Math.min(Math.max(w.exposureFloor, 0.01), 1))
      return (input.stats?.[w.id]?.sessionsSinceShown ?? 0) >= needed
    })
    .sort(
      (a, b) =>
        (input.stats?.[b.w.id]?.sessionsSinceShown ?? 0) -
        (input.stats?.[a.w.id]?.sessionsSinceShown ?? 0),
    )
  for (const item of due) {
    const i = scored.indexOf(item)
    if (i > 0) {
      scored.splice(i, 1)
      scored.unshift(item)
      reasons[item.w.id] = 'guard:exposure'
    }
  }

  let k = 0
  for (let i = 0; i < n; i++) {
    if (!slots[i]) slots[i] = scored[k++].w
  }

  const initialIds = slots.map((w) => w!.id)
  const bounded = enforceBounds(declared, initialIds)
  const maxMove = cadence.maxMove ?? ranking.maxMovePerWeek
  const stabilised = enforceStability(declared, bounded.ids, previousOrder, {
    ...ranking,
    maxMovePerWeek: maxMove,
  })
  const rebound = enforceBounds(declared, stabilised.ids)
  const mergedReasons: Record<string, string> = {
    ...reasons,
    ...bounded.reasons,
    ...stabilised.reasons,
    ...rebound.reasons,
  }

  for (const w of free) {
    if (!mergedReasons[w.id]) {
      const eligible = isEligible(w, input.stats, now, ranking, cadence)
      mergedReasons[w.id] = eligible ? 'ranked' : 'cold-start'
    }
  }

  return { ids: rebound.ids, reasons: mergedReasons }
}

function enforceBounds(
  declared: readonly WidgetConfig[],
  ids: readonly string[],
): SlotResolution {
  const byId = new Map(declared.map((w) => [w.id, w]))
  const personalisable = new Set(
    declared.filter((w) => !w.alwaysShow && !w.neverPersonalize).map((w) => w.id),
  )
  let out = [...ids]
  const reasons: Record<string, string> = {}
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < out.length; i++) {
      const w = byId.get(out[i])!
      if (!personalisable.has(w.id)) continue
      const min = w.rank?.min ?? 0
      const max = w.rank?.max ?? out.length - 1
      const target = Math.min(Math.max(i, min), max)
      if (target !== i) {
        out = swapped(out, i, target)
        reasons[w.id] = 'guard:bounds'
      }
    }
  }
  return { ids: out, reasons }
}

function enforceStability(
  declared: readonly WidgetConfig[],
  ids: readonly string[],
  previousOrder: Readonly<Record<string, readonly string[]>> | undefined,
  ranking: { maxMovePerWeek: number },
): SlotResolution {
  if (!previousOrder || ranking.maxMovePerWeek < 0) return { ids: [...ids], reasons: {} }
  const slot = declared[0]?.slot
  const previous = slot ? previousOrder[slot] : undefined
  if (!previous || previous.length !== ids.length) return { ids: [...ids], reasons: {} }

  const personalisable = new Set(
    declared.filter((w) => !w.alwaysShow && !w.neverPersonalize).map((w) => w.id),
  )
  let out = [...ids]
  const reasons: Record<string, string> = {}
  for (let i = 0; i < out.length; i++) {
    const id = out[i]
    if (!personalisable.has(id)) continue
    const prevIdx = previous.indexOf(id)
    if (prevIdx < 0) continue
    const delta = i - prevIdx
    if (Math.abs(delta) > ranking.maxMovePerWeek) {
      const target = Math.min(
        Math.max(prevIdx + Math.sign(delta) * ranking.maxMovePerWeek, 0),
        out.length - 1,
      )
      out = swapped(out, i, target)
      reasons[id] = 'guard:stability'
    }
  }
  return { ids: out, reasons }
}

function resolveEagerLoad(
  widget: WidgetConfig,
  bytes: number,
  remotes: number,
  guards: Required<GuardsConfig>,
): { mode: LoadMode; bytes: number; remotes: number; reason?: string } {
  const nextBytes = bytes + (widget.bytes ?? 0)
  const nextRemotes = remotes + (widget.remote ? 1 : 0)
  if (widget.alwaysShow) {
    return { mode: 'eager', bytes: nextBytes, remotes: nextRemotes }
  }
  if (nextBytes > guards.aboveFoldMaxBytes) {
    return { mode: 'visible', bytes, remotes, reason: 'guard:byte-budget' }
  }
  if (nextRemotes > guards.maxConcurrentRemotes) {
    return { mode: 'visible', bytes, remotes, reason: 'guard:concurrency' }
  }
  return { mode: 'eager', bytes: nextBytes, remotes: nextRemotes }
}

interface LoadGuardResult {
  readonly load: Readonly<Record<string, LoadMode>>
  readonly reasons: Readonly<Record<string, string>>
}

function applyLoadGuards(
  declared: readonly WidgetConfig[],
  ids: readonly string[],
  guards: Required<GuardsConfig>,
): LoadGuardResult {
  const byId = new Map(declared.map((w) => [w.id, w]))
  const load: Record<string, LoadMode> = {}
  const reasons: Record<string, string> = {}
  let bytes = 0
  let remotes = 0
  for (const id of ids) {
    const w = byId.get(id)!
    const mode = defaultLoad(w)
    if (mode !== 'eager') {
      load[id] = mode
      continue
    }
    const next = resolveEagerLoad(w, bytes, remotes, guards)
    bytes = next.bytes
    remotes = next.remotes
    load[id] = next.mode
    if (next.reason) reasons[w.id] = next.reason
  }
  return { load, reasons }
}

/**
 * Asserts the invariants a resolved profile must hold. This is the guard test:
 * call it in CI and in tests whenever config or resolution changes.
 */
export function assertProfile(config: FoggleConfig, profile: Profile): true {
  const guards = resolveGuards(config)
  const widgets = new Map(config.widgets.map((w) => [w.id, w]))
  const seen = new Set<string>()

  for (const [slot, ids] of Object.entries(profile.order)) {
    const declared = declaredOrder(config.widgets.filter((w) => w.slot === slot))
    if (ids.length !== declared.length) {
      throw new Error(`foggle: slot "${slot}" has ${ids.length} widgets, expected ${declared.length}`)
    }
    for (const id of ids) {
      const widget = widgets.get(id)
      if (!widget) throw new Error(`foggle: unknown widget "${id}" in slot "${slot}"`)
      if (widget.slot !== slot) throw new Error(`foggle: widget "${id}" rendered in wrong slot "${slot}"`)
      if (seen.has(id)) throw new Error(`foggle: widget "${id}" appears twice`)
      seen.add(id)
    }
    const pinned = declared.filter((w) => w.alwaysShow).length
    for (let i = 0; i < pinned; i++) {
      if (!widgets.get(ids[i])!.alwaysShow) {
        throw new Error(`foggle: pinned widgets must occupy the front of slot "${slot}"`)
      }
    }
    declared.forEach((w, i) => {
      if (w.neverPersonalize && !w.alwaysShow && ids.indexOf(w.id) !== i) {
        throw new Error(`foggle: widget "${w.id}" must stay at declared position ${i}`)
      }
    })
    ids.forEach((id, i) => {
      const w = widgets.get(id)!
      if (w.rank?.min !== undefined && i < w.rank.min) {
        throw new Error(`foggle: widget "${id}" at ${i} violates rank.min ${w.rank.min}`)
      }
      if (w.rank?.max !== undefined && i > w.rank.max) {
        throw new Error(`foggle: widget "${id}" at ${i} violates rank.max ${w.rank.max}`)
      }
    })
  }

  let eagerBytes = 0
  let eagerRemotes = 0
  for (const ids of Object.values(profile.order)) {
    for (const id of ids) {
      if (profile.load[id] !== 'eager') continue
      const w = widgets.get(id)!
      eagerBytes += w.bytes ?? 0
      if (w.remote) eagerRemotes += 1
    }
  }
  if (eagerBytes > guards.aboveFoldMaxBytes) {
    throw new Error(`foggle: eager bytes ${eagerBytes} exceed budget ${guards.aboveFoldMaxBytes}`)
  }
  if (eagerRemotes > guards.maxConcurrentRemotes) {
    throw new Error(`foggle: ${eagerRemotes} eager remotes exceed cap ${guards.maxConcurrentRemotes}`)
  }
  return true
}
