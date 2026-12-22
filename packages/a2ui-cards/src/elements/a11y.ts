import type { AccessibilityAttributes } from '../types.js'
import { readOwn } from '../security/prototype.js'

export function readAccessibility(component: object): AccessibilityAttributes {
  const raw = readOwn(component, '@accessibility')
  if (raw === null || typeof raw !== 'object') return {}
  const label = readOwn(raw, 'label')
  const description = readOwn(raw, 'description')
  const live = readOwn(raw, 'live')
  const hidden = readOwn(raw, 'hidden')
  return {
    label: typeof label === 'string' ? label : undefined,
    description: typeof description === 'string' ? description : undefined,
    live: live === 'polite' || live === 'assertive' || live === 'off' ? live : undefined,
    hidden: hidden === true,
  }
}

export function accessibleName(preferred: string | undefined, fallback: string): string {
  if (preferred !== undefined && preferred.trim() !== '') return preferred
  return fallback
}
