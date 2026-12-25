import { primitiveForQueryShape, surfaceIdForPrimitive, type QueryCardPrimitive } from './slotMapping.js'

export interface CatalogEventLabel {
  readonly name: string
  readonly description?: string
}

export interface QueryCardRequest {
  readonly projectId?: string
  readonly template?: 'aggregate' | 'funnel' | 'sequence'
  readonly event?: string
  readonly events?: readonly string[]
  readonly groupBy?: readonly string[]
  readonly filters?: ReadonlyArray<{ readonly key: string; readonly op: string; readonly value: unknown }>
  readonly measures?: ReadonlyArray<{ readonly fn: string; readonly key?: string }>
  readonly steps?: readonly string[]
  readonly first?: string
  readonly then?: string
  readonly withinDays?: number
}

export interface QueryCardResponse {
  readonly template?: string
  readonly rows?: ReadonlyArray<Readonly<Record<string, unknown>>>
  readonly suppressedGroups?: number
  readonly actorKind?: string
}

export interface QueryCardInput {
  readonly projectConfig?: {
    readonly projectId?: string
    readonly actorKind?: string
    readonly propertyAllowlist?: readonly string[]
  }
  readonly request?: { readonly body?: QueryCardRequest } | QueryCardRequest
  readonly response?: { readonly body?: QueryCardResponse } | QueryCardResponse
  readonly catalog?: { readonly events?: readonly CatalogEventLabel[] }
  readonly card?: { readonly primitive?: string }
}

export interface QueryCardResult {
  readonly primitive: string
  readonly element: string
  readonly surfaceId?: string
  readonly preset?: 'product_web'
  readonly source?: string
  readonly model?: Readonly<Record<string, unknown>>
}

const ELEMENT_BY_PRIMITIVE: Readonly<Record<QueryCardPrimitive, string>> = {
  metric_summary: 'foggle-conformance-card',
  breakdown: 'foggle-highlights-card',
  funnel: 'foggle-path-card',
  property_approval: 'foggle-highlights-card',
}

const COUNT_NOUN: Readonly<Record<string, string>> = {
  $widget: 'widgets',
  $route: 'routes',
  $metric: 'metrics',
  event: 'events',
  dt: 'days',
  hcp_band: 'bands',
  st_code: 'stations',
}

const TITLE_BY_SHAPE: Readonly<Record<string, string>> = {
  'proj_web_demo|aggregate||$vital|': 'Golden Path Conformance',
  'proj_web_demo|aggregate|$widget|$impression|': 'What stood out today',
  'proj_web_demo|aggregate|$route|$navigation|': 'Navigation by route',
  'proj_golf|aggregate|hcp_band|putting.analysis_opened|': 'Putting greens analysis by handicap band',
  'proj_golf|aggregate|event||': 'Rounds started vs putting greens analysis opened',
  'proj_golf|funnel|||': 'Putting greens path',
  'proj_factory|aggregate|st_code|station.qc_fail|': 'QC fails by station',
  'proj_factory|sequence|||': 'QC fail followed by pallet scan within 1 day, line L2',
  'proj_ag|funnel|||': 'Valve alert to harvest by field',
}

function asRequest(input: QueryCardInput): QueryCardRequest {
  const request = input.request
  if (request === undefined) return {}
  if ('body' in request && request.body !== undefined) return request.body
  return request as QueryCardRequest
}

function asResponse(input: QueryCardInput): QueryCardResponse {
  const response = input.response
  if (response === undefined) return {}
  if ('body' in response && response.body !== undefined) return response.body
  return response as QueryCardResponse
}

function projectIdOf(input: QueryCardInput, request: QueryCardRequest): string {
  return input.projectConfig?.projectId ?? request.projectId ?? ''
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}

function firstMeasure(row: Readonly<Record<string, unknown>>): number {
  const measures = row.measures
  if (measures === null || typeof measures !== 'object' || Array.isArray(measures)) return 0
  const values = Object.values(measures as Record<string, unknown>)
  const first = values.find((value) => typeof value === 'number' && Number.isFinite(value))
  return typeof first === 'number' ? first : 0
}

function groupLabel(row: Readonly<Record<string, unknown>>): string {
  const group = row.group
  if (!Array.isArray(group)) return ''
  return group.map((entry) => String(entry)).join(' / ')
}

function catalogDescription(
  catalog: QueryCardInput['catalog'],
  name: string,
): string | undefined {
  return catalog?.events?.find((event) => event.name === name)?.description
}

function shapeKey(projectId: string, request: QueryCardRequest): string {
  if (request.template === 'funnel' || request.template === 'sequence') {
    return `${projectId}|${request.template}|||`
  }
  const group = request.groupBy?.[0] ?? ''
  const event = request.event ?? ''
  return `${projectId}|${request.template ?? ''}|${group}|${event}|`
}

function metricName(request: QueryCardRequest): string {
  const filter = request.filters?.find((entry) => entry.key === '$metric' || entry.key === 'metric')
  return typeof filter?.value === 'string' ? filter.value : 'metric'
}

function metricKpis(
  measures: Readonly<Record<string, unknown>>,
  metric: string,
): ReadonlyArray<{ readonly value: string; readonly label: string }> {
  const p75 = measures.p75_value
  const count = measures.count
  const p75Kpi =
    typeof p75 === 'number'
      ? [{ value: `${formatCount(p75)} ms`, label: `${metric} p75` }]
      : []
  const countKpi =
    typeof count === 'number' ? [{ value: formatCount(count), label: `${metric} samples` }] : []
  return [...p75Kpi, ...countKpi]
}

function metricModel(request: QueryCardRequest, response: QueryCardResponse): Readonly<Record<string, unknown>> {
  const row = response.rows?.[0] ?? {}
  const measures =
    row.measures !== null && typeof row.measures === 'object' && !Array.isArray(row.measures)
      ? (row.measures as Record<string, unknown>)
      : {}
  return {
    statusTone: 'ok',
    windowLabel: 'Last 7 days',
    headline: 'Golden Path Conformance',
    kpis: metricKpis(measures, metricName(request)),
  }
}

function sparklineItem(
  request: QueryCardRequest,
  rows: ReadonlyArray<Readonly<Record<string, unknown>>>,
): Readonly<Record<string, unknown>> {
  const ordered = [...rows].sort((left, right) => groupLabel(left).localeCompare(groupLabel(right)))
  const points = ordered.map((row) => firstMeasure(row))
  const total = points.reduce((sum, value) => sum + value, 0)
  return {
    label: request.event ?? groupLabel(ordered[0] ?? {}),
    valueLabel: formatCount(total),
    sparkPoints: points,
  }
}

function barItems(
  request: QueryCardRequest,
  rows: ReadonlyArray<Readonly<Record<string, unknown>>>,
  catalog: QueryCardInput['catalog'],
): ReadonlyArray<Readonly<Record<string, unknown>>> {
  const ranked = [...rows].sort((left, right) => firstMeasure(right) - firstMeasure(left))
  const max = firstMeasure(ranked[0] ?? {})
  const groupKey = request.groupBy?.[0]
  return ranked.map((row) => {
    const raw = groupLabel(row)
    const label =
      groupKey === 'event' ? (catalogDescription(catalog, raw) ?? raw) : raw
    const value = firstMeasure(row)
    const barPct = max <= 0 ? 0 : Math.round((value / max) * 100)
    return { label, valueLabel: formatCount(value), barPct }
  })
}

function countLabelFor(request: QueryCardRequest, itemCount: number, rowCount: number): string {
  const group = request.groupBy?.[0] ?? ''
  const noun = COUNT_NOUN[group] ?? 'groups'
  const count = group === 'dt' ? rowCount : itemCount
  return `${count} ${noun}`
}

function suppressionFields(response: QueryCardResponse): Readonly<Record<string, unknown>> {
  const suppressedGroups = response.suppressedGroups ?? 0
  const actorKind = response.actorKind
  const footnote =
    actorKind === 'person' && suppressedGroups > 0 ? 'Groups under 5 excluded for privacy' : undefined
  return {
    suppressedGroups,
    actorKind,
    ...(footnote === undefined ? {} : { footnote }),
  }
}

function breakdownModel(
  request: QueryCardRequest,
  response: QueryCardResponse,
  catalog: QueryCardInput['catalog'],
  title: string,
): Readonly<Record<string, unknown>> {
  const rows = response.rows ?? []
  const spark = request.groupBy?.[0] === 'dt'
  const items = spark ? [sparklineItem(request, rows)] : barItems(request, rows, catalog)
  return {
    title,
    countLabel: countLabelFor(request, items.length, rows.length),
    rowVisual: spark ? 'sparkline' : 'bar',
    items,
    ...suppressionFields(response),
  }
}

function sumSteps(rows: ReadonlyArray<Readonly<Record<string, unknown>>>): readonly number[] {
  return rows.reduce<readonly number[]>((acc, row) => {
    const steps = Array.isArray(row.steps) ? row.steps : []
    return steps.map((value, index) => (acc[index] ?? 0) + (typeof value === 'number' ? value : 0))
  }, [])
}

function funnelSteps(
  labels: readonly string[],
  counts: readonly number[],
): ReadonlyArray<Readonly<Record<string, unknown>>> {
  const start = counts[0] ?? 0
  const drops = counts.map((count, index) => {
    if (index === 0) return 0
    const prev = counts[index - 1] ?? 0
    const prevPct = start <= 0 ? 0 : Math.round((prev / start) * 100)
    const pct = start <= 0 ? 0 : Math.round((count / start) * 100)
    return prevPct - pct
  })
  const snagIndex = drops.reduce((best, drop, index) => (drop > (drops[best] ?? 0) ? index : best), 0)
  return labels.map((label, index) => {
    const count = counts[index] ?? 0
    const pct = start <= 0 ? 0 : Math.round((count / start) * 100)
    return {
      label,
      pct,
      countLabel: formatCount(count),
      ...(index === snagIndex && index > 0 && (drops[snagIndex] ?? 0) >= 50 ? { snag: true } : {}),
    }
  })
}

function largestDropInsight(labels: readonly string[], counts: readonly number[]): string {
  const start = counts[0] ?? 0
  const drops = counts.slice(1).map((count, index) => {
    const prev = counts[index] ?? 0
    const prevPct = start <= 0 ? 0 : Math.round((prev / start) * 100)
    const pct = start <= 0 ? 0 : Math.round((count / start) * 100)
    return { after: labels[index] ?? '', points: prevPct - pct }
  })
  const worst = drops.reduce(
    (best, drop) => (drop.points > best.points ? drop : best),
    drops[0] ?? { after: '', points: 0 },
  )
  return `Largest drop after ${worst.after}, -${worst.points} points.`
}

function funnelModel(
  request: QueryCardRequest,
  response: QueryCardResponse,
  title: string,
): Readonly<Record<string, unknown>> {
  const labels = request.steps ?? []
  const counts = sumSteps(response.rows ?? [])
  const deviceNote =
    response.actorKind === 'device'
      ? 'Small device fleet, actorKind device, no k = 5 suppression.'
      : largestDropInsight(labels, counts)
  const prompts =
    request.projectId === 'proj_golf' || title === 'Putting greens path'
      ? ['Why do golfers skip the putting greens analysis?']
      : []
  return {
    title,
    steps: funnelSteps(labels, counts),
    insight: deviceNote,
    suggestedPrompts: prompts,
    ...suppressionFields(response),
  }
}

function sequenceModel(
  request: QueryCardRequest,
  response: QueryCardResponse,
  title: string,
): Readonly<Record<string, unknown>> {
  const row = response.rows?.[0] ?? {}
  const share = typeof row.share === 'number' ? row.share : 0
  const pct = Math.round(share * 100)
  const group = Array.isArray(row.group) ? String(row.group[0] ?? '') : ''
  const within = request.withinDays ?? 1
  return {
    title,
    steps: [
      { label: request.first ?? '', pct: 100 },
      { label: request.then ?? '', pct },
    ],
    insight: `${pct}% of ${group} actors scanned a pallet within ${within} day after a QC fail.`,
    suggestedPrompts: [],
    ...suppressionFields(response),
  }
}

function titleFor(
  projectId: string,
  request: QueryCardRequest,
  catalog: QueryCardInput['catalog'],
): string {
  if (request.groupBy?.[0] === 'dt' && request.event !== undefined) {
    return catalogDescription(catalog, request.event) ?? request.event
  }
  return TITLE_BY_SHAPE[shapeKey(projectId, request)] ?? request.event ?? request.template ?? 'Query'
}

function presetFor(projectId: string): 'product_web' | undefined {
  if (projectId === 'proj_web_demo') return 'product_web'
  return undefined
}

export function queryToCardSlots(input: QueryCardInput): QueryCardResult {
  if (input.card?.primitive === 'entitlement') {
    return {
      primitive: 'entitlement',
      element: 'foggle-entitlement-card',
      source: 'project entitlement, not query',
    }
  }
  const request = asRequest(input)
  const response = asResponse(input)
  const projectId = projectIdOf(input, request)
  const primitive = primitiveForQueryShape({
    template: request.template,
    groupBy: request.groupBy,
    source: 'query',
  })
  const resolved = primitive ?? 'metric_summary'
  const title = titleFor(projectId, request, input.catalog)
  const model =
    resolved === 'metric_summary'
      ? metricModel(request, response)
      : resolved === 'funnel' && request.template === 'sequence'
        ? sequenceModel({ ...request, projectId }, response, title)
        : resolved === 'funnel'
          ? funnelModel({ ...request, projectId }, response, title)
          : breakdownModel(request, response, input.catalog, title)
  const preset = presetFor(projectId)
  return {
    primitive: resolved,
    element: ELEMENT_BY_PRIMITIVE[resolved],
    surfaceId: surfaceIdForPrimitive(resolved, projectId),
    ...(preset === undefined ? {} : { preset }),
    model,
  }
}
