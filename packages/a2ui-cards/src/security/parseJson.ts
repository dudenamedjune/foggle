import { rejectOversizedPayload } from './bounds.js'
import { cloneWithoutPollution, findPollutionKey } from './prototype.js'

export type ParseResult =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly code: string; readonly message: string }

export function parseUntrustedJson(raw: string): ParseResult {
  const oversized = rejectOversizedPayload(raw)
  if (oversized !== null) return { ok: false, code: oversized.code, message: oversized.message }
  const parsed = parseJsonText(raw)
  if (!parsed.ok) return parsed
  const pollution = findPollutionKey(parsed.value)
  if (pollution !== null) {
    return { ok: false, code: 'prototype_pollution', message: `Rejected polluted key "${pollution}".` }
  }
  return { ok: true, value: cloneWithoutPollution(parsed.value) }
}

function parseJsonText(raw: string): ParseResult {
  try {
    return { ok: true, value: JSON.parse(raw) as unknown }
  } catch {
    return { ok: false, code: 'invalid_json', message: 'A2UI payload is not valid JSON.' }
  }
}
