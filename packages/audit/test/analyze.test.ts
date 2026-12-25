import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { FoggleEventV2 } from '@foggle/core'
import { analyze } from '../src/analyze.js'
import { runCli } from '../src/cli.js'
import { renderMarkdown } from '../src/report.js'
import type { EsbuildMetafile, WidgetMapping } from '../src/types.js'

type FoggleEvent = FoggleEventV2

function fixture<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as T
}

const metafile = fixture<EsbuildMetafile>('metafile.json')
const widgets = fixture<WidgetMapping[]>('widgets.json')

function events(): FoggleEvent[] {
  const list: FoggleEvent[] = []
  for (let i = 0; i < 10; i++) {
    list.push({ id: `ai${i}`, ts: 0, v: 2, event: '$impression', properties: { widget: 'widget.a', position: 0 } })
    list.push({ id: `bi${i}`, ts: 0, v: 2, event: '$impression', properties: { widget: 'widget.b', position: 1 } })
  }
  for (let i = 0; i < 3; i++) {
    list.push({ id: `ax${i}`, ts: 0, v: 2, event: '$interaction', properties: { widget: 'widget.a', position: 0 } })
  }
  for (let i = 0; i < 2; i++) {
    list.push({ id: `bx${i}`, ts: 0, v: 2, event: '$interaction', properties: { widget: 'widget.b', position: 1 } })
  }
  return list
}

describe('widget audit', () => {
  it('maps bytes through the import closure', () => {
    const report = analyze({ metafile, widgets, minBytes: 1000 })
    expect(report.totals).toEqual({
      outputBytes: 15_700,
      widgetBytes: 8_500,
      sharedBytes: 400,
      infraBytes: 6_500,
      unownedBytes: 700,
    })

    const a = report.widgets.find((w) => w.id === 'widget.a')!
    expect(a.ownBytes).toBe(6_100)
    expect(a.sharedBytes).toBe(200)
    expect(a.allocatedBytes).toBe(6_300)
    expect(a.modules).toContain('src/widgets/a/chart.tsx')
    expect(a.modules).toContain('src/lib/d3ish.ts')

    const b = report.widgets.find((w) => w.id === 'widget.b')!
    expect(b.allocatedBytes).toBe(2_200)
  })

  it('splits shared modules evenly and keeps infra out of widgets', () => {
    const report = analyze({ metafile, widgets, minBytes: 1000 })
    const format = report.shared.find((m) => m.module === 'src/lib/format.ts')!
    expect(format.widgets).toEqual(['widget.a', 'widget.b'])
    expect(format.bytes).toBe(400)
    expect(report.infra.map((m) => m.module)).toEqual([
      'node_modules/react/index.js',
      'node_modules/scheduler/index.js',
    ])
    expect(report.unowned[0]).toMatchObject({ module: 'src/shell.tsx', bytes: 700 })
  })

  it('does not treat a shared chunk as co-bundling separate widgets', () => {
    const splitMeta: EsbuildMetafile = {
      inputs: {
        'src/widgets/a/index.ts': {
          bytes: 10_000,
          imports: [{ path: 'src/lib/format.ts', kind: 'import-statement' }],
        },
        'src/widgets/b/index.ts': {
          bytes: 10_000,
          imports: [{ path: 'src/lib/format.ts', kind: 'import-statement' }],
        },
        'src/lib/format.ts': { bytes: 2_000, imports: [] },
      },
      outputs: {
        'dist/a.js': {
          bytes: 10_000,
          inputs: { 'src/widgets/a/index.ts': { bytesInOutput: 10_000 } },
        },
        'dist/b.js': {
          bytes: 10_000,
          inputs: { 'src/widgets/b/index.ts': { bytesInOutput: 10_000 } },
        },
        'dist/chunk.js': {
          bytes: 2_000,
          inputs: { 'src/lib/format.ts': { bytesInOutput: 2_000 } },
        },
      },
    }
    const report = analyze({
      metafile: splitMeta,
      widgets: [
        { id: 'widget.a', patterns: ['src/widgets/a/'] },
        { id: 'widget.b', patterns: ['src/widgets/b/'] },
      ],
      minBytes: 1000,
    })
    const a = report.widgets.find((w) => w.id === 'widget.a')!
    const b = report.widgets.find((w) => w.id === 'widget.b')!
    expect(a.split).toBe(true)
    expect(a.coBundledWith).toEqual([])
    expect(a.allocatedBytes).toBe(11_000)
    expect(b.allocatedBytes).toBe(11_000)
    expect(a.sharedModules).toHaveLength(1)
    expect(a.outputs).toEqual(['dist/a.js', 'dist/chunk.js'])
    expect(report.totals).toEqual({
      outputBytes: 22_000,
      widgetBytes: 22_000,
      sharedBytes: 2_000,
      infraBytes: 0,
      unownedBytes: 0,
    })
  })

  it('still flags two widgets bundled into the same output when they also share a chunk', () => {
    const meta: EsbuildMetafile = {
      inputs: {
        'src/widgets/tip.survey/index.ts': {
          bytes: 10_000,
          imports: [{ path: 'src/lib/format.ts', kind: 'import-statement' }],
        },
        'src/widgets/quick.tip/index.ts': {
          bytes: 10_000,
          imports: [{ path: 'src/lib/format.ts', kind: 'import-statement' }],
        },
        'src/lib/format.ts': { bytes: 2_000, imports: [] },
      },
      outputs: {
        'dist/tips.js': {
          bytes: 20_000,
          inputs: {
            'src/widgets/tip.survey/index.ts': { bytesInOutput: 10_000 },
            'src/widgets/quick.tip/index.ts': { bytesInOutput: 10_000 },
          },
        },
        'dist/chunk.js': {
          bytes: 2_000,
          inputs: { 'src/lib/format.ts': { bytesInOutput: 2_000 } },
        },
      },
    }
    const report = analyze({
      metafile: meta,
      widgets: [
        { id: 'tip.survey', patterns: ['src/widgets/tip.survey/'] },
        { id: 'quick.tip', patterns: ['src/widgets/quick.tip/'] },
      ],
      minBytes: 1000,
    })
    for (const widget of report.widgets) {
      expect(widget.split).toBe(false)
      expect(widget.coBundledWith).toHaveLength(1)
      expect(widget.verdict).toBe('split')
      expect(widget.allocatedBytes).toBe(11_000)
    }
    expect(report.totals).toEqual({
      outputBytes: 22_000,
      widgetBytes: 22_000,
      sharedBytes: 2_000,
      infraBytes: 0,
      unownedBytes: 0,
    })
  })

  it('flags co-bundled widgets and recommends splitting first', () => {
    const report = analyze({ metafile, widgets, minBytes: 1000 })
    for (const widget of report.widgets) {
      expect(widget.split).toBe(false)
      expect(widget.coBundledWith).toHaveLength(1)
      expect(widget.verdict).toBe('split')
      expect(widget.reasons.join(' ')).toContain('not-code-split')
    }
  })

  it('joins events and corrects for position', () => {
    const report = analyze({
      metafile,
      widgets,
      minBytes: 1000,
      minImpressions: 5,
      events: events(),
    })
    const a = report.widgets.find((w) => w.id === 'widget.a')!
    const b = report.widgets.find((w) => w.id === 'widget.b')!
    expect(a.impressions).toBe(10)
    expect(a.interactions).toBe(3)
    expect(a.rawCtr).toBeCloseTo(0.3)
    expect(a.correctedCtr).toBeCloseTo(0.3)
    expect(b.rawCtr).toBeCloseTo(0.2)
    expect(b.correctedCtr).toBeCloseTo(0.3)
    expect(b.correctedCtr!).toBeGreaterThan(b.rawCtr!)
    expect(a.effectiveImpressions).toBeCloseTo(10)
    expect(b.effectiveImpressions).toBeCloseTo(10 * (2 / 3))
    expect(a.deadBytes).toBe(Math.round(6_300 * 0.7))
    expect(b.deadBytes).toBe(Math.round(2_200 * 0.7))
  })

  it('recommends deferring a split, low-engagement widget', () => {
    const splitMeta: EsbuildMetafile = {
      inputs: {
        'src/widgets/a/index.ts': { bytes: 50_000, imports: [] },
        'src/widgets/b/index.ts': { bytes: 5_000, imports: [] },
      },
      outputs: {
        'dist/a.js': {
          bytes: 50_000,
          inputs: { 'src/widgets/a/index.ts': { bytesInOutput: 50_000 } },
        },
        'dist/b.js': {
          bytes: 5_000,
          inputs: { 'src/widgets/b/index.ts': { bytesInOutput: 5_000 } },
        },
      },
    }
    const lowEngagement: FoggleEvent[] = Array.from({ length: 100 }, (_, i) => ({
      id: `e${i}`,
      ts: 0,
      v: 2 as const,
      event: '$impression',
      properties: { widget: 'widget.a', position: 0 },
    }))
    lowEngagement.push({
      id: 'click',
      ts: 0,
      v: 2,
      event: '$interaction',
      properties: { widget: 'widget.a', position: 0 },
    })

    const report = analyze({
      metafile: splitMeta,
      widgets: [
        { id: 'widget.a', patterns: ['src/widgets/a/'] },
        { id: 'widget.b', patterns: ['src/widgets/b/'] },
      ],
      minBytes: 1000,
      minImpressions: 10,
      events: lowEngagement,
    })
    const a = report.widgets.find((w) => w.id === 'widget.a')!
    expect(a.split).toBe(true)
    expect(a.verdict).toBe('defer')
    expect(a.reasons.join(' ')).toContain('low-engagement: corrected CTR 1.00% < 2.00%')
    expect(a.reasons.join(' ')).toContain('defer:')
    const b = report.widgets.find((w) => w.id === 'widget.b')!
    expect(b.verdict).toBe('insufficient-data')
  })

  it('reports insufficient-data when a widget has no events at all', () => {
    const meta: EsbuildMetafile = {
      inputs: { 'src/widgets/lonely/index.ts': { bytes: 50_000, imports: [] } },
      outputs: {
        'dist/lonely.js': {
          bytes: 50_000,
          inputs: { 'src/widgets/lonely/index.ts': { bytesInOutput: 50_000 } },
        },
      },
    }
    const report = analyze({
      metafile: meta,
      widgets: [{ id: 'lonely', patterns: ['src/widgets/lonely/'] }],
      minBytes: 1000,
    })
    const lonely = report.widgets[0]
    expect(report.minCtr).toBe(0.02)
    expect(lonely.verdict).toBe('insufficient-data')
    expect(lonely.reasons).toEqual(['insufficient-data: no impressions yet (100 needed)'])
    expect(lonely.effectiveImpressions).toBeUndefined()
  })

  it('counts effective (position-adjusted) impressions toward minImpressions, not raw ones', () => {
    const meta: EsbuildMetafile = {
      inputs: {
        'src/widgets/top/index.ts': { bytes: 10_000, imports: [] },
        'src/widgets/lower/index.ts': { bytes: 50_000, imports: [] },
      },
      outputs: {
        'dist/top.js': { bytes: 10_000, inputs: { 'src/widgets/top/index.ts': { bytesInOutput: 10_000 } } },
        'dist/lower.js': { bytes: 50_000, inputs: { 'src/widgets/lower/index.ts': { bytesInOutput: 50_000 } } },
      },
    }
    const events: FoggleEvent[] = []
    for (let i = 0; i < 200; i++) {
      events.push({ id: `ti${i}`, ts: 0, v: 2, event: '$impression', properties: { widget: 'top', position: 0 } })
    }
    for (let i = 0; i < 100; i++) {
      events.push({ id: `tx${i}`, ts: 0, v: 2, event: '$interaction', properties: { widget: 'top', position: 0 } })
      events.push({ id: `li${i}`, ts: 0, v: 2, event: '$impression', properties: { widget: 'lower', position: 1 } })
    }
    const options = {
      metafile: meta,
      widgets: [
        { id: 'top', patterns: ['src/widgets/top/'] },
        { id: 'lower', patterns: ['src/widgets/lower/'] },
      ],
      minBytes: 1000,
      events,
    }
    // Position 1 is never clicked while position 0 is clicked 50% of the time,
    // so its examination probability hits the 0.05 floor: 100 raw impressions
    // are only 5 effective impressions of evidence.
    const cautious = analyze({ ...options, minImpressions: 10 })
    const lowerCautious = cautious.widgets.find((w) => w.id === 'lower')!
    expect(lowerCautious.impressions).toBe(100)
    expect(lowerCautious.effectiveImpressions).toBeCloseTo(5)
    expect(lowerCautious.verdict).toBe('insufficient-data')
    expect(lowerCautious.reasons.join(' ')).toContain('5 effective impressions < 10 (100 raw impressions)')

    const permissive = analyze({ ...options, minImpressions: 5 })
    const lowerPermissive = permissive.widgets.find((w) => w.id === 'lower')!
    expect(lowerPermissive.verdict).toBe('defer')
    expect(lowerPermissive.reasons.join(' ')).toContain(
      'low-engagement: 0 interactions across 5 effective impressions (100 raw)',
    )
    expect(permissive.widgets.find((w) => w.id === 'top')!.verdict).toBe('keep')
  })

  it('honours a custom minCtr threshold', () => {
    const meta: EsbuildMetafile = {
      inputs: { 'src/widgets/a/index.ts': { bytes: 50_000, imports: [] } },
      outputs: {
        'dist/a.js': { bytes: 50_000, inputs: { 'src/widgets/a/index.ts': { bytesInOutput: 50_000 } } },
      },
    }
    const events: FoggleEvent[] = []
    for (let i = 0; i < 100; i++) {
      events.push({ id: `i${i}`, ts: 0, v: 2, event: '$impression', properties: { widget: 'a', position: 0 } })
    }
    events.push({ id: 'x', ts: 0, v: 2, event: '$interaction', properties: { widget: 'a', position: 0 } })
    const report = analyze({
      metafile: meta,
      widgets: [{ id: 'a', patterns: ['src/widgets/a/'] }],
      minBytes: 1000,
      minImpressions: 10,
      minCtr: 0.005,
      events,
    })
    expect(report.minCtr).toBe(0.005)
    expect(report.widgets[0].verdict).toBe('keep')
    expect(report.widgets[0].reasons.join(' ')).toContain('engaged: corrected CTR 1.00%')
  })

  it('weights sampled events and filters by buildId', () => {
    const list: FoggleEvent[] = []
    for (let i = 0; i < 5; i++) {
      list.push({
        id: `a${i}`,
        ts: 0,
        v: 2,
        event: '$impression',
        properties: { widget: 'widget.a', position: 0 },
        sampleRate: 0.5,
        buildId: 'build-1',
      })
    }
    for (let i = 0; i < 2; i++) {
      list.push({
        id: `ax${i}`,
        ts: 0,
        v: 2,
        event: '$interaction',
        properties: { widget: 'widget.a', position: 0 },
        buildId: 'build-1',
      })
    }
    for (let i = 0; i < 10; i++) {
      list.push({
        id: `bi${i}`,
        ts: 0,
        v: 2,
        event: '$impression',
        properties: { widget: 'widget.a', position: 0 },
        buildId: 'build-2',
      })
    }
    for (let i = 0; i < 10; i++) {
      list.push({
        id: `bx${i}`,
        ts: 0,
        v: 2,
        event: '$interaction',
        properties: { widget: 'widget.a', position: 0 },
        buildId: 'build-2',
      })
    }

    const filtered = analyze({
      metafile,
      widgets,
      minBytes: 1000,
      minImpressions: 5,
      events: list,
      buildId: 'build-1',
    })
    expect(filtered.buildId).toBe('build-1')
    const a = filtered.widgets.find((w) => w.id === 'widget.a')!
    expect(a.impressions).toBe(10)
    expect(a.interactions).toBe(2)
    expect(a.rawCtr).toBeCloseTo(0.2)

    const unfiltered = analyze({
      metafile,
      widgets,
      minBytes: 1000,
      minImpressions: 5,
      events: list,
    })
    const all = unfiltered.widgets.find((w) => w.id === 'widget.a')!
    expect(all.impressions).toBe(20)
    expect(all.interactions).toBe(12)
    expect(all.rawCtr).toBeCloseTo(0.6)
  })

  it('renders a markdown report and writes files from the CLI', () => {
    const report = analyze({ metafile, widgets, minBytes: 1000 })
    const markdown = renderMarkdown(report)
    expect(markdown).toContain('# foggle byte report')
    expect(markdown).toContain('widget.a')
    expect(markdown).toContain('Split these out')

    const dir = mkdtempSync(join(tmpdir(), 'foggle-'))
    writeFileSync(join(dir, 'meta.json'), JSON.stringify(metafile))
    writeFileSync(join(dir, 'map.json'), JSON.stringify(widgets))
    const code = runCli([
      '--metafile',
      join(dir, 'meta.json'),
      '--map',
      join(dir, 'map.json'),
      '--out',
      join(dir, 'report.json'),
      '--markdown',
      join(dir, 'report.md'),
      '--min-bytes',
      '1000',
      '--min-ctr',
      '0.05',
      '--brief',
      join(dir, 'brief.md'),
      '--plan',
      join(dir, 'plan.json'),
      '--lazy-bytes',
      '4000',
      '--intent-bytes',
      '6000',
    ])
    expect(code).toBe(0)
    const written = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'))
    expect(written.widgets).toHaveLength(2)
    expect(written.minCtr).toBe(0.05)
    expect(readFileSync(join(dir, 'report.md'), 'utf8')).toContain('# foggle byte report')

    const brief = readFileSync(join(dir, 'brief.md'), 'utf8')
    expect(brief).toContain('# foggle agent brief')
    expect(brief).toContain('## Do now (high priority)')
    expect(brief).toContain('Split widget.a from its bundle')
    expect(brief).toContain('min corrected CTR 5.00%')
    expect(brief).toContain('lazy-load from 4.0 kB')
    expect(brief).not.toMatch(/federate/i)

    const plan = JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8'))
    expect(plan.v).toBe(1)
    expect(plan.thresholds).toMatchObject({ lazyBytes: 4000, intentBytes: 6000, minCtr: 0.05 })
    expect(plan.report.widgets).toHaveLength(2)
    expect(plan.suggestions.map((suggestion: { kind: string }) => suggestion.kind)).toEqual([
      'split',
      'split',
      'lazy-load',
    ])
  })

  it('accepts a leading -- forwarded by pnpm', () => {
    const dir = mkdtempSync(join(tmpdir(), 'foggle-'))
    writeFileSync(join(dir, 'meta.json'), JSON.stringify(metafile))
    writeFileSync(join(dir, 'map.json'), JSON.stringify(widgets))
    const code = runCli([
      '--',
      '--metafile',
      join(dir, 'meta.json'),
      '--map',
      join(dir, 'map.json'),
      '--out',
      join(dir, 'report.json'),
      '--min-bytes',
      '1000',
    ])
    expect(code).toBe(0)
    const written = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'))
    expect(written.widgets).toHaveLength(2)
  })
})
