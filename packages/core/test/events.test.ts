import { describe, expect, it } from 'vitest'
import { createEmitter, redactEvent } from '../src/events.js'
import { memorySink } from '../src/sinks.js'
import type { FoggleEventV2 } from '../src/types.js'

const base: FoggleEventV2 = {
  id: 'e_1',
  ts: 1,
  v: 2,
  event: '$impression',
  properties: { route: '/home?token=secret', widget: 'a' },
}

describe('redaction', () => {
  it('removes named envelope fields and records the redaction', () => {
    const event = redactEvent({ ...base, user: 'raw@example.com' }, ['user'])
    expect(event.user).toBeUndefined()
    expect(event.redacted).toContain('user')
  })
})

describe('emitter', () => {
  it('sends a v2 batch to every enabled sink', async () => {
    const one = memorySink()
    const two = memorySink()
    const emitter = createEmitter({ sinks: [one, two] })
    emitter.emit({ event: '$impression', properties: { widget: 'a' } })
    await emitter.flush()
    expect(one.events).toHaveLength(1)
    expect(two.events).toHaveLength(1)
    expect(one.events[0]?.v).toBe(2)
    expect(one.events[0]?.event).toBe('$impression')
  })

  it('drops events when sampling says no', async () => {
    const sink = memorySink()
    const emitter = createEmitter({ sinks: [sink], sample: 0 })
    expect(emitter.emit({ event: '$impression' })).toBe(false)
    await emitter.flush()
    expect(sink.events).toHaveLength(0)
  })

  it('honours a disabled sink', async () => {
    const sink = { ...memorySink(), enabled: () => false }
    const emitter = createEmitter({ sinks: [sink] })
    emitter.emit({ event: '$impression' })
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
    expect(emitter.emit({ event: '$impression', properties: { widget: 'a' } })).toBe(true)
    await emitter.flush()
    expect(sink.events).toHaveLength(1)
    expect(sink.events[0]?.buildId).toBe('build-7')
    expect(sink.events[0]?.sampleRate).toBe(0.25)
  })

  it('drops sampled-out events without buffering', async () => {
    const sink = memorySink()
    const emitter = createEmitter({
      sinks: [sink],
      sample: 0.25,
      random: () => 0.9,
    })
    expect(emitter.emit({ event: '$impression' })).toBe(false)
    expect(emitter.pending()).toBe(0)
    await emitter.flush()
    expect(sink.events).toHaveLength(0)
  })

  it('neither buffers nor sends events without consent', async () => {
    const sink = memorySink()
    const emitter = createEmitter({ sinks: [sink], consent: false })
    expect(emitter.emit({ event: '$impression' })).toBe(false)
    expect(emitter.pending()).toBe(0)
    await emitter.flush()
    expect(sink.events).toHaveLength(0)
  })

  it('reads function consent live and discards the buffer when revoked', async () => {
    let consent = true
    const sink = memorySink()
    const emitter = createEmitter({ sinks: [sink], consent: () => consent })
    expect(emitter.emit({ event: '$impression' })).toBe(true)
    expect(emitter.pending()).toBe(1)

    consent = false
    await emitter.flush()
    expect(sink.events).toHaveLength(0)
    expect(emitter.pending()).toBe(0)
    expect(emitter.emit({ event: '$impression' })).toBe(false)

    consent = true
    expect(emitter.emit({ event: '$interaction' })).toBe(true)
    await emitter.flush()
    expect(sink.events).toHaveLength(1)
    expect(sink.events[0]?.event).toBe('$interaction')
  })

  it('rejects unknown $ event names and nested properties', () => {
    const sink = memorySink()
    const emitter = createEmitter({ sinks: [sink] })
    expect(emitter.emit({ event: '$custom' })).toBe(false)
    expect(emitter.emit({ event: 'pallet.scanned', properties: { warehouse: { nested: true } as unknown as string } })).toBe(
      false,
    )
  })
})
