const TOKEN_NAME = /^--foggle-[a-z0-9-]{1,48}$/
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/
const NAMED_COLORS = new Set([
  'transparent',
  'currentColor',
  'black',
  'white',
  'inherit',
])
const SPACING = /^(?:0|[1-9][0-9]?)(?:\.[0-9]+)?(?:px|rem|em)$/
const UNSAFE_CSS = /url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding|<\/style/i

export function isAllowlistedStyleValue(value: string): boolean {
  if (value.length === 0 || value.length > 64) return false
  if (UNSAFE_CSS.test(value)) return false
  if (TOKEN_NAME.test(value)) return true
  if (HEX_COLOR.test(value)) return true
  if (NAMED_COLORS.has(value)) return true
  if (SPACING.test(value)) return true
  return false
}

export function sanitizeStyleMap(input: unknown): Readonly<Record<string, string>> | null {
  if (input === undefined) return {}
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return null
  const entries = Object.entries(input as Record<string, unknown>)
  if (entries.some(([key, value]) => !isAllowlistedStyleEntry(key, value))) return null
  return Object.fromEntries(entries.map(([key, value]) => [key, String(value)]))
}

function isAllowlistedStyleEntry(key: string, value: unknown): boolean {
  if (!TOKEN_NAME.test(key) && !/^[a-z][a-zA-Z]{0,32}$/.test(key)) return false
  if (typeof value !== 'string') return false
  return isAllowlistedStyleValue(value)
}
