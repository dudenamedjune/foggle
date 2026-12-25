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
    const slots = this.slots()
    const steps = slots.steps.length > 0 ? slots.steps : PRODUCT_LOADING_STEPS
    const prompts = slots.suggestedPrompts.length > 0 ? slots.suggestedPrompts : PRODUCT_LOADING_PROMPTS
    const note = suppressionNote(slots.actorKind, slots.suppressedGroups)
    return html`
      <section class="card-surface" aria-busy="true" aria-label="Loading step sequence">
        <span class="section-title skel-copy" aria-hidden="true">${slots.title}</span>
        <ul class="path-list">
          ${steps.map(
            (step) => html`<li class="path-row"><span class="path-name skel-copy" aria-hidden="true">${step.label}</span><span class="skel skel-w-full skel-h-6"></span><span class="path-pct skel-copy" aria-hidden="true">${'pct' in step ? `${step.pct}%` : '100%'}</span></li>`,
          )}
        </ul>
        <p class="path-note skel-copy" aria-hidden="true">${slots.insight}</p>
        ${note === undefined ? html`` : html`<p class="path-note skel-copy" aria-hidden="true">${note}</p>`}
        ${prompts.length === 0
          ? html``
          : html`
              <div class="pills-grid">
                ${prompts.map((prompt) => html`<span class="pill-btn skel-copy" aria-hidden="true">${prompt}</span>`)}
              </div>
            `}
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
        <span class="live-line"><span class="dot err"></span>Sequence unavailable</span>
        <h2 class="state-title">${slots.errorTitle}</h2>
        <p class="state-copy">${slots.errorCopy}</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Retry sequence" @click=${() => this.emitAction('retry_path', { card: 'path' })}>Retry sequence</button>
      </section>
    `
  }

  private renderEntitlement() {
    return html`
      <section class="card-surface" aria-label="Step sequence plan information">
        <span class="live-line"><span class="dot unused"></span>Free plan · Informational</span>
        <h2 class="state-title">Sequence follow-ups stay on Free</h2>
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

const PRODUCT_LOADING_STEPS = [{ label: 'a' }, { label: 'b' }, { label: 'c' }, { label: 'd' }] as const
const PRODUCT_LOADING_PROMPTS = ['a', 'b', 'c', 'd'] as const

export const pathCardTag = 'foggle-path-card'
