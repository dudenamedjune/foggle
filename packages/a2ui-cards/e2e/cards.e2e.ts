import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const ARTIFACTS = '/opt/cursor/artifacts'
mkdirSync(ARTIFACTS, { recursive: true })

const CARD_TAGS = [
  'foggle-conformance-card',
  'foggle-highlights-card',
  'foggle-path-card',
  'foggle-entitlement-card',
] as const

const STILLS = [
  { name: 'chat-host-dark-520', query: 'chat-dark-520', width: 640, height: 1800 },
  { name: 'chat-host-light-520', query: 'chat-light-520', width: 640, height: 1800 },
  { name: 'chat-host-mobile-340-dark', query: 'chat-dark-340', width: 420, height: 1800 },
  { name: 'card-states-sheet-dark', query: 'states', width: 1140, height: 1200 },
  { name: 'golf-putting-greens', query: 'golf', width: 640, height: 2200 },
  { name: 'factory-shift2-stalls', query: 'factory', width: 640, height: 2200 },
  { name: 'agri-missed-irrigation', query: 'agri', width: 640, height: 2200 },
] as const

test('renders Flow v2 cards, keeps CTAs labeled, and reports zero axe violations', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 1800 })
  await page.goto('/?view=chat-dark-520')
  await expect(page.locator('foggle-conformance-card')).toHaveCount(1)
  await expect(page.locator('foggle-highlights-card')).toHaveCount(1)
  await expect(page.locator('foggle-path-card')).toHaveCount(1)
  await expect(page.locator('foggle-entitlement-card')).toHaveCount(1)
  await expect(page.locator('foggle-conformance-card')).toContainText('Your product is fast and healthy')
  await expect(page.locator('foggle-path-card')).toContainText('Most common path')
  await expect(page.locator('foggle-path-card')).not.toContainText('AI Helper')
  await expect(page.locator('foggle-path-card')).not.toContainText('Copy prompt for your AI')
  await expect(page.locator('input')).toHaveCount(0)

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

test('uses adoptedStyleSheets, 48px primary CTAs, AI copy, and no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 1800 })
  await page.goto('/?view=chat-dark-520')
  const metrics = await page.evaluate((tags) => {
    return tags.map((tag) => {
      const host = document.querySelector(tag)
      const root = host?.shadowRoot
      const primary = root?.querySelector('[data-primary-cta="true"]') as HTMLElement | null
      const card = (root?.querySelector('.card-editorial, .card-surface') ?? host) as HTMLElement | null
      return {
        tag,
        sheets: root?.adoptedStyleSheets.length ?? 0,
        primaryHeight: primary?.getBoundingClientRect().height ?? 0,
        hasPrimary: primary !== null,
        overflow: card === null ? 1 : card.scrollWidth - card.clientWidth,
        text: root?.textContent ?? '',
        inlineStyles: root === null || root === undefined ? 1 : root.querySelectorAll('[style]').length,
      }
    })
  }, CARD_TAGS)
  metrics.forEach((row) => {
    expect(row.sheets).toBeGreaterThan(0)
    expect(row.overflow).toBeLessThanOrEqual(0)
    expect(row.inlineStyles).toBe(0)
    expect(row.text).not.toMatch(/(^|[^A-Za-z])SI([^A-Za-z]|$)/)
    if (row.hasPrimary) expect(row.primaryHeight).toBeGreaterThanOrEqual(48)
  })
  expect(metrics.find((row) => row.tag === 'foggle-path-card')?.text).toContain('Most common path')
  expect(metrics.some((row) => /AI Helper|Copy prompt for your AI|Ask anything about your visitors/.test(row.text))).toBe(false)

  await page.goto('/?view=chat-dark-340')
  const mobileOverflow = await page.evaluate((tags) => {
    return tags.map((tag) => {
      const host = document.querySelector(tag)
      const card = (host?.shadowRoot?.querySelector('.card-editorial, .card-surface') ?? host) as HTMLElement | null
      return card === null ? 1 : card.scrollWidth - card.clientWidth
    })
  }, CARD_TAGS)
  mobileOverflow.forEach((delta) => expect(delta).toBeLessThanOrEqual(0))
})

test('keeps dark cards dark when the OS prefers light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 800, height: 1800 })
  await page.goto('/?view=chat-dark-520')
  const background = await page.locator('foggle-conformance-card').evaluate((node) => {
    const card = node.shadowRoot?.querySelector('.card-editorial')
    return card === null || card === undefined ? '' : getComputedStyle(card).backgroundColor
  })
  expect(background).toBe('rgb(17, 19, 24)')
  await page.screenshot({ path: `${ARTIFACTS}/dark-host-os-light.png`, fullPage: true })
})

test('wraps KPI labels at 340px and keeps 520px status dots spaced', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 1800 })
  await page.goto('/?view=chat-dark-340')
  const kpi = await page.locator('foggle-conformance-card').evaluate((node) => {
    const label = node.shadowRoot?.querySelector('.kpi-lbl')
    if (label === null || label === undefined) return { whiteSpace: '', height: 0 }
    return { whiteSpace: getComputedStyle(label).whiteSpace, height: label.getBoundingClientRect().height }
  })
  expect(kpi.whiteSpace).not.toBe('nowrap')
  expect(kpi.height).toBeGreaterThan(0)
  await page.screenshot({ path: `${ARTIFACTS}/kpi-wrap-340.png`, fullPage: true })

  await page.setViewportSize({ width: 800, height: 1800 })
  await page.goto('/?view=chat-dark-520')
  const dots = await page.locator('foggle-highlights-card').evaluate((node) => {
    return [...(node.shadowRoot?.querySelectorAll('.hl-status') ?? [])].map((status) => {
      const dot = status.querySelector('.dot')
      const box = status.getBoundingClientRect()
      const dotBox = dot?.getBoundingClientRect()
      return {
        gap: dotBox === undefined ? 0 : box.right - dotBox.right,
        background: dot === null || dot === undefined ? '' : getComputedStyle(dot).backgroundColor,
      }
    })
  })
  expect(dots.length).toBeGreaterThan(0)
  dots.forEach((dot) => {
    expect(dot.gap).toBeGreaterThan(8)
    expect(dot.background).not.toBe('rgba(0, 0, 0, 0)')
  })
  await page.screenshot({ path: `${ARTIFACTS}/dot-spacing-520.png`, fullPage: true })
})

test('keeps loading skeletons within 0px of populated height at 520px', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 2000 })
  await page.goto('/?view=chat-dark-520')
  for (const tag of CARD_TAGS) {
    const populated = await page.locator(tag).evaluate((node) => node.getBoundingClientRect().height)
    await page.locator(tag).evaluate(async (node) => {
      node.setAttribute('state', 'loading')
      await (node as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete
    })
    const loading = await page.locator(tag).evaluate((node) => node.getBoundingClientRect().height)
    expect(Math.abs(loading - populated), `${tag} populated ${populated} loading ${loading}`).toBeLessThanOrEqual(1)
  }

  await page.goto('/?view=golf')
  for (const tag of ['foggle-conformance-card', 'foggle-highlights-card', 'foggle-path-card'] as const) {
    const populated = await page.locator(tag).evaluate((node) => node.getBoundingClientRect().height)
    await page.locator(tag).evaluate(async (node) => {
      node.setAttribute('state', 'loading')
      await (node as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete
    })
    const loading = await page.locator(tag).evaluate((node) => node.getBoundingClientRect().height)
    expect(Math.abs(loading - populated), `${tag} golf populated ${populated} loading ${loading}`).toBeLessThanOrEqual(1)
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
  await page.setViewportSize({ width: 800, height: 2000 })
  await page.goto('/?view=security')
  await expect(page.locator('a2ui-image')).toHaveCount(5)
  await expect(page.locator('foggle-conformance-card')).toHaveCount(1)
  await expect(page.locator('foggle-highlights-card')).toHaveCount(1)
  await expect(page.locator('foggle-path-card')).toHaveCount(1)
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

test('blocks programmatic openUrl clicks and opens exactly once on a trusted click', async ({ page }) => {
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
  await page.getByRole('button', { name: 'Open docs' }).click()
  expect(await page.evaluate(() => (window as Window & { __openedUrls?: string[] }).__openedUrls ?? [])).toEqual([
    'https://example.com/docs',
  ])
})

test('renders golf, factory, and agriculture cards with zero axe violations and no web copy', async ({ page }) => {
  const views = [
    { query: 'golf', marker: 'Putting greens drop-off' },
    { query: 'factory', marker: 'Shift 2 stall breakdown' },
    { query: 'agri', marker: 'Missed irrigation summary' },
  ] as const
  for (const view of views) {
    await page.setViewportSize({ width: 800, height: 2200 })
    await page.goto(`/?view=${view.query}`)
    await expect(page.locator('foggle-conformance-card')).toContainText(view.marker)
    await expect(page.locator('foggle-conformance-card')).not.toContainText('Golden Path')
    await expect(page.locator('foggle-path-card')).not.toContainText('Most common path')
    await expect(page.locator('foggle-highlights-card')).not.toContainText('What stood out today')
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
    const accessibility = await new AxeBuilder({ page }).analyze()
    expect(accessibility.violations).toEqual([])
  }
})

for (const view of STILLS) {
  test(`captures ${view.name}`, async ({ page }) => {
    await page.setViewportSize({ width: view.width, height: view.height })
    await page.goto(`/?view=${view.query}`)
    await expect(page.locator('foggle-conformance-card, foggle-entitlement-card, foggle-highlights-card').first()).toBeVisible()
    await page.waitForTimeout(80)
    await page.screenshot({ path: `${ARTIFACTS}/${view.name}.png`, fullPage: true })
  })
}
