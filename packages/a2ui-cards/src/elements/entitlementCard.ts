import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'
import { readModelString } from './cardModel.js'
import { extMark } from './siIcons.js'

const DEFAULT_ENTITLEMENT = {
  currentPlan: 'Free',
  requestedFeature: '90-day Hive history and scheduled GitHub Action PRs',
  includedNow: '7-day conformance overview, live widget cut list, and local SI prompt briefs.',
  higherPlanNote: '90-day trend history and automated pull request runs are managed on foggle.dev.',
}

export class FoggleEntitlementCard extends FoggleCardBase {
  override render() {
    const state = this.cardState()
    if (state === 'loading') return this.renderLoading()
    if (state === 'error') return this.renderError()
    return this.renderInformational()
  }

  private renderLoading() {
    return html`
      <section class="card" aria-busy="true" aria-label="Loading plan information">
        <div class="card-head">
          <div class="head-copy skel-flex">
            <span class="skel-block skel-w-110 skel-h-16"></span>
            <span class="skel-block skel-w-230 skel-h-22"></span>
            <span class="skel-block skel-w-260 skel-h-38"></span>
          </div>
          <span class="skel-block skel-w-86 skel-h-26 skel-badge"></span>
        </div>
        <div class="ent-list">
          <span class="skel-block skel-w-92p skel-h-38"></span>
          <span class="skel-block skel-w-88p skel-h-57"></span>
        </div>
        <div class="actions">
          <span class="skel-block skel-h-48 skel-flex skel-btn"></span>
          <span class="skel-block skel-h-44 skel-w-142 skel-btn"></span>
        </div>
      </section>
    `
  }

  private renderError() {
    return html`
      <section class="card" role="alert" aria-label="Plan check error">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Plan Information</span>
            <h2 class="title">Could not check workspace plan</h2>
          </div>
          <span class="badge err"><span class="badge-glyph"></span>Unavailable</span>
        </div>
        <div class="state-body">
          <p class="state-heading">Plan status could not be verified</p>
          <p class="state-text">Your free local audit and 7-day cards still work. Retry or check your workspace details on foggle.dev.</p>
        </div>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Retry plan check" @click=${() => this.emitAction('retry_entitlement', { card: 'entitlement' })}>Retry plan check</button>
          <a class="btn-secondary" href=${this.safeUpgradeHref()} target="_blank" rel="noopener noreferrer" aria-label="Open foggle.dev">foggle.dev ${extMark}</a>
        </div>
      </section>
    `
  }

  private renderInformational() {
    const model = this.model()
    const currentPlan = readModelString(model, 'currentPlan', DEFAULT_ENTITLEMENT.currentPlan)
    const requestedFeature = readModelString(model, 'requestedFeature', DEFAULT_ENTITLEMENT.requestedFeature)
    const includedNow = readModelString(model, 'includedNow', DEFAULT_ENTITLEMENT.includedNow)
    const higherPlanNote = readModelString(model, 'higherPlanNote', DEFAULT_ENTITLEMENT.higherPlanNote)
    return html`
      <section class="card" aria-label="Foggle plan entitlement information">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Plan Information</span>
            <h2 class="title">Higher plan needed for this window</h2>
            <p class="subtitle">You asked for ${requestedFeature}. Plan changes happen on Foggle's website, never inside chat.</p>
          </div>
          <span class="badge neutral"><span class="badge-glyph"></span>${currentPlan} plan</span>
        </div>
        <ul class="ent-list">
          <li><span class="ent-tag">Included</span><span>${includedNow}</span></li>
          <li><span class="ent-tag">Pro plan</span><span>${higherPlanNote}</span></li>
        </ul>
        <div class="actions">
          <a class="btn-primary" data-primary-cta="true" href=${this.safeUpgradeHref()} target="_blank" rel="noopener noreferrer" aria-label="View plans on foggle.dev">View plans on foggle.dev ${extMark}</a>
          <button type="button" class="btn-secondary" aria-label="Continue with 7-day view" @click=${() => this.emitAction('stay_on_free_window', { card: 'entitlement' })}>Continue with 7-day view</button>
        </div>
      </section>
    `
  }
}

export const entitlementCardTag = 'foggle-entitlement-card'
