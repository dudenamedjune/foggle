import type {
  ConformanceData,
  ConnectorError,
  FindingsData,
  GoldenPathData,
  MembersCardInput,
  ToolCardInput,
  UsageData,
  WindowMeta,
} from '../types.js'

export const SAMPLE_WINDOW: WindowMeta = {
  requested: '7d',
  applied: '7d',
  fromDt: '2026-12-15',
  toDt: '2026-12-21',
  source: 'daily_rollups',
  generatedAt: '2026-12-22T12:00:00.000Z',
}

export const SAMPLE_CONFORMANCE: ConformanceData = {
  conformanceScore: 0.8751,
  deadFeatureRatio: 0.2,
  brokenNodeCount: 2,
  brokenEdgeCount: 1,
  deadNodeCount: 4,
  totalSessions: 120,
  totalEvents: 2400,
  totalTransitions: 1800,
  cohorts: [
    { id: 'cohort_1', label: 'Checkout', share: 0.6, health: 0.9, featureCount: 8 },
    { id: 'cohort_peripheral', label: 'Peripheral / Dead', share: 0.2, health: 0.1, featureCount: 4 },
  ],
}

export const EMPTY_CONFORMANCE: ConformanceData = {
  ...SAMPLE_CONFORMANCE,
  conformanceScore: 0,
  deadFeatureRatio: 0,
  brokenNodeCount: 0,
  brokenEdgeCount: 0,
  deadNodeCount: 0,
  totalSessions: 0,
  totalEvents: 0,
  totalTransitions: 0,
  cohorts: [],
}

const checkout = { priceUsdPerMonth: 10 as const, checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_foggle' }

export const SAMPLE_FINDINGS_PRO: FindingsData = {
  findings: [
    {
      id: 'finding_checkout',
      rank: 1,
      severity: 'high',
      title: 'Checkout button errors',
      kind: 'broken_node',
      nodeId: 'checkout.pay',
      label: 'Pay',
      cohortId: 'cohort_1',
      errors: 12,
      interactions: 40,
      selfLoops: 3,
      actions: [
        {
          kind: 'fix_in_harness',
          tier: 'free',
          label: 'Fix in this harness',
          prompt: 'Fix checkout.pay errors',
          findingId: 'finding_checkout',
        },
        {
          kind: 'run_github_action_pr',
          tier: 'pro',
          state: 'available',
          label: 'Run GitHub Action PR',
          findingId: 'finding_checkout',
          runsRemaining: 8,
        },
      ],
    },
  ],
  totalFindings: 1,
  auditAvailable: true,
  aiPromptPayload: 'Broken nodes: checkout.pay',
}

export const SAMPLE_FINDINGS_FREE: FindingsData = {
  ...SAMPLE_FINDINGS_PRO,
  findings: [
    {
      ...SAMPLE_FINDINGS_PRO.findings[0]!,
      actions: [
        SAMPLE_FINDINGS_PRO.findings[0]!.actions[0],
        {
          kind: 'run_github_action_pr',
          tier: 'pro',
          state: 'upgrade_required',
          label: 'Upgrade to Pro, $10/month',
          findingId: 'finding_checkout',
          upgrade: checkout,
        },
      ],
    },
  ],
}

export const SAMPLE_FINDINGS_QUOTA: FindingsData = {
  ...SAMPLE_FINDINGS_PRO,
  findings: [
    {
      ...SAMPLE_FINDINGS_PRO.findings[0]!,
      actions: [
        SAMPLE_FINDINGS_PRO.findings[0]!.actions[0],
        {
          kind: 'run_github_action_pr',
          tier: 'pro',
          state: 'quota_exhausted',
          label: 'Run GitHub Action PR',
          findingId: 'finding_checkout',
          resetsAt: '2027-01-01T00:00:00.000Z',
        },
      ],
    },
  ],
}

export const EMPTY_FINDINGS: FindingsData = {
  findings: [],
  totalFindings: 0,
  auditAvailable: false,
  aiPromptPayload: '',
}

export const SAMPLE_GOLDEN_PATH: GoldenPathData = {
  method: 'serrano-disparity',
  serranoAlpha: 0.25,
  conformanceScore: 0.8751,
  deadFeatureRatio: 0.2,
  cohorts: [{ id: 'cohort_1', label: 'Checkout', share: 0.6, health: 0.9, nodeIds: ['home', 'checkout.pay'] }],
  nodes: [
    { id: 'home', label: 'Home', cohortId: 'cohort_1', weight: 10, state: 'healthy', x: 0, y: 0, z: 0 },
    { id: 'checkout.pay', label: 'Pay', cohortId: 'cohort_1', weight: 8, state: 'broken', x: 1, y: 0, z: 0 },
  ],
  edges: [{ from: 'home', to: 'checkout.pay', weight: 8, aboveThreshold: true, state: 'broken' }],
  anomalies: { brokenNodeIds: ['checkout.pay'], brokenEdges: [{ from: 'home', to: 'checkout.pay', weight: 8 }] },
  truncated: false,
  diagnostics: {
    method: 'serrano-disparity',
    totalSessions: 120,
    totalEvents: 2400,
    totalTransitions: 1800,
    unprunedEdgeCount: 10,
    backboneEdgeCount: 6,
    runtimeMs: 12,
  },
}

export const EMPTY_GOLDEN_PATH: GoldenPathData = {
  ...SAMPLE_GOLDEN_PATH,
  nodes: [],
  edges: [],
  cohorts: [],
  anomalies: { brokenNodeIds: [], brokenEdges: [] },
}

export const SAMPLE_USAGE_FREE: UsageData = {
  plan: 'free',
  month: '2026-12',
  monthlyEventCount: 1200,
  monthlyRunQuota: 0,
  runsUsedThisMonth: 0,
  runsRemaining: 0,
  recentRuns: [],
  billing: { kind: 'checkout', priceUsdPerMonth: 10, url: checkout.checkoutUrl },
}

export const SAMPLE_USAGE_PRO: UsageData = {
  plan: 'pro',
  month: '2026-12',
  monthlyEventCount: 8800,
  monthlyRunQuota: 20,
  runsUsedThisMonth: 4,
  runsRemaining: 16,
  recentRuns: [{ runId: 'run_1', startedAt: '2026-12-20T00:00:00.000Z', status: 'pr_opened', prUrl: 'https://github.com/turinglamarr/foggle/pull/1' }],
  billing: { kind: 'customer_portal', url: 'https://billing.stripe.com/p/session/test_foggle' },
}

export const SAMPLE_USAGE_QUOTA: UsageData = {
  ...SAMPLE_USAGE_PRO,
  runsUsedThisMonth: 20,
  runsRemaining: 0,
}

export const ERROR_NO_DATA: ConnectorError = { code: 'no_data', message: 'No Hive data for this window.' }
export const ERROR_PRO_WINDOW: ConnectorError = {
  code: 'window_requires_pro',
  message: '30d and 90d windows require Pro.',
  upgrade: checkout,
}

export function conformanceInput(data: ConformanceData, plan: 'free' | 'pro' = 'pro'): ToolCardInput<ConformanceData> {
  return { ok: true, tool: 'get_conformance', projectId: 'demo_project', plan, window: SAMPLE_WINDOW, data }
}

export function findingsInput(data: FindingsData, plan: 'free' | 'pro' = 'pro'): ToolCardInput<FindingsData> {
  return { ok: true, tool: 'get_findings', projectId: 'demo_project', plan, window: SAMPLE_WINDOW, data }
}

export function goldenPathInput(data: GoldenPathData): ToolCardInput<GoldenPathData> {
  return { ok: true, tool: 'get_golden_path', projectId: 'demo_project', plan: 'pro', window: SAMPLE_WINDOW, data }
}

export function usageInput(data: UsageData): ToolCardInput<UsageData> {
  return { ok: true, tool: 'get_usage', projectId: 'demo_project', plan: data.plan, window: SAMPLE_WINDOW, data }
}

export function errorInput(tool: ToolCardInput<ConformanceData>['tool'], error: ConnectorError): ToolCardInput<ConformanceData> {
  return { ok: false, tool, error }
}

export const MEMBERS_LIST: MembersCardInput = {
  ok: true,
  tool: 'foggle_members',
  projectId: 'demo_project',
  data: {
    action: 'list',
    members: [
      {
        email: 'june@example.com',
        role: 'owner',
        invitedBy: 'june@example.com',
        createdAt: '2026-12-01T00:00:00.000Z',
        status: 'active',
      },
    ],
  },
}

export function membersInvite(outcome: 'invited' | 'already_active' | 'reinstated'): MembersCardInput {
  return {
    ok: true,
    tool: 'foggle_members',
    projectId: 'demo_project',
    data: {
      action: 'invite',
      outcome,
      member: {
        email: 'teammate@example.com',
        role: 'member',
        invitedBy: 'june@example.com',
        createdAt: '2026-12-22T00:00:00.000Z',
        status: 'active',
      },
    },
  }
}

export function membersRevoke(outcome: 'revoked' | 'already_revoked'): MembersCardInput {
  return {
    ok: true,
    tool: 'foggle_members',
    projectId: 'demo_project',
    data: {
      action: 'revoke',
      outcome,
      member: {
        email: 'teammate@example.com',
        role: 'member',
        invitedBy: 'june@example.com',
        createdAt: '2026-12-22T00:00:00.000Z',
        status: outcome === 'revoked' ? 'revoked' : 'revoked',
        revokedAt: '2026-12-22T01:00:00.000Z',
      },
    },
  }
}
