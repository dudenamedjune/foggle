import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'
import { readBreakdownSlots, suppressionNote, type BreakdownItem, type BreakdownSlots } from './cardSlots.js'
import { clampFinite, sparklinePaths } from './svgGeometry.js'

export class FoggleHighlightsCard extends FoggleCardBase {
  override render() {
    const state = this.cardState()
    if (state === 'loading') return this.renderLoading()
    if (state === 'empty') return this.renderEmpty()
    if (state === 'error') return this.renderError()
    if (state === 'entitlement-limited') return this.renderEntitlement()
    return this.renderPopulated()
  }

  private slots(): BreakdownSlots {
    return readBreakdownSlots(this.model())
  }

  private renderLoading() {
    return html`
      <section class="card-editorial tight" aria-busy="true" aria-label="Loading breakdown">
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
    const slots = this.slots()
    return html`
      <section class="card-surface" aria-label="Breakdown empty state">
        <h2 class="state-title">${slots.emptyTitle}</h2>
        <p class="state-copy">${slots.emptyCopy}</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Check again" @click=${() => this.emitAction('refresh_highlights', { card: 'highlights' })}>Check again</button>
      </section>
    `
  }

  private renderError() {
    const slots = this.slots()
    return html`
      <section class="card-surface" role="alert" aria-label="Breakdown error">
        <span class="live-line"><span class="dot err"></span>Breakdown unavailable</span>
        <h2 class="state-title">${slots.errorTitle}</h2>
        <p class="state-copy">${slots.errorCopy}</p>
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
    const slots = this.slots()
    const note = suppressionNote(slots.actorKind, slots.suppressedGroups)
    return html`
      <section class="card-editorial tight" aria-label=${slots.title}>
        <div class="section-head">
          <h2 class="section-title">${slots.title}</h2>
          <span class="section-count">${slots.countLabel}</span>
        </div>
        <ul class="hl-list">
          ${slots.items.map((row) => this.renderRow(row, slots.rowVisual))}
        </ul>
        ${slots.footnote === undefined ? html`` : html`<p class="path-note">${slots.footnote}</p>`}
        ${note === undefined ? html`` : html`<p class="path-note">${note}</p>`}
        ${slots.suggestedPrompts.length === 0
          ? html``
          : html`
              <div class="pills-grid">
                ${slots.suggestedPrompts.map(
                  (prompt) => html`<button type="button" class="pill-btn" aria-label=${prompt} @click=${() => this.emitAction('send_prompt', { prompt })}>${prompt}</button>`,
                )}
              </div>
            `}
      </section>
    `
  }

  private renderRow(row: BreakdownItem, visual: BreakdownSlots['rowVisual']) {
    const tone = row.tone ?? 'neutral'
    return html`
      <li class="hl-row">
        <div class="hl-copy">
          ${row.eyebrow === undefined ? html`` : html`<span class="hl-eyebrow">${row.eyebrow}</span>`}
          <span class="hl-title">${row.label}</span>
          ${row.detail === undefined ? html`` : html`<p class="hl-desc">${row.detail}</p>`}
        </div>
        ${this.renderVisual(row, visual)}
        <span class="hl-status ${tone}"><span class="dot ${tone}"></span>${row.statusLabel ?? row.valueLabel}</span>
      </li>
    `
  }

  private renderVisual(row: BreakdownItem, visual: BreakdownSlots['rowVisual']) {
    if (visual === 'none') return html``
    if (visual === 'bar') {
      const width = clampFinite(row.barPct, 0, 100, 0)
      return html`
        <svg class="path-bar ${row.tone === 'err' ? 'snag' : ''}" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
          <rect class="track" x="0" y="0" width="100" height="6" rx="3"></rect>
          <rect class="fill" x="0" y="0" width=${width} height="6" rx="3"></rect>
        </svg>
      `
    }
    const paths = sparklinePaths(row.sparkPoints ?? [18, 20, 18, 21, 20, 21])
    const tone = row.tone ?? 'neutral'
    return html`
      <svg class="spark ${tone}" viewBox="0 0 110 32" preserveAspectRatio="none" aria-hidden="true">
        <path class="area" d=${paths.area} stroke="none"></path>
        <path class="line" d=${paths.line}></path>
      </svg>
    `
  }
}

export const highlightsCardTag = 'foggle-highlights-card'
