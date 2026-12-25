export type LoadMode = 'eager' | 'visible' | 'intent' | 'idle'

export interface RankBounds {
  min?: number
  max?: number
}

export interface WidgetConfig {
  id: string
  label?: string
  description?: string
  slot: string
  order: number
  remote?: string
  loadMode?: LoadMode
  bytes?: number
  criticality?: 'low' | 'medium' | 'high'
  rank?: RankBounds
  exposureFloor?: number
  alwaysShow?: boolean
  neverPersonalize?: boolean
  routes?: string[]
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
  mode?: CadenceMode
  cooldownMs?: number
  minAgeMs?: number
  minSignals?: number
  minImpressions?: number
  hysteresis?: number
  maxMove?: number
}

export interface RankingConfig {
  halfLifeDays?: number
  priorStrength?: number
  priorRate?: number
  explorationRate?: number
  minImpressions?: number
  maxMovePerWeek?: number
  signals?: SignalRule[]
  positionBias?: boolean
  cadence?: CadenceConfig
}

export interface GuardsConfig {
  aboveFoldMaxBytes?: number
  maxConcurrentRemotes?: number
}

export interface RolloutConfig {
  enabled?: boolean
  holdout?: number
  seed?: string
}

export interface PrivacyConfig {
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
  positions?: Record<number, { impressions: number; interactions: number }>
  lastSeenAt?: number
  lastInteractionAt?: number
  sessionsSinceShown?: number
  firstSeenAt?: number
  signals?: Record<string, SignalStats>
}

export type StatsMap = Record<string, WidgetStats>

export interface Profile {
  v: 1
  profileId: string
  bucket: 'treatment' | 'holdout'
  order: Record<string, string[]>
  load: Record<string, LoadMode>
  reasons: Record<string, string>
  createdAt: number
  expiresAt: number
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

export type VitalName = 'LCP' | 'INP' | 'CLS' | 'TTFB' | 'FCP' | 'TBT'
export type VitalRating = 'good' | 'needs-improvement' | 'poor'

export interface VitalSnapshot {
  name: VitalName
  value: number
  rating: VitalRating
  widget?: string
}

export interface FoggleStatsSync {
  loadStats(userId: string): Promise<StatsMap | undefined>
  saveStats(userId: string, stats: StatsMap): void | Promise<void>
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

export interface WebEventView {
  readonly id: string
  readonly ts: number
  readonly event: string
  readonly kind: FoggleEventKind | undefined
  readonly session?: string
  readonly anon?: string
  readonly user?: string
  readonly buildId?: string
  readonly sampleRate?: number
  readonly redacted?: readonly string[]
  readonly route?: string
  readonly widget?: string
  readonly slot?: string
  readonly position?: number
  readonly loadMode?: LoadMode
  readonly remote?: string
  readonly remoteStatus?: 'ok' | 'timeout' | 'error'
  readonly loadMs?: number
  readonly bytes?: number
  readonly renderMs?: number
  readonly dwellMs?: number
  readonly interacted?: boolean
  readonly interactionType?: string
  readonly metric?: string
  readonly value?: number
  readonly rating?: VitalRating
  readonly error?: string
  readonly profile?: string
  readonly bucket?: 'treatment' | 'holdout'
}
