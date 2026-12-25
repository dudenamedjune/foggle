import { describe, expect, it, vi } from 'vitest'
import { cloudSink } from '../src/cloudSink.js'
import { createEmitter } from '../src/events.js'
import { clearAnonymousId, getOrCreateSessionId, resolveAnonymousId } from '../src/identity.js'
import { memorySink } from '../src/sinks.js'
import { STORAGE_KEYS, memoryStorage, sessionStorageSafe } from '../src/storage.js'
import type { FoggleEvent } from '../src/types.js'

function readPostedEvents(call: readonly unknown[]): readonly FoggleEvent[] {
  const init = call[1] as RequestInit
  const parsed = JSON.parse(String(init.body)) as { events: FoggleEvent[] }
  return parsed.events
}

describe('sessionStorage-backed session id', () => {
  it('persists the same session id across repeated calls against shared storage', () => {
    const storage = memoryStorage()
    const first = getOrCreateSessionId(storage, STORAGE_KEYS.session, () => 'uuid-1')
    const second = getOrCreateSessionId(storage, STORAGE_KEYS.session, () => 'uuid-2')

    expect(first).toBe('s_uuid-1')
    expect(second).toBe('s_uuid-1')
    expect(storage.get(STORAGE_KEYS.session)).toBe('s_uuid-1')
  })

  it('falls back to in-memory storage safely in SSR / node environments', () => {
    const storage = sessionStorageSafe()
    const first = getOrCreateSessionId(storage, STORAGE_KEYS.session, () => 'ssr-1')
    const second = getOrCreateSessionId(storage, STORAGE_KEYS.session, () => 'ssr-2')

    expect(first).toBe('s_ssr-1')
    expect(second).toBe('s_ssr-1')
  })
})

describe('consent-gated anonymousId', () => {
  it('is omitted and not persisted when consent is false', () => {
    const storage = memoryStorage()
    const anon = resolveAnonymousId({ consent: false, storage, randomUuid: () => 'anon-1' })

    expect(anon).toBeUndefined()
    expect(storage.get(STORAGE_KEYS.anon)).toBeUndefined()
  })

  it('is generated and persisted when consent is granted, then cleared on revoke', () => {
    const storage = memoryStorage()
    const first = resolveAnonymousId({ consent: true, storage, randomUuid: () => 'anon-1' })
    const second = resolveAnonymousId({ consent: true, storage, randomUuid: () => 'anon-2' })

    expect(first).toBe('a_anon-1')
    expect(second).toBe('a_anon-1')
    expect(storage.get(STORAGE_KEYS.anon)).toBe('a_anon-1')

    const revoked = resolveAnonymousId({ consent: false, storage, randomUuid: () => 'anon-3' })
    expect(revoked).toBeUndefined()
    expect(storage.get(STORAGE_KEYS.anon)).toBeUndefined()

    const regranted = resolveAnonymousId({ consent: true, storage, randomUuid: () => 'anon-4' })
    expect(regranted).toBe('a_anon-4')

    clearAnonymousId(storage)
    expect(storage.get(STORAGE_KEYS.anon)).toBeUndefined()
  })

  it('attaches anon on emitted events only when consent is granted and honors redaction', async () => {
    const storage = memoryStorage()
    const grantedSink = memorySink()
    const grantedEmitter = createEmitter({
      sinks: [grantedSink],
      consent: true,
      anonymousId: () => resolveAnonymousId({ consent: true, storage, randomUuid: () => 'anon-live' }),
    })

    grantedEmitter.emit({ event: '$impression', properties: { widget: 'a' } })
    await grantedEmitter.flush()
    expect(grantedSink.events).toHaveLength(1)
    expect(grantedSink.events[0].anon).toBe('a_anon-live')

    expect(resolveAnonymousId({ consent: false, storage })).toBeUndefined()
    expect(storage.get(STORAGE_KEYS.anon)).toBeUndefined()

    const deniedSink = memorySink()
    const deniedEmitter = createEmitter({
      sinks: [deniedSink],
      consent: true,
      anonymousId: () => resolveAnonymousId({ consent: false, storage, randomUuid: () => 'anon-denied' }),
    })
    deniedEmitter.emit({ event: '$impression', properties: { widget: 'a' } })
    await deniedEmitter.flush()
    expect(deniedSink.events[0].anon).toBeUndefined()

    const redactedSink = memorySink()
    const redactedEmitter = createEmitter({
      sinks: [redactedSink],
      consent: true,
      redact: ['anon'],
      anonymousId: () => 'a_redacted',
    })
    redactedEmitter.emit({ event: '$impression', properties: { widget: 'a' } })
    await redactedEmitter.flush()
    expect(redactedSink.events[0].anon).toBeUndefined()
    expect(redactedSink.events[0].redacted).toContain('anon')
  })

  it('drops caller-supplied anon when consent is false or omitted', async () => {
    const omittedSink = memorySink()
    const omittedEmitter = createEmitter({
      sinks: [omittedSink],
      anonymousId: () => 'a_from-resolver',
    })
    omittedEmitter.emit({ event: '$impression', properties: { widget: 'a' }, anon: 'a_caller' })
    await omittedEmitter.flush()
    expect(omittedSink.events).toHaveLength(1)
    expect(omittedSink.events[0].anon).toBeUndefined()

    const deniedSink = memorySink()
    const deniedEmitter = createEmitter({
      sinks: [deniedSink],
      consent: false,
      anonymousId: () => 'a_from-resolver',
    })
    expect(deniedEmitter.emit({ event: '$impression', properties: { widget: 'a' }, anon: 'a_caller' })).toBe(false)
    await deniedEmitter.flush()
    expect(deniedSink.events).toHaveLength(0)

    const grantedSink = memorySink()
    const grantedEmitter = createEmitter({
      sinks: [grantedSink],
      consent: true,
    })
    grantedEmitter.emit({ event: '$impression', properties: { widget: 'a' }, anon: 'a_caller' })
    await grantedEmitter.flush()
    expect(grantedSink.events[0].anon).toBe('a_caller')
  })

  it('strips buffered anon when consent changes from true to omitted before flush', async () => {
    const storage = memoryStorage()
    const consentCell = { explicit: true as boolean | undefined }
    const sink = memorySink()
    const emitter = createEmitter({
      sinks: [sink],
      consent: () => consentCell.explicit !== false,
      anonymousConsent: () => consentCell.explicit === true,
      anonymousId: () =>
        resolveAnonymousId({
          consent: consentCell.explicit === true,
          storage,
          randomUuid: () => 'anon-buffer',
        }),
    })

    emitter.emit({ event: '$impression', properties: { widget: 'a' } })
    expect(emitter.pending()).toBe(1)
    expect(storage.get(STORAGE_KEYS.anon)).toBe('a_anon-buffer')

    consentCell.explicit = undefined
    expect(resolveAnonymousId({ consent: consentCell.explicit === true, storage })).toBeUndefined()
    await emitter.flush()

    expect(sink.events).toHaveLength(1)
    expect(sink.events[0].anon).toBeUndefined()
    expect(storage.get(STORAGE_KEYS.anon)).toBeUndefined()
  })

  it('does not mint anon for non-boolean truthy consent values', () => {
    const storage = memoryStorage()
    const anon = resolveAnonymousId({
      consent: 1 as unknown as boolean,
      storage,
      randomUuid: () => 'anon-truthy',
    })
    expect(anon).toBeUndefined()
    expect(storage.get(STORAGE_KEYS.anon)).toBeUndefined()
  })

  it('ignores non-string caller anon even when consent is true', async () => {
    const sink = memorySink()
    const emitter = createEmitter({
      sinks: [sink],
      consent: true,
    })
    emitter.emit({ event: '$impression', properties: { widget: 'a' }, anon: 12 as unknown as string })
    await emitter.flush()
    expect(sink.events[0].anon).toBeUndefined()
  })

  it('ignores whitespace-only caller anon even when consent is true', async () => {
    const sink = memorySink()
    const emitter = createEmitter({
      sinks: [sink],
      consent: true,
    })
    emitter.emit({ event: '$impression', properties: { widget: 'a' }, anon: '   ' })
    await emitter.flush()
    expect(sink.events[0].anon).toBeUndefined()
  })

  it('binds live consent so a direct cloudSink flush strips or drops without another emit', async () => {
    const stripConsent = { value: true as boolean | undefined }
    const fetchStrip = vi.fn(async () => new Response('{"accepted":1}', { status: 202 }))
    const stripSink = cloudSink({
      endpoint: 'https://in.foggle.dev/v1/events',
      writeKey: 'test-write-key',
      flushIntervalMs: 60_000,
      fetchImpl: fetchStrip,
      autoFlushOnUnload: false,
    })
    const stripEmitter = createEmitter({
      sinks: [stripSink],
      consent: () => stripConsent.value !== false,
      anonymousConsent: () => stripConsent.value === true,
      anonymousId: () => 'a_direct',
    })
    stripEmitter.emit({ event: '$impression', properties: { widget: 'a' } })
    await stripEmitter.flush()
    expect(stripSink.pending()).toBe(1)

    stripConsent.value = undefined
    await stripSink.flush()
    expect(fetchStrip).toHaveBeenCalledTimes(1)
    expect(readPostedEvents(fetchStrip.mock.calls[0]).every((event) => event.anon === undefined)).toBe(
      true,
    )
    stripSink.dispose()

    const dropConsent = { value: true as boolean | undefined }
    const fetchDrop = vi.fn(async () => new Response('{"accepted":1}', { status: 202 }))
    const dropSink = cloudSink({
      endpoint: 'https://in.foggle.dev/v1/events',
      writeKey: 'test-write-key',
      flushIntervalMs: 60_000,
      fetchImpl: fetchDrop,
      autoFlushOnUnload: false,
    })
    const dropEmitter = createEmitter({
      sinks: [dropSink],
      consent: () => dropConsent.value !== false,
      anonymousConsent: () => dropConsent.value === true,
      anonymousId: () => 'a_direct',
    })
    dropEmitter.emit({ event: '$impression', properties: { widget: 'a' } })
    await dropEmitter.flush()
    expect(dropSink.pending()).toBe(1)

    dropConsent.value = false
    await dropSink.flush()
    expect(dropSink.pending()).toBe(0)
    expect(fetchDrop).not.toHaveBeenCalled()
    dropSink.dispose()
  })
})
