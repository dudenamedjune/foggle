import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const ARTIFACTS = '/opt/cursor/artifacts'
mkdirSync(ARTIFACTS, { recursive: true })

const VIEWS = [
  { name: 'chat-host-dark-520', query: 'chat-dark-520', width: 520 },
  { name: 'chat-host-light-520', query: 'chat-light-520', width: 520 },
  { name: 'chat-host-mobile-340-dark', query: 'chat-dark-340', width: 340 },
  { name: 'card-states-sheet-dark', query: 'states', width: 1120 },
] as const

test('renders Flow cards, keeps CTAs labeled, and reports zero axe violations', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 1400 })
  await page.goto('/?view=chat-dark-520')
  await expect(page.locator('foggle-overview-card')).toHaveCount(1)
  await expect(page.locator('foggle-widget-rank-card')).toHaveCount(1)
  await expect(page.locator('foggle-si-brief-card')).toHaveCount(1)
  await expect(page.locator('foggle-entitlement-card')).toHaveCount(1)

  const unlabeled = await page.locator('button, a.btn-primary, a.btn-secondary').evaluateAll((nodes) =>
    nodes.filter((node) => {
      const label = node.getAttribute('aria-label') ?? node.textContent ?? ''
      return label.trim() === ''
    }).length,
  )
  expect(unlabeled).toBe(0)

  const accessibility = await new AxeBuilder({ page }).analyze()
  expect(accessibility.violations).toEqual([])
})

test('uses adoptedStyleSheets, 48px primary CTAs, and no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 1400 })
  await page.goto('/?view=chat-dark-520')
  const metrics = await page.evaluate(() => {
    const tags = ['foggle-overview-card', 'foggle-widget-rank-card', 'foggle-si-brief-card', 'foggle-entitlement-card']
    return tags.map((tag) => {
      const host = document.querySelector(tag)
      const root = host?.shadowRoot
      const primary = root?.querySelector('[data-primary-cta="true"]') as HTMLElement | null
      const card = root?.querySelector('.card') as HTMLElement | null
      return {
        tag,
        sheets: root?.adoptedStyleSheets.length ?? 0,
        primaryHeight: primary?.getBoundingClientRect().height ?? 0,
        overflow: card === null ? 1 : card.scrollWidth - card.clientWidth,
        text: root?.textContent ?? '',
      }
    })
  })
  metrics.forEach((row) => {
    expect(row.sheets).toBeGreaterThan(0)
    expect(row.primaryHeight).toBeGreaterThanOrEqual(48)
    expect(row.overflow).toBeLessThanOrEqual(0)
    expect(row.text).not.toMatch(/(^|[^A-Za-z])AI([^A-Za-z]|$)/)
  })

  await page.goto('/?view=chat-dark-340')
  const mobileOverflow = await page.evaluate(() => {
    const tags = ['foggle-overview-card', 'foggle-widget-rank-card', 'foggle-si-brief-card', 'foggle-entitlement-card']
    return tags.map((tag) => {
      const card = document.querySelector(tag)?.shadowRoot?.querySelector('.card') as HTMLElement | null
      return card === null ? 1 : card.scrollWidth - card.clientWidth
    })
  })
  mobileOverflow.forEach((delta) => expect(delta).toBeLessThanOrEqual(0))
})

test('keeps loading skeletons within 0px of populated height at 520px', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 1600 })
  await page.goto('/?view=chat-dark-520')
  const tags = ['foggle-overview-card', 'foggle-widget-rank-card', 'foggle-si-brief-card', 'foggle-entitlement-card']
  for (const tag of tags) {
    const populated = await page.locator(tag).evaluate((node) => node.getBoundingClientRect().height)
    await page.locator(tag).evaluate(async (node) => {
      node.setAttribute('state', 'loading')
      await (node as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete
    })
    const loading = await page.locator(tag).evaluate((node) => node.getBoundingClientRect().height)
    expect(Math.abs(loading - populated)).toBeLessThanOrEqual(1)
  }
})

test('renders Image fit variants and Flow cards with zero CSP violations', async ({ page }) => {
  const violations: string[] = []
  await page.addInitScript(() => {
    const recorded: string[] = []
    ;(window as Window & { __cspViolations?: string[] }).__cspViolations = recorded
    document.addEventListener('securitypolicyviolation', (event) => {
      recorded.push(`${event.violatedDirective} ${event.blockedURI}`)
    })
  })
  page.on('console', (message) => {
    if (message.type() === 'error' && /Content Security Policy|CSP/i.test(message.text())) {
      violations.push(message.text())
    }
  })
  await page.setViewportSize({ width: 800, height: 1600 })
  await page.goto('/?view=security')
  await expect(page.locator('a2ui-image')).toHaveCount(5)
  await expect(page.locator('foggle-overview-card')).toHaveCount(1)
  await expect(page.locator('foggle-widget-rank-card')).toHaveCount(1)
  await expect(page.locator('foggle-si-brief-card')).toHaveCount(1)
  await expect(page.locator('foggle-entitlement-card')).toHaveCount(1)
  const inlineStyles = await page.evaluate(() => {
    const hosts = [...document.querySelectorAll('*')]
    const fromLight = hosts.filter((node) => node.hasAttribute('style')).length
    const fromShadow = hosts.reduce((total, node) => {
      const root = node.shadowRoot
      if (root === null) return total
      return total + [...root.querySelectorAll('[style]')].length
    }, 0)
    return fromLight + fromShadow
  })
  expect(inlineStyles).toBe(0)
  const recorded = await page.evaluate(() => (window as Window & { __cspViolations?: string[] }).__cspViolations ?? [])
  expect(recorded).toEqual([])
  expect(violations).toEqual([])
})

test('blocks programmatic openUrl clicks and allows a trusted user click', async ({ page }) => {
  await page.addInitScript(() => {
    const opened: string[] = []
    ;(window as Window & { __openedUrls?: string[] }).__openedUrls = opened
    window.open = ((url?: string | URL) => {
      opened.push(String(url ?? ''))
      return null
    }) as typeof window.open
  })
  await page.goto('/?view=openurl')
  const host = page.locator('a2ui-button')
  await expect(host).toHaveCount(1)
  await host.evaluate((node) => {
    const button = node.shadowRoot?.querySelector('button')
    button?.click()
  })
  expect(await page.evaluate(() => (window as Window & { __openedUrls?: string[] }).__openedUrls ?? [])).toEqual([])
  await host.click()
  expect(await page.evaluate(() => (window as Window & { __openedUrls?: string[] }).__openedUrls ?? [])).toEqual([
    'https://example.com/docs',
  ])
})

for (const view of VIEWS) {
  test(`captures ${view.name}`, async ({ page }) => {
    await page.setViewportSize({ width: Math.max(view.width + 80, 420), height: 1600 })
    await page.goto(`/?view=${view.query}`)
    await expect(page.locator('foggle-overview-card, foggle-entitlement-card').first()).toBeVisible()
    await page.screenshot({ path: `${ARTIFACTS}/${view.name}.png`, fullPage: true })
  })
}
