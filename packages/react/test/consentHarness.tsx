import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { STORAGE_KEYS, cloudSink, memorySink, memoryStorage } from '@foggle/core'
import type { CloudSink, FoggleEvent, FoggleSink, FoggleStorage } from '@foggle/core'
import type { FoggleConfig } from '@foggle/web'
import { FoggleProvider } from '../src/provider.js'
import { useFoggleRuntime } from '../src/context.js'

const config: FoggleConfig = {
  version: 1,
  widgets: [{ id: 'a', slot: 'home', order: 0 }],
  ranking: { explorationRate: 0 },
}

type Consent = boolean | (() => boolean) | undefined

declare global {
  interface Window {
    liveGranted: boolean
    foggleHarness: HarnessApi
  }
}

interface HarnessApi {
  mount(consent: Consent | 'live'): void
  mountCloud(consent: Consent | 'live'): void
  rerender(consent: Consent): void
  record(): void
  flush(): void
  flushCloud(): Promise<void>
  hidePage(): void
  pending(): number
  anon(): unknown
  events(): readonly FoggleEvent[]
}

const harnessState = {
  runtime: null as ReturnType<typeof useFoggleRuntime>,
  storage: memoryStorage() as FoggleStorage,
  sink: memorySink() as FoggleSink,
  cloud: undefined as CloudSink | undefined,
  posted: [] as FoggleEvent[],
  cloudMode: false,
}

function Probe() {
  harnessState.runtime = useFoggleRuntime()
  return null
}

const container = document.getElementById('root') as HTMLElement
const root: Root = createRoot(container)

function tree(consent: Consent) {
  return (
    <FoggleProvider
      config={config}
      userId="user-1"
      storage={harnessState.storage}
      sinks={[harnessState.sink]}
      flushIntervalMs={harnessState.cloudMode ? 40 : 60_000}
      consent={consent}
    >
      <Probe />
    </FoggleProvider>
  )
}

function createCloudSink(): CloudSink {
  harnessState.posted = []
  return cloudSink({
    endpoint: 'https://in.foggle.test/v1/events',
    writeKey: 'test-write-key',
    flushIntervalMs: 60_000,
    autoFlushOnUnload: true,
    beaconImpl: () => false,
    fetchImpl: async (_url, init) => {
      const parsed = JSON.parse(String(init?.body)) as { events: FoggleEvent[] }
      harnessState.posted = [...harnessState.posted, ...parsed.events]
      return new Response('{"accepted":1}', { status: 202 })
    },
  })
}

function resetSinks(cloudMode: boolean): void {
  harnessState.cloud?.dispose()
  harnessState.cloudMode = cloudMode
  harnessState.storage = memoryStorage()
  harnessState.storage.set(STORAGE_KEYS.anon, 'a_seeded')
  if (!cloudMode) {
    harnessState.cloud = undefined
    harnessState.sink = memorySink()
    harnessState.posted = []
    return
  }
  const cloud = createCloudSink()
  harnessState.cloud = cloud
  harnessState.sink = cloud
}

window.foggleHarness = {
  mount(consent) {
    const resolved = consent === 'live' ? () => window.liveGranted : consent
    resetSinks(false)
    root.render(tree(resolved as Consent))
  },
  mountCloud(consent) {
    const resolved = consent === 'live' ? () => window.liveGranted : consent
    resetSinks(true)
    root.render(tree(resolved as Consent))
  },
  rerender(consent) {
    root.render(tree(consent))
  },
  record() {
    harnessState.runtime?.recordInteraction('a', 'click', 0)
  },
  flush() {
    root.render(<></>)
  },
  async flushCloud() {
    await harnessState.cloud?.flush()
  },
  hidePage() {
    window.dispatchEvent(new Event('pagehide'))
  },
  pending() {
    return harnessState.cloud?.pending() ?? 0
  },
  anon() {
    return harnessState.storage.get(STORAGE_KEYS.anon)
  },
  events() {
    if (harnessState.cloudMode) return harnessState.posted
    return (harnessState.sink as ReturnType<typeof memorySink>).events
  },
}
