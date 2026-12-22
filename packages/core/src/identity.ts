import { STORAGE_KEYS, localStorageSafe, sessionStorageSafe } from './storage.js'
import type { FoggleStorage } from './types.js'

export interface AnonymousIdOptions {
  readonly consent: boolean
  readonly storage?: FoggleStorage
  readonly key?: string
  readonly randomUuid?: () => string
}

function fallbackUuid(): string {
  const partA = Math.random().toString(36).slice(2, 10)
  const partB = Math.random().toString(36).slice(2, 10)
  return `${partA}${partB}`
}

function generateUuid(randomUuid?: () => string): string {
  if (randomUuid) return randomUuid()
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return fallbackUuid()
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

/**
 * Returns a tab-scoped session id backed by sessionStorage, persisting across
 * reloads in the same tab and falling back to an in-memory id when storage is
 * unavailable.
 */
export function getOrCreateSessionId(
  storage: FoggleStorage = sessionStorageSafe(),
  key: string = STORAGE_KEYS.session,
  randomUuid?: () => string,
): string {
  const existing = storage.get<unknown>(key)
  if (isNonEmptyString(existing)) return existing
  const created = `s_${generateUuid(randomUuid)}`
  storage.set(key, created)
  return created
}

/**
 * Resolves the consent-gated anonymousId. Anonymous ids are opt-in: omitted
 * and cleared from storage whenever consent is not explicit (`true`);
 * generated and persisted only when consent is true. Event collection itself
 * still defaults on when consent is omitted.
 */
export function resolveAnonymousId(options: AnonymousIdOptions): string | undefined {
  const storage = options.storage ?? localStorageSafe()
  const key = options.key ?? STORAGE_KEYS.anon
  if (options.consent !== true) {
    storage.remove(key)
    return undefined
  }
  const existing = storage.get<unknown>(key)
  if (isNonEmptyString(existing)) return existing
  const created = `a_${generateUuid(options.randomUuid)}`
  storage.set(key, created)
  return created
}

export function clearAnonymousId(
  storage: FoggleStorage = localStorageSafe(),
  key: string = STORAGE_KEYS.anon,
): void {
  storage.remove(key)
}
