import type { AttributionReport } from './types.js'

function kb(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} kB`
  return `${bytes} B`
}

function pct(value: number | undefined): string {
  return value === undefined ? 'n/a' : `${(value * 100).toFixed(2)}%`
}

export function renderMarkdown(report: AttributionReport): string {
  const lines: string[] = []
  const { totals } = report

  lines.push('# foggle byte report')
  lines.push('')
  lines.push(`Generated: ${new Date(report.generatedAt).toISOString()}`)
  if (report.buildId) lines.push(`Build: ${report.buildId}`)
  lines.push('')
  lines.push('## Totals')
  lines.push('')
  lines.push('| Bucket | Bytes |')
  lines.push('| --- | ---: |')
  lines.push(`| Output | ${kb(totals.outputBytes)} |`)
  lines.push(`| Attributed to widgets | ${kb(totals.widgetBytes)} |`)
  lines.push(`| Shared between widgets | ${kb(totals.sharedBytes)} |`)
  lines.push(`| Shared infrastructure | ${kb(totals.infraBytes)} |`)
  lines.push(`| Unowned (shell, app code) | ${kb(totals.unownedBytes)} |`)
  lines.push('')
  lines.push('## Widgets')
  lines.push('')
  lines.push(
    '| Widget | Allocated | Own | Shared | Split | Corrected CTR | Bytes/interaction | Dead bytes | Verdict |',
  )
  lines.push('| --- | ---: | ---: | ---: | :---: | ---: | ---: | ---: | --- |')
  for (const w of report.widgets) {
    lines.push(
      `| ${w.id} | ${kb(w.allocatedBytes)} | ${kb(w.ownBytes)} | ${kb(w.sharedBytes)} | ${
        w.split ? 'yes' : 'no'
      } | ${pct(w.correctedCtr)} | ${
        w.bytesPerInteraction === undefined ? 'n/a' : kb(w.bytesPerInteraction)
      } | ${w.deadBytes === undefined ? 'n/a' : kb(w.deadBytes)} | ${w.verdict} |`,
    )
  }
  lines.push('')
  for (const w of report.widgets) {
    if (!w.reasons.length) continue
    lines.push(`- **${w.id}**: ${w.reasons.join('; ')}`)
  }
  lines.push('')

  if (report.shared.length) {
    lines.push('## Shared modules')
    lines.push('')
    lines.push('| Module | Bytes | Widgets |')
    lines.push('| --- | ---: | --- |')
    for (const m of report.shared.slice(0, 15)) {
      lines.push(`| ${m.module} | ${kb(m.bytes)} | ${m.widgets.join(', ')} |`)
    }
    lines.push('')
  }

  if (report.infra.length) {
    lines.push('## Shared infrastructure (excluded from widget allocation)')
    lines.push('')
    lines.push('| Module | Bytes |')
    lines.push('| --- | ---: |')
    for (const m of report.infra.slice(0, 10)) {
      lines.push(`| ${m.module} | ${kb(m.bytes)} |`)
    }
    lines.push('')
  }

  if (report.unowned.length) {
    lines.push('## Unowned modules')
    lines.push('')
    lines.push('| Module | Bytes |')
    lines.push('| --- | ---: |')
    for (const m of report.unowned.slice(0, 10)) {
      lines.push(`| ${m.module} | ${kb(m.bytes)} |`)
    }
    lines.push('')
  }

  lines.push('## Next actions')
  lines.push('')
  const split = report.widgets.filter((w) => w.verdict === 'split')
  const defer = report.widgets.filter((w) => w.verdict === 'defer')
  if (split.length) {
    lines.push(`- Split these out of the shared bundle first: ${split.map((w) => w.id).join(', ')}`)
  }
  if (defer.length) {
    lines.push(
      `- Defer these out of the eager path (split, above min bytes, low engagement): ${defer
        .map((w) => w.id)
        .join(', ')}`,
    )
  }
  if (!split.length && !defer.length) {
    lines.push('- No action above thresholds. Keep collecting impressions.')
  }
  lines.push('')

  return lines.join('\n')
}
