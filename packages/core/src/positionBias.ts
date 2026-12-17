export interface PositionSample {
  widget: string
  position: number
  impressions: number
  interactions: number
}

export interface CorrectedRate {
  widget: string
  impressions: number
  interactions: number
  /** Observed rate, biased by where the widget was shown. */
  raw: number
  /** Position-corrected rate (position-based model). */
  corrected: number
  /** Average examination probability implied by the positions it occupied. */
  exposure: number
}

/**
 * Position-based model.
 *
 * Estimates an examination probability per position from pooled click-through
 * rates: the best-performing position is treated as fully examined, other
 * positions proportionally less. Corrected rate is
 *
 *   interactions / sum(impressions_at_p * e_p)
 *
 * so a widget that only ever appeared below the fold is not punished for it.
 *
 * This is deliberately simple: it needs no per-user randomisation, only the
 * positions each impression rendered at. It is an estimate, not a guarantee;
 * the spec calls out interleaving as the stronger alternative.
 */
export function examinationCurve(
  samples: PositionSample[],
  opts: { floor?: number } = {},
): Record<number, number> {
  const floor = opts.floor ?? 0.05
  const byPosition = new Map<number, { impressions: number; interactions: number }>()
  for (const s of samples) {
    const at = byPosition.get(s.position) ?? { impressions: 0, interactions: 0 }
    at.impressions += s.impressions
    at.interactions += s.interactions
    byPosition.set(s.position, at)
  }
  const ctr = (p: number) => {
    const at = byPosition.get(p)
    return at && at.impressions > 0 ? at.interactions / at.impressions : 0
  }
  const base = Math.max(...[...byPosition.keys()].map(ctr), 0)
  const curve: Record<number, number> = {}
  for (const p of byPosition.keys()) {
    curve[p] = base > 0 ? Math.min(1, Math.max(floor, ctr(p) / base)) : 1
  }
  return curve
}

export function correctedRates(
  samples: PositionSample[],
  opts: { floor?: number } = {},
): Record<string, CorrectedRate> {
  const curve = examinationCurve(samples, opts)
  const byWidget = new Map<string, PositionSample[]>()
  for (const s of samples) {
    const list = byWidget.get(s.widget) ?? []
    list.push(s)
    byWidget.set(s.widget, list)
  }
  const out: Record<string, CorrectedRate> = {}
  for (const [widget, list] of byWidget) {
    const impressions = list.reduce((n, s) => n + s.impressions, 0)
    const interactions = list.reduce((n, s) => n + s.interactions, 0)
    let weighted = 0
    for (const s of list) weighted += s.impressions * (curve[s.position] ?? 1)
    out[widget] = {
      widget,
      impressions,
      interactions,
      raw: impressions > 0 ? interactions / impressions : 0,
      corrected: weighted > 0 ? interactions / weighted : 0,
      exposure: impressions > 0 ? weighted / impressions : 0,
    }
  }
  return out
}
