import { sanitizePrompt } from '../security/promptGuard.js'

export interface HostCardAction {
  readonly surfaceId: string
  readonly actionId: string
  readonly payload: Readonly<Record<string, unknown>>
  readonly source: 'foggle-action' | 'a2ui-action'
}

function asRecord(value: unknown): Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Readonly<Record<string, unknown>>
}

function guardedPayload(
  actionId: string,
  payload: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> | undefined {
  if (actionId !== 'send_prompt') return payload
  const prompt = sanitizePrompt(payload.prompt)
  if (prompt === undefined) return undefined
  return { ...payload, prompt }
}

function fromFoggleAction(event: CustomEvent): HostCardAction | undefined {
  const detail = asRecord(event.detail)
  const surfaceId = detail.surfaceId
  const actionId = detail.actionId
  if (typeof surfaceId !== 'string' || typeof actionId !== 'string') return undefined
  const payload = guardedPayload(actionId, asRecord(detail.payload))
  if (payload === undefined) return undefined
  return {
    surfaceId,
    actionId,
    payload,
    source: 'foggle-action',
  }
}

function fromA2uiAction(event: CustomEvent): HostCardAction | undefined {
  const detail = asRecord(event.detail)
  const action = asRecord(detail.action)
  const surfaceId = action.surfaceId
  const actionId = action.name
  if (typeof surfaceId !== 'string' || typeof actionId !== 'string') return undefined
  const payload = guardedPayload(actionId, asRecord(action.context))
  if (payload === undefined) return undefined
  return {
    surfaceId,
    actionId,
    payload,
    source: 'a2ui-action',
  }
}

export function normalizeHostCardAction(event: Event): HostCardAction | undefined {
  if (!(event instanceof CustomEvent)) return undefined
  if (event.type === 'foggle-action') return fromFoggleAction(event)
  if (event.type === 'a2ui-action') return fromA2uiAction(event)
  return undefined
}
