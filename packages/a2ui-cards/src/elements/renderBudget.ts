import { MAX_RENDERED_NODES, MAX_TEMPLATE_LIST_ITEMS } from '../security/bounds.js'

export { MAX_RENDERED_NODES, MAX_TEMPLATE_LIST_ITEMS }

export type RenderWalk = {
  readonly remaining: number
  readonly failed: boolean
}

export function startRenderWalk(): RenderWalk {
  return { remaining: MAX_RENDERED_NODES, failed: false }
}

export function takeRenderedNode(walk: RenderWalk): RenderWalk {
  if (walk.failed) return walk
  if (walk.remaining <= 0) return { remaining: 0, failed: true }
  return { remaining: walk.remaining - 1, failed: false }
}

export function rejectTemplateExpansion(itemCount: number, walk: RenderWalk): RenderWalk {
  if (walk.failed) return walk
  if (itemCount > MAX_TEMPLATE_LIST_ITEMS) return { remaining: walk.remaining, failed: true }
  if (itemCount > walk.remaining) return { remaining: walk.remaining, failed: true }
  return walk
}
