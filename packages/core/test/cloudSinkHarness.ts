import { cloudSink } from '../src/cloudSink.js'
import type { FoggleEvent } from '../src/types.js'

const sink = cloudSink({
  endpoint: 'https://in.foggle.test/v1/events',
  writeKey: 'test-write-key',
  flushIntervalMs: 60_000,
})

function sampleEvent(id: string): FoggleEvent {
  return {
    id,
    ts: 1_700_000_000_000,
    v: 2,
    event: '$impression',
    properties: { widget: 'a' },
  }
}

window.foggleCloud = {
  async queueEvents() {
    await sink.send([sampleEvent('e_1'), sampleEvent('e_2')])
  },
  hidePage() {
    window.dispatchEvent(new Event('pagehide'))
  },
  pending() {
    return sink.pending()
  },
}
