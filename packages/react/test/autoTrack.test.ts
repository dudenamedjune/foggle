import { describe, expect, it } from 'vitest'
import {
  describeEnvironment,
  describeInteraction,
  describeWidget,
  isEngagementEvent,
  isNativeActivation,
  resolveAutoTrack,
  stripQuery,
} from '../src/autoTrack.js'
import type { InteractionTarget } from '../src/autoTrack.js'

/** Minimal DOM stand-in: enough of Element for the pure descriptor helpers. */
class FakeTarget implements InteractionTarget {
  tagName: string
  private attrs: Record<string, string>
  private classes: string[]
  parent?: FakeTarget

  constructor(
    tagName: string,
    attrs: Record<string, string> = {},
    parent?: FakeTarget,
  ) {
    this.tagName = tagName.toUpperCase()
    this.attrs = attrs
    this.parent = parent
    this.classes = (attrs.class ?? '').split(/\s+/).filter(Boolean)
  }

  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null
  }

  private matches(selector: string): boolean {
    const parts = selector.trim().match(/^([a-z]*)((?:[.#][\w-]+|\[[^\]=]+\])*)$/i)
    if (!parts) return false
    const [, tag, rest] = parts
    if (tag && this.tagName !== tag.toUpperCase()) return false
    for (const token of rest.match(/[.#][\w-]+|\[[^\]]+\]/g) ?? []) {
      if (token.startsWith('.')) {
        if (!this.classes.includes(token.slice(1))) return false
      } else {
        const attr = token.slice(1, -1)
        if (this.getAttribute(attr) === null) return false
      }
    }
    return true
  }

  closest(selector: string): InteractionTarget | null {
    const list = selector.split(',').map((s) => s.trim())
    for (let node: FakeTarget | undefined = this; node; node = node.parent) {
      if (list.some((sel) => node!.matches(sel))) return node
    }
    return null
  }
}

describe('resolveAutoTrack', () => {
  it('keeps the original behavior by default: clicks only, no context', () => {
    expect(resolveAutoTrack()).toEqual({
      events: ['click'],
      detail: false,
      env: false,
      actions: {},
      dwell: false,
    })
    expect(resolveAutoTrack(true)).toEqual({
      events: ['click'],
      detail: false,
      env: false,
      actions: {},
      dwell: false,
    })
  })

  it('disables every capture when false', () => {
    expect(resolveAutoTrack(false)).toEqual({
      events: [],
      detail: false,
      env: false,
      actions: {},
      dwell: false,
    })
  })

  it('merges clicks, keyboard and explicit event types without duplicates', () => {
    expect(resolveAutoTrack({ keyboard: true, events: ['dblclick', 'click', 'submit'] })).toEqual({
      events: ['click', 'keydown', 'dblclick', 'submit'],
      detail: false,
      env: false,
      actions: {},
      dwell: false,
    })
    expect(resolveAutoTrack({ clicks: false })).toEqual({
      events: [],
      detail: false,
      env: false,
      actions: {},
      dwell: false,
    })
  })

  it('turns on detail and env independently', () => {
    expect(resolveAutoTrack({ detail: true }).detail).toBe(true)
    expect(resolveAutoTrack({ env: true }).env).toBe(true)
    expect(resolveAutoTrack({ detail: true }).env).toBe(false)
  })

  it('passes the action map through', () => {
    const actions = { '.wallet-transfer': 'wallet.transfer.open' }
    expect(resolveAutoTrack({ actions }).actions).toBe(actions)
  })

  it('keeps dwell capture off unless it is opted in', () => {
    expect(resolveAutoTrack().dwell).toBe(false)
    expect(resolveAutoTrack({ dwell: true }).dwell).toBe(true)
    expect(resolveAutoTrack({ dwell: false }).dwell).toBe(false)
  })
})

describe('isEngagementEvent', () => {
  it('counts activation types as engagement and stream types as activity', () => {
    for (const type of ['click', 'dblclick', 'keydown', 'submit', 'change']) {
      expect(isEngagementEvent(type)).toBe(true)
    }
    for (const type of ['pointerdown', 'focusin', 'scroll', 'input']) {
      expect(isEngagementEvent(type)).toBe(false)
    }
  })
})

describe('stripQuery', () => {
  it('keeps origin and path, drops query and hash', () => {
    expect(stripQuery('https://app.example.com/home?email=a@b.c#top')).toBe(
      'https://app.example.com/home',
    )
  })

  it('falls back to a simple split for relative or invalid urls', () => {
    expect(stripQuery('/home?x=1#y')).toBe('/home')
  })
})

describe('describeEnvironment', () => {
  it('emits only the fields it was given', () => {
    expect(describeEnvironment({})).toEqual({})
    expect(
      describeEnvironment({
        userAgent: 'UA/1.0',
        platform: 'macOS',
        language: 'en-US',
        viewport: { width: 1440, height: 900 },
        url: 'http://localhost:5173/home?token=secret',
      }),
    ).toEqual({
      userAgent: 'UA/1.0',
      platform: 'macOS',
      language: 'en-US',
      viewport: '1440x900',
      url: 'http://localhost:5173/home',
    })
  })
})

describe('describeWidget', () => {
  it('uses the label, component and description when present', () => {
    expect(
      describeWidget(
        { id: 'wallet.balance', label: 'Wallet balance', description: 'Balance and actions' },
        'WalletBalance',
      ),
    ).toEqual({
      widgetName: 'Wallet balance',
      component: 'WalletBalance',
      description: 'Balance and actions',
    })
  })

  it('falls back to the id and omits missing fields', () => {
    expect(describeWidget({ id: 'help.link' })).toEqual({ widgetName: 'help.link' })
  })
})

describe('isNativeActivation', () => {
  it('is true inside elements that already emit a click on Enter', () => {
    const button = new FakeTarget('button')
    expect(isNativeActivation(new FakeTarget('span', {}, button))).toBe(true)
    const link = new FakeTarget('a', { href: '/wallet' })
    expect(isNativeActivation(new FakeTarget('span', {}, link))).toBe(true)
  })

  it('is false for plain containers', () => {
    const div = new FakeTarget('div')
    expect(isNativeActivation(new FakeTarget('span', {}, div))).toBe(false)
  })
})

describe('describeInteraction', () => {
  it('describes the activation owner, not the raw event target', () => {
    const button = new FakeTarget('button', { role: 'switch' })
    const icon = new FakeTarget('svg', {}, button)
    expect(describeInteraction(icon)).toEqual({
      source: 'auto',
      element: 'button',
      role: 'switch',
    })
  })

  it('prefers data-action on the owner over the selector map', () => {
    const button = new FakeTarget('button', { 'data-action': 'wallet.transfer.confirm' })
    const meta = describeInteraction(button, { button: 'ignored' })
    expect(meta.action).toBe('wallet.transfer.confirm')
  })

  it('matches the selector map in insertion order', () => {
    const section = new FakeTarget('section', { class: 'wallet-panel' })
    const button = new FakeTarget('button', {}, section)
    const actions = {
      '.wallet-panel': 'wallet.panel',
      button: 'wallet.button',
    }
    expect(describeInteraction(button, actions).action).toBe('wallet.panel')
    expect(describeInteraction(button, { button: 'wallet.button' }).action).toBe('wallet.button')
  })

  it('captures structure only, never text or values', () => {
    const input = new FakeTarget('input', { role: 'searchbox', value: 'secret@example.com' })
    const meta = describeInteraction(input)
    expect(Object.keys(meta).sort()).toEqual(['element', 'role', 'source'])
    expect(JSON.stringify(meta)).not.toContain('secret@example.com')
  })
})
