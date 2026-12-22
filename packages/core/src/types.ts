export type LoadMode = 'eager' | 'visible' | 'intent' | 'idle'

export interface RankBounds {
  min?: number
  max?: number
}

export interface WidgetConfig {
  /** Stable widget id, e.g. "promo.carousel". */
  id: string
  /** Human-readable name used in reports and clickstream metadata. Defaults to the id. */
  label?: string
  /** One-line description of what the widget does, carried in clickstream metadata. */
  description?: string
  /** Slot the widget renders into, e.g. "home.feed". */
  slot: string
  /** Declared order inside the slot (0 = first). The cold-start order. */
  order: number
  /** Module Federation remote name, when this widget is federated. */
  remote?: string
  /** When to fetch the remote. Defaults to "eager" for high criticality, else "visible". */
  loadMode?: LoadMode
  /** Transferred bytes for this widget, from the widget audit. */
  bytes?: number
  criticality?: 'low' | 'medium' | 'high'
  /** Bounds for personalisation. Positions are clamped into this range. */
  rank?: RankBounds
  /** Minimum share of sessions in which this widget must be shown (0..1). */
  exposureFloor?: number
  /** Always pinned to the front of its slot, never moved by the ranker. */
  alwaysShow?: boolean
  /** Keeps its declared position; other widgets move around it. */
  neverPersonalize?: boolean
  /** Route globs this widget is allowed on, e.g. ["/home/*"]. */
  routes?: string[]
  /** Per-widget ranking overrides. */
  ranking?: WidgetRankingConfig
}

export type BuiltinSignal = 'click' | 'enter' | 'dwell' | 'impression' | 'submit' | 'change'
export type SignalName = BuiltinSignal | (string & {})

export type SignalMeasure =
  | { kind: 'count' }
  | { kind: 'rate'; per: 'impression' }
  | { kind: 'value'; unit?: number }

export type Curve =
  | { kind: 'linear' }
  | { kind: 'log'; base?: number }
  | { kind: 'sqrt' }
  | { kind: 'cap'; max: number }

export interface SignalRule {
  signal: SignalName
  weight: number
  measure?: SignalMeasure
  curve?: Curve
  halfLifeDays?: number
}

export interface WidgetRankingConfig {
  weight?: number
  baseline?: number
  signals?: SignalRule[]
}

export type CadenceMode = 'live' | 'session' | 'interval'

export interface CadenceConfig {
  /** Default: 'session'. */
  mode?: CadenceMode
  /** Default: 0. */
  cooldownMs?: number
  /** Default: 0. */
  minAgeMs?: number
  /** Default: 1. */
  minSignals?: number
  /** Default: 0. */
  minImpressions?: number
  /** Min relative margin to displace an earlier widget. Default: 0. */
  hysteresis?: number
  /** Max positions moved per cadence window. Falls back to maxMovePerWeek. */
  maxMove?: number
}

export interface RankingConfig {
  /** Usage decay half-life. */
  halfLifeDays?: number
  /** Pseudo-count pulling rates toward the prior. */
  priorStrength?: number
  /** Prior interaction rate for cold widgets. */
  priorRate?: number
  /** Probability of one exploratory move per week (0..1). */
  explorationRate?: number
  /**
   * Deprecated for ranking and ignored by it: a widget ranks once it has one
   * click or Enter interaction, and view impressions never move rank.
   * The widget audit keeps its own minImpressions threshold.
   */
  minImpressions?: number
  /** Max positional change per widget per week. */
  maxMovePerWeek?: number
  /** Signal rules used to score widgets. Omitted rules use click and enter counts. */
  signals?: SignalRule[]
  /**
   * When true and a rule uses `{ kind: 'rate', per: 'impression' }`, apply
   * position-bias examination correction. Default: false.
   */
  positionBias?: boolean
  /** When and how far the resolved order may change. Default mode: 'session'. */
  cadence?: CadenceConfig
}

export interface GuardsConfig {
  /** Max eager bytes per slot before widgets are demoted to "visible". */
  aboveFoldMaxBytes?: number
  /** Max number of eager remotes per slot. */
  maxConcurrentRemotes?: number
}

export interface RolloutConfig {
  enabled?: boolean
  /** Share of users kept on the declared order (0..1). */
  holdout?: number
  seed?: string
}

export interface PrivacyConfig {
  /** Fields stripped before events leave the device. "url.query" strips route query strings. */
  redact?: string[]
}

export interface FoggleConfig {
  version: 1
  widgets: WidgetConfig[]
  ranking?: RankingConfig
  guards?: GuardsConfig
  rollout?: RolloutConfig
  privacy?: PrivacyConfig
}

export interface SignalStats {
  count: number
  value: number
  firstAt?: number
  lastAt?: number
}

export interface WidgetStats {
  impressions: number
  interactions: number
  dwellMs: number
  /** Impressions/interactions keyed by rendered position, for bias correction. */
  positions?: Record<number, { impressions: number; interactions: number }>
  lastSeenAt?: number
  /**
   * Time of the last ranking engagement (click or Enter); drives ranking
   * decay. Recorded engagements that do not rank (Space, submit, change,
   * dblclick) leave it unchanged.
   */
  lastInteractionAt?: number
  /** Sessions since this widget was last shown; drives exposureFloor. */
  sessionsSinceShown?: number
  /** Set on the first impression or interaction if unset. */
  firstSeenAt?: number
  /** Per-signal counts and values, keyed by signal name. */
  signals?: Record<string, SignalStats>
}

export type StatsMap = Record<string, WidgetStats>

export interface Profile {
  v: 1
  profileId: string
  bucket: 'treatment' | 'holdout'
  /** Slot -> ordered widget ids. */
  order: Record<string, string[]>
  /** Widget id -> load mode chosen by the guards. */
  load: Record<string, LoadMode>
  /** Widget id -> why it sits where it sits. */
  reasons: Record<string, string>
  createdAt: number
  expiresAt: number
  /** Timestamp of the last actual slot order change. */
  reorderedAt?: number
}

export interface ScoreContext {
  readonly widget: WidgetConfig
  readonly stats: WidgetStats | undefined
  readonly allStats: Readonly<StatsMap>
  readonly now: number
  readonly config: Readonly<FoggleConfig>
  readonly defaultScore: number
}

export type WidgetScorer = (ctx: ScoreContext) => number

export type FoggleEventKind =
  | 'impression'
  | 'interaction'
  | 'navigation'
  | 'load'
  | 'error'
  | 'vital'

export interface FoggleEvent {
  id: string
  ts: number
  v: 1
  kind: FoggleEventKind
  session?: string
  /** Consent-gated pseudonymous id persisted across sessions. Omitted without consent. */
  anon?: string
  user?: string
  bucket?: 'treatment' | 'holdout'
  profile?: string
  /** Build the event came from. Joins beacons to the widget audit. */
  buildId?: string
  /** 1 / probability the event was kept. Use to weight sampled events. */
  sampleRate?: number
  route?: string
  widget?: string
  slot?: string
  position?: number
  loadMode?: LoadMode
  remote?: string
  remoteStatus?: 'ok' | 'timeout' | 'error'
  /** Remote fetch time in ms. */
  loadMs?: number
  bytes?: number
  renderMs?: number
  dwellMs?: number
  interacted?: boolean
  interactionType?: string
  /** Vital name: LCP, INP, CLS, TTFB, FCP, TBT. */
  metric?: string
  value?: number
  rating?: VitalRating
  error?: string
  redacted?: string[]
  meta?: Record<string, unknown>
}

export type VitalName = 'LCP' | 'INP' | 'CLS' | 'TTFB' | 'FCP' | 'TBT'
export type VitalRating = 'good' | 'needs-improvement' | 'poor'

export interface VitalSnapshot {
  name: VitalName
  value: number
  rating: VitalRating
  /** Widget that owned the element that produced it, when one could be found. */
  widget?: string
}

export interface FoggleStatsSync {
  /** Authoritative merged stats for this user, from other devices. */
  loadStats(userId: string): Promise<StatsMap | undefined>
  /** Persist the current merged snapshot. */
  saveStats(userId: string, stats: StatsMap): void | Promise<void>
}

export interface FoggleSink {
  send(events: FoggleEvent[]): void | Promise<void>
  flush?(): Promise<void>
  enabled?(): boolean
  /**
   * Apply a consent transition immediately. `true` keeps queued events as-is,
   * `undefined` strips `anon`, and `false` drops the queued batch.
   */
  onConsentChange?(consent: boolean | undefined): void
  /**
   * Optional live consent reader. Sinks that queue events should consult this
   * before flush or unload so a consent function can flip between renders.
   */
  bindConsent?(readConsent: () => boolean | undefined): void
}

export interface FoggleStorage {
  get<T>(key: string): T | undefined
  set(key: string, value: unknown): void
  remove(key: string): void
}

export interface FoggleLocation {
  pathname: string
  search: string
  hash: string
  key?: string
}

export interface LocationSource {
  getLocation(): FoggleLocation
  subscribe(listener: () => void): () => void
}
