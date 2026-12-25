import { LitElement } from 'lit'
import { flowCardStyles } from '../styles/flowTokens.js'
import { sanitizePrompt } from '../security/promptGuard.js'
import {
  DEFAULT_UPGRADE_URL,
  normalizeCardState,
  readCardModel,
  safeUpgradeUrl,
  type FoggleActionDetail,
  type FoggleCardState,
} from './cardModel.js'

export abstract class FoggleCardBase extends LitElement {
  static override styles = [flowCardStyles]
  static override properties = {
    surfaceId: { type: String, attribute: 'surface-id' },
    state: { type: String },
    dataModel: { attribute: false },
    upgradeUrl: { type: String, attribute: 'upgrade-url' },
    theme: { type: String, reflect: true, attribute: 'data-theme' },
    health: { type: String, reflect: true },
    mobileCtaFirst: { type: Boolean, attribute: 'mobile-cta-first', reflect: true },
  }

  declare surfaceId: string
  declare state: FoggleCardState
  declare dataModel: Readonly<Record<string, unknown>>
  declare upgradeUrl: string
  declare theme: 'dark' | 'light' | ''
  declare health: string
  declare mobileCtaFirst: boolean

  constructor() {
    super()
    this.surfaceId = 'foggle_surface'
    this.state = 'populated'
    this.dataModel = {}
    this.upgradeUrl = DEFAULT_UPGRADE_URL
    this.theme = ''
    this.health = 'healthy'
    this.mobileCtaFirst = false
  }

  protected cardState(): FoggleCardState {
    return normalizeCardState(this.state)
  }

  protected model(): Readonly<Record<string, unknown>> {
    return readCardModel(this.dataModel)
  }

  protected safeUpgradeHref(): string {
    return safeUpgradeUrl(this.upgradeUrl)
  }

  protected emitAction(actionId: string, payload: Readonly<Record<string, unknown>>): void {
    const guarded = guardedPayload(actionId, payload)
    if (guarded === undefined) return
    const detail: FoggleActionDetail = {
      surfaceId: this.surfaceId,
      actionId,
      payload: guarded,
    }
    this.dispatchEvent(new CustomEvent<FoggleActionDetail>('foggle-action', { bubbles: true, composed: true, detail }))
  }
}

function guardedPayload(
  actionId: string,
  payload: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> | undefined {
  if (actionId !== 'send_prompt') return payload
  const prompt = sanitizePrompt(payload.prompt)
  if (prompt === undefined) return undefined
  return { ...payload, prompt }
}
