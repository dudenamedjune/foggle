/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest'
import { html, render } from 'lit'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { registerFoggleA2uiElements } from '../src/elements/register.js'
import { CARD_STATES, DEFAULT_UPGRADE_URL, safeUpgradeUrl } from '../src/elements/cardModel.js'
import type { FoggleConformanceCard } from '../src/elements/conformanceCard.js'
import type { FoggleHighlightsCard } from '../src/elements/highlightsCard.js'
import type { FogglePathCard } from '../src/elements/pathCard.js'
import type { FoggleEntitlementCard } from '../src/elements/entitlementCard.js'
import type { FoggleActionDetail } from '../src/elements/cardModel.js'

registerFoggleA2uiElements()

const TAGS = [
  'foggle-conformance-card',
  'foggle-highlights-card',
  'foggle-path-card',
  'foggle-entitlement-card',
] as const

afterEach(() => {
  document.body.replaceChildren()
})

describe('Flow Lit cards', () => {
  it('registers the four Flow custom elements with open Shadow DOM', () => {
    TAGS.forEach((tag) => {
      const element = document.createElement(tag)
      document.body.append(element)
      expect(element.shadowRoot).not.toBeNull()
      expect(element.shadowRoot?.mode).toBe('open')
    })
  })

  it('renders every required state on every card with plain-English AI copy', async () => {
    for (const tag of TAGS) {
      for (const state of CARD_STATES) {
        const element = document.createElement(tag) as FoggleConformanceCard
        element.state = state
        document.body.append(element)
        await element.updateComplete
        const text = element.shadowRoot?.textContent ?? ''
        if (state === 'loading') {
          expect(element.shadowRoot?.querySelector('[aria-busy="true"]')).not.toBeNull()
        } else {
          expect(text.trim().length, `${tag} ${state}`).toBeGreaterThan(0)
        }
        expect(standaloneSi(text)).toBe(false)
        expect(text).not.toContain('AI Helper')
        expect(text).not.toContain('Copy prompt for your AI')
        expect(element.shadowRoot?.querySelector('form, input')).toBeNull()
        expect(element.shadowRoot?.querySelectorAll('[style]').length).toBe(0)
        element.remove()
      }
    }
  })

  it('escapes untrusted dataModel strings instead of parsing HTML', async () => {
    const card = document.createElement('foggle-conformance-card') as FoggleConformanceCard
    card.dataModel = { headline: '<img src=x onerror=alert(1)>', subtitle: '<script>alert(1)</script>' }
    document.body.append(card)
    await card.updateComplete
    expect(card.shadowRoot?.innerHTML ?? '').not.toContain('<img')
    expect(card.shadowRoot?.innerHTML ?? '').not.toContain('<script>')
    expect(card.shadowRoot?.textContent ?? '').toContain('<img src=x onerror=alert(1)>')
  })

  it('rejects javascript upgrade URLs and keeps https links only from allowed origin', async () => {
    expect(safeUpgradeUrl('javascript:alert(1)')).toBe(DEFAULT_UPGRADE_URL)
    expect(safeUpgradeUrl('http://foggle.turinglamarr.xyz/pricing')).toBe(DEFAULT_UPGRADE_URL)
    expect(safeUpgradeUrl('https://foggle.turinglamarr.xyz/pricing')).toBe('https://foggle.turinglamarr.xyz/pricing')
    const card = document.createElement('foggle-entitlement-card') as FoggleEntitlementCard
    card.upgradeUrl = 'javascript:alert(1)'
    document.body.append(card)
    await card.updateComplete
    const link = card.shadowRoot?.querySelector('a.btn-primary')
    expect(link?.getAttribute('href')).toBe(DEFAULT_UPGRADE_URL)
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer')
    expect(card.shadowRoot?.querySelector('form')).toBeNull()
    expect(card.shadowRoot?.textContent ?? '').not.toMatch(/stripe|checkout|credit card/i)
  })

  it('rejects old foggle.dev origin and arbitrary https hosts, falling back to default', () => {
    expect(safeUpgradeUrl('https://foggle.dev/pricing')).toBe(DEFAULT_UPGRADE_URL)
    expect(safeUpgradeUrl('https://evil.com/steal')).toBe(DEFAULT_UPGRADE_URL)
    expect(safeUpgradeUrl('https://foggle.turinglamarr.xyz.evil.com/pricing')).toBe(DEFAULT_UPGRADE_URL)
    expect(safeUpgradeUrl('https://sub.foggle.turinglamarr.xyz/pricing')).toBe(DEFAULT_UPGRADE_URL)
  })

  it('rejects data: and javascript: URLs falling back to default', () => {
    expect(safeUpgradeUrl('data:text/html,<script>alert(1)</script>')).toBe(DEFAULT_UPGRADE_URL)
    expect(safeUpgradeUrl('javascript:void(0)')).toBe(DEFAULT_UPGRADE_URL)
  })

  it('allows https://foggle.turinglamarr.xyz paths', () => {
    expect(safeUpgradeUrl('https://foggle.turinglamarr.xyz/pricing')).toBe('https://foggle.turinglamarr.xyz/pricing')
    expect(safeUpgradeUrl('https://foggle.turinglamarr.xyz/plans?tier=pro')).toBe('https://foggle.turinglamarr.xyz/plans?tier=pro')
    expect(safeUpgradeUrl('https://foggle.turinglamarr.xyz/')).toBe('https://foggle.turinglamarr.xyz/')
  })

  it('sends follow-up prompts straight to the chat host', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const received: FoggleActionDetail[] = []
    host.addEventListener('foggle-action', (event) => {
      received.push((event as CustomEvent<FoggleActionDetail>).detail)
    })
    render(
      html`<foggle-path-card surface-id="foggle_path_acme"></foggle-path-card>`,
      host,
    )
    const card = host.querySelector('foggle-path-card') as FogglePathCard
    await card.updateComplete
    card.shadowRoot?.querySelector<HTMLButtonElement>('.pill-btn')?.click()
    expect(received[0]).toMatchObject({
      surfaceId: 'foggle_path_acme',
      actionId: 'send_prompt',
      payload: { prompt: 'Show where people drop off' },
    })
  })

  it('renders CSP-safe funnel bars and no in-card chat controls', async () => {
    const card = document.createElement('foggle-path-card') as FogglePathCard
    document.body.append(card)
    await card.updateComplete
    expect(card.shadowRoot?.textContent).toContain('Most common path')
    expect(card.shadowRoot?.querySelectorAll('.path-bar').length).toBe(4)
    expect(card.shadowRoot?.querySelector('.path-bar.snag')).not.toBeNull()
    expect(card.shadowRoot?.querySelectorAll('.pill-btn').length).toBe(4)
    expect(card.shadowRoot?.querySelector('form, input')).toBeNull()
    expect(card.shadowRoot?.querySelector('[data-primary-cta="true"]')).toBeNull()
    expect(card.shadowRoot?.querySelectorAll('[style]').length).toBe(0)
  })

  it('renders healthy and degraded conformance headlines with canvas and KPI hairlines', async () => {
    const healthy = document.createElement('foggle-conformance-card') as FoggleConformanceCard
    document.body.append(healthy)
    await healthy.updateComplete
    expect(healthy.shadowRoot?.textContent).toContain('Your product is fast and healthy')
    expect(healthy.shadowRoot?.textContent).toContain('88%')
    expect(healthy.shadowRoot?.querySelector('canvas')?.getAttribute('aria-hidden')).toBe('true')
    expect(healthy.shadowRoot?.querySelectorAll('.kpi-item').length).toBe(3)

    const degraded = document.createElement('foggle-conformance-card') as FoggleConformanceCard
    degraded.health = 'degraded'
    document.body.append(degraded)
    await degraded.updateComplete
    expect(degraded.shadowRoot?.textContent).toContain('Your product has a few snags today')
    expect(degraded.shadowRoot?.textContent).toContain('62%')
  })

  it('renders three highlight rows with sparklines and status labels', async () => {
    const card = document.createElement('foggle-highlights-card') as FoggleHighlightsCard
    document.body.append(card)
    await card.updateComplete
    expect(card.shadowRoot?.textContent).toContain('What stood out today')
    expect(card.shadowRoot?.querySelectorAll('.hl-row').length).toBe(3)
    expect(card.shadowRoot?.querySelectorAll('svg.spark').length).toBe(3)
    expect(card.shadowRoot?.textContent).toContain('Needs a fix')
  })

  it('renders both valueLabel and statusLabel when they differ', async () => {
    const card = document.createElement('foggle-highlights-card') as FoggleHighlightsCard
    card.dataModel = {
      preset: 'neutral',
      title: 'Bay load',
      rowVisual: 'bar',
      items: [{ label: 'Bay 2', valueLabel: '65%', barPct: 65, tone: 'err', statusLabel: 'stall point' }],
    }
    document.body.append(card)
    await card.updateComplete
    expect(card.shadowRoot?.textContent).toContain('65%')
    expect(card.shadowRoot?.textContent).toContain('stall point')
  })

  it('uses domain-neutral error and entitlement copy', async () => {
    const highlights = document.createElement('foggle-highlights-card') as FoggleHighlightsCard
    highlights.state = 'error'
    document.body.append(highlights)
    await highlights.updateComplete
    expect(highlights.shadowRoot?.textContent).toContain('Retry breakdown')
    expect(highlights.shadowRoot?.textContent).not.toContain('Retry highlights')

    const path = document.createElement('foggle-path-card') as FogglePathCard
    path.state = 'error'
    document.body.append(path)
    await path.updateComplete
    expect(path.shadowRoot?.textContent).toContain('Sequence unavailable')
    expect(path.shadowRoot?.textContent).not.toContain('Path unavailable')

    const entitlement = document.createElement('foggle-entitlement-card') as FoggleEntitlementCard
    document.body.append(entitlement)
    await entitlement.updateComplete
    expect(entitlement.shadowRoot?.textContent).toContain('foggle.turinglamarr.xyz')
    expect(entitlement.shadowRoot?.textContent).not.toContain('Golden Path')
    expect(entitlement.shadowRoot?.textContent).not.toContain('foggle.dev')
  })
})

describe('Flow cards cross-renderer hosts', () => {
  it('mounts the four cards in Lit, React, and Angular-style hosts without wrappers', async () => {
    const litHost = document.createElement('div')
    document.body.append(litHost)
    render(html`<foggle-conformance-card></foggle-conformance-card>`, litHost)
    const litCard = litHost.querySelector('foggle-conformance-card') as FoggleConformanceCard
    await litCard.updateComplete
    expect(litCard.shadowRoot?.textContent).toContain('Golden Path Conformance')

    const reactHost = document.createElement('div')
    document.body.append(reactHost)
    const root = createRoot(reactHost)
    root.render(createElement('foggle-highlights-card'))
    await waitForHost(reactHost, 'foggle-highlights-card')
    const reactCard = reactHost.querySelector('foggle-highlights-card') as FoggleHighlightsCard
    await reactCard.updateComplete
    expect(reactCard.shadowRoot?.textContent).toContain('What stood out today')
    root.unmount()

    const angularHost = document.createElement('div')
    angularHost.setAttribute('ng-version', 'theater')
    document.body.append(angularHost)
    const angularCard = document.createElement('foggle-entitlement-card') as FoggleEntitlementCard
    angularHost.append(angularCard)
    await angularCard.updateComplete
    expect(angularCard.shadowRoot?.textContent).toContain('View plans on foggle.turinglamarr.xyz')
  })
})

function standaloneSi(text: string): boolean {
  return /(^|[^A-Za-z])SI([^A-Za-z]|$)/.test(text)
}

async function waitForHost(host: ParentNode, tag: string): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (host.querySelector(tag) !== null) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}
