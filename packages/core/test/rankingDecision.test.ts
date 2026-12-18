import { describe, expect, it } from 'vitest'
import { ranksEngagement } from '../src/stats.js'

describe('ranking engagement decision', () => {
  it('ranks a recorded click', () => {
    expect(ranksEngagement(true, 'click')).toBe(true)
  })

  it('ranks a recorded Enter keydown', () => {
    expect(ranksEngagement(true, 'keydown', 'Enter')).toBe(true)
  })

  it('does not rank recorded Space, submit, change or dblclick', () => {
    expect(ranksEngagement(true, 'keydown', ' ')).toBe(false)
    expect(ranksEngagement(true, 'keydown')).toBe(false)
    expect(ranksEngagement(true, 'submit')).toBe(false)
    expect(ranksEngagement(true, 'change')).toBe(false)
    expect(ranksEngagement(true, 'dblclick')).toBe(false)
  })

  it('does not rank activity events, even a click or Enter', () => {
    expect(ranksEngagement(false, 'click')).toBe(false)
    expect(ranksEngagement(false, 'keydown', 'Enter')).toBe(false)
    expect(ranksEngagement(false, 'pointerdown')).toBe(false)
  })
})
