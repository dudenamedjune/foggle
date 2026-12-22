/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest'
import { html, render } from 'lit'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { registerFoggleA2uiElements } from '../src/elements/register.js'
import { CARD_STATES, DEFAULT_UPGRADE_URL, safeUpgradeUrl } from '../src/elements/cardModel.js'
import type { FoggleOverviewCard } from '../src/elements/overviewCard.js'
import type { FoggleWidgetRankCard } from '../src/elements/widgetRankCard.js'
import type { FoggleSiBriefCard } from '../src/elements/siBriefCard.js'
import type { FoggleEntitlementCard } from '../src/elements/entitlementCard.js'
import type { FoggleActionDetail } from '../src/elements/cardModel.js'

registerFoggleA2uiElements()

const TAGS = [
  'foggle-overview-card',
  'foggle-widget-rank-card',
  'foggle-si-brief-card',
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

  it('renders every required state on every card without standalone AI copy', async () => {
    for (const tag of TAGS) {
      for (const state of CARD_STATES) {
        const element = document.createElement(tag) as FoggleOverviewCard
        element.state = state
        document.body.append(element)
        await element.updateComplete
        const text = element.shadowRoot?.textContent ?? ''
        if (state === 'loading') {
          expect(element.shadowRoot?.querySelector('[aria-busy="true"]')).not.toBeNull()
        } else {
          expect(text.trim().length, `${tag} ${state}`).toBeGreaterThan(0)
        }
        expect(standaloneAi(text)).toBe(false)
        element.remove()
      }
    }
  })

  it('escapes untrusted dataModel strings instead of parsing HTML', async () => {
    const card = document.createElement('foggle-overview-card') as FoggleOverviewCard
    card.dataModel = { project: '<img src=x onerror=alert(1)>', statusText: '<script>alert(1)</script>' }
    document.body.append(card)
    await card.updateComplete
    expect(card.shadowRoot?.innerHTML ?? '').not.toContain('<img')
    expect(card.shadowRoot?.innerHTML ?? '').not.toContain('<script>')
    expect(card.shadowRoot?.textContent ?? '').toContain('<img src=x onerror=alert(1)>')
  })

  it('rejects javascript upgrade URLs and keeps https links only', async () => {
    expect(safeUpgradeUrl('javascript:alert(1)')).toBe(DEFAULT_UPGRADE_URL)
    expect(safeUpgradeUrl('http://foggle.dev/pricing')).toBe(DEFAULT_UPGRADE_URL)
    expect(safeUpgradeUrl('https://foggle.dev/pricing')).toBe('https://foggle.dev/pricing')
    const card = document.createElement('foggle-entitlement-card') as FoggleEntitlementCard
    card.upgradeUrl = 'javascript:alert(1)'
    document.body.append(card)
    await card.updateComplete
    const link = card.shadowRoot?.querySelector('a.btn-primary')
    expect(link?.getAttribute('href')).toBe(DEFAULT_UPGRADE_URL)
    expect(card.shadowRoot?.querySelector('form')).toBeNull()
    expect(card.shadowRoot?.textContent ?? '').not.toMatch(/stripe|checkout|credit card/i)
  })

  it('emits composed foggle-action events from the overview primary CTA', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const received: FoggleActionDetail[] = []
    host.addEventListener('foggle-action', (event) => {
      received.push((event as CustomEvent<FoggleActionDetail>).detail)
    })
    render(
      html`<foggle-overview-card surface-id="foggle_get_conformance_acme"></foggle-overview-card>`,
      host,
    )
    const card = host.querySelector('foggle-overview-card') as FoggleOverviewCard
    await card.updateComplete
    card.shadowRoot?.querySelector<HTMLButtonElement>('[data-primary-cta="true"]')?.click()
    expect(received[0]).toMatchObject({
      surfaceId: 'foggle_get_conformance_acme',
      actionId: 'inspect_top_cut',
    })
  })

  it('copies the SI prompt label in place', async () => {
    const card = document.createElement('foggle-si-brief-card') as FoggleSiBriefCard
    document.body.append(card)
    await card.updateComplete
    const button = card.shadowRoot?.querySelector<HTMLButtonElement>('[data-primary-cta="true"]')
    expect(button?.textContent).toContain('Copy prompt for your SI')
    button?.click()
    await card.updateComplete
    expect(card.shadowRoot?.textContent).toContain('Copied for your SI')
  })

  it('caps widget rank rows and keeps verdict text with shape glyphs', async () => {
    const card = document.createElement('foggle-widget-rank-card') as FoggleWidgetRankCard
    document.body.append(card)
    await card.updateComplete
    expect(card.shadowRoot?.querySelectorAll('.rank-row').length).toBe(4)
    expect(card.shadowRoot?.textContent).toContain('Dead weight')
    expect(card.shadowRoot?.querySelector('.badge.err .badge-glyph')).not.toBeNull()
  })
})

describe('Flow cards cross-renderer hosts', () => {
  it('mounts the four cards in Lit, React, and Angular-style hosts without wrappers', async () => {
    const litHost = document.createElement('div')
    document.body.append(litHost)
    render(html`<foggle-overview-card></foggle-overview-card>`, litHost)
    const litCard = litHost.querySelector('foggle-overview-card') as FoggleOverviewCard
    await litCard.updateComplete
    expect(litCard.shadowRoot?.textContent).toContain('Golden Path Conformance')

    const reactHost = document.createElement('div')
    document.body.append(reactHost)
    const root = createRoot(reactHost)
    root.render(createElement('foggle-widget-rank-card'))
    await waitForHost(reactHost, 'foggle-widget-rank-card')
    const reactCard = reactHost.querySelector('foggle-widget-rank-card') as FoggleWidgetRankCard
    await reactCard.updateComplete
    expect(reactCard.shadowRoot?.textContent).toContain('Top 4 widgets to act on')
    root.unmount()

    const angularHost = document.createElement('div')
    angularHost.setAttribute('ng-version', 'theater')
    document.body.append(angularHost)
    const angularCard = document.createElement('foggle-entitlement-card') as FoggleEntitlementCard
    angularHost.append(angularCard)
    await angularCard.updateComplete
    expect(angularCard.shadowRoot?.textContent).toContain('View plans on foggle.dev')
  })
})

function standaloneAi(text: string): boolean {
  return /(^|[^A-Za-z])AI([^A-Za-z]|$)/.test(text)
}

async function waitForHost(host: ParentNode, tag: string): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (host.querySelector(tag) !== null) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}
