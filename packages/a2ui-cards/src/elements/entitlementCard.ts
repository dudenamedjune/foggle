import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'
import { readModelString } from './cardModel.js'

const ENTITLEMENT_ROWS = [
  {
    tag: 'Included',
    copy: 'Live Golden Path Conformance, daily highlights, and suggested follow-up prompts.',
  },
  {
    tag: 'Pro plan',
    copy: '90-day historical trends and scheduled GitHub Action pull requests on foggle.turinglamarr.xyz.',
  },
] as const

export class FoggleEntitlementCard extends FoggleCardBase {
  override render() {
    const state = this.cardState()
    if (state === 'loading') return this.renderLoading()
    if (state === 'empty') return this.renderEmpty()
    if (state === 'error') return this.renderError()
    return this.renderInformational()
  }

  private renderLoading() {
    return html`
      <section class="card-surface" aria-busy="true" aria-label="Loading plan information">
        <span class="skel skel-w-110 skel-h-18"></span>
        <span class="skel skel-w-240 skel-h-22"></span>
        <span class="skel skel-w-95p skel-h-57"></span>
        <ul class="ent-rows ent-rows-loading" aria-hidden="true">
          ${ENTITLEMENT_ROWS.map(
            (row) => html`<li><span class="ent-tag">${row.tag}</span><span>${row.copy}</span></li>`,
          )}
        </ul>
        <div class="actions-row">
          <span class="skel skel-h-48 skel-flex"></span>
          <span class="skel skel-h-44 skel-w-150"></span>
        </div>
      </section>
    `
  }

  private renderEmpty() {
    return html`
      <section class="card-surface" aria-label="Plan information empty state">
        <span class="live-line"><span class="dot unused"></span>Free plan · Informational</span>
        <h2 class="state-title">Plan details are not available yet</h2>
        <p class="state-copy">Your current 24-hour view still works. Check plan details on foggle.turinglamarr.xyz when you are ready.</p>
        <a class="btn-primary" data-primary-cta="true" href=${this.safeUpgradeHref()} target="_blank" rel="noopener noreferrer" aria-label="View plans on foggle.turinglamarr.xyz">View plans on foggle.turinglamarr.xyz ↗</a>
      </section>
    `
  }

  private renderError() {
    return html`
      <section class="card-surface" role="alert" aria-label="Plan check error">
        <span class="live-line"><span class="dot err"></span>Plan check paused</span>
        <h2 class="state-title">Could not check workspace plan</h2>
        <p class="state-copy">Your free 24-hour cards still work. Retry or check your workspace details on foggle.turinglamarr.xyz.</p>
        <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Retry plan check" @click=${() => this.emitAction('retry_entitlement', { card: 'entitlement' })}>Retry plan check</button>
      </section>
    `
  }

  private renderInformational() {
    const model = this.model()
    const title = readModelString(model, 'title', '90-day history and automated PRs are on Pro')
    const copy = readModelString(
      model,
      'copy',
      "Your current workspace includes 24-hour and 7-day Golden Path views plus follow-up prompts for this chat. Plan changes happen on Foggle's website, never inside chat.",
    )
    return html`
      <section class="card-surface" aria-label="Plan information">
        <span class="live-line"><span class="dot unused"></span>Free plan · Informational</span>
        <h2 class="state-title">${title}</h2>
        <p class="state-copy">${copy}</p>
        <ul class="ent-rows">
          ${ENTITLEMENT_ROWS.map(
            (row) => html`<li><span class="ent-tag">${row.tag}</span><span>${row.copy}</span></li>`,
          )}
        </ul>
        <div class="actions-row">
          <a class="btn-primary" data-primary-cta="true" href=${this.safeUpgradeHref()} target="_blank" rel="noopener noreferrer" aria-label="View plans on foggle.turinglamarr.xyz">View plans on foggle.turinglamarr.xyz ↗</a>
          <button type="button" class="btn-secondary" aria-label="Keep 24-hour view" @click=${() => this.emitAction('continue_free_view', { card: 'entitlement' })}>Keep 24-hour view</button>
        </div>
      </section>
    `
  }
}

export const entitlementCardTag = 'foggle-entitlement-card'
