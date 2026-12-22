/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest'
import { html, render } from 'lit'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { registerFoggleA2uiElements } from '../src/elements/register.js'
import { buildFindingsCard } from '../src/cards/builders.js'
import { SAMPLE_FINDINGS_PRO, findingsInput } from '../src/cards/fixtures.js'
import type { FoggleA2uiSurface } from '../src/elements/surface.js'

registerFoggleA2uiElements()

const card = buildFindingsCard(findingsInput(SAMPLE_FINDINGS_PRO, 'pro'))

afterEach(() => {
  document.body.replaceChildren()
})

describe('A2UI Theater cross-renderer harness', () => {
  it('mounts the same Lit custom elements in a Lit host and dispatches actions', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    render(html`<foggle-a2ui-surface></foggle-a2ui-surface>`, host)
    const surface = host.querySelector('foggle-a2ui-surface') as FoggleA2uiSurface
    surface.messages = card.messages
    await surface.updateComplete
    expect(deepText(surface).trim().length).toBeGreaterThan(0)
    const action = await clickFirstAction(surface)
    expect(action?.action.name).toBe('fix_in_harness')
  })

  it('mounts the same Lit custom elements in a React host without wrappers', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    root.render(createElement('foggle-a2ui-surface'))
    await waitForHost(host, 'foggle-a2ui-surface')
    const surface = host.querySelector('foggle-a2ui-surface') as FoggleA2uiSurface
    surface.messages = card.messages
    await surface.updateComplete
    const action = await clickFirstAction(surface)
    expect(action?.action.name).toBe('fix_in_harness')
    root.unmount()
  })

  it('mounts the same Lit custom elements in an Angular-style host without wrappers', async () => {
    const host = document.createElement('div')
    host.setAttribute('ng-version', 'theater')
    document.body.append(host)
    const surface = document.createElement('foggle-a2ui-surface') as FoggleA2uiSurface
    host.append(surface)
    surface.messages = card.messages
    await surface.updateComplete
    const action = await clickFirstAction(surface)
    expect(action?.action.name).toBe('fix_in_harness')
  })
})

async function clickFirstAction(surface: FoggleA2uiSurface) {
  const received: Array<{ action: { name: string } }> = []
  surface.addEventListener('a2ui-action', (event) => {
    received.push((event as CustomEvent).detail)
  })
  const button = findButton(surface)
  button?.click()
  await surface.updateComplete
  return received[0]
}

async function waitForHost(host: ParentNode, tag: string): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (host.querySelector(tag) !== null) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

function findButton(root: ParentNode): HTMLButtonElement | null {
  const scope = root instanceof Element && root.shadowRoot !== null ? root.shadowRoot : root
  const direct = scope.querySelector('button')
  if (direct !== null) return direct
  const nested = [...scope.querySelectorAll('*')]
    .map((element) => (element.shadowRoot === null ? null : findButton(element.shadowRoot)))
    .find((button) => button !== null)
  return nested ?? null
}

function deepText(root: ParentNode): string {
  const scope = root instanceof Element && root.shadowRoot !== null ? root.shadowRoot : root
  const own = scope.textContent ?? ''
  const nested = [...scope.querySelectorAll('*')]
    .map((element) => (element.shadowRoot === null ? '' : deepText(element.shadowRoot)))
    .join(' ')
  return `${own} ${nested}`
}
