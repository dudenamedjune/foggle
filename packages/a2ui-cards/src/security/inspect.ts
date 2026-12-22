import { BASIC_COMPONENT_TYPES, isBasicComponentType } from '../catalog.js'
import { PAYLOAD_BOUNDS, type BoundViolation } from './bounds.js'
import { ownKeys, pathHasPollution, readOwn } from './prototype.js'
import { sanitizeHttpsUrl, sanitizeNavigationUrl } from './urls.js'
import { sanitizeStyleMap } from './styles.js'

export type InspectFailure = {
  readonly code: string
  readonly message: string
}

const URL_FIELDS = new Set(['url', 'src', 'href', 'posterUrl'])
const STYLE_FIELDS = new Set(['style', 'styleMap', 'styles'])

export function inspectPayloadTree(value: unknown): InspectFailure | null {
  const bounds = measureBounds(value, 0)
  if (bounds !== null) return { code: bounds.code, message: bounds.message }
  return inspectValue(value, 0)
}

function measureBounds(value: unknown, depth: number): BoundViolation | null {
  if (depth > PAYLOAD_BOUNDS.maxDataModelDepth) {
    return { code: 'tree_too_deep', message: 'A2UI payload exceeds the tree-depth cap.' }
  }
  if (typeof value === 'string' && value.length > PAYLOAD_BOUNDS.maxStringLength) {
    return { code: 'string_too_long', message: 'A2UI payload exceeds the string-length cap.' }
  }
  if (Array.isArray(value)) return measureList(value, depth)
  if (value !== null && typeof value === 'object') return measureObject(value, depth)
  return null
}

function measureList(values: readonly unknown[], depth: number): BoundViolation | null {
  if (values.length > PAYLOAD_BOUNDS.maxArrayLength) {
    return { code: 'array_too_long', message: 'A2UI payload exceeds the array-length cap.' }
  }
  return values.map((entry) => measureBounds(entry, depth + 1)).find((hit) => hit !== null) ?? null
}

function measureObject(value: object, depth: number): BoundViolation | null {
  const keys = ownKeys(value)
  if (keys.length > PAYLOAD_BOUNDS.maxObjectKeys) {
    return { code: 'object_too_wide', message: 'A2UI payload exceeds the object-key cap.' }
  }
  return keys.map((key) => measureBounds(readOwn(value, key), depth + 1)).find((hit) => hit !== null) ?? null
}

function inspectValue(value: unknown, depth: number): InspectFailure | null {
  if (depth > PAYLOAD_BOUNDS.maxTreeDepth) {
    return { code: 'tree_too_deep', message: 'A2UI payload exceeds the tree-depth cap.' }
  }
  if (Array.isArray(value)) {
    return value.map((entry) => inspectValue(entry, depth + 1)).find((hit) => hit !== null) ?? null
  }
  if (value === null || typeof value !== 'object') return inspectPrimitive(value)
  return inspectObject(value, depth)
}

function inspectPrimitive(value: unknown): InspectFailure | null {
  if (typeof value !== 'string') return null
  if (value.length <= PAYLOAD_BOUNDS.maxStringLength) return null
  return { code: 'string_too_long', message: 'A2UI payload exceeds the string-length cap.' }
}

function inspectObject(value: object, depth: number): InspectFailure | null {
  const componentType = readOwn(value, 'component')
  if (typeof componentType === 'string' && !isBasicComponentType(componentType) && componentType !== 'Surface') {
    return { code: 'unknown_component', message: `Unknown component type "${componentType}".` }
  }
  const path = readOwn(value, 'path')
  if (typeof path === 'string' && pathHasPollution(path)) {
    return { code: 'prototype_pollution', message: 'Rejected polluted data-model path.' }
  }
  const fieldHit = ownKeys(value)
    .map((key) => inspectField(key, readOwn(value, key), componentType))
    .find((hit) => hit !== null)
  if (fieldHit !== undefined && fieldHit !== null) return fieldHit
  return ownKeys(value)
    .map((key) => inspectValue(readOwn(value, key), depth + 1))
    .find((hit) => hit !== null) ?? null
}

function inspectField(key: string, value: unknown, componentType: unknown): InspectFailure | null {
  if (STYLE_FIELDS.has(key)) return inspectStyle(value)
  if (!URL_FIELDS.has(key)) return inspectCall(key, value)
  if (typeof value !== 'string') return null
  return inspectUrlField(key, value, componentType)
}

function inspectStyle(value: unknown): InspectFailure | null {
  if (sanitizeStyleMap(value) !== null) return null
  return { code: 'style_injection', message: 'Rejected a style value outside the allowlist.' }
}

function inspectCall(key: string, value: unknown): InspectFailure | null {
  if (key !== '@call' || typeof value !== 'string') return null
  if (value === 'openUrl' || BASIC_COMPONENT_TYPES.length > 0) return null
  return null
}

function inspectUrlField(key: string, value: string, componentType: unknown): InspectFailure | null {
  const navigation = key === 'href' || componentType === 'Button'
  const safe = navigation ? sanitizeNavigationUrl(value) : sanitizeHttpsUrl(value)
  if (safe.ok) return null
  return { code: 'unsafe_url', message: `Rejected unsafe URL in "${key}".` }
}

export function countComponents(messages: readonly unknown[]): number {
  return messages.reduce<number>((total, message) => total + componentsInMessage(message), 0)
}

function componentsInMessage(message: unknown): number {
  if (message === null || typeof message !== 'object') return 0
  const created = readOwn(message, 'createSurface')
  const updated = readOwn(message, 'updateComponents')
  return componentListLength(created) + componentListLength(updated)
}

function componentListLength(container: unknown): number {
  if (container === null || typeof container !== 'object') return 0
  const components = readOwn(container, 'components')
  if (!Array.isArray(components)) return 0
  return components.length
}

export function rejectComponentCap(messages: readonly unknown[]): InspectFailure | null {
  if (messages.length > PAYLOAD_BOUNDS.maxMessages) {
    return { code: 'too_many_messages', message: 'A2UI payload exceeds the message-count cap.' }
  }
  if (countComponents(messages) > PAYLOAD_BOUNDS.maxComponents) {
    return { code: 'too_many_components', message: 'A2UI payload exceeds the component-count cap.' }
  }
  return null
}
