import { RENDERER_ONLY_FUNCTIONS, USER_ACTIVATION_FUNCTIONS, isBasicFunctionName, type BasicFunctionName } from '../catalog.js'
import { resolveDynamic, resolveNumber, resolveString, type DataModel } from './dataModel.js'
import { sanitizeNavigationUrl } from '../security/urls.js'
import { readOwn } from '../security/prototype.js'

export type FunctionResult =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly code: string; readonly message: string }

export type CallOrigin = 'renderer' | 'agent' | 'binding'

export function evaluateFunction(
  call: unknown,
  model: DataModel,
  origin: CallOrigin,
  userActivated: boolean,
): FunctionResult {
  if (call === null || typeof call !== 'object') {
    return { ok: false, code: 'INVALID_FUNCTION_CALL', message: 'Function call is missing.' }
  }
  const rawName = readOwn(call, '@call')
  if (typeof rawName !== 'string' || !isBasicFunctionName(rawName)) {
    return { ok: false, code: 'INVALID_FUNCTION_CALL', message: 'Unknown function.' }
  }
  const name = rawName
  const boundary = enforceCallBoundary(name, origin, userActivated)
  if (boundary !== null) return boundary
  const args = asArgs(readOwn(call, 'args'), model)
  return runNamedFunction(name, args, model)
}

function enforceCallBoundary(name: string, origin: CallOrigin, userActivated: boolean): FunctionResult | null {
  if (origin === 'agent' && RENDERER_ONLY_FUNCTIONS.has(name)) {
    return { ok: false, code: 'INVALID_FUNCTION_CALL', message: `Function '${name}' is rendererOnly.` }
  }
  if (!USER_ACTIVATION_FUNCTIONS.has(name)) return null
  if (origin === 'binding') {
    return { ok: false, code: 'EXPRESSION_ERROR', message: `Function '${name}' requires user activation.` }
  }
  if (userActivated) return null
  return { ok: false, code: 'EXPRESSION_ERROR', message: `Function '${name}' requires user activation.` }
}

function asArgs(raw: unknown, model: DataModel): Readonly<Record<string, unknown>> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(
    Object.keys(raw)
      .filter((key) => Object.hasOwn(raw, key))
      .map((key) => [key, resolveDynamic(readOwn(raw, key), model)]),
  )
}

function runNamedFunction(
  name: BasicFunctionName,
  args: Readonly<Record<string, unknown>>,
  model: DataModel,
): FunctionResult {
  switch (name) {
    case 'required':
      return { ok: true, value: isPresent(args.value) }
    case 'regex':
      return { ok: true, value: matchRegex(args.value, args.pattern) }
    case 'length':
      return { ok: true, value: lengthOk(args) }
    case 'numeric':
      return { ok: true, value: numericOk(args) }
    case 'email':
      return { ok: true, value: typeof args.value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.value) }
    case 'formatString':
      return { ok: true, value: formatString(resolveString(args.value, model), model) }
    case 'formatNumber':
      return { ok: true, value: formatNumber(args) }
    case 'formatCurrency':
      return { ok: true, value: formatCurrency(args) }
    case 'formatDate':
      return { ok: true, value: formatDate(args) }
    case 'pluralize':
      return { ok: true, value: pluralize(args) }
    case 'openUrl':
      return openUrl(args)
    case 'and':
      return { ok: true, value: Array.isArray(args.values) && args.values.every((entry) => entry === true) }
    case 'or':
      return { ok: true, value: Array.isArray(args.values) && args.values.some((entry) => entry === true) }
    case 'not':
      return { ok: true, value: args.value !== true }
    default: {
      const exhaustive: never = name
      return exhaustive
    }
  }
}

function isPresent(value: unknown): boolean {
  if (value === null || value === undefined) return false
  if (value === '') return false
  if (Array.isArray(value) && value.length === 0) return false
  return true
}

function matchRegex(value: unknown, pattern: unknown): boolean {
  if (typeof value !== 'string' || typeof pattern !== 'string') return false
  if (pattern.length > 256 || value.length > 4096) return false
  try {
    return new RegExp(pattern, 'u').test(value)
  } catch {
    return false
  }
}

function lengthOk(args: Readonly<Record<string, unknown>>): boolean {
  const size = lengthOf(args.value)
  if (size === null) return false
  const min = typeof args.min === 'number' ? args.min : 0
  const max = typeof args.max === 'number' ? args.max : Number.POSITIVE_INFINITY
  return size >= min && size <= max
}

function lengthOf(value: unknown): number | null {
  if (typeof value === 'string') return value.length
  if (Array.isArray(value)) return value.length
  return null
}

function numericOk(args: Readonly<Record<string, unknown>>): boolean {
  const value = typeof args.value === 'number' ? args.value : Number(args.value)
  if (!Number.isFinite(value)) return false
  const min = typeof args.min === 'number' ? args.min : Number.NEGATIVE_INFINITY
  const max = typeof args.max === 'number' ? args.max : Number.POSITIVE_INFINITY
  return value >= min && value <= max
}

function formatString(template: string, model: DataModel): string {
  return template.replace(/\$\{([^}]+)\}/g, (_match, expression: string) => {
    const path = expression.trim()
    if (!path.startsWith('/')) return ''
    const resolved = resolveDynamic({ '@path': path }, model)
    if (typeof resolved === 'string' || typeof resolved === 'number' || typeof resolved === 'boolean') {
      return String(resolved)
    }
    return ''
  })
}

function formatNumber(args: Readonly<Record<string, unknown>>): string {
  const value = resolveNumber(args.value, {})
  if (value === null) return ''
  const decimals = typeof args.decimals === 'number' ? args.decimals : undefined
  return new Intl.NumberFormat('en-US', {
    useGrouping: args.grouping !== false,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

function formatCurrency(args: Readonly<Record<string, unknown>>): string {
  const value = resolveNumber(args.value, {})
  if (value === null || typeof args.currency !== 'string') return ''
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: args.currency }).format(value)
}

function formatDate(args: Readonly<Record<string, unknown>>): string {
  if (typeof args.value !== 'string') return ''
  const date = new Date(args.value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString()
}

function pluralize(args: Readonly<Record<string, unknown>>): string {
  const value = typeof args.value === 'number' ? args.value : 0
  if (value === 1 && typeof args.one === 'string') return args.one
  if (typeof args.other === 'string') return args.other
  return ''
}

function openUrl(args: Readonly<Record<string, unknown>>): FunctionResult {
  if (typeof args.url !== 'string') {
    return { ok: false, code: 'URL_BLOCKED', message: 'openUrl requires a URL string.' }
  }
  const safe = sanitizeNavigationUrl(args.url)
  if (!safe.ok) return { ok: false, code: 'URL_BLOCKED', message: 'openUrl blocked an unsafe URL.' }
  return { ok: true, value: safe.href }
}

export function executeOpenUrl(url: string, userActivated: boolean): FunctionResult {
  return evaluateFunction({ '@call': 'openUrl', args: { url } }, {}, 'renderer', userActivated)
}
