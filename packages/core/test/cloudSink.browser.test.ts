import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import type { Browser, Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

interface RecordedRequest {
  readonly url: string
  readonly method: string
  readonly contentType: string
  readonly body: string
}

interface CloudHarness {
  queueEvents(): Promise<void>
  hidePage(): void
  pending(): number
}

declare global {
  interface Window {
    foggleCloud: CloudHarness
  }
}

const browserState: {
  browser?: Browser
  page?: Page
  outDir?: string
  requests: RecordedRequest[]
} = { requests: [] }

async function currentPage(): Promise<Page> {
  if (!browserState.page) throw new Error('browser page is not ready')
  return browserState.page
}

beforeAll(async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'foggle-cloud-'))
  const outfile = join(outDir, 'harness.js')
  await build({
    entryPoints: [fileURLToPath(new URL('./cloudSinkHarness.ts', import.meta.url))],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    outfile,
    logLevel: 'silent',
  })
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.route('https://in.foggle.test/v1/events', async (route) => {
    const request = route.request()
    const headers = request.headers()
    browserState.requests = [
      ...browserState.requests,
      {
        url: request.url(),
        method: request.method(),
        contentType: headers['content-type'] ?? '',
        body: request.postData() ?? '',
      },
    ]
    await route.fulfill({ status: 202, body: '{"accepted":1}' })
  })
  await page.goto('https://example.com')
  await page.addScriptTag({ path: outfile })
  browserState.browser = browser
  browserState.page = page
  browserState.outDir = outDir
}, 60_000)

afterAll(async () => {
  await browserState.browser?.close()
  if (browserState.outDir) rmSync(browserState.outDir, { recursive: true, force: true })
})

describe('cloudSink browser unload handling', () => {
  it('flushes queued events on pagehide with the write key in the payload, never the URL', async () => {
    const page = await currentPage()
    await page.evaluate(() => window.foggleCloud.queueEvents())
    expect(await page.evaluate(() => window.foggleCloud.pending())).toBe(2)

    await page.evaluate(() => window.foggleCloud.hidePage())
    await page.waitForTimeout(100)

    expect(browserState.requests.length).toBeGreaterThan(0)
    const recorded = browserState.requests[0]
    expect(recorded.url).toBe('https://in.foggle.test/v1/events')
    expect(recorded.url.includes('test-write-key')).toBe(false)
    const payload = JSON.parse(recorded.body) as { writeKey: string; events: unknown[] }
    expect(payload.writeKey).toBe('test-write-key')
    expect(payload.events).toHaveLength(2)
    expect(recorded.contentType.includes('text/plain') || recorded.contentType.includes('application/json')).toBe(
      true,
    )
  })
})
