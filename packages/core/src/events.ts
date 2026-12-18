import { shortId } from './hash.js'
import type { FoggleEvent, FoggleSink } from './types.js'

export type EmitInput = Omit<FoggleEvent, 'id' | 'ts' | 'v'> &
  Partial<Pick<FoggleEvent, 'id' | 'ts' | 'v'>>

/**
 * Strips fields before an event leaves the device. Redaction is recorded on
 * the event so the pipeline can prove the privacy path ran.
 */
export function redactEvent(event: FoggleEvent, fields: string[] = []): FoggleEvent {
  const out: FoggleEvent = { ...event }
  const removed: string[] = []
  for (const field of fields) {
    if (field === 'url.query' || field === 'route.query') {
      if (out.route && out.route.includes('?')) {
        out.route = out.route.split('?')[0]
        removed.push('route.query')
      }
      continue
    }
    if (field in out) {
      delete (out as unknown as Record<string, unknown>)[field]
      removed.push(field)
    }
  }
  if (removed.length) out.redacted = [...(out.redacted ?? []), ...removed]
  return out
}

export interface EmitterOptions {
  sinks: FoggleSink[]
  sample?: number
  redact?: string[]
  now?: () => number
  random?: () => number
  maxBatch?: number
  /** Attached to every event so beacons join the attribution report for this build. */
  buildId?: string
  /**
   * Consent gate. When false, events are neither buffered nor sent; anything
   * already buffered is discarded on the next flush. A function is read live,
   * so a consent management platform can flip it at any time.
   */
  consent?: boolean | (() => boolean)
}

export interface Emitter {
  emit(input: EmitInput): boolean
  flush(): Promise<void>
  start(opts?: { flushIntervalMs?: number }): () => void
  pending(): number
}

export function createEmitter(opts: EmitterOptions): Emitter {
  const now = opts.now ?? Date.now
  const random = opts.random ?? Math.random
  const sample = opts.sample ?? 1
  const maxBatch = opts.maxBatch ?? 20
  const buffer: FoggleEvent[] = []

  const hasConsent = (): boolean => {
    const consent = opts.consent
    return typeof consent === 'function' ? consent() : consent !== false
  }

  const emit = (input: EmitInput): boolean => {
    if (!hasConsent()) return false
    if (sample <= 0) return false
    if (sample < 1 && random() >= sample) return false
    const event = redactEvent(
      {
        ...input,
        v: 1,
        id: input.id ?? `e_${shortId(now(), random())}`,
        ts: input.ts ?? now(),
        sampleRate: sample,
        ...(opts.buildId ? { buildId: opts.buildId } : {}),
      },
      opts.redact,
    )
    buffer.push(event)
    if (buffer.length >= maxBatch) void flush()
    return true
  }

  const flush = async (): Promise<void> => {
    if (!hasConsent()) {
      buffer.length = 0
      return
    }
    if (!buffer.length) return
    const batch = buffer.splice(0, buffer.length)
    await Promise.all(
      opts.sinks
        .filter((sink) => sink.enabled?.() ?? true)
        .map((sink) => Promise.resolve(sink.send(batch)).catch(() => undefined)),
    )
  }

  const start = (startOpts: { flushIntervalMs?: number } = {}): (() => void) => {
    if (!startOpts.flushIntervalMs || typeof setInterval === 'undefined') return () => undefined
    const timer = setInterval(() => void flush(), startOpts.flushIntervalMs)
    return () => clearInterval(timer)
  }

  return { emit, flush, start, pending: () => buffer.length }
}
