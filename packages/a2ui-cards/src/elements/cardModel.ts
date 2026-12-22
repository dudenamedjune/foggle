import { cloneWithoutPollution, findPollutionKey, readOwn } from '../security/prototype.js'
import { sanitizeHttpsUrl } from '../security/urls.js'

export type FoggleCardState = 'populated' | 'loading' | 'empty' | 'error' | 'entitlement-limited'

export interface FoggleActionDetail {
  readonly surfaceId: string
  readonly actionId: string
  readonly payload: Readonly<Record<string, unknown>>
}

export const DEFAULT_UPGRADE_URL = 'https://foggle.dev/pricing'

export const CARD_STATES: readonly FoggleCardState[] = [
  'populated',
  'loading',
  'empty',
  'error',
  'entitlement-limited',
]

export function normalizeCardState(value: string | null | undefined): FoggleCardState {
  if (value === 'loading' || value === 'empty' || value === 'error' || value === 'entitlement-limited') return value
  return 'populated'
}

export function safeUpgradeUrl(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || raw === '') return DEFAULT_UPGRADE_URL
  const safe = sanitizeHttpsUrl(raw)
  if (safe.ok) return safe.href
  return DEFAULT_UPGRADE_URL
}

export function readCardModel(value: unknown): Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
  if (findPollutionKey(value) !== null) return {}
  return cloneWithoutPollution(value) as Readonly<Record<string, unknown>>
}

export function readModelString(model: Readonly<Record<string, unknown>>, key: string, fallback: string): string {
  const value = readOwn(model, key)
  if (typeof value === 'string' && value.length > 0) return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return fallback
}

export function readModelNumber(model: Readonly<Record<string, unknown>>, key: string, fallback: number): number {
  const value = readOwn(model, key)
  if (typeof value === 'number' && Number.isFinite(value)) return value
  return fallback
}
