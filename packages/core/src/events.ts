import { shortId } from './hash.js'
import type { FoggleEvent, FoggleSink } from './types.js'

export type EmitInput = Omit<FoggleEvent, 'id' | 'ts' | 'v'> &
  Partial<Pick<FoggleEvent, 'id' | 'ts' | 'v'>>

/**
 * Strips fields before an event leaves the device. Redaction is recorded on
 * the event so the pipeline can prove the privacy path ran.
 */
function isQueryField(field: string): boolean {
  return field === 'url.query' || field === 'route.query'
}

interface RedactionState {
  readonly event: Readonly<Record<string, unknown>>
  readonly removed: readonly string[]
}

function redactQuery(state: RedactionState): RedactionState {
  const route = state.event.route
  if (typeof route !== 'string' || !route.includes('?')) return state
  return {
    event: { ...state.event, route: route.split('?')[0] },
    removed: [...state.removed, 'route.query'],
  }
}

function redactField(state: RedactionState, field: string): RedactionState {
  if (isQueryField(field)) return redactQuery(state)
  if (!(field in state.event)) return state
  const { [field]: _dropped, ...rest } = state.event
  return {
    event: rest,
    removed: [...state.removed, field],
  }
}

function nonEmptyAnon(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  if (value.trim().length === 0) return undefined
  return value
}

/** Maps the two consent gates onto the sink hook: false drops, undefined strips anon. */
export function sinkConsentState(
  eventConsent: boolean,
  anonymousConsent: boolean,
): boolean | undefined {
  if (!eventConsent) return false
  if (!anonymousConsent) return undefined
  return true
}

function withoutAnon(event: FoggleEvent): FoggleEvent {
  if (event.anon === undefined) return event
  const { anon: _dropped, ...rest } = event
  return rest
}

export function redactEvent(event: FoggleEvent, fields: readonly string[] = []): FoggleEvent {
  const initial: RedactionState = {
    event: { ...event } as unknown as Record<string, unknown>,
    removed: [],
  }
  const { event: cleaned, removed } = fields.reduce(redactField, initial)
  if (removed.length === 0) return cleaned as unknown as FoggleEvent
  return {
    ...(cleaned as unknown as FoggleEvent),
    redacted: [...(event.redacted ?? []), ...removed],
  }
}

export interface EmitterOptions {
  sinks: FoggleSink[]
  sample?: number
  redact?: string[]
  now?: () => number
  random?: () => number
  maxBatch?: number
  /** Attached to every event so beacons join the widget audit for this build. */
  buildId?: string
  /**
   * Consent gate for event collection. When omitted, events are collected.
   * When false, events are neither buffered nor sent; anything already
   * buffered is discarded on the next flush. A function is read live, so a
   * consent management platform can flip it at any time.
   *
   * Anonymous ids are stricter: `anon` is attached only when consent is
   * explicit (`true`, or a function that returns `true`). Caller-supplied
   * `input.anon` cannot bypass that gate.
   */
  consent?: boolean | (() => boolean)
  /**
   * Optional anonymousId resolver. Used only when consent is explicit.
   * Caller-supplied `input.anon` is ignored unless that same gate is open.
   */
  anonymousId?: string | (() => string | undefined)
  /**
   * Explicit consent for anonymous ids. When omitted, falls back to `consent`
   * and treats omitted consent as not granted. Event collection still uses
   * `consent`, which defaults on.
   */
  anonymousConsent?: boolean | (() => boolean)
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

  const hasExplicitConsent = (): boolean => {
    const consent = opts.anonymousConsent ?? opts.consent
    if (typeof consent === 'function') return consent() === true
    return consent === true
  }

  const resolveAnon = (): string | undefined => {
    const anon = opts.anonymousId
    if (typeof anon === 'function') return anon()
    return anon
  }

  const currentSinkConsent = (): boolean | undefined =>
    sinkConsentState(hasConsent(), hasExplicitConsent())

  const notifySinks = (): void => {
    const consent = currentSinkConsent()
    opts.sinks.forEach((sink) => {
      sink.bindConsent?.(currentSinkConsent)
      sink.onConsentChange?.(consent)
    })
  }

  notifySinks()

  const emit = (input: EmitInput): boolean => {
    notifySinks()
    if (!hasConsent()) return false
    if (sample <= 0) return false
    if (sample < 1 && random() >= sample) return false
    const { anon: callerAnon, ...inputWithoutAnon } = input
    const anon = hasExplicitConsent()
      ? (nonEmptyAnon(callerAnon) ?? nonEmptyAnon(resolveAnon()))
      : undefined
    const event = redactEvent(
      {
        ...inputWithoutAnon,
        v: 1,
        id: input.id ?? `e_${shortId(now(), random())}`,
        ts: input.ts ?? now(),
        sampleRate: sample,
        ...(opts.buildId ? { buildId: opts.buildId } : {}),
        ...(anon ? { anon } : {}),
      },
      opts.redact,
    )
    buffer.push(event)
    if (buffer.length >= maxBatch) void flush()
    return true
  }

  const flush = async (): Promise<void> => {
    notifySinks()
    if (!hasConsent()) {
      buffer.length = 0
      return
    }
    if (!buffer.length) return
    const batch = buffer.splice(0, buffer.length)
    const outbound = hasExplicitConsent() ? batch : batch.map(withoutAnon)
    await Promise.all(
      opts.sinks
        .filter((sink) => sink.enabled?.() ?? true)
        .map((sink) => Promise.resolve(sink.send(outbound)).catch(() => undefined)),
    )
  }

  const start = (startOpts: { flushIntervalMs?: number } = {}): (() => void) => {
    if (!startOpts.flushIntervalMs || typeof setInterval === 'undefined') return () => undefined
    const timer = setInterval(() => void flush(), startOpts.flushIntervalMs)
    return () => clearInterval(timer)
  }

  return { emit, flush, start, pending: () => buffer.length }
}
