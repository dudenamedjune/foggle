import type {
  A2uiCard,
  A2uiComponent,
  ConformanceData,
  ConnectorError,
  FindingsData,
  Finding,
  GoldenPathData,
  MembersCardInput,
  MembersData,
  ToolCardInput,
  UsageData,
} from '../types.js'
import {
  buttonComponent,
  errorComponents,
  finishCard,
  openUrlButton,
  percent,
  surfaceIdFor,
  textComponent,
  asOfLine,
} from './helpers.js'
import {
  conformanceFallback,
  errorCardFallback,
  findingsFallback,
  goldenPathFallback,
  membersFallback,
  usageFallback,
} from './fallbackText.js'
import { sanitizeHttpsUrl } from '../security/urls.js'

export function buildConformanceCard(input: ToolCardInput<ConformanceData>): A2uiCard {
  const surfaceId = surfaceIdFor('get_conformance', input.ok ? input.projectId : 'error')
  if (!input.ok) return errorCard(surfaceId, 'get_conformance', input.error)
  const cohortIds = input.data.cohorts.map((_, index) => `cohort_${index}`)
  const components: A2uiComponent[] = [
    { id: 'root', component: 'Card', child: 'layout' },
    {
      id: 'layout',
      component: 'Column',
      children: ['title', 'score', 'dead', 'broken', 'cohorts', 'asof'],
    },
    textComponent('title', 'Conformance'),
    textComponent('score', `Score ${percent(input.data.conformanceScore)}`),
    textComponent('dead', `Dead features ${percent(input.data.deadFeatureRatio)}`),
    textComponent(
      'broken',
      `${input.data.brokenNodeCount} broken features, ${input.data.brokenEdgeCount} broken paths, ${input.data.deadNodeCount} dead features`,
    ),
    { id: 'cohorts', component: 'List', children: cohortIds.length === 0 ? ['cohort_empty'] : cohortIds },
    ...(cohortIds.length === 0 ? [textComponent('cohort_empty', 'No cohorts yet.', 'caption')] : []),
    ...input.data.cohorts.map((cohort, index) =>
      textComponent(`cohort_${index}`, `${cohort.label}: ${percent(cohort.share)} share, ${percent(cohort.health)} health, ${cohort.featureCount} features`, 'caption'),
    ),
    textComponent('asof', asOfLine(input.window), 'caption'),
  ]
  return finishCard(surfaceId, components, conformanceFallback(input.data, input.window), { conformance: input.data })
}

export function buildFindingsCard(input: ToolCardInput<FindingsData>): A2uiCard {
  const surfaceId = surfaceIdFor('get_findings', input.ok ? input.projectId : 'error')
  if (!input.ok) return errorCard(surfaceId, 'get_findings', input.error)
  if (input.data.findings.length === 0) {
    return finishCard(
      surfaceId,
      [
        { id: 'root', component: 'Card', child: 'layout' },
        { id: 'layout', component: 'Column', children: ['title', 'empty', 'asof'] },
        textComponent('title', 'Findings'),
        textComponent('empty', 'No findings in this window.'),
        textComponent('asof', asOfLine(input.window), 'caption'),
      ],
      findingsFallback(input.data, input.window),
    )
  }
  const findingBlocks = input.data.findings.flatMap((finding, index) => findingComponents(finding, index))
  const findingIds = input.data.findings.map((_, index) => `finding_${index}`)
  const components: A2uiComponent[] = [
    { id: 'root', component: 'Card', child: 'layout' },
    { id: 'layout', component: 'Column', children: ['title', ...findingIds, 'asof'] },
    textComponent('title', 'Findings'),
    ...findingBlocks,
    textComponent('asof', asOfLine(input.window), 'caption'),
  ]
  return finishCard(surfaceId, components, findingsFallback(input.data, input.window), { findings: input.data.findings })
}

function findingComponents(finding: Finding, index: number): readonly A2uiComponent[] {
  const prefix = `finding_${index}`
  const fix = finding.actions[0]
  const paid = finding.actions[1]
  const paidButton = paidActionButton(prefix, paid)
  return [
    { id: prefix, component: 'Column', children: [`${prefix}_title`, `${prefix}_fix`, `${prefix}_paid`] },
    textComponent(`${prefix}_title`, `${finding.rank}. ${finding.title} (${finding.severity})`),
    ...buttonComponent(`${prefix}_fix`, `${prefix}_fix_label`, 'fix_in_harness', fix.label, { findingId: finding.id, prompt: fix.prompt }, 'primary'),
    ...paidButton,
  ]
}

function paidActionButton(prefix: string, action: Finding['actions'][1]): readonly A2uiComponent[] {
  switch (action.state) {
    case 'available':
      return buttonComponent(`${prefix}_paid`, `${prefix}_paid_label`, 'run_github_action_pr', action.label, {
        findingId: action.findingId,
        runsRemaining: action.runsRemaining,
      })
    case 'quota_exhausted':
      return buttonComponent(`${prefix}_paid`, `${prefix}_paid_label`, 'run_github_action_pr', `${action.label} (quota resets ${action.resetsAt})`, {
        findingId: action.findingId,
        resetsAt: action.resetsAt,
      })
    case 'upgrade_required':
      return openUrlButton(`${prefix}_paid`, `${prefix}_paid_label`, 'View plans on foggle.turinglamarr.xyz', safeCheckout(action.upgrade.checkoutUrl))
    default: {
      const exhaustive: never = action
      return exhaustive
    }
  }
}

export function buildGoldenPathCard(input: ToolCardInput<GoldenPathData>): A2uiCard {
  const surfaceId = surfaceIdFor('get_golden_path', input.ok ? input.projectId : 'error')
  if (!input.ok) return errorCard(surfaceId, 'get_golden_path', input.error)
  const nodeIds = input.data.nodes.map((_, index) => `node_${index}`)
  const components: A2uiComponent[] = [
    { id: 'root', component: 'Card', child: 'layout' },
    { id: 'layout', component: 'Column', children: ['title', 'meta', 'nodes', 'asof'] },
    textComponent('title', 'Golden path'),
    textComponent(
      'meta',
      `Serrano disparity, alpha ${input.data.serranoAlpha}. ${input.data.nodes.length} nodes, ${input.data.edges.length} edges.${input.data.truncated ? ' Truncated.' : ''}`,
    ),
    { id: 'nodes', component: 'List', children: nodeIds.length === 0 ? ['node_empty'] : nodeIds },
    ...(nodeIds.length === 0 ? [textComponent('node_empty', 'No path nodes in this window.', 'caption')] : []),
    ...input.data.nodes.map((node, index) => textComponent(`node_${index}`, `${node.label} (${node.state})`, 'caption')),
    textComponent('asof', asOfLine(input.window), 'caption'),
  ]
  return finishCard(surfaceId, components, goldenPathFallback(input.data, input.window), { goldenPath: input.data })
}

export function buildUsageCard(input: ToolCardInput<UsageData>): A2uiCard {
  const surfaceId = surfaceIdFor('get_usage', input.ok ? input.projectId : 'error')
  if (!input.ok) return errorCard(surfaceId, 'get_usage', input.error)
  const billingUrl = safeBillingUrl(input.data.billing.url)
  const billingLabel = input.data.billing.kind === 'checkout' ? 'View plans on foggle.turinglamarr.xyz' : 'Open billing portal'
  const runIds = input.data.recentRuns.map((_, index) => `run_${index}`)
  const components: A2uiComponent[] = [
    { id: 'root', component: 'Card', child: 'layout' },
    { id: 'layout', component: 'Column', children: ['title', 'plan', 'quota', 'runs', 'billing'] },
    textComponent('title', 'Usage'),
    textComponent('plan', `Plan ${input.data.plan} · ${input.data.month}`),
    textComponent(
      'quota',
      `${input.data.runsUsedThisMonth} of ${input.data.monthlyRunQuota} runs used, ${input.data.runsRemaining} remaining. ${input.data.monthlyEventCount} events.`,
    ),
    { id: 'runs', component: 'List', children: runIds.length === 0 ? ['run_empty'] : runIds },
    ...(runIds.length === 0 ? [textComponent('run_empty', 'No recent Action runs.', 'caption')] : []),
    ...input.data.recentRuns.map((run, index) => textComponent(`run_${index}`, `${run.runId}: ${run.status}`, 'caption')),
    ...openUrlButton('billing', 'billing_label', billingLabel, billingUrl),
  ]
  return finishCard(surfaceId, components, usageFallback(input.data), { usage: input.data })
}

export function buildMembersCard(input: MembersCardInput): A2uiCard {
  const surfaceId = surfaceIdFor('foggle_members', input.ok ? input.projectId : 'error')
  if (!input.ok) return errorCard(surfaceId, 'foggle_members', input.error)
  return finishCard(surfaceId, membersComponents(input.data), membersFallback(input.data), { members: input.data })
}

function membersComponents(data: MembersData): readonly A2uiComponent[] {
  switch (data.action) {
    case 'list':
      return listComponents(data.members)
    case 'invite':
      return confirmationComponents(inviteTitle(data.outcome), inviteBody(data.member.email, data.outcome))
    case 'revoke':
      return confirmationComponents(revokeTitle(data.outcome), revokeBody(data.member.email, data.outcome))
    default: {
      const exhaustive: never = data
      return exhaustive
    }
  }
}

function listComponents(members: Extract<MembersData, { action: 'list' }>['members']): readonly A2uiComponent[] {
  const ids = members.map((_, index) => `member_${index}`)
  return [
    { id: 'root', component: 'Card', child: 'layout' },
    { id: 'layout', component: 'Column', children: ['title', 'members'] },
    textComponent('title', 'Project members'),
    { id: 'members', component: 'List', children: ids.length === 0 ? ['member_empty'] : ids },
    ...(ids.length === 0 ? [textComponent('member_empty', 'No members yet.', 'caption')] : []),
    ...members.map((member, index) =>
      textComponent(`member_${index}`, `${member.email} · ${member.role} · ${member.status}`, 'caption'),
    ),
  ]
}

function confirmationComponents(title: string, body: string): readonly A2uiComponent[] {
  return [
    { id: 'root', component: 'Card', child: 'layout' },
    { id: 'layout', component: 'Column', children: ['title', 'body'] },
    textComponent('title', title),
    textComponent('body', body),
  ]
}

function inviteTitle(outcome: 'invited' | 'already_active' | 'reinstated'): string {
  if (outcome === 'already_active') return 'Already a member'
  return 'Member invited'
}

function inviteBody(email: string, outcome: 'invited' | 'already_active' | 'reinstated'): string {
  if (outcome === 'already_active') return `${email} already has access to this project.`
  return `${email} can now read this project's Foggle data. They add the Foggle Connector in their agent and sign in with Google or an email code. No key is sent.`
}

function revokeTitle(outcome: 'revoked' | 'already_revoked'): string {
  if (outcome === 'already_revoked') return 'Already removed'
  return 'Member removed'
}

function revokeBody(email: string, outcome: 'revoked' | 'already_revoked'): string {
  if (outcome === 'already_revoked') return `${email} has no access to this project.`
  return `${email} can no longer read this project's Foggle data.`
}

function errorCard(surfaceId: string, tool: string, error: ConnectorError): A2uiCard {
  return finishCard(surfaceId, errorComponents(error), errorCardFallback(tool, error), { error })
}

function safeCheckout(url: string): string {
  const safe = sanitizeHttpsUrl(url)
  if (safe.ok) return safe.href
  return 'https://foggle.turinglamarr.xyz/pricing'
}

function safeBillingUrl(url: string): string {
  const safe = sanitizeHttpsUrl(url)
  if (safe.ok) return safe.href
  return 'https://foggle.turinglamarr.xyz/pricing'
}
