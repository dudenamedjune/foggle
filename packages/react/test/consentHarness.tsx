import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { STORAGE_KEYS, memorySink, memoryStorage } from '@foggle/core'
import type { FoggleConfig, FoggleEvent, FoggleStorage } from '@foggle/core'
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
  rerender(consent: Consent): void
  record(): void
  flush(): void
  anon(): unknown
  events(): readonly FoggleEvent[]
}

const harnessState = {
  runtime: null as ReturnType<typeof useFoggleRuntime>,
  storage: memoryStorage() as FoggleStorage,
  sink: memorySink(),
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
      flushIntervalMs={60_000}
      consent={consent}
    >
      <Probe />
    </FoggleProvider>
  )
}

window.foggleHarness = {
  mount(consent) {
    const resolved = consent === 'live' ? () => window.liveGranted : consent
    harnessState.storage = memoryStorage()
    harnessState.sink = memorySink()
    harnessState.storage.set(STORAGE_KEYS.anon, 'a_seeded')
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
  anon() {
    return harnessState.storage.get(STORAGE_KEYS.anon)
  },
  events() {
    return harnessState.sink.events
  },
}
