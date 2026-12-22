import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import type { Browser, Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

interface IdentityHarness {
  sessionId(): string
  anon(consent: boolean): string | undefined
  storedAnon(): unknown
  storedSession(): unknown
}

declare global {
  interface Window {
    foggleIdentity: IdentityHarness
  }
}

const browserState: { browser?: Browser; page?: Page; outDir?: string } = {}

async function page(): Promise<Page> {
  if (!browserState.page) throw new Error('browser page is not ready')
  return browserState.page
}

beforeAll(async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'foggle-identity-'))
  const outfile = join(outDir, 'harness.js')
  await build({
    entryPoints: [fileURLToPath(new URL('./identityHarness.ts', import.meta.url))],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    outfile,
    logLevel: 'silent',
  })
  const browser = await chromium.launch()
  const opened = await browser.newPage()
  await opened.goto('https://example.com')
  await opened.addScriptTag({ path: outfile })
  browserState.browser = browser
  browserState.page = opened
  browserState.outDir = outDir
}, 60_000)

afterAll(async () => {
  await browserState.browser?.close()
  if (browserState.outDir) rmSync(browserState.outDir, { recursive: true, force: true })
})

describe('browser sessionStorage session id and consent-gated anon', () => {
  it('persists the same session id across a reload in the same tab', async () => {
    const opened = await page()
    const first = await opened.evaluate(() => window.foggleIdentity.sessionId())
    expect(first.startsWith('s_')).toBe(true)
    expect(await opened.evaluate(() => window.foggleIdentity.storedSession())).toBe(first)

    await opened.reload()
    await opened.addScriptTag({
      path: join(browserState.outDir ?? '', 'harness.js'),
    })
    const second = await opened.evaluate(() => window.foggleIdentity.sessionId())
    expect(second).toBe(first)
  })

  it('omits and clears anon when consent is false, and persists anon when consent is true', async () => {
    const opened = await page()
    const granted = await opened.evaluate(() => window.foggleIdentity.anon(true))
    expect(typeof granted).toBe('string')
    expect(granted?.startsWith('a_')).toBe(true)
    expect(await opened.evaluate(() => window.foggleIdentity.storedAnon())).toBe(granted)

    const denied = await opened.evaluate(() => window.foggleIdentity.anon(false))
    expect(denied).toBeUndefined()
    expect(await opened.evaluate(() => window.foggleIdentity.storedAnon())).toBeUndefined()
  })
})
