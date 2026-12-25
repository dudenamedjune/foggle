import { describe, expect, it } from 'vitest'
import { decayedInteractions } from '../src/ranking.js'
import { ranksEngagement } from '../src/stats.js'

const NOW = 1_700_000_000_000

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

describe('priorStrength clamp', () => {
  it('returns a finite score when priorStrength is 0', () => {
    const score = decayedInteractions(
      { impressions: 0, interactions: 3, dwellMs: 0, lastInteractionAt: NOW },
      NOW,
      { priorStrength: 0 },
    )
    expect(Number.isFinite(score)).toBe(true)
  })
})
