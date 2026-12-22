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

const MAX_POLLUTION_NODES = 20_000

export function findPollutionKey(value: unknown, depth = 0, remaining = MAX_POLLUTION_NODES): string | null {
  return walkPollution(value, depth, remaining).key
}

type PollutionWalk = {
  readonly key: string | null
  readonly remaining: number
}

function walkPollution(value: unknown, depth: number, remaining: number): PollutionWalk {
  if (remaining <= 0) return { key: 'nodes', remaining: 0 }
  if (depth > 32) return { key: 'depth', remaining }
  if (value === null || typeof value !== 'object') return { key: null, remaining: remaining - 1 }
  if (Array.isArray(value)) return walkPollutionList(value, depth, remaining - 1)
  return walkPollutionObject(value, depth, remaining - 1)
}

function walkPollutionList(values: readonly unknown[], depth: number, remaining: number): PollutionWalk {
  return values.reduce<PollutionWalk>(
    (state, entry) => {
      if (state.key !== null) return state
      return walkPollution(entry, depth + 1, state.remaining)
    },
    { key: null, remaining },
  )
}

function walkPollutionObject(value: object, depth: number, remaining: number): PollutionWalk {
  const keys = ownKeys(value)
  const polluted = keys.find((key) => isPollutionKey(key))
  if (polluted !== undefined) return { key: polluted, remaining }
  return keys.reduce<PollutionWalk>(
    (state, key) => {
      if (state.key !== null) return state
      return walkPollution(readOwn(value, key), depth + 1, state.remaining)
    },
    { key: null, remaining },
  )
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
