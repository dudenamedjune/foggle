export function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  if (value < min) return min
  if (value > max) return max
  return value
}

export function sparklinePaths(points: readonly number[]): { readonly line: string; readonly area: string } {
  const clamped = points.slice(0, 8).map((point) => clampFinite(point, 0, 32, 16))
  const usable = clamped.length >= 2 ? clamped : [26, 22, 19, 14, 10, 6]
  const step = 106 / (usable.length - 1)
  const coords = usable.map((y, index) => {
    const x = 2 + index * step
    return `${roundCoord(x)},${roundCoord(y)}`
  })
  const line = `M${coords.join(' L')}`
  const area = `${line} L108,30 L2,30 Z`
  return { line, area }
}

function roundCoord(value: number): string {
  return (Math.round(value * 10) / 10).toString()
}

export function readSparkPoints(raw: unknown): readonly number[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const points = raw.filter((entry): entry is number => typeof entry === 'number' && Number.isFinite(entry))
  if (points.length < 2) return undefined
  return points
}
