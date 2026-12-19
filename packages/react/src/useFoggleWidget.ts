"use client";

import { useFoggleRuntime } from './context.js'
import type { LoadMode } from '@foggle/core'

export interface FoggleWidgetState {
  /** False when rendered outside a provider. */
  active: boolean
  position: number
  loadMode: LoadMode | undefined
  /** Why the widget sits where it sits, e.g. "ranked", "guard:exposure". */
  reason: string | undefined
  bucket: 'treatment' | 'holdout' | undefined
  route: string | undefined
  recordInteraction: (type?: string, meta?: Record<string, unknown>) => void
  recordSignal: (signal: string, value?: number, meta?: Record<string, unknown>) => void
}

export function useFoggleWidget(id: string): FoggleWidgetState {
  const runtime = useFoggleRuntime()
  const widget = runtime?.config.widgets.find((w) => w.id === id)
  const position =
    runtime && widget ? (runtime.profile.order[widget.slot] ?? []).indexOf(id) : -1

  return {
    active: runtime !== null,
    position,
    loadMode: runtime?.profile.load[id],
    reason: runtime?.profile.reasons[id],
    bucket: runtime?.profile.bucket,
    route: runtime?.route,
    recordInteraction: (type = 'click', meta?: Record<string, unknown>) =>
      runtime?.recordInteraction(id, type, position, meta),
    recordSignal: (signal: string, value?: number, meta?: Record<string, unknown>) =>
      runtime?.recordSignal(id, signal, value, meta),
  }
}
