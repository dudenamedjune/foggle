import type { FoggleStorage } from './types.js'

export const STORAGE_KEYS = {
  profile: 'foggle:profile:v1',
  stats: 'foggle:stats:v1',
  session: 'foggle:session:v1',
  anon: 'foggle:anon:v1',
  rankingStats: 'foggle:ranking-stats:v1',
} as const

export function memoryStorage(): FoggleStorage {
  const map = new Map<string, unknown>()
  return {
    get<T>(key: string) {
      return map.get(key) as T | undefined
    },
    set(key, value) {
      map.set(key, value)
    },
    remove(key) {
      map.delete(key)
    },
  }
}

function readStoredValue<T>(target: Storage | undefined, fallback: FoggleStorage, key: string): T | undefined {
  if (!target) return fallback.get<T>(key)
  const raw = target.getItem(key)
  if (!raw) return fallback.get<T>(key)
  return JSON.parse(raw) as T
}

function webStorageSafe(resolveStorage: () => Storage | undefined): FoggleStorage {
  const fallback = memoryStorage()
  return {
    get<T>(key: string) {
      try {
        return readStoredValue<T>(resolveStorage(), fallback, key)
      } catch {
        return fallback.get<T>(key)
      }
    },
    set(key, value) {
      fallback.set(key, value)
      try {
        resolveStorage()?.setItem(key, JSON.stringify(value))
      } catch {
        // Quota or privacy mode: keep running with in-memory fallback.
      }
    },
    remove(key) {
      fallback.remove(key)
      try {
        resolveStorage()?.removeItem(key)
      } catch {
        // Ignore storage removal errors.
      }
    },
  }
}

/** localStorage with every failure mode swallowed (Safari private mode, quota, SSR). */
export function localStorageSafe(): FoggleStorage {
  if (typeof window === 'undefined') return memoryStorage()
  return webStorageSafe(() => window.localStorage)
}

/** sessionStorage with every failure mode swallowed (SSR, private mode, restricted iframes). */
export function sessionStorageSafe(): FoggleStorage {
  if (typeof window === 'undefined') return memoryStorage()
  return webStorageSafe(() => window.sessionStorage)
}
