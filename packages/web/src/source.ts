import type { FoggleLocation, LocationSource } from './types.js'

export function parseLocation(input: string): FoggleLocation {
  const url = new URL(input, 'http://foggle.local')
  return { pathname: url.pathname, search: url.search, hash: url.hash }
}

export interface ManualSource extends LocationSource {
  push(path: string): void
  replace(path: string): void
}

/**
 * Router-agnostic source. Push locations yourself in tests, or let a router
 * adapter drive it. This is also what historySource falls back to on the server.
 */
export function createSource(initial = '/'): ManualSource {
  let location = parseLocation(initial)
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of listeners) listener()
  }
  return {
    getLocation: () => location,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    push(path) {
      location = parseLocation(path)
      notify()
    },
    replace(path) {
      location = parseLocation(path)
      notify()
    },
  }
}

let patched = false
const historyListeners = new Set<() => void>()

function readWindowLocation(): FoggleLocation {
  return parseLocation(window.location.pathname + window.location.search + window.location.hash)
}

function ensurePatched(): void {
  if (patched) return
  patched = true
  const notify = () => {
    for (const listener of historyListeners) listener()
  }
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = window.history[method].bind(window.history)
    window.history[method] = function patchedHistory(
      this: History,
      ...args: Parameters<History['pushState']>
    ) {
      const result = original(...args)
      notify()
      return result
    } as History[typeof method]
  }
  window.addEventListener('popstate', notify)
  window.addEventListener('hashchange', notify)
}

/**
 * Default source. Works with React Router, TanStack Router, Next, Remix or no
 * router at all, because all of them ultimately drive the History API.
 */
export function historySource(): LocationSource {
  if (typeof window === 'undefined') return createSource('/')
  ensurePatched()
  return {
    getLocation: readWindowLocation,
    subscribe(listener) {
      historyListeners.add(listener)
      return () => historyListeners.delete(listener)
    },
  }
}

/** Minimal glob match for route scoping: "/home/*" matches "/home/feed". */
export function matchRoute(route: string, patterns: string[] | undefined): boolean {
  if (!patterns || patterns.length === 0) return true
  const path = route.split('?')[0]
  return patterns.some((pattern) => {
    if (pattern.endsWith('/*')) return path.startsWith(pattern.slice(0, -2))
    if (pattern === '*') return true
    return path === pattern
  })
}
