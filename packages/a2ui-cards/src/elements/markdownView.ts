import { html, type TemplateResult } from 'lit'
import { tokenizeMarkdown, type MarkdownNode } from '../security/markdown.js'

export function renderMarkdown(raw: string): TemplateResult {
  return html`${tokenizeMarkdown(raw).map(renderNode)}`
}

function renderNode(node: MarkdownNode): TemplateResult {
  switch (node.kind) {
    case 'text':
      return html`${node.value}`
    case 'code':
      return html`<code>${node.value}</code>`
    case 'break':
      return html`<br />`
    case 'strong':
      return html`<strong>${node.children.map(renderNode)}</strong>`
    case 'em':
      return html`<em>${node.children.map(renderNode)}</em>`
    default: {
      const exhaustive: never = node
      return exhaustive
    }
  }
}
