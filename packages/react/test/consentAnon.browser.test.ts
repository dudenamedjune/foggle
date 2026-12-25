import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import type { Browser, Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

type ConsentKind = 'fn-false' | 'fn-true' | 'fn-live' | 'bool-false' | 'omitted'

interface HarnessApi {
  mount(consent: unknown): void
  mountCloud(consent: unknown): void
  rerender(consent: unknown): void
  record(): void
  flush(): void
  flushCloud(): Promise<void>
  hidePage(): void
  pending(): number
  anon(): unknown
  events(): ReadonlyArray<{ anon?: string }>
}

declare global {
  interface Window {
    liveGranted: boolean
    foggleHarness: HarnessApi
  }
}

const browserState: { browser?: Browser; page?: Page; outDir?: string } = {}

async function currentPage(): Promise<Page> {
  if (!browserState.page) throw new Error('browser page is not ready')
  return browserState.page
}

async function mount(kind: ConsentKind): Promise<void> {
  const page = await currentPage()
  await page.evaluate((k) => {
    const table: Record<string, boolean | 'live' | (() => boolean) | undefined> = {
      'fn-false': () => false,
      'fn-true': () => true,
      'fn-live': 'live',
      'bool-false': false,
      omitted: undefined,
    }
    window.foggleHarness.mount(table[k])
  }, kind)
}

async function mountCloud(kind: ConsentKind): Promise<void> {
  const page = await currentPage()
  await page.evaluate((k) => {
    const table: Record<string, boolean | 'live' | (() => boolean) | undefined> = {
      'fn-false': () => false,
      'fn-true': () => true,
      'fn-live': 'live',
      'bool-false': false,
      omitted: undefined,
    }
    window.foggleHarness.mountCloud(table[k])
  }, kind)
}

async function waitForCloudQueue(): Promise<void> {
  const page = await currentPage()
  await page.waitForFunction(() => window.foggleHarness.pending() > 0)
}

async function anon(): Promise<unknown> {
  const page = await currentPage()
  return page.evaluate(() => window.foggleHarness.anon())
}

async function settle(): Promise<void> {
  const page = await currentPage()
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)))
}

beforeAll(async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'foggle-consent-'))
  const outfile = join(outDir, 'harness.js')
  await build({
    entryPoints: [fileURLToPath(new URL('./consentHarness.tsx', import.meta.url))],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    outfile,
    logLevel: 'silent',
    alias: {
      '@foggle/core': fileURLToPath(new URL('../../core/src/index.ts', import.meta.url)),
      '@foggle/web': fileURLToPath(new URL('../../web/src/index.ts', import.meta.url)),
    },
  })
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.addInitScript(() => {
    ;(window as unknown as { liveGranted: boolean }).liveGranted = true
  })
  await page.setContent('<!doctype html><html><body><div id="root"></div></body></html>')
  await page.addScriptTag({ path: outfile })
  browserState.browser = browser
  browserState.page = page
  browserState.outDir = outDir
}, 60_000)

afterAll(async () => {
  await browserState.browser?.close()
  if (browserState.outDir) rmSync(browserState.outDir, { recursive: true, force: true })
})

describe('FoggleProvider clears foggle:anon:v1 when consent is not granted', () => {
  it('clears a stored anonymousId on mount when consent is the function () => false', async () => {
    await mount('fn-false')
    await settle()
    expect(await anon()).toBeUndefined()
  })

  it('clears a stored anonymousId on mount when consent is boolean false', async () => {
    await mount('bool-false')
    await settle()
    expect(await anon()).toBeUndefined()
  })

  it('clears a stored anonymousId on mount when consent is omitted', async () => {
    await mount('omitted')
    await settle()
    expect(await anon()).toBeUndefined()
  })

  it('keeps anonymousId when consent is () => true, then clears it after rerender with () => false', async () => {
    await mount('fn-true')
    await settle()
    expect(typeof (await anon())).toBe('string')

    const page = await currentPage()
    await page.evaluate(() => window.foggleHarness.rerender(() => false))
    await settle()
    expect(await anon()).toBeUndefined()
  })

  it('clears anonymousId when a live consent function flips to false between renders and an event is recorded', async () => {
    const page = await currentPage()
    await page.evaluate(() => {
      ;(window as unknown as { liveGranted: boolean }).liveGranted = true
    })
    await mount('fn-live')
    await settle()
    await page.evaluate(() => window.foggleHarness.record())
    await settle()
    expect(typeof (await anon())).toBe('string')

    await page.evaluate(() => {
      ;(window as unknown as { liveGranted: boolean }).liveGranted = false
    })
    await page.evaluate(() => window.foggleHarness.record())
    await settle()
    expect(await anon()).toBeUndefined()
  })

  it('strips anon from events buffered under consent true after consent becomes omitted', async () => {
    await mount('fn-true')
    await settle()
    const page = await currentPage()
    await page.evaluate(() => window.foggleHarness.record())
    await settle()
    expect(typeof (await anon())).toBe('string')

    await page.evaluate(() => window.foggleHarness.rerender(undefined))
    await settle()
    expect(await anon()).toBeUndefined()

    await page.evaluate(() => window.foggleHarness.flush())
    await settle()
    const shipped = await page.evaluate(() => window.foggleHarness.events())
    expect(shipped.length).toBeGreaterThan(0)
    expect(shipped.every((event) => event.anon === undefined)).toBe(true)
  })
})

describe('FoggleProvider + cloudSink drops or strips queued anon after consent changes', () => {
  it('strips anon from the cloudSink queue after consent true -> omitted, including unload', async () => {
    await mountCloud('fn-true')
    await settle()
    const page = await currentPage()
    await page.evaluate(() => window.foggleHarness.record())
    await waitForCloudQueue()
    expect(typeof (await anon())).toBe('string')

    await page.evaluate(() => window.foggleHarness.rerender(undefined))
    await settle()
    expect(await anon()).toBeUndefined()

    await page.evaluate(() => window.foggleHarness.flushCloud())
    await page.evaluate(() => window.foggleHarness.hidePage())
    await settle()
    const shipped = await page.evaluate(() => window.foggleHarness.events())
    expect(shipped.length).toBeGreaterThan(0)
    expect(shipped.every((event) => event.anon === undefined)).toBe(true)
  })

  it('drops the cloudSink queue after consent true -> false, including unload', async () => {
    await mountCloud('fn-true')
    await settle()
    const page = await currentPage()
    await page.evaluate(() => window.foggleHarness.record())
    await waitForCloudQueue()
    expect(typeof (await anon())).toBe('string')

    await page.evaluate(() => window.foggleHarness.rerender(false))
    await settle()
    expect(await anon()).toBeUndefined()
    expect(await page.evaluate(() => window.foggleHarness.pending())).toBe(0)

    await page.evaluate(() => window.foggleHarness.flushCloud())
    await page.evaluate(() => window.foggleHarness.hidePage())
    await settle()
    const shipped = await page.evaluate(() => window.foggleHarness.events())
    expect(shipped).toHaveLength(0)
  })

  it('drops the cloudSink queue after consent true -> () => false, including unload', async () => {
    await mountCloud('fn-true')
    await settle()
    const page = await currentPage()
    await page.evaluate(() => window.foggleHarness.record())
    await waitForCloudQueue()
    expect(typeof (await anon())).toBe('string')

    await page.evaluate(() => window.foggleHarness.rerender(() => false))
    await settle()
    expect(await anon()).toBeUndefined()
    expect(await page.evaluate(() => window.foggleHarness.pending())).toBe(0)

    await page.evaluate(() => window.foggleHarness.flushCloud())
    await page.evaluate(() => window.foggleHarness.hidePage())
    await settle()
    const shipped = await page.evaluate(() => window.foggleHarness.events())
    expect(shipped).toHaveLength(0)
  })
})
