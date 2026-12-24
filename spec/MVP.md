# foggle MVP spec

Status: v0.1 working slice. This document is the contract for the code in this
repo. If code and spec disagree, the spec wins and the code is a bug.

## 1. One sentence

foggle gives React widgets a policy layer: it records which widgets users
actually see and use, resolves a per-user order and load mode inside fixed
guards, and turns the build's module graph into a byte report that says what to
split or defer.

## 2. What the MVP proves

1. **Personalisation without a router dependency.** A `FoggleSlot` renders the
   declared order with no provider, and a guard-compliant per-user order with a
   provider, using the History API as the default location source.
2. **Every ordering decision is bounded and explainable.** Each widget in a
   resolved profile carries a reason (`cold-start`, `ranked`, `pinned`,
   `guard:exposure`, `guard:stability`, `guard:byte-budget`, …), and
   `assertProfile()` rejects any profile that breaks a guard.
3. **Bytes can be mapped to widgets.** Given an esbuild metafile and a
   widget→path map, the report allocates bundle bytes per widget through the
   import closure, separates shared modules from shared infrastructure, and
   flags widgets that are bundled with siblings (split before deferring).

## 3. Non-goals for v0.1

- No server, no profile endpoint, no signed profiles, no collector. Profiles
  resolve on device; `statsSync` is an injectable client seam with no backend.
- No warehouse and no hosted dashboard backend. The report is JSON + Markdown,
  and `dashboard/` is a local client-only studio that builds its report in the
  browser from a real esbuild metafile, this browser's foggle events, and the
  same live widget app the demo ships. No report-file ingestion or server.
- No module-federation runtime dependency. `loadWidget` is the seam; wiring it
  to `loadRemote` is a one-line integration (section 9).
- No slate/list-wise bandit. Exploration is one bounded move per week.
- No cross-tab live sync, no SSR streaming, no service worker caching.
- No Amplitude/OTel adapters shipped. Sinks are an interface; examples only.

## 4. Packages

The published npm package is `foggle` `0.1.1`. Consumers import `foggle` or
`foggle/react` for the React runtime, `foggle/core` for the pure TypeScript
core, and `foggle/audit` for the widget audit. This repo still builds three
workspace packages for development.

| Published entry | Workspace package | Responsibility | Depends on |
| --- | --- | --- | --- |
| `foggle/core` | `packages/core` (`@foggle/core`) | Config/profile types, ordering, guards, stats, position-bias correction, events with consent/sampling, vitals tracking, sinks, location source, storage | nothing |
| `foggle`, `foggle/react` | `packages/react` (`foggle`) | `FoggleProvider`, `FoggleSlot`, `useFoggleWidget`, in-view/dwell hooks, PerformanceObserver vitals capture | `foggle/core`, React ≥18 |
| `foggle/audit` | `packages/audit` (`@foggle/audit`) | esbuild metafile to widget byte report, suggestion rules, CLI | `foggle/core` |
| `dashboard/` | `dashboard/` | Live "foggle Studio": mounts the real demo widget app, generates a real esbuild metafile at build time, and recomputes the widget audit, verdicts and `suggestWidgets` from browser events in real time | `@foggle/audit`, `demo/` |

`foggle` never imports a router. React Router support is the History adapter
plus, later, an optional `@foggle/react-router` package.

## 5. Definitions

- **Impression**: a widget was at least 50% visible for at least 1000 ms, and
  was rendered (not merely a loading fallback). Recorded once per widget per
  session.
- **Interaction**: a captured click or explicit `recordInteraction` call.
- **Engagement rate**: `interactions / impressions`, decayed by
  `halfLifeDays`, smoothed by `priorStrength` toward `priorRate`. The widget audit
  uses it. The on-device order does not.
- **Recorded engagement**: an interaction that updates widget stats
  (`foggle:stats:v1`) and is stored as an `interaction` event: `click`,
  `dblclick`, `keydown` (Enter or Space on a non-native target), `submit` and
  `change`. The widget audit and telemetry use recorded engagements.
- **Ranking engagement**: the recorded engagements that may change rank under
  the default signal rules. These are the accessible activations of a call to
  action: a `click`, including the `click` a native `<button>` or link sends
  when Enter or Space activates it, and `keydown` with Enter on a non-native
  target. These write `signals.click` or `signals.enter` and `lastInteractionAt`.
  Space on a non-native target, `dblclick`, `submit` and `change` are recorded
  engagements but not default ranking engagements. A view impression is recorded
  for the widget audit and telemetry and is neither.
- **Signal**: a named count and value on `WidgetStats.signals`, such as
  `click`, `enter`, `dwell`, `impression`, `submit`, `change`, or a custom
  name recorded with `recordSignal`.
- **Ranking score**: the weighted blend of configured `SignalRule`s. Each rule
  reads a measure (`count`, `rate` per impression, or `value`), applies a curve
  (`linear`, `log`, `sqrt`, or `cap`), and decays by `halfLifeDays`. When
  `ranking.signals` is omitted, the rules are click and enter counts. Legacy
  stats without a `signals` map fall back to `interactions` and
  `lastInteractionAt`.
- **Examination probability** `e(p)`: estimated share of users who look at
  position `p`, from pooled CTR by position (position-based model).
- **Corrected CTR**: `sum(interactions) / sum(impressions_at_p × e(p))`.
  Used for *decisions*, not for the on-device runtime order.
- **Effective impressions**: `sum(impressions_at_p × e(p))`, the
  position-adjusted evidence behind corrected CTR. `minImpressions` is compared
  against effective impressions, not raw ones, so a widget buried at a
  low-examination position is not judged on inflated opportunity.
- **Dead bytes**: `allocatedBytes × max(0, 1 − min(1, correctedCtr))` for a
  widget with impressions. A heuristic aligned with corrected CTR, not a
  guarantee.
- **Exposure floor**: minimum share of sessions a widget must appear in. A
  widget not shown for `ceil(1/floor)` sessions is forced to the front of its
  slot's personalisable region.
- **Holdout**: share of users who always receive the declared order. Guards
  still apply to them, so the control is not allowed to violate budgets.

## 6. Data contracts

### Config (excerpt)

```ts
{
  version: 1,
  widgets: [{
    id: 'promo.carousel',
    slot: 'home.feed',
    order: 2,                 // declared order = cold start
    remote: 'marketing',      // optional
    loadMode: 'visible',      // eager | visible | intent | idle
    bytes: 310_000,           // from the widget audit
    criticality: 'low',
    rank: { min: 2, max: 20 },
    exposureFloor: 0.05,
    alwaysShow: false,
    neverPersonalize: false,
    ranking: { weight: 1, baseline: 1, signals: [{ signal: 'click', weight: 1 }] },
  }],
  ranking: { halfLifeDays: 14, priorStrength: 20, priorRate: 0.05,
             explorationRate: 0.1, minImpressions: 20, maxMovePerWeek: 2,
             signals: [{ signal: 'click', weight: 1 }, { signal: 'enter', weight: 1 }],
             positionBias: false,
             cadence: { mode: 'session', cooldownMs: 0, minAgeMs: 0,
                        minSignals: 1, minImpressions: 0, hysteresis: 0 } },
  guards: { aboveFoldMaxBytes: 120_000, maxConcurrentRemotes: 3 },
  rollout: { enabled: true, holdout: 0.1, seed: 'foggle' },
  privacy: { redact: ['url.query'] },
}
```

### Profile (output of resolution)

```json
{
  "v": 1,
  "profileId": "p_1f2k",
  "bucket": "treatment",
  "order": { "home.feed": ["wallet.balance", "insights.chart", "promo.carousel"] },
  "load": { "promo.carousel": "visible", "wallet.balance": "eager" },
  "reasons": { "insights.chart": "ranked", "promo.carousel": "guard:byte-budget" },
  "createdAt": 1734567890123,
  "expiresAt": 1735172690123,
  "reorderedAt": 1734567890123
}
```

### Event (excerpt)

```json
{
  "id": "e_9ab", "ts": 1734567890123, "v": 1,
  "kind": "impression",
  "session": "s_9ab", "user": "u_7f1", "bucket": "treatment", "profile": "p_1f2k",
  "buildId": "build-2026-12-16", "sampleRate": 1,
  "route": "/home", "widget": "promo.carousel", "slot": "home.feed",
  "position": 3, "loadMode": "visible", "bytes": 310000,
  "redacted": ["route.query"]
}
```

Event kinds and their extra fields:

| Kind | Emitted when | Extra fields |
| --- | --- | --- |
| `navigation` | Provider mounts and on every route change | `route` |
| `impression` | Widget was 50% visible for 1000 ms, once per widget per session | `position`, `loadMode`, `remote`, `bytes` |
| `interaction` | Captured click or `recordInteraction` | `position`, `interactionType`, `interacted`, optional `meta` (auto-track descriptor) |
| `load` | A `loadWidget` attempt settles, ok or failed | `remote`, `remoteStatus` (`ok`/`error`/`timeout`), `loadMs`, `error` |
| `error` | A `loadWidget` attempt rejects; sent alongside the failed `load` | `remote`, `remoteStatus: "error"`, `error` |
| `vital` | Core Web Vital snapshot reported as the page hides/unloads | `metric`, `value`, `rating`, `widget` when mapped to a widget |

Every event carries `buildId` when configured and `sampleRate` (`1 / probability`
the event was kept). Two gates run in the emitter before anything is buffered:

- **Consent**: `consent: false` or `consent: () => false` makes `emit` return
  false and buffer nothing. Consent is read live; if it is false at flush time,
  already-buffered events are discarded, not sent.
- **Sampling**: with `sample < 1` an event is kept with that probability and
  stamped with its `sampleRate`. The widget audit weights sampled events by
  `1 / sampleRate` so joined counts estimate the full population.

Redaction runs on the event before it reaches the buffer or any sink.

### Core Web Vitals

`foggle` observes LCP, INP, CLS, TTFB, FCP and TBT with `PerformanceObserver`
(or `performance.getEntriesByType` for already-finished paint/navigation
entries). Snapshots use these bands:

| Metric | Good | Needs improvement | Poor |
| --- | ---: | ---: | ---: |
| LCP | ≤ 2500 ms | ≤ 4000 ms | > 4000 ms |
| INP | ≤ 200 ms | ≤ 500 ms | > 500 ms |
| CLS | ≤ 0.1 | ≤ 0.25 | > 0.25 |
| TTFB | ≤ 800 ms | ≤ 1800 ms | > 1800 ms |
| FCP | ≤ 1800 ms | ≤ 3000 ms | > 3000 ms |
| TBT | ≤ 200 ms | ≤ 600 ms | > 600 ms |

LCP uses the element, layout shift uses its source node, and Event Timing uses
the event target to find the nearest `[data-foggle-widget]` ancestor;
`FoggleSlot` sets that attribute. Vitals are captured when the provider mounts
(disable with `vitals={false}`) and emitted once the page becomes hidden or
fires `pagehide`; the provider flushes in the same turn so the batch is not lost
on unload. A bfcache restore resets the tracker. Metric capture is pure in
`foggle/core` (`createVitalsTracker`, `rateVital`) and DOM wiring is in
`foggle` (`observeVitals`).

### Stats sync (optional seam)

`FoggleProvider` accepts `statsSync: { loadStats(userId), saveStats(userId, stats) }`.
After mount it calls `loadStats` once. A returned snapshot is authoritative: it
replaces local stats and is stored locally. If it returns `undefined`, local
stats (when any exist) seed `saveStats`. Once loading settles, every local stats
change writes local storage and calls `saveStats`. No sync backend ships in
v0.1; without `statsSync`, stats remain device-local.

### Report (output of the widget audit)

See `packages/audit/src/types.ts`. Key fields per widget:
`ownBytes`, `sharedBytes`, `allocatedBytes`, `split`, `coBundledWith`,
`impressions`, `effectiveImpressions`, `interactions`, `rawCtr`,
`correctedCtr`, `deadBytes`, `verdict`, `reasons`. The report echoes the policy
it used: `minBytes`, `minImpressions`, and `minCtr` (default 0.02).

## 7. Resolution algorithm

For each slot, in this order:

1. **Declared order**. Sort by `order`, tie-break by id.
2. **Holdout**. If the user hashes into the holdout, stop: declared order.
3. **Pinned**. `alwaysShow` widgets take the front, in declared order.
4. **Locked**. `neverPersonalize` widgets keep their declared index.
5. **Score**. Eligible widgets use the configured signal rules, or a
   `scoreWidget` runtime hook when one is provided. Ineligible widgets stay on
   the declared-order prior (`cold-start`). Eligibility uses
   `cadence.minAgeMs`, `cadence.minSignals`, and `cadence.minImpressions`.
   Default rules count click and enter. View impressions are not a default
   input, so recording an impression never changes the order. Ranking reads
   `foggle:stats:v1`. A legacy `foggle:ranking-stats:v1` snapshot is read on
   mount only when stored stats have no `signals` map. `ranking.minImpressions`
   is accepted but ignored by ranking; use `cadence.minImpressions` instead.
   `cadence.mode` defaults to `session`: the React provider resolves once after
   hydration and holds that order for the rest of the session. `live`
   re-resolves as stats change. `interval` re-resolves after `cooldownMs`.
   `hysteresis` requires a relative score margin before a widget displaces an
   earlier widget. `cooldownMs` keeps the previous slot order and marks
   `guard:cooldown`.
6. **Exploration**. With probability `explorationRate`, deterministically move
   one widget up one place.
7. **Exposure**. Under-exposed widgets jump to the front of the personalisable
   region.
8. **Bounds**. Clamp each widget into `rank.min..rank.max` by swapping.
9. **Stability**. On every resolve, `enforceStability` clamps each
   personalisable widget to `maxMovePerWeek` positions from its index in
   `previousOrder`, and marks a clamped widget `guard:stability`. The React
   provider reads `previousOrder` once, from the profile saved at mount, and
   keeps it for the life of the page. The limit is therefore measured from the
   order shown when the page loaded, not from the last resolve and not per
   calendar week. A widget whose target is further away moves up to
   `maxMovePerWeek` places per page load and finishes the move on later loads.
10. **Load guards**. Walk the final order, sum eager bytes and eager remotes;
    demote any eager widget that would break `aboveFoldMaxBytes` or
    `maxConcurrentRemotes` to `visible`, and record the reason.

`assertProfile(config, profile)` re-checks all of it: completeness, slot
membership, pinned prefix, locked index, bounds, eager bytes, eager remotes.
It is the testable form of the guards.

## 8. Widget audit algorithm

1. **Bytes per module**: sum `bytesInOutput` across outputs.
2. **Ownership**: for each widget, match seed modules by path pattern, then walk
   the import graph transitively. A module reached by one widget is owned; by
   several, it is shared.
3. **Infra**: anything under `node_modules/` (configurable) is excluded from
   widget allocation and reported separately.
4. **Allocation**: shared module bytes are split evenly across the widgets that
   reach them. Documented simplification: a module reached by two widgets is
   charged half to each, regardless of how often each uses it.
5. **Co-bundling**: a widget is `split: false` when any output containing its
   modules also contains another widget's modules.
6. **Engagement join**: impressions and interactions are aggregated per widget
   and position; corrected CTR is computed with the position-based model. Each
   event is weighted by `1 / sampleRate` when `sampleRate < 1` (events with
   `sampleRate <= 0` are skipped). With `--build`/`buildId`, only events
   carrying that `buildId` are joined. Non-engagement kinds (`navigation`,
   `load`, `error`, `vital`) do not affect CTR.
7. **Verdict** (first matching rule wins; `minBytes` default 20 000,
   `minImpressions` default 100 effective impressions, `minCtr` default 0.02):
   - `keep`. Allocated bytes below `minBytes` (`below-threshold`).
   - `split`. Co-bundled with sibling widgets (`not-code-split`). Splitting is
     the prerequisite for deferring; loading a shared chunk lazily still ships
     every sibling, so nothing is saved yet. This is a packaging fact and is
     checked before usage sufficiency.
   - `insufficient-data`. Split, but no impressions yet or fewer than
     `minImpressions` effective impressions (`insufficient-data`).
   - `defer`. Split, above `minBytes`, with enough effective impressions, and
     either zero interactions or corrected CTR below `minCtr`
     (`low-engagement`). The widget is used often enough to observe but rarely
     enough to justify eager loading; move it out of the initial path (load
     lazily on view or intent). `defer` is a loading/usage decision, not a
     Module Federation order; federation is an optional delivery seam.
   - `keep`. Otherwise engaged: corrected CTR at or above `minCtr`
     (`engaged`).

   Low engagement is a point-estimate rule, not a confidence bound; raise
   `minImpressions` or lower `minCtr` for more conservative calls. Each reason
   string starts with its machine-readable tag (`below-threshold`,
   `not-code-split`, `insufficient-data`, `low-engagement`, `defer`,
   `engaged`).

### Suggestions (`suggestWidgets(report, options?)`)

Suggestions are computed from the report only; no hidden policy. Each has a
widget, kind, priority, title, detail, allocated bytes and optional `loadMode`
and `savingBytes`. Output is sorted by priority (`high` > `medium` > `low`), then
allocated bytes descending, then widget id, then kind.

- `split` (high). `verdict === 'split'`; names the co-bundled siblings and
  explains that splitting is required before lazy loading or caching can help.
- `defer` (high). `verdict === 'defer'`; cites zero interactions or the
  corrected CTR against `minCtr` over effective impressions; carries
  `loadMode` (`intent` at or above `intentBytes`, otherwise `visible`) and
  `savingBytes = allocatedBytes`. No separate `lazy-load` suggestion is emitted
  for the same widget.
- `collect-data` (medium). `verdict === 'insufficient-data'`; shows current
  effective (and raw) impressions against `minImpressions`.
- `keep` (low). Otherwise; notes below-threshold or engaged with corrected CTR.
- `lazy-load` (medium, additive). Emitted only when `verdict` is `split`,
  `insufficient-data`, or `keep`, for widgets at or above `lazyBytes` (default
  100 000). `loadMode` is `intent` at or above `intentBytes` (default
  150 000), otherwise `visible`; the detail names the matching timing.
  `savingBytes = allocatedBytes`.

### Agent brief (`renderAgentBrief`, `createAgentPlan`)

`foggle/audit` turns a report and its suggestions into a deterministic
Markdown work order for a coding agent, plus a JSON companion.

- `renderAgentBrief(report, suggestions, options?)`. Options: `lazyBytes`,
  `intentBytes` (echoed in the header), `notes` (extra rule bullets),
  `generatedAt`. Output sections, in order:
  - Header: build id (when present), timestamp, thresholds (`minBytes`,
    `minImpressions` effective, `minCtr`, `lazyBytes`, `intentBytes`), data
    provenance and a task count summary.
  - **Do now (high priority)**: `split` and `defer` suggestions, in suggestion
    order. Each task lists action, why (suggestion detail), evidence (for
    `split`: co-bundled siblings, outputs touched, source modules; for
    `defer`/`lazy-load`: allocated bytes, raw and effective impressions,
    interactions, corrected CTR), what to do, what not to do, and a "Done when"
    check against the next report. `defer`/`lazy-load` tasks name the config
    change (`id: '<widget>'`, `loadMode: '<visible|intent>'`) and the load
    timing. `split` tasks say not to change `loadMode` or move to a remote
    until `split: true`. A `lazy-load` task for a still-co-bundled widget adds
    an explicit "split first" order line. `defer` tasks note that remote
    delivery via `loadWidget` is optional, not required.
  - **Next (medium priority)**: non-deferred `lazy-load` suggestions.
  - **Measure first (no code change)**: `collect-data` tasks, with a reminder
    to verify `buildId` and consent.
  - **Keep as is (no action)**: `keep` bullets.
  - **Rules for the agent**: change only named widgets; never edit generated
    bundles; never change guards, ranking, rollout/holdout, privacy config or
    thresholds to force a verdict; never add Module Federation/remote delivery
    unless asked; preserve ids, slots, tests and tracking; plus `notes`.
  - **Verify**: rebuild and test, a copyable `foggle-report ... --brief` command
    with the report's build id, and a report-back instruction covering which
    "Done when" checks passed and the new verdicts.
  - **Reference**: one table row per widget (widget, verdict, allocated bytes,
    split, raw impressions with effective in parentheses, interactions,
    corrected CTR, suggested actions).
  - An empty report yields a short brief with a "No suggestions" section only.
  - Nothing in the brief prescribes Module Federation from usage data.
- `createAgentPlan(report, suggestions, options?)` returns
  `{ v: 1, buildId?, generatedAt, thresholds: { minBytes, minImpressions, minCtr, lazyBytes, intentBytes }, report, suggestions }`.
  Legacy reports without `minImpressions`/`minCtr` use the same defaults as
  `suggestWidgets` (100 and 0.02); default lazy/intent thresholds are 100 000
  and 150 000.
- CLI: `foggle-report` accepts `--brief <file.md>`, `--plan <file.json>`,
  `--lazy-bytes`, `--intent-bytes`. `--help` and `-h` print usage and exit 0.
  Briefs and plans are generated from the same suggestion options as the
  suggestion list; plain `--out` report JSON is unchanged (it does not embed
  suggestions).
- Studio: the Suggestions view has a "Hand this plan to a coding agent" panel
  with **Copy brief** (async clipboard, with an inline fallback message if
  unavailable), **Download .md**, and **Download .json** (`createAgentPlan` for
  the live report). File names are
  `foggle-agent-brief-<buildId|report>.{md,json}`. It uses the same
  `renderAgentBrief` as the CLI, with the Studio thresholds.

### Demo and Studio

`demo/` is a two-part consumer-finance app ("Northstar") sharing one product
surface in `demo/src/experience.tsx`:

- `demo/src/main.tsx` is the standalone demo shell: sidebar, topbar, and
  `<DemoExperience controller={controller} />`. `pnpm demo` builds it and serves
  it on port 5173. `demo/dist/index.html` also runs from `file://` through a
  manual location source.
- `DemoExperience` renders a greeting, four summary cards, and a `FoggleSlot`
  named `home.feed` with seven real widget components. It takes a
  `DemoController` (`useLiveDemo`) and supports three modes: **personalized**
  (provider on with live ordering), **holdout** (provider with
  `rollout.holdout` forced to 1: original order with events and vitals still
  flowing), and **on refresh** (provider with session cadence: the order stays
  fixed during the session and re-resolves on refresh; events and vitals still
  flow). The selected mode persists in `localStorage`. The provider uses a browser-local `statsSync`, a 300ms flush
  sink that feeds the controller's event log, `loadWidget` for the
  remote-configured `help.link` widget (with a switch to force rejection), and
  vitals enabled. An "Under the hood" inspector shows bucket, profile id,
  resolved order with reason and load chips, recent events, and consent and
  remote-failure switches. The standalone demo topbar holds Reset demo.
- `dashboard/` is the live Studio. `dashboard/build.mjs` runs esbuild over the
  six demo widget entry points (`tips.ts` exports `tip.survey` and `quick.tip`
  together, making them genuinely co-bundled) to obtain a real metafile, then
  bundles `dashboard/src/main.tsx` with that metafile, the widget map and the
  shared `demo/src/config.ts` build id injected. It serves on port 5174 via
  `node dashboard/serve.mjs`. There is no fixture report and no report upload.
- The Studio calls `useLiveDemo()` once at the root and keeps
  `<DemoExperience>` mounted (hidden, not unmounted) while other views are
  active, so impressions and interactions continue to accumulate. The live
  report is `analyze({ metafile, widgets, events, buildId, minBytes,
  minImpressions, minCtr })` memoized on the event list; suggestions are
  `suggestWidgets(report, { lazyBytes, intentBytes })`.
- Studio thresholds are constants tuned to the demo's real widget bundles:
  `MIN_BYTES = 750`, `MIN_IMPRESSIONS = 3`, `MIN_CTR = 0.02`,
  `LAZY_BYTES = 1_800`, `INTENT_BYTES = 2_100` (`dashboard/src/main.tsx`).
  Views: **Live demo** (the shared experience), **Overview** (metric cards,
  engagement bars, top suggestions, verdict counts, recent events),
  **Suggestions** (filterable cards plus the active thresholds and a reading
  guide), **Widgets** (build totals, per-widget allocation/usage/verdict table
  with reason tokens, output chunks, shared modules), and **Events** (counts by
  kind, kind filters, raw event table with detail tokens, `buildId` and
  `sampleRate`). The sidebar holds a workspace Scope control (Personalized |
  Global), navigation, a consent switch, build id and Reset demo;
  the topbar shows live/paused status and captured event counts. Personalized
  scope is the browser-local Studio described here. Global scope is reserved
  for the dev backend's global routing and global usage: this browser's
  activity will be included once the backend receives it, never by merging
  local event storage into backend aggregates, and without a configured
  backend read client it shows a coming-soon shell.
- Reset demo clears demo `localStorage` keys, clears the event log, rotates the
  tab-scoped session id, restores the default mode/consent/remote state, and
  bumps the provider key. Events from the outgoing provider's final unmount
  flush carry timestamps older than the reset cutoff and are ignored so the
  fresh log starts clean. Session rotation is an integration concern, not a
  Studio control.

## 9. Integration

### Without a router, without a provider

```tsx
<FoggleSlot id="promo.carousel" component={PromoCarousel} />
```

Renders as a normal component. Nothing else changes.

### With a provider (History default)

```tsx
<FoggleProvider
  config={config}
  userId={hashedUserId}
  buildId={buildId}
  consent={() => consentPlatform.hasConsent('analytics')}
  statsSync={statsSync}
  sinks={[beaconSink('/api/foggle')]}
>
  <FoggleSlot name="home.feed" components={{ 'promo.carousel': PromoCarousel }} />
</FoggleProvider>
```

`buildId` joins beacons to the widget audit built from the same bundle.
`consent` gates event collection live. `statsSync` is optional; `vitals` defaults
to `true`.

### Automatic interaction tracking (`autoTrack`)

`autoTrack?: boolean | { clicks?, keyboard?, events?, detail?, env?, actions?, dwell? }`
on `FoggleProvider` controls automatic interaction capture for slot content.
`resolveAutoTrack` normalises it once at the provider boundary and the runtime
carries the resolved shape (`{ events, detail, env, actions }`).

- Defaults (`undefined` or `true`): `events: ['click']`, `detail: false`,
  `env: false`, `actions: {}`. This keeps the pre-existing behavior and event
  shape exactly.
- `false` disables all automatic capture. Manual
  `recordInteraction(type?, meta?)` from `useFoggleWidget` still works.
- `clicks` (default true) adds `click`. `keyboard` adds `keydown`, recorded as
  `interactionType: 'keydown'` only for Enter/Space and only when the target is
  not inside a natively activatable element (`button`, `a[href]`, `input`,
  `select`, `textarea`, `summary`), which already emits a click. `events`
  adds any other native event types (`dblclick`, `submit`, `change`, `focusin`,
  ...). The final list is the deduplicated union, and listeners are passive for
  `scroll`, `wheel`, `touchstart`, `touchmove`, `pointermove` and `mousemove`.
- The native type is the `interactionType` for captured events. `click`,
  `dblclick`, `keydown`, `submit` and `change` count as recorded engagement
  and move stats (`recordInteraction`). Of these, only `click`, including the
  `click` a native `<button>` or link sends on Enter or Space, and `keydown`
  with Enter on a non-native target, are ranking engagements and can change
  rank. Space on a non-native target does not change rank. Every other captured type is activity only (`recordActivity`),
  recorded without a stats change.
- `detail` attaches `meta: { source: 'auto', element, role?, action?, widgetName, component?, description? }`. `element` is the activation
  owner's lower-case tag, `role` its ARIA role when present, `action` comes from
  `data-action` on the owner or the first matching entry in `actions`, and the
  widget fields come from `WidgetConfig.label`, the loaded component's
  `displayName`/`name`, and `WidgetConfig.description`.
- `env` attaches `meta: { userAgent, platform, language, viewport, url }`.
  `viewport` is `"<width>x<height>"`, and `url` keeps origin and pathname only,
  on the same privacy rule as event redaction.
- `actions` is a selector-to-action-name map, matched in insertion order via
  `closest`.
- The descriptor is structural and coarse only. It never includes text
  content, input values, query strings or any user-entered data, and captured
  events still pass through consent, sampling, redaction and sinks.
- `dwell` defaults to false. When true, a ready slot that is allowed and at
  least 50% visible accumulates dwell while the tab is visible, then records
  `recordSignal(id, 'dwell', elapsedMs)` when the slot leaves view, the tab
  hides, or the component unmounts. When false, no dwell listeners or timers
  are attached.

`recordSignal(widgetId, signal, value?, meta?)` is on the runtime.
`useFoggleWidget` binds it to the widget id. `<FoggleProvider scoreWidget>`
accepts `(ctx: ScoreContext) => number`. A non-finite result falls back to
`ctx.defaultScore`. Guards still run after the hook.

The demo enables `autoTrack={{ keyboard: true, detail: true, env: true }}` and
gives every demo widget a `label` and `description`.

### React Router

No adapter needed in v0.1: React Router drives `history.pushState`, and the
History source observes it. An optional adapter can later supply real route
matches and pending navigation.

### Module Federation (optional remote loading)

```tsx
<FoggleProvider
  config={config}
  userId={hashedUserId}
  loadWidget={(id) => loadRemote(widgets[id].remote).then((m) => m.default)}
>
```

Never let the profile carry a remote URL. The profile carries widget ids; the
loader maps ids to allowlisted remotes. Module Federation is an optional
delivery mechanism for widgets the report marks `defer`; the widget audit
never prescribes it from usage data alone.

### Sinks

`FoggleSink` is `{ send(events), flush?, enabled? }`. Amplitude is an adapter,
not a dependency: map each canonical event to `amplitude.track`, set the same
pseudonymous user id, mirror opt-out into `setOptOut`, flush on `pagehide`.
Send behavioural events to Amplitude; send perf/audit events to the
warehouse, because the byte/usage decisions need the module-graph join.

## 10. Verification

Automated (this repo):

- `packages/core/test/order.test.ts`. Cold start, ranking, holdout, pinned,
  locked, bounds, byte budget, concurrency, stability, exposure, determinism,
  and `assertProfile` rejecting broken profiles.
- `packages/core/test/positionBias.test.ts`. Examination curve and corrected
  rates.
- `packages/core/test/events.test.ts`. Redaction, sampling (`sampleRate`),
  `buildId`, sink fan-out, consent gate (blocking, live revoke, buffer discard).
- `packages/core/test/vitals.test.ts`. Vital ratings, snapshot assembly,
  CLS session windows, INP percentile, TBT sum, zero-CLS handling.
- `packages/core/test/source.test.ts`. Location source and route globs.
- `packages/audit/test/analyze.test.ts`. Closure byte mapping, shared
  split, infra exclusion, co-bundling (including shared-chunk vs own-output),
  event join, sample weighting, build filtering, verdict precedence, effective
  impressions gate, `minCtr`, corrected dead bytes, CLI output.
- `packages/audit/test/suggestions.test.ts`. Split, defer (including no
  duplicate lazy-load and zero-interaction copy), lazy-load thresholds
  (`visible` vs `intent`), effective-impression evidence, insufficient data,
  keep reasons, custom thresholds, legacy-report defaults, priority ordering.
- `packages/audit/test/agent.test.ts`. Brief sections and ordering,
  split/defer/lazy-load/collect-data/keep task copy, split-first warning,
  no `federate` wording, determinism, custom notes, empty report, legacy
  threshold defaults, `createAgentPlan` shape; the CLI test also writes
  `--brief` and `--plan` artifacts with custom lazy/intent thresholds.
- `packages/react/test/slot.test.tsx`. With/without provider, profile order,
  declared-order fallback, `when`, remote widgets in container slots without a
  local component.
- `packages/react/test/vitals.test.ts`. PerformanceObserver wiring, nearest
  widget mapping for vitals, hidden/pagehide emission, bfcache reset.
- Note: provider effects (navigation emission, consent discard, flush timing)
  are not exercised by the Node-env test suite; they were verified in the
  browser apps.

Acceptance criteria for the MVP:

- Every resolved profile in the test matrix passes `assertProfile`.
- A user in the holdout gets exactly the declared order, every time.
- Consent false buffers and sends no events; revoking consent discards the buffer.
- Every emitted event carries `buildId` (when set) and `sampleRate`.
- Each `loadWidget` attempt emits exactly one `load`; a rejection emits one `error`.
- The widget audit weights sampled events and filters by `buildId` when asked.
- Vitals snapshots classify against the table above and map to the owning
  widget via `[data-foggle-widget]`.
- The widget audit totals reconcile: output bytes = widget + shared + infra + unowned.
- The CLI produces JSON and Markdown from a real esbuild metafile.
- `suggestWidgets` puts `split` before `defer` for co-bundled widgets, gives a
  `defer` verdict exactly one high-priority action with its loadMode, and
  suggests `lazy-load` only above the configured byte threshold.
- A navigation event fires on provider mount and on route changes only; a
  profile re-resolution after an impression or interaction does not emit one.
- The demo builds and serves the Northstar app with Personalized, Holdout and
  On refresh modes, and the inspector reflects resolved order, reasons, live
  events, consent and remote-load failure.
- The Studio builds from a real esbuild metafile of the demo widgets (no
  fixture), mounts the live demo, and renders Overview, Suggestions, Widgets
  and Events from actual report + captured event data; a click in the demo
  appears as an interaction event and updates the report on the next flush.
- `renderAgentBrief` produces a deterministic, readable work order from any
  report + suggestions (with no `federate` prescriptions); the CLI writes
  `--brief` Markdown and `--plan` JSON from the same thresholds; the Studio's
  Suggestions view offers Copy brief, Download .md and Download .json built
  from the live report, and reports a graceful message when the clipboard is
  unavailable.
- Contrast: all text passes WCAG 2.2 AA (≥ 4.5:1 normal, ≥ 3:1 large) on its
  computed background in every Studio tab and the demo's interactive states;
  interactive control borders, switch tracks, focus rings and data bars meet
  the 3:1 non-text threshold. Token values: `--muted #56605a`,
  `--faint #5f6963`, `--control-line #857f74`, `--bar-muted #687fd2`; both
  stylesheets declare the same tokens. This is checked by a browser audit,
  not by a committed pixel test.
- The React package imports nothing from a router.

Field criteria (not testable in this repo, listed so the MVP is judged on the
right things): after splitting and deferring the flagged widgets, bytes
transferred per journey and INP improve on a holdout cohort with no guard
violations.

## 11. Known limits

- **Hydration**: the server renders the declared order; persisted stats load
  after mount and can reorder. Reserve layout space or move to cookie-carried
  profiles before shipping to users with poor CLS budgets.
- **Position-bias correction is pooled**, not per-user randomised. Interleaving
  is the stronger method and belongs in M2.
- **Slate effects are ignored**: moving A up can cannibalise B. v0.1 bounds
  moves instead of modelling the slate.
- **Stats are device-local** unless `statsSync` is provided. Even then the
  synced snapshot loads once after mount and replaces local stats; events
  recorded before it resolves are replaced, and no backend ships here.
- **Vitals are end-of-page metrics**: a session that never hides or unloads
  emits none. LCP is the last observed entry (it is not explicitly frozen on
  first input). Widget mapping for vitals is nearest-ancestor, so page-level shifts
  and TBT have no widget. TTFB may round below 1 ms in preview origins.
- **Shared-module allocation is even**, not marginal. It is directionally
  right, not exact.
- **Low-engagement verdicts use a point estimate.** `defer` is called when
  corrected CTR is below `minCtr` after `minImpressions` effective impressions;
  it is not a confidence bound, and a 0-interaction sample can still be noise.
  Raise `minImpressions` for more conservative calls.
- **Exposure floor is session-count based**, not a true share of sessions.
- **The Studio has no backend and analyses only this browser's demo.** Bytes
  come from a real esbuild metafile of the six demo widget entry points
  generated at build time (`dashboard/build.mjs`); usage comes from foggle
  events persisted in this browser's `localStorage` and flushed by the live
  demo. There is no warehouse query, no multi-user aggregation, no report-file
  upload, and the metafile covers the demo widgets (React and other
  infrastructure are excluded as `node_modules`, and the demo shell is not an
  entry point). Because the minified demo widgets are tiny (roughly 0.7–2.1 kB
  allocated), Studio thresholds are scaled to them; production reports should
  use the CLI with appropriate `--min-bytes`, `--min-impressions`, `--min-ctr`.
  `defer`/`lazy-load` savings are the widget's full allocated bytes, not a
  measured delta in initial load.
- **The widget audit sees only the metafile it is given.** A truly remote micro
  frontend's bytes live in its own build, so a host-side report does not count
  them.

## 12. Roadmap

**M1 (next)**: cookie/SSR profile delivery; React Router adapter; `loadRemote`
adapter with retry, timeout (`remoteStatus: "timeout"`) and cancellation; freeze
LCP at first input; webpack stats plugin alongside esbuild; per-widget marginal
byte allocation.

**M2**: profile service (signed, cached, CDN-friendly); collector and sync
backend behind `statsSync`; segment-level priors; slate-aware ranking;
interleaving for evaluation; cross-device stats merge conflicts.

**M3**: federation advisor (graph cut, expected savings), warehouse pipeline,
hosted dashboard sync, automated config diffs behind review.
