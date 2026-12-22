import { validate as validateAgentMessage } from './compiled/agentToRenderer.js'
import { validate as validateRendererMessage } from './compiled/rendererToAgent.js'

export type SchemaResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string }

export function validateAgentToRenderer(message: unknown): SchemaResult {
  if (validateAgentMessage(message)) return { ok: true }
  return { ok: false, message: errorText(validateAgentMessage.errors) }
}

export function validateRendererToAgent(message: unknown): SchemaResult {
  if (validateRendererMessage(message)) return { ok: true }
  return { ok: false, message: errorText(validateRendererMessage.errors) }
}

function errorText(errors: ReadonlyArray<{ readonly message?: string }> | null | undefined): string {
  if (errors === undefined || errors === null || errors.length === 0) return 'A2UI schema validation failed.'
  return errors.map((error) => error.message ?? 'invalid').join(', ')
}
