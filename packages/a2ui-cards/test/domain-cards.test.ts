/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { registerFoggleA2uiElements } from '../src/elements/register.js'
import { normalizeHostCardAction } from '../src/elements/hostAction.js'
import { sanitizePrompt, quoteIdentifier } from '../src/security/promptGuard.js'
import { primitiveForQueryShape, surfaceIdForPrimitive } from '../src/cards/slotMapping.js'
import { suppressionNote } from '../src/elements/cardSlots.js'
import { validateA2uiMessages } from '../src/security/validateMessage.js'
import {
  AGRI_BREAKDOWN_MODEL,
  AGRI_FUNNEL_MODEL,
  AGRI_METRIC_MODEL,
  FACTORY_BREAKDOWN_MODEL,
  FACTORY_FUNNEL_MODEL,
  FACTORY_METRIC_MODEL,
  GOLF_BREAKDOWN_MODEL,
  GOLF_FUNNEL_MODEL,
  GOLF_METRIC_MODEL,
  WEB_COPY_MARKERS,
} from '../src/cards/domainModels.js'
import type { FoggleConformanceCard } from '../src/elements/conformanceCard.js'
import type { FoggleHighlightsCard } from '../src/elements/highlightsCard.js'
import type { FogglePathCard } from '../src/elements/pathCard.js'
import type { FoggleActionDetail } from '../src/elements/cardModel.js'

registerFoggleA2uiElements()

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures')

afterEach(() => {
  document.body.replaceChildren()
})

function readFixture(name: string): unknown {
  return JSON.parse(readFileSync(join(fixtureDir, name), 'utf8')) as unknown
}

async function mountCard<T extends HTMLElement>(
  tag: string,
  model: Readonly<Record<string, unknown>>,
): Promise<T> {
  const card = document.createElement(tag) as T & { dataModel: Readonly<Record<string, unknown>>; updateComplete: Promise<boolean> }
  card.dataModel = model
  document.body.append(card)
  await card.updateComplete
  return card
}

function webCopyHits(text: string): readonly string[] {
  return WEB_COPY_MARKERS.filter((marker) => text.includes(marker))
}

describe('A2UI v1.0 domain payloads', () => {
  it('accepts golf, factory, and agriculture prototype payloads', () => {
    expect(validateA2uiMessages(readFixture('golf-putting-greens.json')).ok).toBe(true)
    expect(validateA2uiMessages(readFixture('factory-shift2-stalls.json')).ok).toBe(true)
    expect(validateA2uiMessages(readFixture('agri-missed-irrigation.json')).ok).toBe(true)
  })

  it('renders golf putting-greens drop-off without Product Web copy', async () => {
    const metric = await mountCard<FoggleConformanceCard>('foggle-conformance-card', GOLF_METRIC_MODEL)
    const breakdown = await mountCard<FoggleHighlightsCard>('foggle-highlights-card', GOLF_BREAKDOWN_MODEL)
    const funnel = await mountCard<FogglePathCard>('foggle-path-card', GOLF_FUNNEL_MODEL)
    const text = `${metric.shadowRoot?.textContent ?? ''}${breakdown.shadowRoot?.textContent ?? ''}${funnel.shadowRoot?.textContent ?? ''}`
    expect(text).toContain('Putting greens drop-off')
    expect(text).toContain('Hole funnel, share of holes started')
    expect(text).toContain('Where do players skip reading the green?')
    expect(text).toContain('Groups under 5 excluded for privacy')
    expect(webCopyHits(text)).toEqual([])
    expect(metric.shadowRoot?.querySelectorAll('[style]').length).toBe(0)
    expect(funnel.shadowRoot?.querySelectorAll('[style]').length).toBe(0)
  })

  it('renders factory shift-2 stall breakdown without Product Web copy', async () => {
    const metric = await mountCard<FoggleConformanceCard>('foggle-conformance-card', FACTORY_METRIC_MODEL)
    const breakdown = await mountCard<FoggleHighlightsCard>('foggle-highlights-card', FACTORY_BREAKDOWN_MODEL)
    const funnel = await mountCard<FogglePathCard>('foggle-path-card', FACTORY_FUNNEL_MODEL)
    const text = `${metric.shadowRoot?.textContent ?? ''}${breakdown.shadowRoot?.textContent ?? ''}${funnel.shadowRoot?.textContent ?? ''}`
    expect(text).toContain('Shift 2 stall breakdown')
    expect(text).toContain('Station 3 weld')
    expect(text).not.toContain('Groups under 5 excluded for privacy')
    expect(webCopyHits(text)).toEqual([])
  })

  it('renders agriculture missed-irrigation summary without Product Web copy', async () => {
    const metric = await mountCard<FoggleConformanceCard>('foggle-conformance-card', AGRI_METRIC_MODEL)
    const breakdown = await mountCard<FoggleHighlightsCard>('foggle-highlights-card', AGRI_BREAKDOWN_MODEL)
    const funnel = await mountCard<FogglePathCard>('foggle-path-card', AGRI_FUNNEL_MODEL)
    const text = `${metric.shadowRoot?.textContent ?? ''}${breakdown.shadowRoot?.textContent ?? ''}${funnel.shadowRoot?.textContent ?? ''}`
    expect(text).toContain('Missed irrigation summary')
    expect(text).toContain('Zone D vineyard rows 21-40')
    expect(text).toContain('Valve path for zone D')
    expect(webCopyHits(text)).toEqual([])
  })
})

describe('send_prompt guard and host normalizer', () => {
  it('strips control characters and rejects oversized prompts', () => {
    expect(sanitizePrompt('Show zone D\u0000 moisture')).toBe('Show zone D moisture')
    expect(sanitizePrompt('bad\u202Eprompt')).toBe('badprompt')
    expect(sanitizePrompt('x'.repeat(201))).toBeUndefined()
    expect(quoteIdentifier('club_speed_mph')).toBe('"club_speed_mph"')
  })

  it('drops send_prompt when the card prompt fails the guard', async () => {
    const received: FoggleActionDetail[] = []
    document.body.addEventListener('foggle-action', (event) => {
      received.push((event as CustomEvent<FoggleActionDetail>).detail)
    })
    const card = await mountCard<FogglePathCard>('foggle-path-card', {
      ...GOLF_FUNNEL_MODEL,
      suggestedPrompts: ['ok prompt', 'x'.repeat(201)],
    })
    const pills = [...(card.shadowRoot?.querySelectorAll<HTMLButtonElement>('.pill-btn') ?? [])]
    pills.forEach((pill) => pill.click())
    expect(received).toHaveLength(1)
    expect(received[0]?.payload).toEqual({ prompt: 'ok prompt' })
  })

  it('maps foggle-action and a2ui-action send_prompt to one HostCardAction', () => {
    const foggle = new CustomEvent('foggle-action', {
      detail: { surfaceId: 's1', actionId: 'send_prompt', payload: { prompt: 'Show drop-off' } },
    })
    const a2ui = new CustomEvent('a2ui-action', {
      detail: {
        version: '1.0',
        action: {
          name: 'send_prompt',
          surfaceId: 's1',
          context: { prompt: 'Show drop-off' },
        },
      },
    })
    expect(normalizeHostCardAction(foggle)).toEqual({
      surfaceId: 's1',
      actionId: 'send_prompt',
      payload: { prompt: 'Show drop-off' },
      source: 'foggle-action',
    })
    expect(normalizeHostCardAction(a2ui)).toEqual({
      surfaceId: 's1',
      actionId: 'send_prompt',
      payload: { prompt: 'Show drop-off' },
      source: 'a2ui-action',
    })
  })

  it('maps query shapes onto primitives and surface ids', () => {
    expect(primitiveForQueryShape({ template: 'aggregate', groupBy: [] })).toBe('metric_summary')
    expect(primitiveForQueryShape({ template: 'aggregate', groupBy: ['zone'] })).toBe('breakdown')
    expect(primitiveForQueryShape({ template: 'funnel' })).toBe('funnel')
    expect(primitiveForQueryShape({ source: 'pending' })).toBe('property_approval')
    expect(surfaceIdForPrimitive('funnel', 'acme')).toBe('foggle_funnel_acme')
    expect(suppressionNote('person', 2)).toBe('Groups under 5 excluded for privacy')
    expect(suppressionNote('device', 2)).toBeUndefined()
  })
})
