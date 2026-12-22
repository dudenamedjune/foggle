import { html } from 'lit'
import { FoggleCardBase } from './cardBase.js'
import { readModelNumber, readOwnRows } from './rankModel.js'
import { extMark } from './siIcons.js'

export class FoggleWidgetRankCard extends FoggleCardBase {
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
      <section class="card" aria-busy="true" aria-label="Loading ranked widgets">
        <div class="card-head">
          <div class="head-copy skel-flex">
            <span class="skel-block skel-w-104 skel-h-16"></span>
            <span class="skel-block skel-w-190 skel-h-22"></span>
            <span class="skel-block skel-w-240 skel-h-19"></span>
          </div>
          <span class="skel-block skel-w-94 skel-h-26 skel-pill"></span>
        </div>
        <ul class="rank-list">
          ${[1, 2, 3, 4].map(
            () => html`
              <li class="rank-row">
                <div class="rank-main">
                  <span class="skel-block skel-w-150 skel-h-20"></span>
                  <span class="skel-block skel-w-180 skel-h-16"></span>
                </div>
                <div class="rank-right">
                  <span class="skel-block skel-w-82 skel-h-22 skel-badge"></span>
                </div>
              </li>
            `,
          )}
        </ul>
        <div class="actions">
          <span class="skel-block skel-h-48 skel-flex skel-btn"></span>
          <span class="skel-block skel-h-44 skel-w-136 skel-btn"></span>
        </div>
      </section>
    `
  }

  private renderEmpty() {
    return html`
      <section class="card" aria-label="Ranked widgets empty state">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Widget Cut List</span>
            <h2 class="title">No widgets ranked yet</h2>
          </div>
        </div>
        <div class="state-body">
          <p class="state-heading">Add your first Foggle widget wrapper</p>
          <p class="state-text">Once at least 3 impressions are captured on device, Foggle ranks every widget by bundle weight and real visitor clicks.</p>
        </div>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Show 3-line setup snippet" @click=${() => this.emitAction('show_setup_snippet', { card: 'widget-rank' })}>Show 3-line setup snippet</button>
        </div>
      </section>
    `
  }

  private renderError() {
    return html`
      <section class="card" role="alert" aria-label="Ranked widgets error state">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Widget Cut List</span>
            <h2 class="title">Could not rank widgets</h2>
          </div>
          <span class="badge err"><span class="badge-glyph"></span>Audit error</span>
        </div>
        <div class="state-body">
          <p class="state-heading">Bundle metadata was not readable</p>
          <p class="state-text">Run esbuild audit again or retry the query so Foggle can match widget usage with bundle size.</p>
        </div>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Retry ranking" @click=${() => this.emitAction('retry_rank', { card: 'widget-rank' })}>Retry ranking</button>
        </div>
      </section>
    `
  }

  private renderEntitlement() {
    return html`
      <section class="card" aria-label="Widget ranking plan information">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Plan Information</span>
            <h2 class="title">Automated cut PRs are on Pro</h2>
            <p class="subtitle">You can inspect every ranked widget and copy a fix brief for your SI for free.</p>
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
    const rows = readOwnRows(model)
    const totalWidgets = readModelNumber(model, 'totalWidgets', 12)
    return html`
      <section class="card" aria-label="Top ranked widgets">
        <div class="card-head">
          <div class="head-copy">
            <span class="eyebrow">Widget Cut List</span>
            <h2 class="title">Top 4 widgets to act on</h2>
            <p class="subtitle">Sorted by bundle weight and lowest real visitor usage.</p>
          </div>
          <span class="meta-pill">4 of ${totalWidgets} shown</span>
        </div>
        <ul class="rank-list">
          ${rows.map(
            (row) => html`
              <li class="rank-row">
                <div class="rank-main">
                  <span class="rank-name">${row.name}</span>
                  <span class="rank-meta">${row.kb} · ${row.usage}</span>
                </div>
                <div class="rank-right">
                  <span class="badge ${row.tone}"><span class="badge-glyph"></span>${row.verdict}</span>
                </div>
              </li>
            `,
          )}
        </ul>
        <div class="actions">
          <button type="button" class="btn-primary" data-primary-cta="true" aria-label="Draft SI cut brief (top 2)" @click=${() => this.emitAction('generate_cut_brief', { card: 'widget-rank' })}>Draft SI cut brief (top 2)</button>
          <button type="button" class="btn-secondary" aria-label=${`Show all ${totalWidgets} widgets`} @click=${() => this.emitAction('show_all_widgets', { card: 'widget-rank' })}>Show all ${totalWidgets} widgets</button>
        </div>
      </section>
    `
  }
}

export const widgetRankCardTag = 'foggle-widget-rank-card'
