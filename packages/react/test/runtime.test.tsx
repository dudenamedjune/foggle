import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { STORAGE_KEYS, memoryStorage } from '@foggle/core'
import type { FoggleConfig } from '@foggle/core'
import { FoggleProvider, hydrateStats } from '../src/provider.js'
import { useFoggleWidget } from '../src/useFoggleWidget.js'
import { useFoggleRuntime } from '../src/context.js'

const config: FoggleConfig = {
  version: 1,
  widgets: [
    { id: 'a', slot: 'home', order: 0 },
    { id: 'b', slot: 'home', order: 1 },
  ],
  ranking: { explorationRate: 0 },
}

function Probe() {
  const runtime = useFoggleRuntime()
  const widget = useFoggleWidget('a')
  return (
    <span
      data-runtime-signal={typeof runtime?.recordSignal === 'function' ? 'yes' : 'no'}
      data-widget-signal={typeof widget.recordSignal === 'function' ? 'yes' : 'no'}
    />
  )
}

describe('recordSignal runtime surface', () => {
  it('exposes recordSignal on the provider runtime and useFoggleWidget', () => {
    const html = renderToStaticMarkup(
      <FoggleProvider config={config} userId="user-1" storage={memoryStorage()} sinks={[]}>
        <Probe />
      </FoggleProvider>,
    )
    expect(html).toContain('data-runtime-signal="yes"')
    expect(html).toContain('data-widget-signal="yes"')
  })

  it('accepts a custom scoreWidget without throwing during resolve', () => {
    const html = renderToStaticMarkup(
      <FoggleProvider
        config={config}
        userId="user-1"
        storage={memoryStorage()}
        sinks={[]}
        scoreWidget={(ctx) => ctx.defaultScore}
      >
        <Probe />
      </FoggleProvider>,
    )
    expect(html).toContain('data-runtime-signal="yes"')
  })
})

describe('FoggleProvider hydration', () => {
  it('drops null and primitive stats entries without throwing', () => {
    expect(() => hydrateStats({ w1: null, w2: 4 }, undefined)).not.toThrow()
    expect(hydrateStats({ w1: null, w2: 4 }, undefined)).toEqual({})
    expect(hydrateStats('corrupt', ['also-corrupt'])).toEqual({})
    expect(
      hydrateStats(
        { a: { impressions: 3, interactions: 0, dwellMs: 0 } },
        { a: null, b: 1 },
      )?.a.impressions,
    ).toBe(3)
  })
})

function SessionProbe() {
  const runtime = useFoggleRuntime()
  return <span data-session={runtime?.session ?? ''} />
}

describe('FoggleProvider session persistence and consent-gated anonymousId', () => {
  it('persists session id across remounts when backed by shared sessionStorage', () => {
    const sharedSessionStorage = memoryStorage()
    const firstHtml = renderToStaticMarkup(
      <FoggleProvider
        config={config}
        userId="user-1"
        storage={memoryStorage()}
        sessionStorage={sharedSessionStorage}
        sinks={[]}
      >
        <SessionProbe />
      </FoggleProvider>,
    )
    const secondHtml = renderToStaticMarkup(
      <FoggleProvider
        config={config}
        userId="user-1"
        storage={memoryStorage()}
        sessionStorage={sharedSessionStorage}
        sinks={[]}
      >
        <SessionProbe />
      </FoggleProvider>,
    )

    const sessionId = sharedSessionStorage.get<string>(STORAGE_KEYS.session)
    expect(sessionId).toMatch(/^s_/)
    expect(firstHtml).toContain(`data-session="${sessionId}"`)
    expect(secondHtml).toContain(`data-session="${sessionId}"`)
  })

  it('does not persist anonymousId by default when consent is omitted', () => {
    const storage = memoryStorage()
    renderToStaticMarkup(
      <FoggleProvider config={config} userId="user-1" storage={storage} sinks={[]}>
        <SessionProbe />
      </FoggleProvider>,
    )
    expect(storage.get(STORAGE_KEYS.anon)).toBeUndefined()
  })
})
