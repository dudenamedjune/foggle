import { isPollutionKey, ownKeys, readOwn } from '../security/prototype.js'

export type DataModel = Readonly<Record<string, unknown>>

export function readPath(model: unknown, path: string): unknown {
  if (path === '' || path === '/') return model
  const segments = path.split('/').filter((segment) => segment.length > 0).map(decodeSegment)
  return segments.reduce<unknown>((current, segment) => readSegment(current, segment), model)
}

function readSegment(current: unknown, segment: string): unknown {
  if (isPollutionKey(segment)) return undefined
  if (current === null || typeof current !== 'object') return undefined
  if (Array.isArray(current)) return readArrayIndex(current, segment)
  return readOwn(current, segment)
}

function readArrayIndex(values: readonly unknown[], segment: string): unknown {
  const index = Number(segment)
  if (!Number.isInteger(index) || index < 0) return undefined
  return values[index]
}

function decodeSegment(segment: string): string {
  return segment.replaceAll('~1', '/').replaceAll('~0', '~')
}

export function writePath(model: DataModel, path: string | undefined, value: unknown): DataModel {
  if (path === undefined || path === '' || path === '/') return asModel(value)
  const segments = path.split('/').filter((segment) => segment.length > 0).map(decodeSegment)
  if (segments.some((segment) => isPollutionKey(segment))) return model
  return writeSegments(model, segments, value)
}

function writeSegments(model: DataModel, segments: readonly string[], value: unknown): DataModel {
  if (segments.length === 0) return asModel(value)
  const [head, ...rest] = segments
  if (head === undefined) return model
  if (rest.length === 0) return writeLeaf(model, head, value)
  const child = asModel(readOwn(model, head))
  return { ...model, [head]: writeSegments(child, rest, value) }
}

function writeLeaf(model: DataModel, key: string, value: unknown): DataModel {
  if (value !== null) return { ...model, [key]: value }
  return ownKeys(model)
    .filter((existing) => existing !== key)
    .reduce<Record<string, unknown>>((next, existing) => ({ ...next, [existing]: readOwn(model, existing) }), {})
}

function asModel(value: unknown): DataModel {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as DataModel
  }
  return {}
}

export function resolveDynamic(value: unknown, model: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((entry) => resolveDynamic(entry, model))
  const path = readOwn(value, '@path')
  if (typeof path === 'string') return readPath(model, path)
  return value
}

export function resolveString(value: unknown, model: unknown): string {
  const resolved = resolveDynamic(value, model)
  if (typeof resolved === 'string') return resolved
  if (typeof resolved === 'number' || typeof resolved === 'boolean') return String(resolved)
  return ''
}

export function resolveNumber(value: unknown, model: unknown): number | null {
  const resolved = resolveDynamic(value, model)
  if (typeof resolved === 'number' && Number.isFinite(resolved)) return resolved
  return null
}

export function resolveBoolean(value: unknown, model: unknown): boolean {
  return resolveDynamic(value, model) === true
}
