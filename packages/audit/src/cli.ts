#!/usr/bin/env node
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createAgentPlan, renderAgentBrief } from './agent.js'
import { analyze } from './analyze.js'
import { renderMarkdown } from './report.js'
import { suggestWidgets } from './suggestions.js'
import type { EsbuildMetafile, WidgetMapping } from './types.js'

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(resolve(path), 'utf8')) as T
}

function write(path: string, content: string): void {
  const target = resolve(path)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
}

const USAGE =
  'usage: foggle-report --metafile meta.json --map widgets.json [--events events.json] [--out report.json] [--markdown report.md] [--brief agent-brief.md] [--plan plan.json] [--build buildId] [--min-bytes 20000] [--min-impressions 100] [--min-ctr 0.02] [--lazy-bytes 100000] [--intent-bytes 150000] [--help]\n'

export function runCli(argv: string[]): number {
  // pnpm forwards a literal `--` before script flags, so accept both
  // `pnpm report --metafile ...` and `pnpm report -- --metafile ...`.
  const args = argv[0] === '--' ? argv.slice(1) : argv
  const { values } = parseArgs({
    args,
    options: {
      metafile: { type: 'string' },
      map: { type: 'string' },
      events: { type: 'string' },
      build: { type: 'string' },
      out: { type: 'string', default: 'foggle-report.json' },
      markdown: { type: 'string' },
      brief: { type: 'string' },
      plan: { type: 'string' },
      'min-bytes': { type: 'string', default: '20000' },
      'min-impressions': { type: 'string', default: '100' },
      'min-ctr': { type: 'string', default: '0.02' },
      'lazy-bytes': { type: 'string', default: '100000' },
      'intent-bytes': { type: 'string', default: '150000' },
      infra: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })

  if (values.help) {
    process.stdout.write(USAGE)
    return 0
  }

  if (!values.metafile || !values.map) {
    process.stderr.write(USAGE)
    return 2
  }

  const metafile = readJson<EsbuildMetafile>(values.metafile)
  const widgets = readJson<WidgetMapping[]>(values.map)
  const events = values.events
    ? readJson<import('@foggle/core').FoggleEventV2[]>(values.events)
    : undefined
  const infra = values.infra ? values.infra.split(',').map((s) => s.trim()) : undefined

  const report = analyze({
    metafile,
    widgets,
    events,
    buildId: values.build,
    infra,
    minBytes: Number(values['min-bytes']),
    minImpressions: Number(values['min-impressions']),
    minCtr: Number(values['min-ctr']),
  })

  const lazyBytes = Number(values['lazy-bytes'])
  const intentBytes = Number(values['intent-bytes'])
  const suggestions = suggestWidgets(report, { lazyBytes, intentBytes })
  // Only the human-facing artifacts (markdown/brief) need a full plan; both
  // are deterministic and derived from the same report + suggestions.
  const high = suggestions.filter((suggestion) => suggestion.priority === 'high').length

  write(values.out!, JSON.stringify(report, null, 2))
  if (values.markdown) write(values.markdown, renderMarkdown(report))
  if (values.brief) {
    write(
      values.brief,
      renderAgentBrief(report, suggestions, { lazyBytes, intentBytes }),
    )
  }
  if (values.plan) {
    write(values.plan, JSON.stringify(createAgentPlan(report, suggestions, { lazyBytes, intentBytes }), null, 2))
  }

  const written = [
    values.out,
    values.markdown && `${values.markdown} (markdown)`,
    values.brief && `${values.brief} (agent brief)`,
    values.plan && `${values.plan} (agent plan)`,
  ].filter(Boolean)

  process.stdout.write(
    [
      `foggle: ${report.widgets.length} widgets, ${report.totals.outputBytes} bytes total, ${high} high-priority suggestion${high === 1 ? '' : 's'}`,
      ...report.widgets.map(
        (w) =>
          `  ${w.verdict.padEnd(17)} ${w.id} · ${w.allocatedBytes} bytes${
            w.correctedCtr === undefined
              ? ''
              : `, corrected CTR ${(w.correctedCtr * 100).toFixed(2)}%`
          }`,
      ),
      `wrote ${written.join(', ')}`,
    ].join('\n') + '\n',
  )

  return 0
}

function invokedAsCli(): boolean {
  const entry = process.argv[1]
  if (entry === undefined) return false
  try {
    return realpathSync(resolve(entry)) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

const isMain = invokedAsCli()

if (isMain) {
  try {
    process.exitCode = runCli(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`foggle-report: ${(error as Error).message}\n`)
    process.exitCode = 1
  }
}
