import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'
import { readFunnelSlots, suppressionNote, type FunnelSlots } from './cardSlots.js'
import { clampFinite } from './svgGeometry.js'

export class FogglePathCard extends FoggleCardBase {
  override render() {
    const state = this.cardState()
    if (state === 'loading') return this.renderLoading()
    if (state === 'empty') return this.renderEmpty()
    if (state === 'error') return this.renderError()
    if (state === 'entitlement-limited') return this.renderEntitlement()
    return this.renderPopulated()
  }

  private slots(): FunnelSlots {
    return readFunnelSlots(this.model())
  }

  private renderLoading() {
    return html`
      <section class="card-surface" aria-busy="true" aria-label="Loading step sequence">
        <span class="skel skel-w-160 skel-h-22"></span>
        <ul class="path-list">
          ${[0, 1, 2, 3].map(
            () => html`<li class="path-row"><span class="skel skel-w-64 skel-h-18"></span><span class="skel skel-w-full skel-h-6"></span><span class="skel skel-w-32 skel-h-18"></span></li>`,
          )}
        </ul>
        <span class="skel skel-w-full skel-h-40"></span>
        <div class="pills-grid">
          <span class="skel skel-h-44"></span>
          <span class="skel skel-h-44"></span>
          <span class="skel skel-h-44"></span>
          <span class="skel skel-h-44"></span>
        </div>
      </section>
    `
  }

  private renderEmpty() {
    const slots = this.slots()
    return html`
      <section class="card-surface" aria-label="Step sequence empty state">
        <h2 class="state-title">${slots.emptyTitle}</h2>
        <p class="state-copy">${slots.emptyCopy}</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Check local setup" @click=${() => this.emitAction('run_first_check', { card: 'path' })}>Check local setup</button>
      </section>
    `
  }

  private renderError() {
    const slots = this.slots()
    return html`
      <section class="card-surface" role="alert" aria-label="Step sequence error">
        <span class="live-line"><span class="dot err"></span>Path unavailable</span>
        <h2 class="state-title">${slots.errorTitle}</h2>
        <p class="state-copy">${slots.errorCopy}</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Retry path" @click=${() => this.emitAction('retry_path', { card: 'path' })}>Retry path</button>
      </section>
    `
  }

  private renderEntitlement() {
    return html`
      <section class="card-surface" aria-label="Most common path plan information">
        <span class="live-line"><span class="dot unused"></span>Free plan · Informational</span>
        <h2 class="state-title">Path follow-ups stay on Free</h2>
        <p class="state-copy">Suggested prompts still send straight into this chat. Plan changes happen on Foggle's website, never inside chat.</p>
        <a class="btn-primary" data-primary-cta="true" href=${this.safeUpgradeHref()} target="_blank" rel="noopener noreferrer" aria-label="View plans on foggle.turinglamarr.xyz">View plans on foggle.turinglamarr.xyz ↗</a>
      </section>
    `
  }

  private renderPopulated() {
    const slots = this.slots()
    const note = suppressionNote(slots.actorKind, slots.suppressedGroups)
    return html`
      <section class="card-surface" aria-label=${slots.title}>
        <h2 class="section-title">${slots.title}</h2>
        <ul class="path-list">
          ${slots.steps.map((step) => {
            const width = clampFinite(step.pct, 0, 100, 0)
            return html`
              <li class="path-row">
                <span class="path-name">${step.label}</span>
                <svg class="path-bar ${step.snag === true ? 'snag' : ''}" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
                  <rect class="track" x="0" y="0" width="100" height="6" rx="3"></rect>
                  <rect class="fill" x="0" y="0" width=${width} height="6" rx="3"></rect>
                </svg>
                <span class="path-pct">${width}%</span>
              </li>
            `
          })}
        </ul>
        <p class="path-note">${slots.insight}</p>
        ${note === undefined ? html`` : html`<p class="path-note">${note}</p>`}
        <div class="pills-grid">
          ${slots.suggestedPrompts.map(
            (prompt) => html`<button type="button" class="pill-btn" aria-label=${prompt} @click=${() => this.emitAction('send_prompt', { prompt })}>${prompt}</button>`,
          )}
        </div>
      </section>
    `
  }
}

export const pathCardTag = 'foggle-path-card'
