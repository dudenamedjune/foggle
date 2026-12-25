export type QueryCardPrimitive = 'metric_summary' | 'breakdown' | 'funnel' | 'property_approval'

export function primitiveForQueryShape(input: {
  readonly template?: 'aggregate' | 'funnel' | 'sequence'
  readonly groupBy?: readonly string[]
  readonly source?: 'rollups' | 'query' | 'catalog' | 'pending'
}): QueryCardPrimitive | undefined {
  if (input.source === 'pending') return 'property_approval'
  if (input.source === 'catalog') return undefined
  if (input.template === 'funnel' || input.template === 'sequence') return 'funnel'
  if ((input.groupBy?.length ?? 0) > 0) return 'breakdown'
  return 'metric_summary'
}

export function surfaceIdForPrimitive(primitive: QueryCardPrimitive, projectId: string): string {
  return `foggle_${primitive}_${projectId}`
}
