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
