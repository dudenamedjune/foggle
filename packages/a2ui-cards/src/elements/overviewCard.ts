import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'
import { readModelNumber, readModelString } from './cardModel.js'
import { extMark } from './siIcons.js'

const DEFAULT_OVERVIEW = {
  project: 'acme-web',
  windowLabel: 'Last 7 days · build 84f2c1',
  conformancePct: 86,
  statusText: 'Healthy flow with 1 unused bundle to trim',
  deadWeightKb: '42.6 kB',
  activeWidgets: '9 / 12',
  topCutWidget: 'LegacyPromoBanner',
}

export class FoggleOverviewCard extends FoggleCardBase {
  override render() {
    const state = this.cardState()
    if (state === 'loading') return this.renderLoading()
    if (state === 'empty') return this.renderEmpty()
    if (state === 'error') return this.renderError()
    if (state === 'entitlement-limited') return this.renderEntitlement()
    return this.renderPopulated()
  }

  private renderLoading() {
    return html`
      <section class="card" aria-busy="true" aria-label="Loading Foggle analytics overview">
        <div class="card-head">
          <div class="head-copy skel-flex">
            <span class="skel-block skel-w-110 skel-h-16"></span>
            <span class="skel-block skel-w-210 skel-h-22"></span>
            <span class="skel-block skel-w-260 skel-h-19"></span>
          </div>
          <span class="skel-block skel-w-136 skel-h-26 skel-pill"></span>
        </div>
        <div class="kpi-grid">
          <div class="kpi-tile"><span class="skel-block skel-w-72 skel-h-16"></span><span class="skel-block skel-w-64 skel-h-26"></span><span class="skel-block skel-w-92 skel-h-16"></span></div>
          <div class="kpi-tile"><span class="skel-block skel-w-82 skel-h-16"></span><span class="skel-block skel-w-76 skel-h-26"></span><span class="skel-block skel-w-96 skel-h-16"></span></div>
          <div class="kpi-tile"><span class="skel-block skel-w-78 skel-h-16"></span><span class="skel-block skel-w-68 skel-h-26"></span><span class="skel-block skel-w-90 skel-h-16"></span></div>
        </div>
        <div class="actions">
          <span class="skel-block skel-h-48 skel-flex skel-btn"></span>
          <span class="skel-block skel-h-44 skel-w-132 skel-btn"></span>
        </div>
      </section>
    `
  }

  private renderEmpty() {
    const project = readModelString(this.model(), 'project', DEFAULT_OVERVIEW.project)
    return html`
      <section class="card" aria-label="Foggle overview empty state">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Foggle Overview</span>
            <h2 class="title">Golden Path Conformance</h2>
          </div>
          <span class="meta-pill">${project}</span>
        </div>
        <div class="state-body">
          <p class="state-heading">Waiting for your first 3 visitor sessions</p>
          <p class="state-text">Foggle ranks widgets from real device usage. Connect a build or open your app in a browser so Foggle can record its first impressions.</p>
        </div>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Run local esbuild audit" @click=${() => this.emitAction('run_first_audit', { card: 'overview' })}>Run local esbuild audit</button>
        </div>
      </section>
    `
  }

  private renderError() {
    return html`
      <section class="card" role="alert" aria-label="Foggle overview error state">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Foggle Overview</span>
            <h2 class="title">Golden Path Conformance</h2>
          </div>
          <span class="badge err"><span class="badge-glyph"></span>Sync paused</span>
        </div>
        <div class="state-body">
          <p class="state-heading">Could not load this week's rollup</p>
          <p class="state-text">Your local build data is still safe on this device. Retry the connector query to refresh conformance and bundle weight.</p>
        </div>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Retry overview" @click=${() => this.emitAction('retry_overview', { card: 'overview' })}>Retry overview</button>
        </div>
      </section>
    `
  }

  private renderEntitlement() {
    return html`
      <section class="card" aria-label="Foggle plan information">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Plan Information</span>
            <h2 class="title">90-day conformance history is on Pro</h2>
            <p class="subtitle">Your Free workspace includes the last 7 days of Golden Path Conformance and local esbuild audits.</p>
          </div>
          <span class="badge neutral"><span class="badge-glyph"></span>Free plan</span>
        </div>
        <div class="actions">
          <a class="btn-primary" data-primary-cta="true" href=${this.safeUpgradeHref()} target="_blank" rel="noopener noreferrer" aria-label="View plans on foggle.dev">View plans on foggle.dev ${extMark}</a>
          <button type="button" class="btn-secondary" aria-label="Use 7-day window" @click=${() => this.emitAction('load_7d_overview', { card: 'overview' })}>Use 7-day window</button>
        </div>
      </section>
    `
  }

  private renderPopulated() {
    const model = this.model()
    const project = readModelString(model, 'project', DEFAULT_OVERVIEW.project)
    const windowLabel = readModelString(model, 'windowLabel', DEFAULT_OVERVIEW.windowLabel)
    const statusText = readModelString(model, 'statusText', DEFAULT_OVERVIEW.statusText)
    const deadWeightKb = readModelString(model, 'deadWeightKb', DEFAULT_OVERVIEW.deadWeightKb)
    const activeWidgets = readModelString(model, 'activeWidgets', DEFAULT_OVERVIEW.activeWidgets)
    const topCutWidget = readModelString(model, 'topCutWidget', DEFAULT_OVERVIEW.topCutWidget)
    const conformancePct = readModelNumber(model, 'conformancePct', DEFAULT_OVERVIEW.conformancePct)
    return html`
      <section class="card" aria-label="Foggle analytics overview">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Foggle Overview · ${project}</span>
            <h2 class="title">Golden Path Conformance</h2>
            <p class="subtitle">${statusText}</p>
          </div>
          <span class="meta-pill">${windowLabel}</span>
        </div>
        <div class="kpi-grid" role="group" aria-label="Key metrics">
          <div class="kpi-tile">
            <span class="kpi-label">Conformance</span>
            <span class="kpi-value gold">${conformancePct}%</span>
            <span class="kpi-note">Core path smooth</span>
          </div>
          <div class="kpi-tile">
            <span class="kpi-label">Dead weight</span>
            <span class="kpi-value err">${deadWeightKb}</span>
            <span class="kpi-note">Safe to cut first</span>
          </div>
          <div class="kpi-tile">
            <span class="kpi-label">Active widgets</span>
            <span class="kpi-value">${activeWidgets}</span>
            <span class="kpi-note">Used this week</span>
          </div>
        </div>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label=${`Inspect top cut (${topCutWidget})`} @click=${() => this.emitAction('inspect_top_cut', { card: 'overview', widget: topCutWidget })}>Inspect top cut (${topCutWidget})</button>
          <button type="button" class="btn-secondary" aria-label="SI fix brief" @click=${() => this.emitAction('open_si_brief', { card: 'overview' })}>SI fix brief</button>
        </div>
      </section>
    `
  }
}

export const overviewCardTag = 'foggle-overview-card'
