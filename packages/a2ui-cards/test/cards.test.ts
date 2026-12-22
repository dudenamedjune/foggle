import { describe, expect, it } from 'vitest'
import {
  buildConformanceCard,
  buildFindingsCard,
  buildGoldenPathCard,
  buildMembersCard,
  buildUsageCard,
} from '../src/cards/builders.js'
import {
  EMPTY_CONFORMANCE,
  EMPTY_FINDINGS,
  EMPTY_GOLDEN_PATH,
  ERROR_NO_DATA,
  ERROR_PRO_WINDOW,
  MEMBERS_LIST,
  SAMPLE_CONFORMANCE,
  SAMPLE_FINDINGS_FREE,
  SAMPLE_FINDINGS_PRO,
  SAMPLE_FINDINGS_QUOTA,
  SAMPLE_GOLDEN_PATH,
  SAMPLE_USAGE_FREE,
  SAMPLE_USAGE_PRO,
  SAMPLE_USAGE_QUOTA,
  conformanceInput,
  errorInput,
  findingsInput,
  goldenPathInput,
  membersInvite,
  membersRevoke,
  usageInput,
} from '../src/cards/fixtures.js'

describe('analytics card payloads', () => {
  it('builds populated, empty, and error conformance cards', () => {
    expect(buildConformanceCard(conformanceInput(SAMPLE_CONFORMANCE)).fallbackText).toContain('Conformance')
    expect(buildConformanceCard(conformanceInput(EMPTY_CONFORMANCE)).fallbackText).toContain('No cohorts')
    expect(buildConformanceCard(errorInput('get_conformance', ERROR_NO_DATA)).fallbackText).toContain('no_data')
    expect(buildConformanceCard({ ok: false, tool: 'get_conformance', error: ERROR_PRO_WINDOW }).fallbackText).toContain(
      'window_requires_pro',
    )
  })

  it('builds findings cards for free, Pro, quota exhausted, empty, and error', () => {
    expect(buildFindingsCard(findingsInput(SAMPLE_FINDINGS_PRO, 'pro')).fallbackText).toContain('Checkout button errors')
    expect(buildFindingsCard(findingsInput(SAMPLE_FINDINGS_FREE, 'free')).messages[0]).toMatchObject({
      createSurface: expect.anything(),
    })
    expect(JSON.stringify(buildFindingsCard(findingsInput(SAMPLE_FINDINGS_FREE, 'free')))).toContain('View plans on foggle.turinglamarr.xyz')
    expect(JSON.stringify(buildFindingsCard(findingsInput(SAMPLE_FINDINGS_QUOTA, 'pro')))).toContain('quota resets')
    expect(buildFindingsCard(findingsInput(EMPTY_FINDINGS)).fallbackText).toContain('No findings')
    expect(buildFindingsCard({ ok: false, tool: 'get_findings', error: ERROR_NO_DATA }).fallbackText).toContain('no_data')
  })

  it('builds golden path and usage cards for empty, free, Pro, and quota states', () => {
    expect(buildGoldenPathCard(goldenPathInput(SAMPLE_GOLDEN_PATH)).fallbackText).toContain('Golden path')
    expect(buildGoldenPathCard(goldenPathInput(EMPTY_GOLDEN_PATH)).fallbackText).toContain('0 nodes')
    expect(buildUsageCard(usageInput(SAMPLE_USAGE_FREE)).fallbackText).toContain('Plan free')
    expect(buildUsageCard(usageInput(SAMPLE_USAGE_PRO)).fallbackText).toContain('Plan pro')
    expect(buildUsageCard(usageInput(SAMPLE_USAGE_QUOTA)).fallbackText).toContain('0 remaining')
    expect(buildUsageCard({ ok: false, tool: 'get_usage', error: ERROR_NO_DATA }).fallbackText).toContain('no_data')
  })

  it('builds every foggle_members confirmation outcome', () => {
    expect(buildMembersCard(MEMBERS_LIST).fallbackText).toContain('june@example.com')
    expect(buildMembersCard(membersInvite('invited')).fallbackText).toContain('Member invited')
    expect(buildMembersCard(membersInvite('already_active')).fallbackText).toContain('Already a member')
    expect(buildMembersCard(membersInvite('reinstated')).fallbackText).toContain('Member invited')
    expect(buildMembersCard(membersRevoke('revoked')).fallbackText).toContain('Member removed')
    expect(buildMembersCard(membersRevoke('already_revoked')).fallbackText).toContain('Already removed')
    expect(buildMembersCard({ ok: false, tool: 'foggle_members', error: ERROR_NO_DATA }).fallbackText).toContain('no_data')
  })

  it('snapshots the populated conformance card', () => {
    expect(buildConformanceCard(conformanceInput(SAMPLE_CONFORMANCE))).toMatchSnapshot()
  })
})
