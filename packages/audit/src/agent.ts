import type { LoadMode } from '@foggle/core'
import type { Suggestion, SuggestionKind } from './suggestions.js'
import type { AuditReport, WidgetReport } from './types.js'

export interface AgentBriefOptions {
  /** Thresholds the caller passed to suggestWidgets; shown in the header. */
  lazyBytes?: number
  intentBytes?: number
  /** Free-form repo conventions appended to the rules section. */
  notes?: string[]
  generatedAt?: number
}

export interface AgentPlan {
  v: 1
  buildId?: string
  generatedAt: number
  thresholds: {
    minBytes: number
    minImpressions: number
    minCtr: number
    lazyBytes: number
    intentBytes: number
  }
  report: AuditReport
  suggestions: Suggestion[]
}

const KIND_ORDER: SuggestionKind[] = ['split', 'defer', 'lazy-load', 'collect-data', 'keep']

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} kB`
  return `${bytes} B`
}

function formatCount(value: number | undefined): string {
  if (value === undefined) return 'n/a'
  if (Math.abs(value - Math.round(value)) < 1e-9) return String(Math.round(value))
  return value.toFixed(1)
}

function formatPct(value: number | undefined): string {
  return value === undefined ? 'n/a' : `${(value * 100).toFixed(2)}%`
}

function code(value: string): string {
  return `\`${value.replace(/`/g, "'")}\``
}

function loadTiming(mode: LoadMode): string {
  return mode === 'intent' ? 'on intent (hover or focus)' : 'when it scrolls into view'
}

function widgetById(report: AuditReport): Map<string, WidgetReport> {
  return new Map(report.widgets.map((widget) => [widget.id, widget]))
}

function actionsForWidget(suggestions: Suggestion[], id: string): SuggestionKind[] {
  return KIND_ORDER.filter((kind) =>
    suggestions.some((suggestion) => suggestion.widget === id && suggestion.kind === kind),
  )
}

function evidenceLine(widget: WidgetReport | undefined, suggestion: Suggestion): string {
  const allocated = `${formatBytes(suggestion.allocatedBytes)} allocated`
  if (!widget) return allocated
  const parts: string[] = [allocated]
  if (widget.impressions !== undefined) {
    parts.push(`${formatCount(widget.impressions)} raw impressions`)
  }
  if (widget.effectiveImpressions !== undefined) {
    parts.push(`${formatCount(widget.effectiveImpressions)} effective impressions`)
  }
  if (widget.interactions !== undefined) {
    parts.push(`${formatCount(widget.interactions)} interactions`)
  }
  if (widget.correctedCtr !== undefined) {
    parts.push(`corrected CTR ${formatPct(widget.correctedCtr)}`)
  }
  return parts.join('; ')
}

function splitEvidence(widget: WidgetReport | undefined): string {
  if (!widget) return 'co-bundled with sibling widgets'
  const parts: string[] = []
  if (widget.coBundledWith.length) {
    parts.push(`co-bundled with ${widget.coBundledWith.map(code).join(', ')}`)
  }
  if (widget.outputs.length) {
    parts.push(`touches ${widget.outputs.length} output${widget.outputs.length === 1 ? '' : 's'}`)
  }
  if (widget.modules.length) {
    parts.push(`source modules: ${widget.modules.slice(0, 4).map(code).join(', ')}${widget.modules.length > 4 ? ', …' : ''}`)
  }
  return parts.join('; ')
}

function loadTask(
  suggestion: Suggestion,
  widget: WidgetReport | undefined,
  verb: 'defer' | 'lazy-load',
): string[] {
  const mode: LoadMode = suggestion.loadMode ?? 'visible'
  const timing = loadTiming(mode)
  const lines: string[] = [`- Action: \`${verb}\` · suggested \`loadMode: '${mode}'\` (load ${timing})`]
  lines.push(`- Why: ${suggestion.detail}`)
  lines.push(`- Evidence: ${evidenceLine(widget, suggestion)}`)
  lines.push(
    `- Do: in the foggle config, on the widget entry with \`id: '${suggestion.widget}'\`, set \`loadMode: '${mode}'\`. Keep the id, slot and component unchanged.`,
  )
  if (verb === 'lazy-load' && widget?.split === false) {
    lines.push('- Order: split this widget out first; setting `loadMode` on a shared chunk saves nothing yet.')
  }
  if (verb === 'defer') {
    lines.push(
      '- Optional: a separately built remote loaded through `loadWidget` is one delivery choice; it is not required by this brief.',
    )
  }
  lines.push(
    `- Done when: \`${suggestion.widget}\` resolves with \`loadMode: '${mode}'\` in the next profile, the build and tests pass, and the next report does not show a lower-priority verdict regressing.`,
  )
  return lines
}

function taskBlock(
  index: number,
  suggestion: Suggestion,
  widget: WidgetReport | undefined,
): string[] {
  const lines: string[] = []
  switch (suggestion.kind) {
    case 'split': {
      lines.push(`### ${index}. ${suggestion.title}`)
      lines.push('')
      lines.push('- Action: `split`')
      lines.push(`- Why: ${suggestion.detail}`)
      lines.push(`- Evidence: ${splitEvidence(widget)}`)
      lines.push(
        `- Do: give ${code(suggestion.widget)} its own build entry or import boundary so its own modules land in a separate output chunk from its siblings.`,
      )
      lines.push(
        `- Do not: change \`loadMode\` for ${code(suggestion.widget)} or move it to a remote until the next report shows \`split: true\`; do not edit generated bundles by hand.`,
      )
      lines.push(
        `- Done when: the next report shows \`split: true\` and \`coBundledWith: []\` for ${code(suggestion.widget)} (check its siblings too).`,
      )
      lines.push('')
      break
    }
    case 'defer':
    case 'lazy-load': {
      lines.push(`### ${index}. ${suggestion.title}`)
      lines.push('')
      lines.push(...loadTask(suggestion, widget, suggestion.kind))
      lines.push('')
      break
    }
    case 'collect-data': {
      lines.push(`### ${index}. ${suggestion.title}`)
      lines.push('')
      lines.push('- Action: `collect-data` (no code change)')
      lines.push(`- Why: ${suggestion.detail}`)
      lines.push(`- Evidence: ${evidenceLine(widget, suggestion)}`)
      lines.push(
        '- Do: leave the widget visible and keep collecting events. Check the app passes `buildId` and that consent is on, so events join this report.',
      )
      lines.push('- Done when: the widget has enough effective impressions for a `defer` or `keep` verdict, or it is intentionally accepted as unmeasured.')
      lines.push('')
      break
    }
    case 'keep': {
      lines.push(`- ${code(suggestion.widget)}. ${suggestion.detail}`)
      break
    }
    default: {
      const exhaustive: never = suggestion.kind
      throw new Error(`foggle: unexpected suggestion kind "${String(exhaustive)}"`)
    }
  }
  return lines
}

/**
 * Renders a deterministic, agent-readable work order from a report and its
 * suggestions. The Markdown is meant to be pasted into a coding agent: it
 * names the widget, the evidence, the exact change to make, what not to do,
 * and how to verify the result on the next report.
 */
export function renderAgentBrief(
  report: AuditReport,
  suggestions: Suggestion[],
  options: AgentBriefOptions = {},
): string {
  const lazyBytes = options.lazyBytes ?? 100_000
  const intentBytes = options.intentBytes ?? 150_000
  const generatedAt = options.generatedAt ?? report.generatedAt
  const minImpressions = report.minImpressions ?? 100
  const minCtr = report.minCtr ?? 0.02
  const widgets = widgetById(report)

  const high = suggestions.filter((suggestion) => suggestion.priority === 'high')
  const next = suggestions.filter(
    (suggestion) => suggestion.priority === 'medium' && suggestion.kind !== 'collect-data',
  )
  const measure = suggestions.filter((suggestion) => suggestion.kind === 'collect-data')
  const keep = suggestions.filter((suggestion) => suggestion.kind === 'keep')

  const counts = { high: high.length, medium: 0, low: 0 }
  for (const suggestion of suggestions) {
    if (suggestion.priority === 'medium') counts.medium += 1
    if (suggestion.priority === 'low') counts.low += 1
  }

  const lines: string[] = []
  lines.push(`# foggle agent brief for ${report.buildId ? `build ${report.buildId}` : 'widget audit'}`)
  lines.push('')
  lines.push(`Generated: ${new Date(generatedAt).toISOString()}`)
  lines.push(
    `Thresholds: min bytes ${formatBytes(report.minBytes)}; min effective impressions ${minImpressions}; min corrected CTR ${formatPct(minCtr)}; lazy-load from ${formatBytes(lazyBytes)}; intent at ${formatBytes(intentBytes)}.`,
  )
  lines.push(
    'Data: widget bytes from the esbuild metafile; usage from foggle events joined to this build. Effective impressions are raw impressions weighted by examination probability.',
  )
  lines.push(`Plan: ${high.length} high · ${counts.medium} medium · ${counts.low} low.`)
  lines.push('')
  lines.push(
    'Use this document as the task list. Make the "Do now" changes, verify them with the checklist near the end, then re-run the report. Do not act on the "Keep as is" or "Measure first" items beyond what they say.',
  )
  lines.push('')

  if (suggestions.length === 0) {
    lines.push('## No suggestions')
    lines.push('')
    lines.push('The report has no widgets to analyse. Check the widget mapping and metafile, then regenerate this brief.')
    lines.push('')
  }

  let index = 0
  if (high.length) {
    lines.push('## Do now (high priority)')
    lines.push('')
    for (const suggestion of high) {
      index += 1
      lines.push(...taskBlock(index, suggestion, widgets.get(suggestion.widget)))
    }
  }

  if (next.length) {
    lines.push('## Next (medium priority)')
    lines.push('')
    for (const suggestion of next) {
      index += 1
      lines.push(...taskBlock(index, suggestion, widgets.get(suggestion.widget)))
    }
  }

  if (measure.length) {
    lines.push('## Measure first (no code change)')
    lines.push('')
    for (const suggestion of measure) {
      index += 1
      lines.push(...taskBlock(index, suggestion, widgets.get(suggestion.widget)))
    }
  }

  if (keep.length) {
    lines.push('## Keep as is (no action)')
    lines.push('')
    for (const suggestion of keep) {
      lines.push(`- ${code(suggestion.widget)}. ${suggestion.detail}`)
    }
    lines.push('')
  }

  if (suggestions.length > 0) {
    lines.push('## Rules for the agent')
    lines.push('')
    lines.push('- Change only the widgets listed under "Do now", plus "Next" items when the human asks for them.')
    lines.push('- Do not edit generated bundles or `dist/` output by hand.')
    lines.push('- Do not change guards, ranking, rollout/holdout, privacy config or thresholds to force a verdict.')
    lines.push('- Do not add Module Federation or remote delivery unless the human asks. A `defer` verdict is a loading decision, not an architecture order.')
    lines.push('- Preserve widget ids, slot membership, existing tests and tracking (`data-foggle-widget`).')
    for (const note of options.notes ?? []) {
      lines.push(`- ${note}`)
    }
    lines.push('')
    lines.push('## Verify')
    lines.push('')
    lines.push('1. Make the changes above, then rebuild the app and run its tests.')
    lines.push('2. Regenerate the report from a fresh metafile and event log:')
    lines.push('')
    lines.push('   ```sh')
    lines.push(
      `   foggle-report --metafile <metafile.json> --map <widgets.json> --events <events.json>${report.buildId ? ` --build ${report.buildId}` : ''} --out report.json --brief next-brief.md`,
    )
    lines.push('   ```')
    lines.push('')
    lines.push('3. Check each "Done when" line above against the new report. If the event log is not available, report that verdicts could not be re-verified rather than guessing.')
    lines.push('4. Report back: files changed, which "Done when" checks pass, and the new verdict for every widget you touched.')
    lines.push('')
  }

  lines.push('## Reference')
  lines.push('')
  lines.push(
    '| Widget | Verdict | Allocated | Split | Impressions (effective) | Interactions | Corrected CTR | Suggested actions |',
  )
  lines.push('| --- | --- | ---: | :---: | ---: | ---: | ---: | --- |')
  for (const widget of report.widgets) {
    const id = widget.id.replace(/\|/g, '\\|')
    const impressions =
      widget.impressions === undefined
        ? 'n/a'
        : `${formatCount(widget.impressions)}${widget.effectiveImpressions !== undefined ? ` (${formatCount(widget.effectiveImpressions)})` : ''}`
    lines.push(
      `| \`${id}\` | ${widget.verdict} | ${formatBytes(widget.allocatedBytes)} | ${widget.split ? 'yes' : 'no'} | ${impressions} | ${formatCount(widget.interactions)} | ${formatPct(widget.correctedCtr)} | ${actionsForWidget(suggestions, widget.id).join(', ') || 'none'} |`,
    )
  }
  lines.push('')

  return lines.join('\n')
}

/** JSON companion to the brief for tooling and agents that want structured input. */
export function createAgentPlan(
  report: AuditReport,
  suggestions: Suggestion[],
  options: Pick<AgentBriefOptions, 'lazyBytes' | 'intentBytes' | 'generatedAt'> = {},
): AgentPlan {
  return {
    v: 1,
    ...(report.buildId !== undefined ? { buildId: report.buildId } : {}),
    generatedAt: options.generatedAt ?? report.generatedAt,
    thresholds: {
      minBytes: report.minBytes,
      minImpressions: report.minImpressions ?? 100,
      minCtr: report.minCtr ?? 0.02,
      lazyBytes: options.lazyBytes ?? 100_000,
      intentBytes: options.intentBytes ?? 150_000,
    },
    report,
    suggestions,
  }
}
