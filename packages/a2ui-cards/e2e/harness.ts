import { registerFoggleA2uiElements } from '../src/elements/register.js'
import type { FoggleCardBase } from '../src/elements/cardBase.js'

registerFoggleA2uiElements()

const params = new URLSearchParams(location.search)
const view = params.get('view') ?? 'chat-dark-520'
const theme = view.includes('light') ? 'light' : 'dark'

document.documentElement.setAttribute('data-theme', theme)
document.documentElement.setAttribute('data-chat-width', view.includes('340') ? '340' : '520')

const stage = document.getElementById('stage')
if (stage !== null) renderView(stage, view)

function renderView(stage: HTMLElement, currentView: string): void {
  if (currentView === 'states') {
    renderStatesSheet(stage)
    return
  }
  if (currentView === 'security') {
    renderSecuritySheet(stage)
    return
  }
  if (currentView === 'openurl') {
    renderOpenUrlSheet(stage)
    return
  }
  renderChatThread(stage)
}

function renderChatThread(stage: HTMLElement): void {
  const heading = stage.querySelector('h1')
  stage.replaceChildren()
  if (heading !== null) stage.append(heading)
  const column = document.createElement('div')
  column.className = 'chat-column'
  const header = document.createElement('div')
  header.className = 'host-header'
  header.textContent = 'Chat Host · A2UI v1.0'
  const user = document.createElement('div')
  user.className = 'msg-user'
  user.textContent = 'Show this week\'s Golden Path and what I should cut.'
  const assistant = document.createElement('div')
  assistant.className = 'msg-assistant'
  const prose = document.createElement('p')
  prose.className = 'msg-prose'
  prose.textContent = 'Here is this week\'s Foggle pulse, ranked cuts, and a brief you can paste into your SI.'
  assistant.append(
    prose,
    card('foggle-overview-card', 'foggle_get_conformance_acme', 'populated'),
    card('foggle-widget-rank-card', 'foggle_get_findings_acme', 'populated'),
    card('foggle-si-brief-card', 'foggle_si_brief_acme', 'populated'),
    card('foggle-entitlement-card', 'foggle_entitlement_acme', 'entitlement-limited'),
  )
  column.append(header, user, assistant)
  stage.append(column)
}

function renderStatesSheet(stage: HTMLElement): void {
  const heading = stage.querySelector('h1')
  stage.replaceChildren()
  if (heading !== null) stage.append(heading)
  const sheet = document.createElement('div')
  sheet.className = 'states-sheet'
  sheet.append(
    labeled('Overview loading', card('foggle-overview-card', 'sheet_loading', 'loading')),
    labeled('Overview empty', card('foggle-overview-card', 'sheet_empty', 'empty')),
    labeled('Widget rank error', card('foggle-widget-rank-card', 'sheet_error', 'error')),
    labeled('SI brief loading', card('foggle-si-brief-card', 'sheet_si_loading', 'loading')),
    labeled('Entitlement', card('foggle-entitlement-card', 'sheet_entitlement', 'entitlement-limited')),
    labeled('Overview entitlement', card('foggle-overview-card', 'sheet_overview_entitlement', 'entitlement-limited')),
  )
  stage.append(sheet)
}

function labeled(label: string, element: HTMLElement): HTMLElement {
  const wrap = document.createElement('div')
  const caption = document.createElement('p')
  caption.className = 'sheet-label'
  caption.textContent = label
  wrap.append(caption, element)
  return wrap
}

function renderSecuritySheet(stage: HTMLElement): void {
  const heading = stage.querySelector('h1')
  stage.replaceChildren()
  if (heading !== null) stage.append(heading)
  const fits = ['contain', 'cover', 'fill', 'none', 'scaleDown'] as const
  fits.forEach((fit) => {
    const surface = document.createElement('foggle-a2ui-surface') as HTMLElement & { messages: readonly unknown[] }
    surface.messages = [
      {
        version: '1.0',
        createSurface: {
          surfaceId: `image_${fit}`,
          catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
          components: [
            {
              id: 'root',
              component: 'Image',
              url: 'https://foggle.dev/favicon.ico',
              description: `Fit ${fit}`,
              fit,
            },
          ],
        },
      },
    ]
    stage.append(surface)
  })
  stage.append(
    card('foggle-overview-card', 'sec_overview', 'populated'),
    card('foggle-widget-rank-card', 'sec_rank', 'populated'),
    card('foggle-si-brief-card', 'sec_brief', 'populated'),
    card('foggle-entitlement-card', 'sec_entitlement', 'entitlement-limited'),
  )
}

function renderOpenUrlSheet(stage: HTMLElement): void {
  const heading = stage.querySelector('h1')
  stage.replaceChildren()
  if (heading !== null) stage.append(heading)
  const surface = document.createElement('foggle-a2ui-surface') as HTMLElement & { messages: readonly unknown[] }
  surface.messages = [
    {
      version: '1.0',
      createSurface: {
        surfaceId: 'openurl_surface',
        catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
        components: [
          { id: 'root', component: 'Button', child: 'label', action: { functionCall: { '@call': 'openUrl', args: { url: 'https://example.com/docs' } } } },
          { id: 'label', component: 'Text', text: 'Open docs' },
        ],
      },
    },
  ]
  stage.append(surface)
}

function card(tag: string, surfaceId: string, state: string): HTMLElement {
  const element = document.createElement(tag) as FoggleCardBase
  element.setAttribute('surface-id', surfaceId)
  element.setAttribute('state', state)
  element.setAttribute('upgrade-url', 'https://foggle.dev/pricing')
  element.setAttribute('data-theme', theme)
  return element
}
