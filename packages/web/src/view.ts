import type { FoggleEventV2, FogglePrimitive } from '@foggle/core'
import type { FoggleEventKind, LoadMode, VitalRating, WebEventView } from './types.js'

const KIND_BY_EVENT: Readonly<Record<string, FoggleEventKind>> = {
  $impression: 'impression',
  $interaction: 'interaction',
  $navigation: 'navigation',
  $load: 'load',
  $error: 'error',
  $vital: 'vital',
}

function readString(properties: Record<string, FogglePrimitive> | undefined, key: string): string | undefined {
  const value = properties?.[key]
  return typeof value === 'string' ? value : undefined
}

function readNumber(properties: Record<string, FogglePrimitive> | undefined, key: string): number | undefined {
  const value = properties?.[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function readBoolean(properties: Record<string, FogglePrimitive> | undefined, key: string): boolean | undefined {
  const value = properties?.[key]
  return typeof value === 'boolean' ? value : undefined
}

function readLoadMode(value: string | undefined): LoadMode | undefined {
  if (value === 'eager' || value === 'visible' || value === 'intent' || value === 'idle') return value
  return undefined
}

function readRemoteStatus(value: string | undefined): 'ok' | 'timeout' | 'error' | undefined {
  if (value === 'ok' || value === 'timeout' || value === 'error') return value
  return undefined
}

function readRating(value: string | undefined): VitalRating | undefined {
  if (value === 'good' || value === 'needs-improvement' || value === 'poor') return value
  return undefined
}

function readBucket(value: string | undefined): 'treatment' | 'holdout' | undefined {
  if (value === 'treatment' || value === 'holdout') return value
  return undefined
}

export function toWebEventView(event: FoggleEventV2): WebEventView {
  const properties = event.properties
  return {
    id: event.id,
    ts: event.ts,
    event: event.event,
    kind: KIND_BY_EVENT[event.event],
    session: event.session,
    anon: event.anon,
    user: event.user,
    buildId: event.buildId,
    sampleRate: event.sampleRate,
    redacted: event.redacted,
    route: readString(properties, 'route'),
    widget: readString(properties, 'widget'),
    slot: readString(properties, 'slot'),
    position: readNumber(properties, 'position'),
    loadMode: readLoadMode(readString(properties, 'load_mode')),
    remote: readString(properties, 'remote'),
    remoteStatus: readRemoteStatus(readString(properties, 'remote_status')),
    loadMs: readNumber(properties, 'load_ms'),
    bytes: readNumber(properties, 'bytes'),
    renderMs: readNumber(properties, 'render_ms'),
    dwellMs: readNumber(properties, 'dwell_ms'),
    interacted: readBoolean(properties, 'interacted'),
    interactionType: readString(properties, 'interaction_type'),
    metric: readString(properties, 'metric'),
    value: readNumber(properties, 'value'),
    rating: readRating(readString(properties, 'rating')),
    error: readString(properties, 'error'),
    profile: readString(properties, 'profile'),
    bucket: readBucket(readString(properties, 'bucket')),
  }
}

export function webKindFromEvent(event: string): FoggleEventKind | undefined {
  return KIND_BY_EVENT[event]
}
