export type MarkdownNode =
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'strong'; readonly children: readonly MarkdownNode[] }
  | { readonly kind: 'em'; readonly children: readonly MarkdownNode[] }
  | { readonly kind: 'code'; readonly value: string }
  | { readonly kind: 'break' }

const HTML_TAG = /<\/?[a-zA-Z][^>]*>/g

export function tokenizeMarkdown(raw: string): readonly MarkdownNode[] {
  const withoutTags = raw.replace(HTML_TAG, '')
  return tokenizeInline(withoutTags)
}

function tokenizeInline(raw: string): readonly MarkdownNode[] {
  return scanMarkdown(raw, 0, []).nodes
}

function scanMarkdown(
  raw: string,
  index: number,
  nodes: readonly MarkdownNode[],
): { readonly nodes: readonly MarkdownNode[]; readonly index: number } {
  if (index >= raw.length) return { nodes, index }
  const next = readNextNode(raw, index)
  return scanMarkdown(raw, next.index, [...nodes, next.node])
}

function readNextNode(raw: string, index: number): { readonly node: MarkdownNode; readonly index: number } {
  if (raw.startsWith('**', index)) return readWrapped(raw, index, '**', 'strong')
  if (raw.startsWith('*', index)) return readWrapped(raw, index, '*', 'em')
  if (raw.startsWith('`', index)) return readCode(raw, index)
  if (raw.startsWith('\n', index)) return { node: { kind: 'break' }, index: index + 1 }
  return readText(raw, index)
}

function readWrapped(
  raw: string,
  index: number,
  marker: string,
  kind: 'strong' | 'em',
): { readonly node: MarkdownNode; readonly index: number } {
  const start = index + marker.length
  const end = raw.indexOf(marker, start)
  if (end === -1) return { node: { kind: 'text', value: marker }, index: start }
  const inner = raw.slice(start, end)
  return { node: { kind, children: tokenizeInline(inner) }, index: end + marker.length }
}

function readCode(raw: string, index: number): { readonly node: MarkdownNode; readonly index: number } {
  const start = index + 1
  const end = raw.indexOf('`', start)
  if (end === -1) return { node: { kind: 'text', value: '`' }, index: start }
  return { node: { kind: 'code', value: raw.slice(start, end) }, index: end + 1 }
}

function readText(raw: string, index: number): { readonly node: MarkdownNode; readonly index: number } {
  const nextSpecial = nextMarkerIndex(raw, index + 1)
  return { node: { kind: 'text', value: raw.slice(index, nextSpecial) }, index: nextSpecial }
}

function nextMarkerIndex(raw: string, from: number): number {
  const markers = ['**', '*', '`', '\n']
    .map((marker) => raw.indexOf(marker, from))
    .filter((position) => position !== -1)
  if (markers.length === 0) return raw.length
  return Math.min(...markers)
}

export function markdownToPlainText(nodes: readonly MarkdownNode[]): string {
  return nodes.map(nodePlainText).join('')
}

function nodePlainText(node: MarkdownNode): string {
  switch (node.kind) {
    case 'text':
      return node.value
    case 'code':
      return node.value
    case 'break':
      return '\n'
    case 'strong':
      return markdownToPlainText(node.children)
    case 'em':
      return markdownToPlainText(node.children)
    default: {
      const exhaustive: never = node
      return exhaustive
    }
  }
}
