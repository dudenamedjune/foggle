import type { FoggleEventV2, FogglePrimitive } from '@foggle/core'

function isQueryField(field: string): boolean {
  return field === 'url.query' || field === 'route.query'
}

function stripRouteQuery(route: string): string {
  const cut = route.indexOf('?')
  if (cut < 0) return route
  return route.slice(0, cut)
}

export function redactRouteQuery(event: FoggleEventV2): FoggleEventV2 {
  const route = event.properties?.route
  if (typeof route !== 'string' || !route.includes('?')) return event
  const properties: Record<string, FogglePrimitive> = {
    ...(event.properties ?? {}),
    route: stripRouteQuery(route),
  }
  return {
    ...event,
    properties,
    redacted: [...(event.redacted ?? []), 'route.query'],
  }
}

export function redactWebEvent(event: FoggleEventV2, fields: readonly string[] = []): FoggleEventV2 {
  return fields.reduce((current, field) => {
    if (isQueryField(field)) return redactRouteQuery(current)
    if (current.properties === undefined || !(field in current.properties)) return current
    const { [field]: _dropped, ...rest } = current.properties
    return {
      ...current,
      properties: rest,
      redacted: [...(current.redacted ?? []), field],
    }
  }, event)
}
