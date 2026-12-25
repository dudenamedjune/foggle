const UNSAFE_PROMPT = /[\u0000-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069]/g
const MAX_PROMPT_BYTES = 200

export function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length
}

export function sanitizePrompt(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const stripped = raw.replace(UNSAFE_PROMPT, '').trim()
  if (stripped.length === 0) return undefined
  if (utf8Bytes(stripped) > MAX_PROMPT_BYTES) return undefined
  return stripped
}

export function quoteIdentifier(raw: string): string {
  const cleaned = raw.replace(UNSAFE_PROMPT, '').slice(0, 256)
  return `"${cleaned.replaceAll('"', '')}"`
}

export function sanitizePromptList(raw: unknown, max: number): readonly string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((entry) => sanitizePrompt(entry))
    .filter((entry): entry is string => entry !== undefined)
    .slice(0, max)
}
