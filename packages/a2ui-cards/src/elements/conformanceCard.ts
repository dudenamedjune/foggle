import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'
import { readModelNumber, readModelString } from './cardModel.js'
import { drawGoldenPathCanvas, type GoldenPathMode } from './goldenPathCanvas.js'

const HEALTHY_HEADLINE = 'Your product is fast and healthy'
const DEGRADED_HEADLINE = 'Your product has a few snags today'

export class FoggleConformanceCard extends FoggleCardBase {
  override render() {
    const state = this.cardState()
    if (state === 'loading') return this.renderLoading()
    if (state === 'empty') return this.renderEmpty()
    if (state === 'error') return this.renderError()
    if (state === 'entitlement-limited') return this.renderEntitlement()
    return this.renderPopulated()
  }

  override updated(): void {
    this.paintCanvas()
  }

  private renderLoading() {
    return html`
      <section class="card-editorial" aria-busy="true" aria-label="Loading Golden Path Conformance">
        <span class="skel skel-w-140 skel-h-18"></span>
        <span class="skel skel-w-360 skel-h-34"></span>
        <div class="kpi-row">
          <div class="kpi-item"><span class="skel skel-w-54 skel-h-24"></span><span class="skel skel-w-76 skel-h-18"></span></div>
          <div class="kpi-item"><span class="skel skel-w-54 skel-h-24"></span><span class="skel skel-w-86 skel-h-18"></span></div>
          <div class="kpi-item"><span class="skel skel-w-62 skel-h-24"></span><span class="skel skel-w-56 skel-h-18"></span></div>
        </div>
        <div class="gp-panel">
          <div class="gp-copy">
            <span class="skel skel-w-155 skel-h-18"></span>
            <span class="skel skel-w-92 skel-h-40"></span>
            <span class="skel skel-w-210 skel-h-19"></span>
            <span class="skel skel-w-220 skel-h-40"></span>
          </div>
          <span class="skel skel-w-full skel-h-174"></span>
        </div>
      </section>
    `
  }

  private renderEmpty() {
    return html`
      <section class="card-surface" aria-label="Golden Path Conformance empty state">
        <span class="live-line"><span class="dot unused"></span>Waiting for first visits</span>
        <h2 class="state-title">No visitor paths recorded yet</h2>
        <p class="state-copy">Open your app in a browser so Foggle can record its first 3 sessions and map your Golden Path Conformance.</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Check local setup" @click=${() => this.emitAction('run_first_check', { card: 'conformance' })}>Check local setup</button>
      </section>
    `
  }

  private renderError() {
    return html`
      <section class="card-surface" role="alert" aria-label="Golden Path Conformance error">
        <span class="live-line"><span class="dot err"></span>Sync paused</span>
        <h2 class="state-title">Could not load today's conformance pulse</h2>
        <p class="state-copy">Your visitor data is safe. Retry the connector query to refresh Golden Path Conformance.</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Retry overview" @click=${() => this.emitAction('retry_conformance', { card: 'conformance' })}>Retry overview</button>
      </section>
    `
  }

  private renderEntitlement() {
    return html`
      <section class="card-surface" aria-label="Golden Path Conformance plan information">
        <span class="live-line"><span class="dot unused"></span>Free plan · Informational</span>
        <h2 class="state-title">90-day history is on Pro</h2>
        <p class="state-copy">Live Golden Path Conformance stays available. Plan changes happen on Foggle's website, never inside chat.</p>
        <a class="btn-primary" data-primary-cta="true" href=${this.safeUpgradeHref()} target="_blank" rel="noopener noreferrer" aria-label="View plans on foggle.turinglamarr.xyz">View plans on foggle.turinglamarr.xyz ↗</a>
      </section>
    `
  }

  private renderPopulated() {
    const model = this.model()
    const score = readModelNumber(model, 'scorePct', this.healthMode() === 'degraded' ? 62 : 88)
    const mode = score < 75 ? 'degraded' : this.healthMode()
    const headline = readModelString(model, 'headline', mode === 'degraded' ? DEGRADED_HEADLINE : HEALTHY_HEADLINE)
    return html`
      <section class="card-editorial" aria-label="Golden Path Conformance overview">
        <span class="live-line"><span class="dot ok"></span>${readModelString(model, 'windowLabel', 'Live · Last 24 hours')}</span>
        <h1 class="hero-h1">${headline}</h1>
        <div class="kpi-row" role="group" aria-label="Key product metrics">
          <div class="kpi-item">
            <span class="kpi-num">${readModelString(model, 'activeToday', '412')}</span>
            <span class="kpi-lbl">active today</span>
          </div>
          <div class="kpi-item">
            <span class="kpi-num">${readModelString(model, 'smoothVisits', '99%')}</span>
            <span class="kpi-lbl">smooth visits</span>
          </div>
          <div class="kpi-item">
            <span class="kpi-num">${readModelString(model, 'loadTime', '~1 sec')}</span>
            <span class="kpi-lbl">to load</span>
          </div>
        </div>
        <div class="gp-panel">
          <div class="gp-copy">
            <span class="gp-title">Golden Path Conformance</span>
            <span class="gp-score">${score}%</span>
            <p class="gp-sub">${readModelString(model, 'subtitle', 'Core flows are healthy, with 1 snag to fix.')}</p>
            <div class="gp-legend" aria-label="Legend: Core flows, Unused, Needs a fix">
              <span class="gp-leg-item"><span class="dot gold"></span>Core flows</span>
              <span class="gp-leg-item"><span class="dot unused"></span>Unused</span>
              <span class="gp-leg-item"><span class="dot err"></span>Needs a fix</span>
            </div>
          </div>
          <div class="gp-canvas-wrap">
            <canvas aria-hidden="true"></canvas>
          </div>
        </div>
      </section>
    `
  }

  private healthMode(): GoldenPathMode {
    if (this.health === 'degraded') return 'degraded'
    return 'healthy'
  }

  private paintCanvas(): void {
    if (this.shadowRoot?.querySelector('canvas') === null) return
    const mode = this.resolvedMode()
    const isLight = this.isLightTheme()
    if (prefersReducedMotion()) {
      drawStaticCanvas(this.shadowRoot, mode, isLight)
      return
    }
    requestAnimationFrame(() => drawGoldenPathCanvas(this.shadowRoot, mode, isLight))
  }

  private resolvedMode(): GoldenPathMode {
    const score = readModelNumber(this.model(), 'scorePct', this.healthMode() === 'degraded' ? 62 : 88)
    if (score < 75) return 'degraded'
    return this.healthMode()
  }

  private isLightTheme(): boolean {
    if (this.theme === 'light') return true
    if (this.theme === 'dark') return false
    return document.documentElement.getAttribute('data-theme') === 'light'
  }
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function drawStaticCanvas(root: ShadowRoot | null, mode: GoldenPathMode, isLight: boolean): void {
  const width = drawGoldenPathCanvas(root, mode, isLight)
  if (width > 0) return
  queueMicrotask(() => drawGoldenPathCanvas(root, mode, isLight))
}

export const conformanceCardTag = 'foggle-conformance-card'
