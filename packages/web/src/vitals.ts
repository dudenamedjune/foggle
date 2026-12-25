import type { VitalName, VitalRating, VitalSnapshot } from './types.js'

const THRESHOLDS: Record<VitalName, [good: number, poor: number]> = {
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  TTFB: [800, 1800],
  FCP: [1800, 3000],
  TBT: [200, 600],
}

export function rateVital(name: VitalName, value: number): VitalRating {
  const [good, poor] = THRESHOLDS[name]
  if (value <= good) return 'good'
  if (value <= poor) return 'needs-improvement'
  return 'poor'
}

export interface VitalsTracker {
  lcp(value: number, widget?: string): void
  /** Layout shift; startTime drives session windows (1s gap, 5s max). */
  cls(value: number, startTime: number, widget?: string): void
  interaction(duration: number, interactionId: number, widget?: string): void
  tbt(duration: number): void
  fcp(value: number): void
  ttfb(value: number): void
  snapshot(): VitalSnapshot[]
}

/**
 * Pure accumulator for Core Web Vitals. The DOM wiring lives in the React
 * package; this part is deterministic and testable without a browser.
 */
export function createVitalsTracker(): VitalsTracker {
  let lcpValue = 0
  let lcpWidget: string | undefined

  let clsSeen = false
  let clsValue = 0
  let clsWidget: string | undefined
  let clsWindowValue = 0
  let clsWindowStart = 0
  let clsWindowLast = 0

  const interactions = new Map<number, { max: number; widget?: string }>()
  let tbtValue = 0
  let tbtSeen = false
  let fcpValue = 0
  let ttfbValue = 0

  return {
    lcp(value, widget) {
      if (value > 0) {
        lcpValue = value
        lcpWidget = widget ?? lcpWidget
      }
    },
    cls(value, startTime, widget) {
      clsSeen = true
      if (
        clsWindowStart === 0 ||
        startTime - clsWindowLast >= 1000 ||
        startTime - clsWindowStart >= 5000
      ) {
        clsWindowStart = startTime
        clsWindowValue = value
      } else {
        clsWindowValue += value
      }
      clsWindowLast = startTime
      if (clsWindowValue > clsValue) {
        clsValue = clsWindowValue
        clsWidget = widget ?? clsWidget
      }
    },
    interaction(duration, interactionId, widget) {
      const current = interactions.get(interactionId)
      if (!current || duration > current.max) {
        interactions.set(interactionId, { max: duration, widget })
      }
    },
    tbt(duration) {
      tbtSeen = true
      tbtValue += Math.max(0, duration - 50)
    },
    fcp(value) {
      if (value > 0) fcpValue = value
    },
    ttfb(value) {
      if (value > 0) ttfbValue = value
    },
    snapshot() {
      const out: VitalSnapshot[] = []
      const add = (
        name: VitalName,
        value: number,
        widget: string | undefined,
        opts: { allowZero?: boolean } = {},
      ) => {
        if (!opts.allowZero && !(value > 0)) return
        const rounded = name === 'CLS' ? Math.round(value * 1000) / 1000 : Math.round(value)
        const sample: VitalSnapshot = { name, value: rounded, rating: rateVital(name, value) }
        if (widget) sample.widget = widget
        out.push(sample)
      }

      add('LCP', lcpValue, lcpWidget)
      if (interactions.size > 0) {
        const sorted = [...interactions.values()].sort((a, b) => a.max - b.max)
        const index = Math.max(0, Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.98) - 1))
        const chosen = sorted[index]
        add('INP', chosen.max, chosen.widget)
      }
      if (clsSeen) add('CLS', clsValue, clsWidget, { allowZero: true })
      add('TTFB', ttfbValue, undefined)
      add('FCP', fcpValue, undefined)
      if (tbtSeen) add('TBT', tbtValue, undefined, { allowZero: true })
      return out
    },
  }
}
