/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest'
import { BASIC_CATALOG_ID } from '../src/catalog.js'
import { MAX_RENDERED_NODES } from '../src/security/bounds.js'
import { registerFoggleA2uiElements } from '../src/elements/register.js'
import type { FoggleA2uiSurface } from '../src/elements/surface.js'

registerFoggleA2uiElements()

afterEach(() => {
  document.body.replaceChildren()
})

describe('surface render budget', () => {
  it('fails closed on a 16-component fan-out DAG with repeating child IDs', async () => {
    await expectFailClosed(fanOutDagMessages(), 250)
  })

  it('fails closed on nested template lists with 100 items', async () => {
    await expectFailClosed(nestedTemplateMessages(), 250)
  })

  it('fails closed on 2x fan-out across 15 levels', async () => {
    await expectFailClosed(twoTimesFanOutMessages(), 250)
  })
})

async function expectFailClosed(messages: readonly unknown[], budgetMs: number): Promise<void> {
  const surface = document.createElement('foggle-a2ui-surface') as FoggleA2uiSurface
  document.body.append(surface)
  const started = performance.now()
  surface.messages = messages
  await surface.updateComplete
  const elapsed = performance.now() - started
  expect(elapsed).toBeLessThan(budgetMs)
  expect(deepText(surface)).toContain('Card exceeds the render budget.')
  expect(countRenderedNodes(surface)).toBeLessThanOrEqual(MAX_RENDERED_NODES)
}

function fanOutDagMessages(): readonly unknown[] {
  const leaves = Array.from({ length: 15 }, (_, index) => `n${index + 1}`)
  return [
    createSurface('fanout_dag', [
      { id: 'root', component: 'Column', children: leaves.flatMap((id) => [id, id]) },
      ...leaves.map((id, index) =>
        index === leaves.length - 1
          ? { id, component: 'Text', text: 'leaf' }
          : { id, component: 'Column', children: [leaves[index + 1], leaves[index + 1]] },
      ),
    ]),
  ]
}

function nestedTemplateMessages(): readonly unknown[] {
  return [
    createSurface(
      'nested_templates',
      [
        { id: 'root', component: 'List', children: { path: '/items', componentId: 'inner' } },
        { id: 'inner', component: 'List', children: { path: '/items', componentId: 'leaf' } },
        { id: 'leaf', component: 'Text', text: 'item' },
      ],
      { items: Array.from({ length: 100 }, (_, index) => index) },
    ),
  ]
}

function twoTimesFanOutMessages(): readonly unknown[] {
  const ids = Array.from({ length: 16 }, (_, index) => (index === 0 ? 'root' : `level_${index}`))
  return [
    createSurface(
      'fanout_levels',
      ids.map((id, index) => {
        if (index === ids.length - 1) return { id, component: 'Text', text: 'leaf' }
        const next = ids[index + 1] as string
        return { id, component: 'Column', children: [next, next] }
      }),
    ),
  ]
}

function createSurface(
  surfaceId: string,
  components: readonly Record<string, unknown>[],
  dataModel: Readonly<Record<string, unknown>> = {},
): unknown {
  return {
    version: '1.0',
    createSurface: {
      surfaceId,
      catalogId: BASIC_CATALOG_ID,
      components,
      dataModel,
    },
  }
}

function countRenderedNodes(root: ParentNode): number {
  const scope = root instanceof Element && root.shadowRoot !== null ? root.shadowRoot : root
  const nested = [...scope.querySelectorAll('*')].reduce(
    (total, element) => total + (element.shadowRoot === null ? 0 : countRenderedNodes(element.shadowRoot)),
    0,
  )
  return scope.querySelectorAll('*').length + nested
}

function deepText(root: ParentNode): string {
  const scope = root instanceof Element && root.shadowRoot !== null ? root.shadowRoot : root
  const own = scope.textContent ?? ''
  const nested = [...scope.querySelectorAll('*')]
    .map((element) => (element.shadowRoot === null ? '' : deepText(element.shadowRoot)))
    .join(' ')
  return `${own} ${nested}`
}
