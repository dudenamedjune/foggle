export const PAYLOAD_BOUNDS = {
  maxPayloadBytes: 65_536,
  maxMessages: 32,
  maxComponents: 200,
  maxTreeDepth: 16,
  maxStringLength: 4_096,
  maxDataModelDepth: 16,
  maxObjectKeys: 64,
  maxArrayLength: 100,
} as const

export const MAX_RENDERED_NODES = 512
export const MAX_TEMPLATE_LIST_ITEMS = 32

export type BoundViolation = {
  readonly code: 'payload_too_large' | 'too_many_messages' | 'too_many_components' | 'tree_too_deep' | 'string_too_long' | 'object_too_wide' | 'array_too_long'
  readonly message: string
}

export function payloadByteLength(raw: string): number {
  return new TextEncoder().encode(raw).length
}

export function rejectOversizedPayload(raw: string): BoundViolation | null {
  if (payloadByteLength(raw) <= PAYLOAD_BOUNDS.maxPayloadBytes) return null
  return { code: 'payload_too_large', message: 'A2UI payload exceeds the byte-size cap.' }
}

export function rejectOversizedUnknown(value: unknown): BoundViolation | null {
  if (typeof value === 'string') return rejectOversizedPayload(value)
  const serialized = serializeUnknown(value)
  if (serialized === null) {
    return { code: 'payload_too_large', message: 'A2UI payload exceeds the byte-size cap.' }
  }
  return rejectOversizedPayload(serialized)
}

function serializeUnknown(value: unknown): string | null {
  try {
    return JSON.stringify(value) ?? ''
  } catch {
    return null
  }
}
