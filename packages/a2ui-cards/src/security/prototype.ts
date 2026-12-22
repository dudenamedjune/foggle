const POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

export function isPollutionKey(key: string): boolean {
  return POLLUTION_KEYS.has(key)
}

export function ownKeys(value: object): readonly string[] {
  return Object.keys(value).filter((key) => Object.hasOwn(value, key))
}

export function readOwn(value: object, key: string): unknown {
  if (!Object.hasOwn(value, key)) return undefined
  return (value as Record<string, unknown>)[key]
}

export function findPollutionKey(value: unknown, depth = 0): string | null {
  if (depth > 32) return 'depth'
  if (value === null || typeof value !== 'object') return null
  if (Array.isArray(value)) return findPollutionInList(value, depth)
  return findPollutionInObject(value, depth)
}

function findPollutionInList(values: readonly unknown[], depth: number): string | null {
  const hit = values.map((entry) => findPollutionKey(entry, depth + 1)).find((key) => key !== null)
  return hit ?? null
}

function findPollutionInObject(value: object, depth: number): string | null {
  const keys = ownKeys(value)
  const polluted = keys.find((key) => isPollutionKey(key))
  if (polluted !== undefined) return polluted
  const nested = keys.map((key) => findPollutionKey(readOwn(value, key), depth + 1)).find((key) => key !== null)
  return nested ?? null
}

export function pathHasPollution(path: string): boolean {
  return path
    .split('/')
    .filter((segment) => segment.length > 0)
    .some((segment) => isPollutionKey(decodePathSegment(segment)))
}

function decodePathSegment(segment: string): string {
  return segment.replaceAll('~1', '/').replaceAll('~0', '~')
}

export function cloneWithoutPollution(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((entry) => cloneWithoutPollution(entry))
  return ownKeys(value).reduce<Record<string, unknown>>((next, key) => {
    if (isPollutionKey(key)) return next
    return { ...next, [key]: cloneWithoutPollution(readOwn(value, key)) }
  }, {})
}
