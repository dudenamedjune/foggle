import { describe, expect, it } from 'vitest'
import type { FoggleEventV2 } from '@foggle/core'
import { createAgentPlan, renderAgentBrief } from '../src/agent.js'
import { analyze } from '../src/analyze.js'
import { suggestWidgets } from '../src/suggestions.js'
import type { EsbuildMetafile, WidgetMapping } from '../src/types.js'

type FoggleEvent = FoggleEventV2

const metafile: EsbuildMetafile = {
  inputs: {
    'src/widgets/tips.ts': {
      bytes: 1000,
      imports: [
        { path: 'src/widgets/tip.survey.tsx', kind: 'import-statement' },
        { path: 'src/widgets/quick.tip.tsx', kind: 'import-statement' },
      ],
    },
    'src/widgets/tip.survey.tsx': { bytes: 1200, imports: [] },
    'src/widgets/quick.tip.tsx': { bytes: 1300, imports: [] },
    'src/widgets/promo.tsx': { bytes: 4000, imports: [] },
    'src/widgets/wallet.tsx': { bytes: 3000, imports: [] },
    'src/widgets/chart.tsx': { bytes: 3000, imports: [] },
    'src/widgets/tiny.tsx': { bytes: 400, imports: [] },
  },
  outputs: {
    'dist/chunks/tips.js': {
      bytes: 3500,
      inputs: {
        'src/widgets/tips.ts': { bytesInOutput: 1000 },
        'src/widgets/tip.survey.tsx': { bytesInOutput: 1200 },
        'src/widgets/quick.tip.tsx': { bytesInOutput: 1300 },
      },
    },
    'dist/promo.js': { bytes: 4000, inputs: { 'src/widgets/promo.tsx': { bytesInOutput: 4000 } } },
    'dist/wallet.js': { bytes: 3000, inputs: { 'src/widgets/wallet.tsx': { bytesInOutput: 3000 } } },
    'dist/chart.js': { bytes: 3000, inputs: { 'src/widgets/chart.tsx': { bytesInOutput: 3000 } } },
    'dist/tiny.js': { bytes: 400, inputs: { 'src/widgets/tiny.tsx': { bytesInOutput: 400 } } },
  },
}

const widgets: WidgetMapping[] = [
  { id: 'tip.survey', patterns: ['src/widgets/tip.survey.tsx'] },
  { id: 'quick.tip', patterns: ['src/widgets/quick.tip.tsx'] },
  { id: 'promo.carousel', patterns: ['src/widgets/promo.tsx'] },
  { id: 'wallet.balance', patterns: ['src/widgets/wallet.tsx'] },
  { id: 'insights.chart', patterns: ['src/widgets/chart.tsx'] },
  { id: 'help.link', patterns: ['src/widgets/tiny.tsx'] },
]

function events(): FoggleEvent[] {
  const list: FoggleEvent[] = []
  const push = (widget: string, kind: 'impression' | 'interaction', n: number) => {
    for (let i = 0; i < n; i++) {
      list.push({
        id: `${widget}-${kind}-${i}`,
        ts: 0,
        v: 2,
        event: kind === 'impression' ? '$impression' : '$interaction',
        properties: { widget, position: 0 },
        buildId: 'b1',
      })
    }
  }
  push('promo.carousel', 'impression', 200)
  push('promo.carousel', 'interaction', 1)
  push('wallet.balance', 'impression', 100)
  push('wallet.balance', 'interaction', 20)
  push('insights.chart', 'impression', 10)
  return list
}

const options = { lazyBytes: 3000, intentBytes: 3500 }

function reportAndSuggestions(suggestionOptions: typeof options = options) {
  const report = analyze({
    metafile,
    widgets,
    events: events(),
    buildId: 'b1',
    minBytes: 1000,
    minImpressions: 100,
    minCtr: 0.02,
    now: 1_700_000_000_000,
  })
  return { report, suggestions: suggestWidgets(report, suggestionOptions) }
}

describe('agent brief', () => {
  it('groups suggestions into do-now, next, measure and keep sections', () => {
    const { report, suggestions } = reportAndSuggestions()
    const brief = renderAgentBrief(report, suggestions, options)

    expect(brief).toContain('# foggle agent brief for build b1')
    expect(brief).toContain('Generated: 2023-11-14T22:13:20.000Z')
    expect(brief).toContain('min bytes 1.0 kB')
    expect(brief).toContain('min effective impressions 100')
    expect(brief).toContain('min corrected CTR 2.00%')
    expect(brief).toContain('lazy-load from 3.0 kB')
    expect(brief).toContain('intent at 3.5 kB')

    const section = (title: string) => {
      const start = brief.indexOf(`## ${title}`)
      expect(start, `missing section ${title}`).toBeGreaterThanOrEqual(0)
      const rest = brief.slice(start + 3)
      const nextHeading = rest.indexOf('\n## ')
      return nextHeading === -1 ? rest : rest.slice(0, nextHeading)
    }

    const high = section('Do now (high priority)')
    expect(high).toContain('### 1. Defer promo.carousel')
    expect(high).toContain('### 2. Split quick.tip from its bundle')
    expect(high).toContain('### 3. Split tip.survey from its bundle')
    expect(high.indexOf('### 1. Defer promo.carousel')).toBeLessThan(
      high.indexOf('### 2. Split quick.tip'),
    )
    expect(high).toContain('- Action: `split`')
    expect(high).toContain('co-bundled with `quick.tip`')
    expect(high).toContain('- Do not: change `loadMode` for `tip.survey`')
    expect(high).toContain('- Done when: the next report shows `split: true`')
    expect(high).toContain("- Action: `defer` · suggested `loadMode: 'intent'` (load on intent (hover or focus))")
    expect(high).toContain("on the widget entry with `id: 'promo.carousel'`, set `loadMode: 'intent'`")
    expect(high).toContain('0.50% corrected CTR')
    expect(high).toContain('Optional: a separately built remote loaded through `loadWidget`')
    expect(high).not.toMatch(/federate/i)

    const next = section('Next (medium priority)')
    expect(next).toContain('### 4. Load insights.chart lazily')
    expect(next).toContain('### 5. Load wallet.balance lazily')
    expect(next).toContain("- Action: `lazy-load` · suggested `loadMode: 'visible'`")
    expect(next).not.toContain('promo.carousel')
    expect(next).not.toContain('tip.survey')

    const measure = section('Measure first (no code change)')
    expect(measure).toContain('### 6. Collect more data for insights.chart')
    expect(measure).toContain("- Action: `collect-data` (no code change)")
    expect(measure).toContain('10 impressions so far')

    const keep = section('Keep as is (no action)')
    expect(keep).toContain('- `help.link`.')
    expect(keep).toContain('- `wallet.balance`.')
    expect(keep).not.toContain('insights.chart')

    expect(brief).toContain('## Rules for the agent')
    expect(brief).toContain('Do not add Module Federation or remote delivery unless the human asks')
    expect(brief).toContain('## Verify')
    expect(brief).toContain('foggle-report --metafile <metafile.json> --map <widgets.json> --events <events.json> --build b1')
    expect(brief).not.toMatch(/federate/i)

    const reference = section('Reference')
    expect(reference).toContain('| Widget | Verdict | Allocated | Split | Impressions (effective) | Interactions | Corrected CTR | Suggested actions |')
    expect(reference).toContain('| `promo.carousel` | defer | 4.0 kB | yes | 200 (200) | 1 | 0.50% | defer |')
    expect(reference).toContain('| `tip.survey` | split | 1.2 kB | no | n/a | n/a | n/a | split |')
    expect(reference).toContain('| `help.link` | keep | 400 B | yes | n/a | n/a | n/a | keep |')
  })

  it('tells the agent to split before lazy-loading a co-bundled widget', () => {
    const low = { lazyBytes: 1000, intentBytes: 1200 }
    const { report, suggestions } = reportAndSuggestions(low)
    const brief = renderAgentBrief(report, suggestions, low)
    expect(brief).toContain('Load tip.survey lazily')
    expect(brief).toContain('- Order: split this widget out first; setting `loadMode` on a shared chunk saves nothing yet.')
  })

  it('is deterministic and appends custom notes to the rules', () => {
    const { report, suggestions } = reportAndSuggestions()
    const first = renderAgentBrief(report, suggestions, options)
    const second = renderAgentBrief(report, suggestions, options)
    expect(second).toBe(first)

    const withNotes = renderAgentBrief(report, suggestions, {
      ...options,
      notes: ['Use `pnpm build` and `pnpm test` in this repo.', 'Widget config lives in `src/foggle.ts`.'],
    })
    expect(withNotes).toContain('- Use `pnpm build` and `pnpm test` in this repo.')
    expect(withNotes).toContain('- Widget config lives in `src/foggle.ts`.')
  })

  it('handles an empty report with a short no-suggestions brief', () => {
    const report = analyze({ metafile: { inputs: {}, outputs: {} }, widgets: [], now: 0 })
    const brief = renderAgentBrief(report, suggestWidgets(report), { generatedAt: 0 })
    expect(brief).toContain('# foggle agent brief for widget audit')
    expect(brief).toContain('## No suggestions')
    expect(brief).not.toContain('## Do now')
    expect(brief).not.toContain('## Rules for the agent')
    expect(brief).toContain('| Widget | Verdict |')
  })

  it('builds a structured plan companion with thresholds and suggestions', () => {
    const { report, suggestions } = reportAndSuggestions()
    const plan = createAgentPlan(report, suggestions, options)
    expect(plan.v).toBe(1)
    expect(plan.buildId).toBe('b1')
    expect(plan.generatedAt).toBe(report.generatedAt)
    expect(plan.thresholds).toEqual({
      minBytes: 1000,
      minImpressions: 100,
      minCtr: 0.02,
      lazyBytes: 3000,
      intentBytes: 3500,
    })
    expect(plan.report).toBe(report)
    expect(plan.suggestions).toBe(suggestions)

    const defaults = createAgentPlan(report, suggestions)
    expect(defaults.thresholds.lazyBytes).toBe(100_000)
    expect(defaults.thresholds.intentBytes).toBe(150_000)
  })

  it('uses default thresholds for legacy reports without minCtr/minImpressions', () => {
    const { report, suggestions } = reportAndSuggestions()
    const legacy = { ...report }
    delete legacy.minCtr
    delete legacy.minImpressions
    const brief = renderAgentBrief(legacy, suggestions)
    expect(brief).toContain('min effective impressions 100')
    expect(brief).toContain('min corrected CTR 2.00%')
    expect(createAgentPlan(legacy, suggestions).thresholds.minImpressions).toBe(100)
    expect(createAgentPlan(legacy, suggestions).thresholds.minCtr).toBe(0.02)
  })
})
