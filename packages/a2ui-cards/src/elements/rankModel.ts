import { readOwn } from '../security/prototype.js'
import { readModelNumber } from './cardModel.js'

export { readModelNumber }

export type RankTone = 'err' | 'warn' | 'neutral' | 'ok'

export interface RankRow {
  readonly name: string
  readonly kb: string
  readonly usage: string
  readonly verdict: string
  readonly tone: RankTone
}

const DEFAULT_ROWS: readonly RankRow[] = [
  { name: 'LegacyPromoBanner', kb: '24.8 kB', usage: '0 clicks · 1,420 views', verdict: 'Dead weight', tone: 'err' },
  { name: 'TeamAuditModal', kb: '17.8 kB', usage: '2 clicks · 410 views', verdict: 'Split first', tone: 'warn' },
  { name: 'BillingUsageChart', kb: '14.2 kB', usage: '18 clicks · 690 views', verdict: 'Defer', tone: 'neutral' },
  { name: 'CheckoutSummary', kb: '9.4 kB', usage: '612 clicks · 1,420 views', verdict: 'Keep', tone: 'ok' },
]

export function readOwnRows(model: Readonly<Record<string, unknown>>): readonly RankRow[] {
  const raw = readOwn(model, 'rows')
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_ROWS
  return raw.slice(0, 5).map(normalizeRow).filter((row): row is RankRow => row !== null)
}

function normalizeRow(value: unknown): RankRow | null {
  if (value === null || typeof value !== 'object') return null
  const name = readOwn(value, 'name')
  const kb = readOwn(value, 'kb')
  const usage = readOwn(value, 'usage')
  const verdict = readOwn(value, 'verdict')
  const tone = readOwn(value, 'tone')
  if (typeof name !== 'string' || typeof kb !== 'string' || typeof usage !== 'string' || typeof verdict !== 'string') {
    return null
  }
  return { name, kb, usage, verdict, tone: normalizeTone(tone) }
}

function normalizeTone(value: unknown): RankTone {
  if (value === 'err' || value === 'warn' || value === 'ok' || value === 'neutral') return value
  return 'neutral'
}
