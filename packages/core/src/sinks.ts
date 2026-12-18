import type { FoggleEvent, FoggleSink } from './types.js'

export interface MemorySink extends FoggleSink {
  events: FoggleEvent[]
  clear(): void
}

export function memorySink(): MemorySink {
  const events: FoggleEvent[] = []
  return {
    events,
    send(batch) {
      events.push(...batch)
    },
    clear() {
      events.length = 0
    },
  }
}

/** Sends batches to an HTTP endpoint with keepalive, so unload does not drop them. */
export function httpSink(url: string, fetchImpl: typeof fetch = fetch): FoggleSink {
  return {
    async send(batch) {
      await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ events: batch }),
        keepalive: true,
      })
    },
  }
}

/** Uses sendBeacon when available, falling back to keepalive fetch. */
export function beaconSink(url: string): FoggleSink {
  const http = httpSink(url)
  return {
    async send(batch) {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([JSON.stringify({ events: batch })], { type: 'application/json' })
        if (navigator.sendBeacon(url, blob)) return
      }
      await http.send(batch)
    },
  }
}

export function consoleSink(prefix = '[foggle]'): FoggleSink {
  return {
    send(batch) {
      // eslint-disable-next-line no-console
      console.debug(prefix, batch)
    },
  }
}
