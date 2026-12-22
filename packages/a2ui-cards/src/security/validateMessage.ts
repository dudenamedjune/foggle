import { parseUntrustedJson } from './parseJson.js'
import { inspectPayloadTree, rejectComponentCap, type InspectFailure } from './inspect.js'
import { validateAgentToRenderer } from './schema.js'
import { findPollutionKey, pathHasPollution } from './prototype.js'
import { PAYLOAD_BOUNDS, rejectOversizedUnknown } from './bounds.js'

export type ValidationResult =
  | { readonly ok: true; readonly messages: readonly unknown[] }
  | { readonly ok: false; readonly code: string; readonly message: string }

export function validateA2uiPayload(raw: string): ValidationResult {
  const parsed = parseUntrustedJson(raw)
  if (!parsed.ok) return parsed
  return validateA2uiMessages(parsed.value)
}

export function validateA2uiMessages(input: unknown): ValidationResult {
  const oversized = rejectOversizedUnknown(input)
  if (oversized !== null) return { ok: false, code: oversized.code, message: oversized.message }
  const pollution = findPollutionKey(input)
  if (pollution !== null) {
    return { ok: false, code: 'prototype_pollution', message: `Rejected polluted key "${pollution}".` }
  }
  const messages = asMessageList(input)
  if (messages === null) {
    return { ok: false, code: 'invalid_envelope', message: 'A2UI payload must be a message or a message list.' }
  }
  const cap = rejectComponentCap(messages)
  if (cap !== null) return { ok: false, code: cap.code, message: cap.message }
  const inspected = messages.map((message) => inspectOne(message)).find((hit) => hit !== null)
  if (inspected !== undefined && inspected !== null) return { ok: false, code: inspected.code, message: inspected.message }
  return { ok: true, messages }
}

function asMessageList(input: unknown): readonly unknown[] | null {
  if (Array.isArray(input)) return input
  if (input !== null && typeof input === 'object') return [input]
  return null
}

function inspectOne(message: unknown): InspectFailure | null {
  const schema = validateAgentToRenderer(message)
  if (!schema.ok) return { code: 'schema_invalid', message: schema.message }
  const tree = inspectPayloadTree(message)
  if (tree !== null) return tree
  return inspectDataModelPath(message)
}

function inspectDataModelPath(message: unknown): InspectFailure | null {
  if (message === null || typeof message !== 'object') return null
  const update = (message as Record<string, unknown>).updateDataModel
  if (update === undefined || update === null || typeof update !== 'object') return null
  const path = (update as Record<string, unknown>).path
  if (typeof path !== 'string') return null
  if (path.length > PAYLOAD_BOUNDS.maxStringLength) {
    return { code: 'string_too_long', message: 'A2UI payload exceeds the string-length cap.' }
  }
  if (!pathHasPollution(path)) return null
  return { code: 'prototype_pollution', message: 'Rejected polluted data-model path.' }
}
