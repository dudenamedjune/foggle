import type {
  ConformanceData,
  ConnectorError,
  FindingsData,
  GoldenPathData,
  MemberSummary,
  MembersData,
  UsageData,
  WindowMeta,
} from '../types.js'
import { asOfLine, errorFallback, percent } from './helpers.js'

export function conformanceFallback(data: ConformanceData, window: WindowMeta): string {
  const cohorts = data.cohorts.map((cohort) => `${cohort.label} ${percent(cohort.health)} health`).join('; ')
  return [
    `Conformance ${percent(data.conformanceScore)}.`,
    `Dead features ${percent(data.deadFeatureRatio)}.`,
    `${data.brokenNodeCount} broken features, ${data.brokenEdgeCount} broken paths, ${data.deadNodeCount} dead features.`,
    cohorts === '' ? 'No cohorts.' : `Cohorts: ${cohorts}.`,
    asOfLine(window),
  ].join(' ')
}

export function findingsFallback(data: FindingsData, window: WindowMeta): string {
  if (data.findings.length === 0) return `No findings. ${asOfLine(window)}`
  const lines = data.findings.map((finding) => `${finding.rank}. ${finding.title} (${finding.severity})`)
  return [`${data.totalFindings} findings.`, ...lines, asOfLine(window)].join(' ')
}

export function goldenPathFallback(data: GoldenPathData, window: WindowMeta): string {
  const truncated = data.truncated ? ' Node list truncated.' : ''
  return [
    `Golden path via Serrano disparity.`,
    `Conformance ${percent(data.conformanceScore)}.`,
    `${data.nodes.length} nodes, ${data.edges.length} edges.`,
    `${data.anomalies.brokenNodeIds.length} broken nodes.`,
    truncated,
    asOfLine(window),
  ].join(' ')
}

export function usageFallback(data: UsageData): string {
  return [
    `Plan ${data.plan} for ${data.month}.`,
    `${data.monthlyEventCount} events.`,
    `${data.runsUsedThisMonth} of ${data.monthlyRunQuota} Action runs used, ${data.runsRemaining} remaining.`,
    data.billing.kind === 'checkout' ? 'View plans on foggle.turinglamarr.xyz.' : 'Manage billing in the customer portal.',
  ].join(' ')
}

export function membersFallback(data: MembersData): string {
  switch (data.action) {
    case 'list':
      return listFallback(data.members)
    case 'invite':
      return inviteFallback(data.member.email, data.outcome)
    case 'revoke':
      return revokeFallback(data.member.email, data.outcome)
    default: {
      const exhaustive: never = data
      return exhaustive
    }
  }
}

function listFallback(members: readonly MemberSummary[]): string {
  if (members.length === 0) return 'Project members: none.'
  return `Project members: ${members.map((member) => `${member.email} (${member.role}, ${member.status})`).join('; ')}.`
}

function inviteFallback(email: string, outcome: 'invited' | 'already_active' | 'reinstated'): string {
  switch (outcome) {
    case 'invited':
    case 'reinstated':
      return `Member invited. ${email} can now read this project's Foggle data. They add the Foggle Connector in their agent and sign in with Google or an email code. No key is sent.`
    case 'already_active':
      return `Already a member. ${email} already has access to this project.`
    default: {
      const exhaustive: never = outcome
      return exhaustive
    }
  }
}

function revokeFallback(email: string, outcome: 'revoked' | 'already_revoked'): string {
  switch (outcome) {
    case 'revoked':
      return `Member removed. ${email} can no longer read this project's Foggle data.`
    case 'already_revoked':
      return `Already removed. ${email} has no access to this project.`
    default: {
      const exhaustive: never = outcome
      return exhaustive
    }
  }
}

export function errorCardFallback(tool: string, error: ConnectorError): string {
  return errorFallback(tool, error)
}
