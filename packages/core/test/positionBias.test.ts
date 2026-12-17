import { describe, expect, it } from 'vitest'
import { correctedRates, examinationCurve } from '../src/positionBias.js'
import type { PositionSample } from '../src/positionBias.js'

const samples: PositionSample[] = [
  { widget: 'top', position: 0, impressions: 100, interactions: 10 },
  { widget: 'bottom', position: 1, impressions: 100, interactions: 2 },
]

describe('position bias', () => {
  it('estimates examination probability per position', () => {
    const curve = examinationCurve(samples)
    expect(curve[0]).toBe(1)
    expect(curve[1]).toBeCloseTo(0.2)
  })

  it('lifts a widget that only appeared low', () => {
    const rates = correctedRates(samples)
    expect(rates.top.raw).toBeCloseTo(0.1)
    expect(rates.bottom.raw).toBeCloseTo(0.02)
    expect(rates.bottom.corrected).toBeCloseTo(0.1)
    expect(rates.bottom.corrected).toBeGreaterThan(rates.bottom.raw)
  })

  it('clamps to the floor when a position gets no clicks', () => {
    const curve = examinationCurve([
      { widget: 'a', position: 0, impressions: 100, interactions: 10 },
      { widget: 'b', position: 5, impressions: 100, interactions: 0 },
    ])
    expect(curve[5]).toBe(0.05)
  })
})
