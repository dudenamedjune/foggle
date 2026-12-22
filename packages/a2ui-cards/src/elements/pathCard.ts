import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'

const PATH_STEPS = [
  { name: 'Landing', pct: 100, snag: false },
  { name: 'Pricing', pct: 48, snag: false },
  { name: 'Checkout', pct: 19, snag: true },
  { name: 'Completed', pct: 11, snag: false },
] as const

const PROMPTS = [
  'Show where people drop off',
  'Who visits most often?',
  'Make my homepage faster',
  'Write a fix for checkout',
] as const

export class FogglePathCard extends FoggleCardBase {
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
      <section class="card-surface" aria-busy="true" aria-label="Loading most common path">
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
    return html`
      <section class="card-surface" aria-label="Most common path empty state">
        <h2 class="state-title">No visitor path yet</h2>
        <p class="state-copy">Collect a few visitor sessions first so this card can show where people drop off.</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Check local setup" @click=${() => this.emitAction('run_first_check', { card: 'path' })}>Check local setup</button>
      </section>
    `
  }

  private renderError() {
    return html`
      <section class="card-surface" role="alert" aria-label="Most common path error">
        <span class="live-line"><span class="dot err"></span>Path unavailable</span>
        <h2 class="state-title">Could not load the most common path</h2>
        <p class="state-copy">Retry to refresh the drop-off steps for this chat.</p>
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
    return html`
      <section class="card-surface" aria-label="Most common path">
        <h2 class="section-title">Most common path</h2>
        <ul class="path-list">
          ${PATH_STEPS.map(
            (step) => html`
              <li class="path-row">
                <span class="path-name">${step.name}</span>
                <svg class="path-bar ${step.snag ? 'snag' : ''}" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
                  <rect class="track" x="0" y="0" width="100" height="6" rx="3"></rect>
                  <rect class="fill" x="0" y="0" width=${step.pct} height="6" rx="3"></rect>
                </svg>
                <span class="path-pct">${step.pct}%</span>
              </li>
            `,
          )}
        </ul>
        <p class="path-note">Most people drop off between Pricing and Checkout. Fixing the Safari snag should help right away.</p>
        <div class="pills-grid">
          ${PROMPTS.map(
            (prompt) => html`<button type="button" class="pill-btn" aria-label=${prompt} @click=${() => this.emitAction('send_prompt', { prompt })}>${prompt}</button>`,
          )}
        </div>
      </section>
    `
  }
}

export const pathCardTag = 'foggle-path-card'
