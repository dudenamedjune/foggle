import type { FoggleEvent, FoggleSink } from './types.js'

export type CloudSinkContentType = 'text/plain' | 'application/json'
export type CloudSinkOverflowPolicy = 'drop-oldest' | 'drop-newest'

export interface CloudSinkOptions {
  readonly endpoint: string
  readonly writeKey: string
  /**
   * Allow `http://localhost` and `http://127.0.0.1` for local development.
   * Remote endpoints must use `https:`. Default: false.
   */
  readonly allowInsecureLocalhost?: boolean
  /** Max events per HTTP or sendBeacon request. Default: 20. */
  readonly maxBatchSize?: number
  /** Max queued events before deterministic drop. Default: 200. */
  readonly maxQueueSize?: number
  /** Which events to drop when the queue exceeds maxQueueSize. Default: 'drop-oldest'. */
  readonly overflowPolicy?: CloudSinkOverflowPolicy
  /** Optional interval flush in ms. When omitted, send() flushes immediately in bounded chunks. */
  readonly flushIntervalMs?: number
  /** Max retry attempts on network errors, 5xx, or 429 (never retries 3xx or other 4xx). Default: 3. */
  readonly maxRetries?: number
  /** Base exponential backoff delay in ms. Default: 250. */
  readonly retryBaseDelayMs?: number
  /**
   * Request Content-Type. Defaults to 'text/plain' so cross-origin POSTs avoid
   * CORS preflight OPTIONS requests against Lambda Function URLs.
   */
  readonly contentType?: CloudSinkContentType
  /** Automatically flush via sendBeacon on pagehide and hidden visibilitychange. Default: true. */
  readonly autoFlushOnUnload?: boolean
  readonly fetchImpl?: typeof fetch
  readonly beaconImpl?: (url: string, data?: BodyInit | null) => boolean
  readonly sleepImpl?: (ms: number) => Promise<void>
  readonly enabled?: () => boolean
  readonly onDrop?: (droppedCount: number) => void
  readonly onError?: (error: unknown, batch: readonly FoggleEvent[]) => void
  readonly onFlush?: (sentCount: number) => void
}

export interface CloudSinkFlushOptions {
  readonly useBeacon?: boolean
}

export interface CloudSink extends FoggleSink {
  send(batch: FoggleEvent[]): Promise<void>
  flush(options?: CloudSinkFlushOptions): Promise<void>
  dispose(): void
  pending(): number
}

const DEFAULT_MAX_BATCH_SIZE = 20
const DEFAULT_MAX_QUEUE_SIZE = 200
const DEFAULT_MAX_RETRIES = 3
const DEFAULT_RETRY_BASE_DELAY_MS = 250
const MAX_RETRY_DELAY_MS = 10_000

function clampPositiveInt(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback
  return Math.max(1, Math.floor(value))
}

function clampNonNegativeInt(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback
  return Math.max(0, Math.floor(value))
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function trimQueue(
  queue: readonly FoggleEvent[],
  maxQueueSize: number,
  policy: CloudSinkOverflowPolicy,
): { readonly kept: readonly FoggleEvent[]; readonly dropped: number } {
  const overflow = queue.length - maxQueueSize
  if (overflow <= 0) return { kept: queue, dropped: 0 }
  switch (policy) {
    case 'drop-oldest':
      return { kept: queue.slice(overflow), dropped: overflow }
    case 'drop-newest':
      return { kept: queue.slice(0, maxQueueSize), dropped: overflow }
    default: {
      const exhaustive: never = policy
      return exhaustive
    }
  }
}

function chunkEvents(
  events: readonly FoggleEvent[],
  maxBatchSize: number,
): readonly (readonly FoggleEvent[])[] {
  const chunkCount = Math.ceil(events.length / maxBatchSize)
  return Array.from({ length: chunkCount }, (_, index) =>
    events.slice(index * maxBatchSize, (index + 1) * maxBatchSize),
  )
}

function serializePayload(writeKey: string, events: readonly FoggleEvent[]): string {
  return JSON.stringify({ writeKey, events })
}

function isLocalHttpHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

function parseEndpoint(endpoint: string): URL {
  try {
    return new URL(endpoint)
  } catch {
    throw new Error('foggle cloudSink endpoint must be an absolute https:// URL')
  }
}

function assertSafeEndpoint(
  endpoint: string,
  writeKey: string,
  allowInsecureLocalhost: boolean,
): string {
  const parsed = parseEndpoint(endpoint)
  if (parsed.searchParams.has('k') || parsed.searchParams.has('writeKey')) {
    throw new Error('foggle cloudSink writeKey must stay in the JSON body, never the URL')
  }
  if (writeKey.length > 0 && endpoint.includes(writeKey)) {
    throw new Error('foggle cloudSink writeKey must stay in the JSON body, never the URL')
  }
  if (parsed.protocol === 'https:') return endpoint
  if (parsed.protocol === 'http:' && allowInsecureLocalhost && isLocalHttpHost(parsed.hostname)) {
    return endpoint
  }
  throw new Error('foggle cloudSink requires an https:// endpoint')
}

function resolveBeaconFn(
  custom?: (url: string, data?: BodyInit | null) => boolean,
): ((url: string, data?: BodyInit | null) => boolean) | undefined {
  if (custom) return custom
  if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') {
    return undefined
  }
  return (url, data) => navigator.sendBeacon(url, data)
}

function isRetryableStatus(status: number): boolean {
  return status >= 500 || status === 429
}

interface DeliveryDeps {
  readonly url: string
  readonly writeKey: string
  readonly contentType: CloudSinkContentType
  readonly maxRetries: number
  readonly retryBaseDelayMs: number
  readonly fetchImpl: typeof fetch
  readonly sleepImpl: (ms: number) => Promise<void>
  readonly isDisposed: () => boolean
}

class DeliveryError extends Error {
  readonly retryable: boolean

  constructor(message: string, retryable: boolean, cause: unknown) {
    super(message, { cause })
    this.retryable = retryable
  }
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === 'string' ? error : 'unknown delivery error'
}

async function sendWithRetry(
  chunk: readonly FoggleEvent[],
  deps: DeliveryDeps,
  attempt: number,
): Promise<void> {
  if (deps.isDisposed()) throw new DeliveryError('foggle cloudSink disposed', false, undefined)
  const body = serializePayload(deps.writeKey, chunk)
  const giveUp = (error: unknown, retryable: boolean): DeliveryError =>
    new DeliveryError(describeError(error), retryable, error)

  const retry = async (error: unknown): Promise<void> => {
    if (deps.isDisposed()) throw giveUp(error, false)
    if (attempt >= deps.maxRetries) throw giveUp(error, true)
    const delay = Math.min(MAX_RETRY_DELAY_MS, deps.retryBaseDelayMs * 2 ** attempt)
    await deps.sleepImpl(delay)
    if (deps.isDisposed()) throw giveUp(error, false)
    return sendWithRetry(chunk, deps, attempt + 1)
  }

  try {
    const response = await deps.fetchImpl(deps.url, {
      method: 'POST',
      headers: { 'content-type': deps.contentType },
      body,
      keepalive: true,
      redirect: 'error',
    })
    if (response.ok || deps.isDisposed()) return
    const statusError = new Error(`foggle cloudSink HTTP ${response.status}`)
    if (!isRetryableStatus(response.status)) throw giveUp(statusError, false)
    return retry(statusError)
  } catch (error) {
    if (error instanceof DeliveryError) throw error
    return retry(error)
  }
}

function tryBeaconChunk(
  chunk: readonly FoggleEvent[],
  url: string,
  writeKey: string,
  contentType: CloudSinkContentType,
  beaconFn?: (url: string, data?: BodyInit | null) => boolean,
): boolean {
  if (!beaconFn) return false
  const body = serializePayload(writeKey, chunk)
  const payload = typeof Blob !== 'undefined' ? new Blob([body], { type: contentType }) : body
  try {
    return beaconFn(url, payload)
  } catch {
    return false
  }
}

async function deliverInOrder(
  chunks: readonly (readonly FoggleEvent[])[],
  deliver: (chunk: readonly FoggleEvent[]) => Promise<void>,
  isDisposed: () => boolean,
): Promise<void> {
  await chunks.reduce<Promise<void>>(async (pending, chunk) => {
    await pending
    if (isDisposed()) return
    await deliver(chunk)
  }, Promise.resolve())
}

/** Isolated mutable buffer for the sink's queue, timers, and unload listeners. */
function createSinkRuntime() {
  const cell = {
    queue: [] as readonly FoggleEvent[],
    disposed: false,
    activeFlush: undefined as Promise<void> | undefined,
  }
  return {
    readQueue: () => cell.queue,
    replaceQueue: (next: readonly FoggleEvent[]) => {
      cell.queue = next
    },
    isDisposed: () => cell.disposed,
    markDisposed: () => {
      cell.disposed = true
      cell.queue = []
    },
    readActiveFlush: () => cell.activeFlush,
    replaceActiveFlush: (next: Promise<void> | undefined) => {
      cell.activeFlush = next
    },
  }
}

/**
 * Bounded, CORS-safe cloud telemetry sink for Foggle ingest endpoints.
 * Passes the public write key only in the JSON body ({ writeKey, events }),
 * never in the URL or request headers, so it stays out of URLs, proxies, and
 * access logs. Endpoints must use https:, except opted-in local http://localhost
 * during development. No request is sent until events are queued.
 * sendBeacon carries the same body as a text/plain Blob.
 */
export function cloudSink(options: CloudSinkOptions): CloudSink {
  const url = assertSafeEndpoint(
    options.endpoint,
    options.writeKey,
    options.allowInsecureLocalhost === true,
  )
  const maxBatchSize = clampPositiveInt(options.maxBatchSize, DEFAULT_MAX_BATCH_SIZE)
  const maxQueueSize = clampPositiveInt(options.maxQueueSize, DEFAULT_MAX_QUEUE_SIZE)
  const overflowPolicy = options.overflowPolicy ?? 'drop-oldest'
  const maxRetries = clampNonNegativeInt(options.maxRetries, DEFAULT_MAX_RETRIES)
  const retryBaseDelayMs = clampNonNegativeInt(options.retryBaseDelayMs, DEFAULT_RETRY_BASE_DELAY_MS)
  const contentType: CloudSinkContentType = options.contentType ?? 'text/plain'
  const fetchImpl = options.fetchImpl ?? fetch
  const sleepImpl = options.sleepImpl ?? defaultSleep
  const beaconFn = resolveBeaconFn(options.beaconImpl)
  const bufferedByInterval = (options.flushIntervalMs ?? 0) > 0
  const runtime = createSinkRuntime()

  const deliveryDeps: DeliveryDeps = {
    url,
    writeKey: options.writeKey,
    contentType,
    maxRetries,
    retryBaseDelayMs,
    fetchImpl,
    sleepImpl,
    isDisposed: runtime.isDisposed,
  }

  const deliverChunk = async (
    chunk: readonly FoggleEvent[],
    useBeacon: boolean,
  ): Promise<void> => {
    if (runtime.isDisposed()) return
    if (useBeacon && tryBeaconChunk(chunk, url, options.writeKey, contentType, beaconFn)) {
      options.onFlush?.(chunk.length)
      return
    }
    try {
      await sendWithRetry(chunk, deliveryDeps, 0)
      options.onFlush?.(chunk.length)
    } catch (error) {
      options.onError?.(error, chunk)
    }
  }

  const drainQueue = async (useBeacon: boolean): Promise<void> => {
    if (runtime.readQueue().length === 0) return
    const snapshot = runtime.readQueue()
    runtime.replaceQueue([])
    await deliverInOrder(
      chunkEvents(snapshot, maxBatchSize),
      (chunk) => deliverChunk(chunk, useBeacon),
      runtime.isDisposed,
    )
    if (runtime.isDisposed()) return
    if (runtime.readQueue().length === 0) return
    await drainQueue(useBeacon)
  }

  const flush = (flushOptions: CloudSinkFlushOptions = {}): Promise<void> => {
    if (runtime.isDisposed()) return Promise.resolve()
    if (runtime.readQueue().length === 0) return runtime.readActiveFlush() ?? Promise.resolve()
    const useBeacon = flushOptions.useBeacon === true
    if (useBeacon) return drainQueue(true)
    const current = runtime.readActiveFlush()
    if (current) return current
    const run = drainQueue(false).finally(() => {
      runtime.replaceActiveFlush(undefined)
    })
    runtime.replaceActiveFlush(run)
    return run
  }

  const send = async (batch: FoggleEvent[]): Promise<void> => {
    if (runtime.isDisposed() || batch.length === 0) return
    const combined = [...runtime.readQueue(), ...batch]
    const trimmed = trimQueue(combined, maxQueueSize, overflowPolicy)
    runtime.replaceQueue(trimmed.kept)
    if (trimmed.dropped > 0) options.onDrop?.(trimmed.dropped)
    if (!bufferedByInterval || runtime.readQueue().length >= maxBatchSize) {
      await flush()
    }
  }

  const timer =
    bufferedByInterval && typeof setInterval !== 'undefined'
      ? setInterval(() => {
          void flush()
        }, options.flushIntervalMs)
      : undefined

  const autoFlush = options.autoFlushOnUnload !== false
  const onPageHide = (): void => {
    void flush({ useBeacon: true })
  }
  const onVisibilityChange = (): void => {
    if (typeof document === 'undefined') return
    if (document.visibilityState !== 'hidden') return
    void flush({ useBeacon: true })
  }

  if (autoFlush && typeof window !== 'undefined') {
    window.addEventListener('pagehide', onPageHide)
  }
  if (autoFlush && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange)
  }

  const dispose = (): void => {
    if (runtime.isDisposed()) return
    runtime.markDisposed()
    if (timer !== undefined) clearInterval(timer)
    if (autoFlush && typeof window !== 'undefined') {
      window.removeEventListener('pagehide', onPageHide)
    }
    if (autoFlush && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }

  return {
    send,
    flush,
    dispose,
    pending: () => runtime.readQueue().length,
    ...(options.enabled ? { enabled: options.enabled } : {}),
  }
}
