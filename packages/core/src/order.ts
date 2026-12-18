import { hashUnit, shortId } from './hash.js'
import { RANKING_DEFAULTS, scoreWidget } from './ranking.js'
import type {
  FoggleConfig,
  GuardsConfig,
  LoadMode,
  Profile,
  RankingConfig,
  StatsMap,
  WidgetConfig,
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

export function resolveRanking(config: FoggleConfig): Required<RankingConfig> {
  return { ...RANKING_DEFAULTS, ...config.ranking }
}

export interface ResolveInput {
  /** Stable pseudonymous user key. */
  userId: string
  now?: number
  stats?: StatsMap
  /** Last resolved order, used to bound how far a widget may move. */
  previousOrder?: Record<string, string[]>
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
  const guards = resolveGuards(config)
  const holdout = isHoldout(config, input.userId)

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
      : personalise(declared, input, now, week, ranking)
    const guarded = applyLoadGuards(declared, slotResult.ids, guards)
    order = { ...order, [slot]: slotResult.ids }
    load = { ...load, ...guarded.load }
    reasons = { ...reasons, ...slotResult.reasons, ...guarded.reasons }
  }

  const profileId = shortId('profile', input.userId, week, JSON.stringify(order))

  return {
    v: 1,
    profileId,
    bucket: holdout ? 'holdout' : 'treatment',
    order,
    load,
    reasons,
    createdAt: now,
    expiresAt: (week + 1) * WEEK_MS,
  }
}

interface SlotResolution {
  readonly ids: string[]
  readonly reasons: Readonly<Record<string, string>>
}

function personalise(
  declared: readonly WidgetConfig[],
  input: ResolveInput,
  now: number,
  week: number,
  ranking: Required<RankingConfig>,
): SlotResolution {
  const n = declared.length
  if (n === 0) return { ids: [], reasons: {} }
  if (n === 1) {
    return { ids: [declared[0].id], reasons: { [declared[0].id]: 'single' } }
  }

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
  const scored = free
    .filter((w) => !placed.has(w.id))
    .map((w) => ({ w, score: scoreWidget(w, input.stats, now, ranking) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.w.order - b.w.order ||
        a.w.id.localeCompare(b.w.id),
    )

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
  const stabilised = enforceStability(declared, bounded.ids, input.previousOrder, ranking)
  const mergedReasons: Record<string, string> = {
    ...reasons,
    ...bounded.reasons,
    ...stabilised.reasons,
  }

  for (const w of free) {
    if (!mergedReasons[w.id]) {
      const interactions = input.stats?.[w.id]?.interactions ?? 0
      mergedReasons[w.id] = interactions > 0 ? 'ranked' : 'cold-start'
    }
  }

  return { ids: stabilised.ids, reasons: mergedReasons }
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
  ranking: Required<RankingConfig>,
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
