import { describe, expect, it } from 'vitest'
import { createEmitter, redactEvent } from '../src/events.js'
import { memorySink } from '../src/sinks.js'
import type { FoggleEvent } from '../src/types.js'

const base: FoggleEvent = {
  id: 'e1',
  ts: 1,
  v: 1,
  kind: 'impression',
  route: '/home?token=secret',
  widget: 'a',
}

describe('redaction', () => {
  it('strips route query strings and records the redaction', () => {
    const event = redactEvent(base, ['url.query'])
    expect(event.route).toBe('/home')
    expect(event.redacted).toContain('route.query')
  })

  it('removes named fields', () => {
    const event = redactEvent({ ...base, user: 'raw@example.com' }, ['user'])
    expect(event.user).toBeUndefined()
    expect(event.redacted).toContain('user')
  })
})

describe('emitter', () => {
  it('sends a batch to every enabled sink', async () => {
    const one = memorySink()
    const two = memorySink()
    const emitter = createEmitter({ sinks: [one, two], redact: ['url.query'] })
    emitter.emit({ kind: 'impression', route: '/home?token=secret', widget: 'a' })
    await emitter.flush()
    expect(one.events).toHaveLength(1)
    expect(two.events).toHaveLength(1)
    expect(one.events[0].route).toBe('/home')
  })

  it('drops events when sampling says no', async () => {
    const sink = memorySink()
    const emitter = createEmitter({ sinks: [sink], sample: 0 })
    expect(emitter.emit({ kind: 'impression' })).toBe(false)
    await emitter.flush()
    expect(sink.events).toHaveLength(0)
  })

  it('honours a disabled sink', async () => {
    const sink = { ...memorySink(), enabled: () => false }
    const emitter = createEmitter({ sinks: [sink] })
    emitter.emit({ kind: 'impression' })
    await emitter.flush()
    expect(sink.events).toHaveLength(0)
  })

  it('attaches buildId and sampleRate to every event', async () => {
    const sink = memorySink()
    const emitter = createEmitter({
      sinks: [sink],
      buildId: 'build-7',
      sample: 0.25,
      random: () => 0.1,
    })
    expect(emitter.emit({ kind: 'impression', widget: 'a' })).toBe(true)
    await emitter.flush()
    expect(sink.events).toHaveLength(1)
    expect(sink.events[0].buildId).toBe('build-7')
    expect(sink.events[0].sampleRate).toBe(0.25)
  })

  it('drops sampled-out events without buffering', async () => {
    const sink = memorySink()
    const emitter = createEmitter({
      sinks: [sink],
      sample: 0.25,
      random: () => 0.9,
    })
    expect(emitter.emit({ kind: 'impression' })).toBe(false)
    expect(emitter.pending()).toBe(0)
    await emitter.flush()
    expect(sink.events).toHaveLength(0)
  })

  it('neither buffers nor sends events without consent', async () => {
    const sink = memorySink()
    const emitter = createEmitter({ sinks: [sink], consent: false })
    expect(emitter.emit({ kind: 'impression' })).toBe(false)
    expect(emitter.pending()).toBe(0)
    await emitter.flush()
    expect(sink.events).toHaveLength(0)
  })

  it('reads function consent live and discards the buffer when revoked', async () => {
    let consent = true
    const sink = memorySink()
    const emitter = createEmitter({ sinks: [sink], consent: () => consent })
    expect(emitter.emit({ kind: 'impression' })).toBe(true)
    expect(emitter.pending()).toBe(1)

    consent = false
    await emitter.flush()
    expect(sink.events).toHaveLength(0)
    expect(emitter.pending()).toBe(0)
    expect(emitter.emit({ kind: 'impression' })).toBe(false)

    consent = true
    expect(emitter.emit({ kind: 'interaction' })).toBe(true)
    await emitter.flush()
    expect(sink.events).toHaveLength(1)
    expect(sink.events[0].kind).toBe('interaction')
  })
})
