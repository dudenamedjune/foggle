import { BASIC_CATALOG_ID } from '../catalog.js'
import type { A2uiAgentMessage, A2uiCard, A2uiComponent, ConnectorError, WindowMeta } from '../types.js'
import { sanitizeHttpsUrl } from '../security/urls.js'

export function surfaceIdFor(tool: string, projectId: string): string {
  return `foggle_${tool}_${sanitizeId(projectId)}`
}

function sanitizeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_]/g, '_')
}

export function textComponent(id: string, text: string, variant: 'body' | 'caption' = 'body'): A2uiComponent {
  return { id, component: 'Text', text, variant }
}

export function buttonComponent(
  id: string,
  child: string,
  actionName: string,
  label: string,
  context: Readonly<Record<string, unknown>>,
  variant: 'default' | 'primary' | 'borderless' = 'default',
): readonly A2uiComponent[] {
  return [
    { id: child, component: 'Text', text: label },
    {
      id,
      component: 'Button',
      child,
      variant,
      action: { event: { name: actionName, userMessage: label, context } },
      '@accessibility': { label },
    },
  ]
}

export function openUrlButton(
  id: string,
  child: string,
  label: string,
  url: string,
): readonly A2uiComponent[] {
  return [
    { id: child, component: 'Text', text: label },
    {
      id,
      component: 'Button',
      child,
      variant: 'primary',
      action: { functionCall: { '@call': 'openUrl', args: { url } } },
      '@accessibility': { label },
    },
  ]
}

export function cardMessages(surfaceId: string, components: readonly A2uiComponent[], dataModel: Readonly<Record<string, unknown>>): readonly A2uiAgentMessage[] {
  return [
    {
      version: '1.0',
      createSurface: {
        surfaceId,
        catalogId: BASIC_CATALOG_ID,
        components,
        dataModel,
      },
    },
  ]
}

export function finishCard(surfaceId: string, components: readonly A2uiComponent[], fallbackText: string, dataModel: Readonly<Record<string, unknown>> = {}): A2uiCard {
  return {
    surfaceId,
    messages: cardMessages(surfaceId, components, dataModel),
    fallbackText,
  }
}

export function asOfLine(window: WindowMeta): string {
  return `As of ${window.generatedAt} (${window.applied}, ${window.source}).`
}

export function errorFallback(tool: string, error: ConnectorError): string {
  return `${tool} failed: ${error.code}. ${error.message}`
}

export function errorComponents(error: ConnectorError): readonly A2uiComponent[] {
  const upgrade = error.upgrade
  const upgradeHref = upgrade === undefined ? null : safeUpgradeHref(upgrade.checkoutUrl)
  const upgradeButtons =
    upgradeHref === null ? [] : openUrlButton('upgrade_button', 'upgrade_label', 'View plans on foggle.turinglamarr.xyz', upgradeHref)
  return [
    { id: 'root', component: 'Card', child: 'layout' },
    { id: 'layout', component: 'Column', children: upgrade === undefined ? ['title', 'body'] : ['title', 'body', 'upgrade_button'] },
    textComponent('title', 'Foggle could not load this card'),
    textComponent('body', `${error.code}: ${error.message}`, 'caption'),
    ...upgradeButtons,
  ]
}

export function percent(value: number): string {
  return `${Math.round(value * 1000) / 10}%`
}

function safeUpgradeHref(url: string): string | null {
  const safe = sanitizeHttpsUrl(url)
  if (safe.ok) return safe.href
  return 'https://foggle.turinglamarr.xyz/pricing'
}

export function findingKindLabel(kind: 'broken_node' | 'broken_edge' | 'dead_feature' | 'load_mode'): string {
  switch (kind) {
    case 'broken_node':
      return 'Broken feature'
    case 'broken_edge':
      return 'Broken path'
    case 'dead_feature':
      return 'Dead feature'
    case 'load_mode':
      return 'Load mode'
    default: {
      const exhaustive: never = kind
      return exhaustive
    }
  }
}
