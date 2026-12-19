# foggle

Slot-based widget personalisation for React, plus a build report that shows which widgets are worth splitting or deferring.

## What it is

foggle is two pieces that share one data contract.

**1. A React runtime.** `<FoggleSlot>` renders widgets in a per-user order and load mode, inside fixed guards, and records impressions and interactions. `<FoggleProvider>` is optional: without it, a slot renders its component as-is, so you can adopt slots one at a time. It works with React Router, any other router, or none, because the History API is the default location source.

**2. A widget audit.** `foggle-report` from `foggle/audit` reads an esbuild metafile and maps bundle bytes to widgets. It joins usage from your events, gives each widget a verdict (`keep`, `split`, `defer` or `insufficient-data`), and turns those verdicts into ranked suggestions plus a deterministic agent brief for a coding agent.

## Why

Widgets ship eagerly and grow. Personalisation can reorder or hide things without anyone noticing, and a report that stops at "this widget is heavy" rarely ships a fix.

foggle takes a position on each:

- Guards always apply. Ordering, exposure and loading are separate decisions, and a profile that breaks a guard is rejected.
- Holdout users get the declared order, with guards still applied.
- Consent gates event collection live. Revoke it and buffered events are dropped.
- Profiles resolve on device. No server is required.
- Evidence is deterministic and thresholds are explicit. No hidden policy.
- Defer is a loading decision, not a Module Federation mandate. `loadWidget` is a seam you can wire to any loader.

## Install

```bash
npm install foggle
```

React 18 or newer is an optional peer dependency. Import the React runtime from `foggle` or `foggle/react`. Import the pure TypeScript core from `foggle/core`. Import the widget audit from `foggle/audit`. The `foggle-report` binary ships with the package.

## Use it

Drop in a slot with no provider or config:

```tsx
import { FoggleSlot } from 'foggle'

<FoggleSlot id="promo.carousel" component={PromoCarousel} />
```

Add a provider to switch on ordering, guards, tracking and consent:

```tsx
import { FoggleProvider, FoggleSlot } from 'foggle'
import { beaconSink } from 'foggle/core'

<FoggleProvider
  config={config}
  userId={hashedUserId}
  buildId={buildId}
  consent={() => consentPlatform.hasConsent('analytics')}
  sinks={[beaconSink('/api/foggle')]}
  loadWidget={(id) => loadRemote(remotes[id]).then((m) => m.default)}
>
  <FoggleSlot name="home.feed" components={{ 'promo.carousel': PromoCarousel }} />
</FoggleProvider>
```

`statsSync` is an optional seam for a stats store. `loadWidget` resolves remote widgets by id; profiles carry ids, never URLs.

`autoTrack` controls automatic interaction capture for slot content. It records clicks by default. Pass an object for more: `autoTrack={{ keyboard: true, events: ['submit', 'change'], detail: true, env: true, actions: { '.wallet-transfer': 'wallet.transfer.open' } }}` records Enter/Space on non-native controls plus any named native event types, and merges into the event's `meta` a widget descriptor (`widgetName`, `component`, `description`), an element descriptor (`source`, `element`, `role`, matched `action`) and coarse environment data (`userAgent`, `platform`, `language`, `viewport`, `url` without query or hash). Pass `false` to disable it. It never captures text content, input values or query strings, and manual `recordInteraction(type?, meta?)` from `useFoggleWidget` keeps working either way. Captured types that count as engagement (`click`, `dblclick`, `keydown`, `submit`, `change`) move stats; every other type is recorded as activity only. Ranking counts accessible activations of a call to action: a click, including the click a native button or link sends when Enter or Space activates it, and Enter on a non-native control. Space on a non-native control does not change rank. View impressions are recorded and never change rank.

Personalisation is configurable. `ranking.signals` is a list of `{ signal, weight, measure, curve, halfLifeDays }` rules. Measures are `count`, `rate` per impression, or `value`. Curves are `linear`, `log`, `sqrt`, and `cap`. A widget can override `ranking.weight`, `ranking.baseline`, and `ranking.signals`. `ranking.cadence.mode` defaults to `session`, so the order is resolved on mount and then held for the rest of the session. Use `live` to reorder as signals arrive, or `interval` with `cooldownMs`. `autoTrack={{ dwell: true }}` records visible dwell in milliseconds. `recordSignal(widgetId, signal, value?, meta?)` records a custom signal such as `purchase`. `<FoggleProvider scoreWidget={fn}>` can replace the default score; guards still run after it returns.

## Try it

Hosted, nothing to install: open the [Northstar demo](https://dudenamedjune.github.io/foggle/demo/) or [foggle Studio](https://dudenamedjune.github.io/foggle/studio/).

To run from this repo:

```bash
pnpm install
pnpm demo         # Northstar demo app on port 5173
pnpm dashboard    # foggle Studio on port 5174
pnpm site         # the hosted layout, served locally on port 5175
pnpm test
pnpm typecheck

# report and agent brief from a metafile, widget map and events
pnpm report --metafile meta.json --map widgets.json --events events.json \
  --out report.json --brief foggle-agent-brief.md --plan foggle-agent-plan.json
```

Generate a demo metafile with `pnpm fixture` (`fixtures/generated/metafile.json`).

## What's in the repo

The published `foggle` package is assembled from three workspace packages. Those workspace names stay in this repo for development.

- `packages/core` (`@foggle/core`): zero-dependency ordering, guards, stats, events, vitals, sinks and location sources. Published as `foggle/core`.
- `packages/react` (`foggle`): `FoggleProvider`, `FoggleSlot`, hooks and the vitals observer. Published as `foggle` and `foggle/react`.
- `packages/audit` (`@foggle/audit`): esbuild metafile to report, suggestions, agent brief and the `foggle-report` CLI. Published as `foggle/audit`.
- `demo/`: Northstar consumer-finance widget app, shared with the Studio.
- `dashboard/`: live foggle Studio, recomputing the report from a real metafile and browser events.
- `site/`: landing page.
- `spec/MVP.md`: the contract. If code and spec disagree, the spec wins.
- `docs/guide.md`: the full guide.

## Status and limits

This is the v0.1 working slice. Profiles and stats stay device-local unless you inject `statsSync`. No server, collector, warehouse, hosted dashboard or Module Federation runtime ships here; `loadWidget` and `statsSync` are seams. Agent briefs are work orders for a person to review. The package is licensed under MITNC-1.0 (source-available).

## Publish from this repo

Build the staging directory, then publish that directory.

```bash
npm login
pnpm pack:npm
cd dist-npm
pnpm publish
```

## Go deeper

- [`docs/guide.md`](docs/guide.md): the full guide, including guards, events, verdicts, agent briefs and the Studio.
- [`spec/MVP.md`](spec/MVP.md): the contract.
- [`site/`](site/): landing page and the public product deck, served by `pnpm site`.
- Hosted on GitHub Pages: [landing](https://dudenamedjune.github.io/foggle/), [docs](https://dudenamedjune.github.io/foggle/docs/), [light landing](https://dudenamedjune.github.io/foggle/light/), [Northstar demo](https://dudenamedjune.github.io/foggle/demo/), [foggle Studio](https://dudenamedjune.github.io/foggle/studio/) and the [product deck](https://dudenamedjune.github.io/foggle/deck/).
