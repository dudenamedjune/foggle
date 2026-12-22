import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { load as loadYaml } from 'js-yaml'
import { validateA2uiMessages } from '../src/security/validateMessage.js'
import { validateAgentToRenderer } from '../src/security/schema.js'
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
  findingsInput,
  goldenPathInput,
  membersInvite,
  membersRevoke,
  usageInput,
} from '../src/cards/fixtures.js'
import type { A2uiCard } from '../src/types.js'

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures')

function allCards(): readonly A2uiCard[] {
  return [
    buildConformanceCard(conformanceInput(SAMPLE_CONFORMANCE)),
    buildConformanceCard(conformanceInput(EMPTY_CONFORMANCE)),
    buildConformanceCard({ ok: false, tool: 'get_conformance', error: ERROR_NO_DATA }),
    buildConformanceCard({ ok: false, tool: 'get_conformance', error: ERROR_PRO_WINDOW }),
    buildFindingsCard(findingsInput(SAMPLE_FINDINGS_PRO, 'pro')),
    buildFindingsCard(findingsInput(SAMPLE_FINDINGS_FREE, 'free')),
    buildFindingsCard(findingsInput(SAMPLE_FINDINGS_QUOTA, 'pro')),
    buildFindingsCard(findingsInput(EMPTY_FINDINGS)),
    buildFindingsCard({ ok: false, tool: 'get_findings', error: ERROR_NO_DATA }),
    buildGoldenPathCard(goldenPathInput(SAMPLE_GOLDEN_PATH)),
    buildGoldenPathCard(goldenPathInput(EMPTY_GOLDEN_PATH)),
    buildGoldenPathCard({ ok: false, tool: 'get_golden_path', error: ERROR_NO_DATA }),
    buildUsageCard(usageInput(SAMPLE_USAGE_FREE)),
    buildUsageCard(usageInput(SAMPLE_USAGE_PRO)),
    buildUsageCard(usageInput(SAMPLE_USAGE_QUOTA)),
    buildUsageCard({ ok: false, tool: 'get_usage', error: ERROR_NO_DATA }),
    buildMembersCard(MEMBERS_LIST),
    buildMembersCard(membersInvite('invited')),
    buildMembersCard(membersInvite('already_active')),
    buildMembersCard(membersInvite('reinstated')),
    buildMembersCard(membersRevoke('revoked')),
    buildMembersCard(membersRevoke('already_revoked')),
    buildMembersCard({ ok: false, tool: 'foggle_members', error: ERROR_NO_DATA }),
  ]
}

describe('A2UI v1.0 schema and YAML conformance', () => {
  it('validates every generated card payload against the agent-to-renderer schema', () => {
    allCards().forEach((card) => {
      card.messages.forEach((message) => {
        expect(validateAgentToRenderer(message), JSON.stringify(message)).toEqual({ ok: true })
      })
      expect(validateA2uiMessages(card.messages).ok).toBe(true)
    })
  })

  it('validates YAML and JSON conformance fixtures', () => {
    readdirSync(fixtureDir)
      .filter((name) => name.endsWith('.yaml') || name.endsWith('.yml') || name.endsWith('.json'))
      .forEach((name) => {
        const raw = readFileSync(join(fixtureDir, name), 'utf8')
        const parsed = name.endsWith('.json') ? JSON.parse(raw) : loadYaml(raw)
        const messages = Array.isArray(parsed) ? parsed : [parsed]
        messages.forEach((message) => {
          expect(validateAgentToRenderer(message), name).toEqual({ ok: true })
        })
      })
  })
})
