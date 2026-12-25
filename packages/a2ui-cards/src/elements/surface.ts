import { LitElement, html } from 'lit'
import { COMPONENT_TAGS, isBasicComponentType, type BasicComponentType } from '../catalog.js'
import { ingestMessages, type SurfaceState } from '../protocol/surfaceState.js'
import { resolveBoolean, resolveDynamic, resolveNumber, resolveString } from '../protocol/dataModel.js'
import { evaluateFunction } from '../protocol/functions.js'
import { readAccessibility, accessibleName } from './a11y.js'
import { readOwn } from '../security/prototype.js'
import { foggleCardTokens } from '../styles/tokens.js'
import type { A2uiComponent, RendererActionEvent } from '../types.js'
import { sanitizeNavigationUrl } from '../security/urls.js'
import { sanitizePrompt } from '../security/promptGuard.js'
import {
  rejectTemplateExpansion,
  startRenderWalk,
  takeRenderedNode,
  type RenderWalk,
} from './renderBudget.js'

type RenderedNode = {
  readonly node: Node | null
  readonly walk: RenderWalk
}

export class FoggleA2uiSurface extends LitElement {
  private openUrlLocked = false
  private readonly handledActivations = new WeakSet<Event>()
  static override styles = [foggleCardTokens]
  static override properties = {
    messages: { attribute: false },
  }
  declare messages: readonly unknown[]
  constructor() {
    super()
    this.messages = []
    this.openUrlLocked = false
  }

  override render() {
    return html`<div class="surface-root"></div>`
  }

  override updated(): void {
    this.paintSurfaces()
  }

  private paintSurfaces(): void {
    const mount = this.shadowRoot?.querySelector('.surface-root')
    if (!(mount instanceof HTMLElement)) return
    mount.replaceChildren()
    const ingested = ingestMessages(this.messages)
    if (!ingested.ok) {
      mount.append(statusNode('alert', ingested.message))
      return
    }
    Object.values(ingested.surfaces).forEach((surface) => {
      mount.append(this.buildSurface(surface))
    })
  }

  private buildSurface(surface: SurfaceState): HTMLElement {
    const wrap = document.createElement('div')
    wrap.dataset.surfaceId = surface.surfaceId
    const root = surface.components.root
    if (root === undefined) {
      wrap.append(statusNode('status', 'Waiting for card content'))
      return wrap
    }
    const rendered = this.renderComponent(surface, 'root', 0, startRenderWalk())
    if (rendered.walk.failed) {
      wrap.append(statusNode('alert', 'Card exceeds the render budget.'))
      return wrap
    }
    if (rendered.node instanceof Node) wrap.append(rendered.node)
    return wrap
  }

  private renderComponent(surface: SurfaceState, id: string, depth: number, walk: RenderWalk): RenderedNode {
    const nextWalk = takeRenderedNode(walk)
    if (nextWalk.failed) return { node: statusNode('alert', 'Card exceeds the render budget.'), walk: nextWalk }
    if (depth > 16) return { node: statusNode('alert', 'Card is too deep to render.'), walk: { remaining: nextWalk.remaining, failed: true } }
    const component = surface.components[id]
    if (component === undefined) return { node: null, walk: nextWalk }
    if (!isBasicComponentType(component.component)) {
      return { node: statusNode('alert', 'Unknown component type.'), walk: { remaining: nextWalk.remaining, failed: true } }
    }
    return this.renderKnown(surface, component, component.component, depth, nextWalk)
  }

  private renderKnown(
    surface: SurfaceState,
    component: A2uiComponent,
    type: BasicComponentType,
    depth: number,
    walk: RenderWalk,
  ): RenderedNode {
    const tag = COMPONENT_TAGS[type]
    const element = document.createElement(tag)
    Object.assign(element, propertyBag(surface, component, type))
    const expanded = expandChildIds(surface, component, type, walk)
    if (expanded.walk.failed) {
      return { node: statusNode('alert', 'Card exceeds the render budget.'), walk: expanded.walk }
    }
    const children = appendChildren(
      (childId, childDepth, childWalk) => this.renderComponent(surface, childId, childDepth, childWalk),
      element,
      expanded.ids,
      depth,
      expanded.walk,
    )
    if (children.walk.failed) return children
    if (type !== 'Button') return { node: element, walk: children.walk }
    element.addEventListener('a2ui-activate', (event) => {
      event.stopPropagation()
      if (this.handledActivations.has(event)) return
      this.handledActivations.add(event)
      const activated = event instanceof CustomEvent && event.detail?.userActivated === true
      this.handleButton(surface, component, activated)
    })
    return { node: element, walk: children.walk }
  }

  private handleButton(surface: SurfaceState, component: A2uiComponent, userActivated: boolean): void {
    const action = component.action
    if (action === null || typeof action !== 'object') return
    const functionCall = readOwn(action, 'functionCall')
    if (functionCall !== undefined) {
      this.runButtonFunction(functionCall, surface, userActivated)
      return
    }
    const event = readOwn(action, 'event')
    if (event === undefined || event === null || typeof event !== 'object') return
    this.dispatchAction(surface, component, event)
  }

  private runButtonFunction(functionCall: unknown, surface: SurfaceState, userActivated: boolean): void {
    const result = evaluateFunction(functionCall, surface.dataModel, 'renderer', userActivated)
    if (!result.ok) return
    if (typeof result.value !== 'string') return
    const safe = sanitizeNavigationUrl(result.value)
    if (!safe.ok) return
    if (this.openUrlLocked) return
    this.openUrlLocked = true
    window.open(safe.href, '_blank', 'noopener,noreferrer')
    queueMicrotask(() => {
      this.openUrlLocked = false
    })
  }

  private dispatchAction(surface: SurfaceState, component: A2uiComponent, event: object): void {
    const name = readOwn(event, 'name')
    if (typeof name !== 'string') return
    const context = guardedActionContext(name, resolveContext(readOwn(event, 'context'), surface.dataModel))
    if (context === undefined) return
    const payload: RendererActionEvent = {
      version: '1.0',
      action: {
        name,
        userMessage: resolveString(readOwn(event, 'userMessage'), surface.dataModel) || undefined,
        surfaceId: surface.surfaceId,
        sourceComponentId: component.id,
        timestamp: new Date().toISOString(),
        context,
      },
    }
    this.dispatchEvent(new CustomEvent('a2ui-action', { detail: payload, bubbles: true, composed: true }))
  }
}

function appendChildren(
  renderChild: (id: string, depth: number, walk: RenderWalk) => RenderedNode,
  element: HTMLElement,
  childIds: readonly string[],
  depth: number,
  walk: RenderWalk,
  index = 0,
): RenderedNode {
  if (index >= childIds.length) return { node: element, walk }
  const childId = childIds[index]
  if (childId === undefined) return { node: element, walk }
  const rendered = renderChild(childId, depth + 1, walk)
  if (rendered.walk.failed) return rendered
  if (rendered.node instanceof Node) element.append(rendered.node)
  return appendChildren(renderChild, element, childIds, depth, rendered.walk, index + 1)
}

function propertyBag(
  surface: SurfaceState,
  component: A2uiComponent,
  type: BasicComponentType,
): Record<string, unknown> {
  const model = surface.dataModel
  const a11y = readAccessibility(component)
  const label = accessibleName(typeof a11y.label === 'string' ? a11y.label : undefined, type)
  const extras: Readonly<Record<BasicComponentType, Record<string, unknown>>> = {
    Text: { text: resolveString(component.text, model), variant: typeof component.variant === 'string' ? component.variant : 'body' },
    Image: {
      url: resolveString(component.url, model),
      description: resolveString(component.description, model),
      fit: typeof component.fit === 'string' ? component.fit : 'fill',
    },
    Icon: { name: resolveString(component.name, model) },
    Video: { url: resolveString(component.url, model), posterUrl: resolveString(component.posterUrl, model) },
    AudioPlayer: { url: resolveString(component.url, model), description: resolveString(component.description, model) },
    Row: {},
    Column: {},
    List: { direction: typeof component.direction === 'string' ? component.direction : 'vertical' },
    Card: {},
    Tabs: { titles: tabTitles(component, model) },
    Modal: {},
    Divider: {},
    Button: {
      variant: typeof component.variant === 'string' ? component.variant : 'default',
      label: buttonLabel(surface, component, label),
    },
    TextField: { label: resolveString(component.label, model) || label, value: resolveString(component.value, model) },
    CheckBox: { label: resolveString(component.label, model) || label, checked: resolveBoolean(component.value, model) },
    ChoicePicker: { label: resolveString(component.label, model) || label },
    Slider: {
      value: resolveNumber(component.value, model) ?? 0,
      max: resolveNumber(component.max, model) ?? 100,
    },
    DateTimeInput: { value: resolveString(component.value, model) },
  }
  return { label, ...extras[type] }
}

function buttonLabel(surface: SurfaceState, component: A2uiComponent, fallback: string): string {
  const childId = typeof component.child === 'string' ? component.child : ''
  const child = surface.components[childId]
  if (child === undefined) return fallback
  const text = resolveString(child.text, surface.dataModel)
  return accessibleName(text, fallback)
}

function tabTitles(component: A2uiComponent, model: unknown): readonly string[] {
  if (!Array.isArray(component.tabs)) return []
  return component.tabs.map((tab) => {
    if (tab === null || typeof tab !== 'object') return 'Tab'
    return resolveString(readOwn(tab, 'title'), model) || 'Tab'
  })
}

function expandChildIds(
  surface: SurfaceState,
  component: A2uiComponent,
  type: BasicComponentType,
  walk: RenderWalk,
): { readonly ids: readonly string[]; readonly walk: RenderWalk } {
  if (type === 'Card' || type === 'Button') {
    return { ids: typeof component.child === 'string' ? [component.child] : [], walk }
  }
  if (type === 'Modal') {
    return { ids: [component.trigger, component.content].filter((id): id is string => typeof id === 'string'), walk }
  }
  if (type === 'Tabs') return { ids: tabChildIds(component), walk }
  return expandListChildren(surface, component.children, walk)
}

function tabChildIds(component: A2uiComponent): readonly string[] {
  if (!Array.isArray(component.tabs)) return []
  return component.tabs
    .map((tab) => (tab !== null && typeof tab === 'object' ? readOwn(tab, 'child') : undefined))
    .filter((id): id is string => typeof id === 'string')
}

function expandListChildren(
  surface: SurfaceState,
  children: unknown,
  walk: RenderWalk,
): { readonly ids: readonly string[]; readonly walk: RenderWalk } {
  if (Array.isArray(children)) {
    return { ids: children.filter((id): id is string => typeof id === 'string'), walk }
  }
  if (children === null || typeof children !== 'object') return { ids: [], walk }
  const path = readOwn(children, 'path')
  const componentId = readOwn(children, 'componentId')
  if (typeof path !== 'string' || typeof componentId !== 'string') return { ids: [], walk }
  const list = resolveDynamic({ '@path': path }, surface.dataModel)
  if (!Array.isArray(list)) return { ids: [componentId], walk }
  const nextWalk = rejectTemplateExpansion(list.length, walk)
  if (nextWalk.failed) return { ids: [], walk: nextWalk }
  return { ids: list.map(() => componentId), walk: nextWalk }
}

function statusNode(role: 'alert' | 'status', message: string): HTMLParagraphElement {
  const node = document.createElement('p')
  node.setAttribute('role', role)
  node.textContent = message
  return node
}

function resolveContext(raw: unknown, model: unknown): Readonly<Record<string, unknown>> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(
    Object.keys(raw)
      .filter((key) => Object.hasOwn(raw, key))
      .map((key) => [key, resolveDynamic(readOwn(raw, key), model)]),
  )
}

function guardedActionContext(
  name: string,
  context: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> | undefined {
  if (name !== 'send_prompt') return context
  const prompt = sanitizePrompt(context.prompt)
  if (prompt === undefined) return undefined
  return { ...context, prompt }
}
