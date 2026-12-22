import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'

const HIGHLIGHT_ROWS = [
  {
    eyebrow: 'Core flow',
    title: 'Main path stays steady',
    desc: 'Most returning visitors complete their main task without detouring.',
    tone: 'ok',
    status: 'Healthy',
    line: 'M2,26 L22,22 L44,19 L68,14 L88,10 L108,6',
    area: 'M2,26 L22,22 L44,19 L68,14 L88,10 L108,6 L108,30 L2,30 Z',
  },
  {
    eyebrow: 'Needs a look',
    title: 'Checkout slows on Safari',
    desc: 'Mobile Safari visitors pause longer than Chrome visitors before finishing.',
    tone: 'err',
    status: 'Needs a fix',
    line: 'M2,8 L24,10 L48,14 L72,19 L92,23 L108,26',
    area: 'M2,8 L24,10 L48,14 L72,19 L92,23 L108,26 L108,30 L2,30 Z',
  },
  {
    eyebrow: 'Quiet corners',
    title: 'Some secondary tools sit idle',
    desc: 'A small ring of older options had almost no clicks this week.',
    tone: 'warn',
    status: 'Low traffic',
    line: 'M2,18 L24,20 L48,18 L72,21 L92,20 L108,21',
    area: 'M2,18 L24,20 L48,18 L72,21 L92,20 L108,21 L108,30 L2,30 Z',
  },
] as const

export class FoggleHighlightsCard extends FoggleCardBase {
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
      <section class="card-editorial tight" aria-busy="true" aria-label="Loading today's highlights">
        <div class="section-head">
          <span class="skel skel-w-160 skel-h-22"></span>
          <span class="skel skel-w-52 skel-h-18"></span>
        </div>
        <ul class="hl-list">
          ${[0, 1, 2].map(
            () => html`
              <li class="hl-row">
                <div class="hl-copy">
                  <span class="skel skel-w-74 skel-h-16"></span>
                  <span class="skel skel-w-190 skel-h-21"></span>
                  <span class="skel skel-w-280 skel-h-36"></span>
                </div>
                <span class="skel skel-w-110 skel-h-32"></span>
                <span class="skel skel-w-84 skel-h-18 skel-end"></span>
              </li>
            `,
          )}
        </ul>
      </section>
    `
  }

  private renderEmpty() {
    return html`
      <section class="card-surface" aria-label="Highlights empty state">
        <h2 class="state-title">Nothing unusual stood out today</h2>
        <p class="state-copy">Once Foggle sees enough traffic across your flows, notable wins and slowdowns appear here.</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Check again" @click=${() => this.emitAction('refresh_highlights', { card: 'highlights' })}>Check again</button>
      </section>
    `
  }

  private renderError() {
    return html`
      <section class="card-surface" role="alert" aria-label="Highlights error">
        <span class="live-line"><span class="dot err"></span>Highlights unavailable</span>
        <h2 class="state-title">Could not load today's highlights</h2>
        <p class="state-copy">Retry to pull the latest trend sparklines for your core flows.</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Retry highlights" @click=${() => this.emitAction('retry_highlights', { card: 'highlights' })}>Retry highlights</button>
      </section>
    `
  }

  private renderEntitlement() {
    return html`
      <section class="card-surface" aria-label="Highlights plan information">
        <span class="live-line"><span class="dot unused"></span>Free plan · Informational</span>
        <h2 class="state-title">Daily highlights stay on Free</h2>
        <p class="state-copy">Longer trend history is on Pro. Plan changes happen on Foggle's website, never inside chat.</p>
        <a class="btn-primary" data-primary-cta="true" href=${this.safeUpgradeHref()} target="_blank" rel="noopener noreferrer" aria-label="View plans on foggle.turinglamarr.xyz">View plans on foggle.turinglamarr.xyz ↗</a>
      </section>
    `
  }

  private renderPopulated() {
    return html`
      <section class="card-editorial tight" aria-label="What stood out today">
        <div class="section-head">
          <h2 class="section-title">What stood out today</h2>
          <span class="section-count">${HIGHLIGHT_ROWS.length} items</span>
        </div>
        <ul class="hl-list">
          ${HIGHLIGHT_ROWS.map(
            (row) => html`
              <li class="hl-row">
                <div class="hl-copy">
                  <span class="hl-eyebrow">${row.eyebrow}</span>
                  <span class="hl-title">${row.title}</span>
                  <p class="hl-desc">${row.desc}</p>
                </div>
                <svg class="spark ${row.tone}" viewBox="0 0 110 32" preserveAspectRatio="none" aria-hidden="true">
                  <path class="area" d=${row.area} stroke="none"></path>
                  <path class="line" d=${row.line}></path>
                </svg>
                <span class="hl-status ${row.tone}"><span class="dot ${row.tone}"></span>${row.status}</span>
              </li>
            `,
          )}
        </ul>
      </section>
    `
  }
}

export const highlightsCardTag = 'foggle-highlights-card'
