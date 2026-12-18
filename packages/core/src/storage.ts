import type { FoggleStorage } from './types.js'

export const STORAGE_KEYS = {
  profile: 'foggle:profile:v1',
  stats: 'foggle:stats:v1',
  session: 'foggle:session:v1',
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

/** localStorage with every failure mode swallowed (Safari private mode, quota, SSR). */
export function localStorageSafe(): FoggleStorage {
  if (typeof window === 'undefined') return memoryStorage()
  return {
    get<T>(key: string) {
      try {
        const raw = window.localStorage.getItem(key)
        return raw ? (JSON.parse(raw) as T) : undefined
      } catch {
        return undefined
      }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
      } catch {
        // quota or privacy mode: keep running without persistence
      }
    },
    remove(key) {
      try {
        window.localStorage.removeItem(key)
      } catch {
        // ignore
      }
    },
  }
}
