import { cloudSink } from './cloudSink.js'
import { createEmitter } from './events.js'
import type {
  FoggleClient,
  FoggleClientOptions,
  FoggleDomainAdapter,
  FoggleEventV2,
  FogglePrimitive,
  FoggleSink,
} from './types.js'
import { adapterMayRegister, isSafeEventName, sanitizeProperties } from './validate.js'

const RESERVED_ADAPTER_NAMES = new Set(['product-web'])

interface ClientRuntime {
  readonly adapters: readonly FoggleDomainAdapter[]
}

function registeredEventNames(adapters: readonly FoggleDomainAdapter[]): ReadonlySet<string> {
  return new Set(adapters.flatMap((adapter) => adapter.events.map((definition) => definition.event)))
}

function applyAdapterRedaction(
  adapters: readonly FoggleDomainAdapter[],
  event: FoggleEventV2,
): FoggleEventV2 {
  return adapters.reduce((current, adapter) => adapter.redact?.(current) ?? current, event)
}

function adapterRejects(adapter: FoggleDomainAdapter): boolean {
  return adapter.events.some(
    (definition) => !adapterMayRegister(adapter.name, definition.event, RESERVED_ADAPTER_NAMES),
  )
}

export function createFoggleClient(options: FoggleClientOptions): FoggleClient {
  const cloud = cloudSink({
    endpoint: options.endpoint,
    writeKey: options.writeKey,
    consent: options.consent,
    anonymousConsent: options.anonymousConsent,
  })
  const sinks: FoggleSink[] = [...(options.sinks ?? []), cloud]
  const emitter = createEmitter({
    sinks,
    consent: options.consent,
    anonymousConsent: options.anonymousConsent,
  })
  const runtime: { current: ClientRuntime } = { current: { adapters: [] } }

  const emitTracked = (event: string, properties?: Record<string, FogglePrimitive>): void => {
    if (!isSafeEventName(event)) return
    const known = registeredEventNames(runtime.current.adapters)
    if (known.size > 0 && !known.has(event)) return
    const cleaned = sanitizeProperties(properties as Record<string, unknown> | undefined)
    if (properties !== undefined && cleaned === undefined) return
    const draft: FoggleEventV2 = {
      id: 'e_pending',
      ts: 0,
      v: 2,
      event,
      ...(cleaned ? { properties: cleaned } : {}),
    }
    const redacted = applyAdapterRedaction(runtime.current.adapters, draft)
    emitter.emit({
      event: redacted.event,
      ...(redacted.properties ? { properties: redacted.properties } : {}),
      ...(redacted.redacted ? { redacted: redacted.redacted } : {}),
    })
  }

  const client: FoggleClient = {
    use(adapter: FoggleDomainAdapter): FoggleClient {
      if (adapterRejects(adapter)) {
        throw new Error(`adapter ${adapter.name} cannot register reserved $ event names`)
      }
      runtime.current = { adapters: [...runtime.current.adapters, adapter] }
      adapter.collectors?.forEach((collector) => {
        collector.start((event, properties) => emitTracked(event, properties))
      })
      return client
    },
    track(event: string, properties?: Record<string, FogglePrimitive>): void {
      emitTracked(event, properties)
    },
    flush(): Promise<void> {
      return emitter.flush()
    },
    dispose(): void {
      runtime.current.adapters.forEach((adapter) => {
        adapter.collectors?.forEach((collector) => collector.stop())
      })
      void emitter.flush()
      cloud.dispose()
    },
  }

  return client
}
