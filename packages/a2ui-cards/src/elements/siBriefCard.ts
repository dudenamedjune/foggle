import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'
import { readModelNumber, readModelString } from './cardModel.js'
import { checkMark, claudeMark, codexMark, copyMark, extMark, geminiMark, grokMark, plusMark } from './siIcons.js'

const DEFAULT_BRIEF = {
  savingsKb: '42.6 kB',
  targetCount: 2,
  briefPreview: `# Foggle Deterministic SI Brief (acme-web)
1. Remove LegacyPromoBanner (24.8 kB, 0 clicks / 1,420 views).
2. Lazy-load TeamAuditModal behind React.lazy (17.8 kB, 2 clicks).
3. Keep CheckoutSummary eager (612 clicks, core Golden Path).
Verify desktop (1280px) and mobile (390px) flows after edit.`,
}

export class FoggleSiBriefCard extends FoggleCardBase {
  static override properties = {
    ...FoggleCardBase.properties,
    copied: { state: true },
  }

  declare copied: boolean
  private copyTimer: number | null

  constructor() {
    super()
    this.copied = false
    this.copyTimer = null
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    if (this.copyTimer !== null) window.clearTimeout(this.copyTimer)
    this.copyTimer = null
  }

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
      <section class="card" aria-busy="true" aria-label="Loading SI fix brief">
        <div class="card-head">
          <div class="head-copy skel-flex">
            <span class="skel-block skel-w-118 skel-h-16"></span>
            <span class="skel-block skel-w-205 skel-h-22"></span>
            <span class="skel-block skel-w-265 skel-h-38"></span>
          </div>
          <span class="skel-block skel-w-92 skel-h-26 skel-pill"></span>
        </div>
        <span class="skel-block skel-w-full skel-h-46 skel-btn"></span>
        <div class="actions">
          <span class="skel-block skel-h-48 skel-w-full skel-btn"></span>
        </div>
        <div class="si-strip">
          <span class="skel-block skel-w-140 skel-h-22"></span>
          <span class="skel-block skel-w-240 skel-h-16"></span>
        </div>
      </section>
    `
  }

  private renderEmpty() {
    return html`
      <section class="card" aria-label="SI brief empty state">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Deterministic SI Brief</span>
            <h2 class="title">No cuts needed right now</h2>
          </div>
          <span class="badge ok"><span class="badge-glyph"></span>Clean build</span>
        </div>
        <div class="state-body">
          <p class="state-heading">Every shipped widget is earning its weight</p>
          <p class="state-text">Foggle will build a ready-to-paste SI brief as soon as an unused or oversized widget appears.</p>
        </div>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Re-check current build" @click=${() => this.emitAction('rerun_audit', { card: 'si-brief' })}>Re-check current build</button>
        </div>
      </section>
    `
  }

  private renderError() {
    return html`
      <section class="card" role="alert" aria-label="SI brief error state">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Deterministic SI Brief</span>
            <h2 class="title">Brief could not be assembled</h2>
          </div>
          <span class="badge err"><span class="badge-glyph"></span>Missing audit</span>
        </div>
        <div class="state-body">
          <p class="state-heading">Local esbuild map was not found</p>
          <p class="state-text">Retry generating the brief after your next build so file paths and kB savings stay exact.</p>
        </div>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Retry brief generation" @click=${() => this.emitAction('retry_brief', { card: 'si-brief' })}>Retry brief generation</button>
        </div>
      </section>
    `
  }

  private renderEntitlement() {
    return html`
      <section class="card" aria-label="SI brief plan information">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Plan Information</span>
            <h2 class="title">Copy SI briefs free, automate PRs on Pro</h2>
            <p class="subtitle">Manual SI prompt handoff is always included on Free. Scheduled GitHub Action PRs require Pro.</p>
          </div>
          <span class="badge neutral"><span class="badge-glyph"></span>Free plan</span>
        </div>
        <div class="actions">
          <a class="btn-primary" data-primary-cta="true" href=${this.safeUpgradeHref()} target="_blank" rel="noopener noreferrer" aria-label="View plans on foggle.dev">View plans on foggle.dev ${extMark}</a>
        </div>
      </section>
    `
  }

  private renderPopulated() {
    const model = this.model()
    const savingsKb = readModelString(model, 'savingsKb', DEFAULT_BRIEF.savingsKb)
    const targetCount = readModelNumber(model, 'targetCount', DEFAULT_BRIEF.targetCount)
    const briefPreview = readModelString(model, 'briefPreview', DEFAULT_BRIEF.briefPreview)
    const copyLabel = this.copied ? 'Copied for your SI' : 'Copy prompt for your SI'
    return html`
      <section class="card" aria-label="Deterministic SI prompt brief">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Deterministic SI Brief</span>
            <h2 class="title">Ready to trim ${savingsKb} safely</h2>
            <p class="subtitle">Exact file targets from device usage and esbuild audit. Every edit stays under your approval.</p>
          </div>
          <span class="meta-pill">${targetCount} targets</span>
        </div>
        <details class="brief-preview">
          <summary>
            <span>Preview deterministic prompt (4 lines)</span>
            <span class="brief-expand">Expand</span>
          </summary>
          <pre class="brief-code">${briefPreview}</pre>
        </details>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label=${copyLabel} @click=${() => this.copyPrompt(briefPreview)}>
            ${this.copied ? checkMark : copyMark}
            <span aria-live="polite">${copyLabel}</span>
          </button>
        </div>
        <div class="si-strip" role="note" aria-label="Works with Grok, Gemini, Claude, Codex, or any SI">
          <div class="si-marks-row">
            <span class="si-mark" title="Grok" aria-hidden="true">${grokMark}</span>
            <span class="si-mark" title="Gemini" aria-hidden="true">${geminiMark}</span>
            <span class="si-mark" title="Claude" aria-hidden="true">${claudeMark}</span>
            <span class="si-mark" title="Codex" aria-hidden="true">${codexMark}</span>
            <span class="si-plus" title="Any SI" aria-hidden="true">${plusMark}</span>
          </div>
          <p class="si-caption">Works with Grok, Gemini, Claude, Codex, or any SI</p>
        </div>
      </section>
    `
  }

  private copyPrompt(briefPreview: string): void {
    this.emitAction('copy_si_prompt', { card: 'si-brief' })
    this.copied = true
    void navigator.clipboard?.writeText(briefPreview)
    if (this.copyTimer !== null) window.clearTimeout(this.copyTimer)
    this.copyTimer = window.setTimeout(() => {
      this.copied = false
      this.copyTimer = null
    }, 2000)
  }
}

export const siBriefCardTag = 'foggle-si-brief-card'
