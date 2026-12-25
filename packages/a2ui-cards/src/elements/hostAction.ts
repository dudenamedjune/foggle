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

function fromFoggleAction(event: CustomEvent): HostCardAction | undefined {
  const detail = asRecord(event.detail)
  const surfaceId = detail.surfaceId
  const actionId = detail.actionId
  if (typeof surfaceId !== 'string' || typeof actionId !== 'string') return undefined
  return {
    surfaceId,
    actionId,
    payload: asRecord(detail.payload),
    source: 'foggle-action',
  }
}

function fromA2uiAction(event: CustomEvent): HostCardAction | undefined {
  const detail = asRecord(event.detail)
  const action = asRecord(detail.action)
  const surfaceId = action.surfaceId
  const actionId = action.name
  if (typeof surfaceId !== 'string' || typeof actionId !== 'string') return undefined
  return {
    surfaceId,
    actionId,
    payload: asRecord(action.context),
    source: 'a2ui-action',
  }
}

export function normalizeHostCardAction(event: Event): HostCardAction | undefined {
  if (!(event instanceof CustomEvent)) return undefined
  if (event.type === 'foggle-action') return fromFoggleAction(event)
  if (event.type === 'a2ui-action') return fromA2uiAction(event)
  return undefined
}
