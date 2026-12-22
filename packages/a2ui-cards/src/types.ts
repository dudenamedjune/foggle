import type { LoadMode } from '@foggle/core'

export type { LoadMode }

export type Plan = 'free' | 'pro'
export type TimeWindow = '7d' | '30d' | '90d'
export type DataSource = 'daily_rollups' | 'duckdb_parquet'
export type ConnectorToolName = 'get_conformance' | 'get_findings' | 'get_golden_path' | 'get_usage'
export type MembersToolName = 'foggle_members'
export type MemberRole = 'owner' | 'member'
export type MemberStatus = 'active' | 'revoked'
export type FindingKind = 'broken_node' | 'broken_edge' | 'dead_feature' | 'load_mode'
export type FindingSeverity = 'high' | 'medium' | 'low'
export type SuggestionKind = 'split' | 'defer' | 'lazy-load' | 'collect-data' | 'keep'
export type SuggestionPriority = 'high' | 'medium' | 'low'
export type Verdict = 'defer' | 'split' | 'keep' | 'insufficient-data'
export type ActionRunStatus = 'started' | 'pr_opened' | 'no_change' | 'failed'
export type ConnectorErrorCode =
  | 'unauthorized'
  | 'wrong_scope'
  | 'invalid_input'
  | 'window_requires_pro'
  | 'no_data'
  | 'rate_limited'
  | 'not_a_member'
  | 'owner_required'
  | 'project_required'
  | 'internal'

export interface WindowMeta {
  readonly requested: TimeWindow
  readonly applied: TimeWindow
  readonly fromDt: string
  readonly toDt: string
  readonly source: DataSource
  readonly generatedAt: string
}

export interface UpgradeLink {
  readonly priceUsdPerMonth: 10
  readonly checkoutUrl: string
}

export interface ConnectorError {
  readonly code: ConnectorErrorCode
  readonly message: string
  readonly upgrade?: UpgradeLink
}

export interface A2uiComponent {
  readonly id: string
  readonly component: string
  readonly [property: string]: unknown
}

export interface A2uiCreateSurface {
  readonly surfaceId: string
  readonly catalogId?: string
  readonly components?: readonly A2uiComponent[]
  readonly dataModel?: Readonly<Record<string, unknown>>
}

export interface A2uiUpdateComponents {
  readonly surfaceId: string
  readonly components: readonly A2uiComponent[]
}

export interface A2uiUpdateDataModel {
  readonly surfaceId: string
  readonly path?: string
  readonly value: unknown
}

export type A2uiAgentMessage =
  | { readonly version: '1.0'; readonly createSurface: A2uiCreateSurface }
  | { readonly version: '1.0'; readonly updateComponents: A2uiUpdateComponents }
  | { readonly version: '1.0'; readonly updateDataModel: A2uiUpdateDataModel }
  | { readonly version: '1.0'; readonly deleteSurface: { readonly surfaceId: string } }

export interface A2uiCard {
  readonly surfaceId: string
  readonly messages: readonly A2uiAgentMessage[]
  readonly fallbackText: string
}

export interface CohortSummary {
  readonly id: string
  readonly label: string
  readonly share: number
  readonly health: number
  readonly featureCount: number
}

export interface ConformanceData {
  readonly conformanceScore: number
  readonly deadFeatureRatio: number
  readonly brokenNodeCount: number
  readonly brokenEdgeCount: number
  readonly deadNodeCount: number
  readonly totalSessions: number
  readonly totalEvents: number
  readonly totalTransitions: number
  readonly cohorts: readonly CohortSummary[]
}

export interface FixInHarnessAction {
  readonly kind: 'fix_in_harness'
  readonly tier: 'free'
  readonly label: 'Fix in this harness'
  readonly prompt: string
  readonly findingId: string
}

export type RunGithubActionPrAction =
  | {
      readonly kind: 'run_github_action_pr'
      readonly tier: 'pro'
      readonly state: 'available'
      readonly label: 'Run GitHub Action PR'
      readonly findingId: string
      readonly runsRemaining: number
    }
  | {
      readonly kind: 'run_github_action_pr'
      readonly tier: 'pro'
      readonly state: 'quota_exhausted'
      readonly label: 'Run GitHub Action PR'
      readonly findingId: string
      readonly resetsAt: string
    }
  | {
      readonly kind: 'run_github_action_pr'
      readonly tier: 'pro'
      readonly state: 'upgrade_required'
      readonly label: 'Upgrade to Pro, $10/month'
      readonly findingId: string
      readonly upgrade: UpgradeLink
    }

interface FindingBase {
  readonly id: string
  readonly rank: number
  readonly severity: FindingSeverity
  readonly title: string
  readonly actions: readonly [FixInHarnessAction, RunGithubActionPrAction]
}

export interface BrokenNodeFinding extends FindingBase {
  readonly kind: 'broken_node'
  readonly nodeId: string
  readonly label: string
  readonly cohortId: string
  readonly errors: number
  readonly interactions: number
  readonly selfLoops: number
}

export interface BrokenEdgeFinding extends FindingBase {
  readonly kind: 'broken_edge'
  readonly from: string
  readonly to: string
  readonly weight: number
  readonly aboveThreshold: boolean
}

export interface DeadFeatureFinding extends FindingBase {
  readonly kind: 'dead_feature'
  readonly nodeId: string
  readonly label: string
  readonly impressions: number
  readonly interactions: number
  readonly sessionsSeen: number
}

export interface LoadModeFinding extends FindingBase {
  readonly kind: 'load_mode'
  readonly widget: string
  readonly suggestionKind: SuggestionKind
  readonly priority: SuggestionPriority
  readonly detail: string
  readonly loadMode?: LoadMode
  readonly allocatedBytes: number
  readonly savingBytes?: number
  readonly verdict: Verdict
}

export type Finding = BrokenNodeFinding | BrokenEdgeFinding | DeadFeatureFinding | LoadModeFinding

export interface FindingsData {
  readonly findings: readonly Finding[]
  readonly totalFindings: number
  readonly auditAvailable: boolean
  readonly aiPromptPayload: string
}

export interface CohortOutput {
  readonly id: string
  readonly label: string
  readonly share: number
  readonly health: number
  readonly nodeIds: readonly string[]
}

export interface NodeOutput {
  readonly id: string
  readonly label: string
  readonly cohortId: string
  readonly weight: number
  readonly state: 'healthy' | 'dead' | 'broken'
  readonly x: number
  readonly y: number
  readonly z: number
}

export interface EdgeOutput {
  readonly from: string
  readonly to: string
  readonly weight: number
  readonly aboveThreshold: boolean
  readonly state: 'healthy' | 'dead' | 'broken'
}

export interface EngineDiagnostics {
  readonly method: 'support-threshold' | 'serrano-disparity'
  readonly totalSessions: number
  readonly totalEvents: number
  readonly totalTransitions: number
  readonly unprunedEdgeCount: number
  readonly backboneEdgeCount: number
  readonly runtimeMs: number
}

export interface GoldenPathData {
  readonly method: 'serrano-disparity'
  readonly serranoAlpha: 0.25
  readonly conformanceScore: number
  readonly deadFeatureRatio: number
  readonly cohorts: readonly CohortOutput[]
  readonly nodes: readonly NodeOutput[]
  readonly edges: readonly EdgeOutput[]
  readonly anomalies: {
    readonly brokenNodeIds: readonly string[]
    readonly brokenEdges: readonly { readonly from: string; readonly to: string; readonly weight: number }[]
  }
  readonly truncated: boolean
  readonly diagnostics: EngineDiagnostics
}

export interface RecentActionRun {
  readonly runId: string
  readonly startedAt: string
  readonly status: ActionRunStatus
  readonly prUrl?: string
}

export type BillingLink =
  | { readonly kind: 'checkout'; readonly priceUsdPerMonth: 10; readonly url: string }
  | { readonly kind: 'customer_portal'; readonly url: string }

export interface UsageData {
  readonly plan: Plan
  readonly month: string
  readonly monthlyEventCount: number
  readonly monthlyRunQuota: number
  readonly runsUsedThisMonth: number
  readonly runsRemaining: number
  readonly recentRuns: readonly RecentActionRun[]
  readonly billing: BillingLink
}

export interface MemberSummary {
  readonly email: string
  readonly role: MemberRole
  readonly invitedBy: string
  readonly createdAt: string
  readonly status: MemberStatus
  readonly revokedAt?: string
}

export type MembersData =
  | { readonly action: 'list'; readonly members: readonly MemberSummary[] }
  | {
      readonly action: 'invite'
      readonly member: MemberSummary
      readonly outcome: 'invited' | 'already_active' | 'reinstated'
    }
  | {
      readonly action: 'revoke'
      readonly member: MemberSummary
      readonly outcome: 'revoked' | 'already_revoked'
    }

export interface CardBuildContext {
  readonly projectId: string
  readonly plan: Plan
  readonly window: WindowMeta
}

export type ToolCardInput<TData> =
  | {
      readonly ok: true
      readonly tool: ConnectorToolName
      readonly projectId: string
      readonly plan: Plan
      readonly window: WindowMeta
      readonly data: TData
    }
  | {
      readonly ok: false
      readonly tool: ConnectorToolName
      readonly error: ConnectorError
    }

export type MembersCardInput =
  | {
      readonly ok: true
      readonly tool: MembersToolName
      readonly projectId: string
      readonly data: MembersData
    }
  | {
      readonly ok: false
      readonly tool: MembersToolName
      readonly error: ConnectorError
    }

export interface AccessibilityAttributes {
  readonly label?: string
  readonly description?: string
  readonly live?: 'off' | 'polite' | 'assertive'
  readonly hidden?: boolean
}

export interface RendererActionEvent {
  readonly version: '1.0'
  readonly action: {
    readonly name: string
    readonly userMessage?: string
    readonly surfaceId: string
    readonly sourceComponentId: string
    readonly timestamp: string
    readonly context: Readonly<Record<string, unknown>>
  }
}
