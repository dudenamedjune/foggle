import { describe, expect, it } from 'vitest'
import { BASIC_CATALOG_ID } from '../src/catalog.js'
import { parseUntrustedJson } from '../src/security/parseJson.js'
import { validateA2uiMessages, validateA2uiPayload } from '../src/security/validateMessage.js'
import { sanitizeHttpsUrl, sanitizeNavigationUrl } from '../src/security/urls.js'
import { tokenizeMarkdown, markdownToPlainText } from '../src/security/markdown.js'
import { executeOpenUrl, evaluateFunction } from '../src/protocol/functions.js'
import { writePath } from '../src/protocol/dataModel.js'
import { isAllowlistedStyleValue } from '../src/security/styles.js'

function surfaceWith(component: Record<string, unknown>) {
  return {
    version: '1.0',
    createSurface: {
      surfaceId: 'sec_surface',
      catalogId: BASIC_CATALOG_ID,
      components: [{ id: 'root', ...component }],
    },
  }
}

describe('F11 security regressions', () => {
  it('rejects javascript, data, vbscript, blob, and http URLs', () => {
    expect(sanitizeHttpsUrl('javascript:alert(1)').ok).toBe(false)
    expect(sanitizeHttpsUrl('data:text/html,hi').ok).toBe(false)
    expect(sanitizeHttpsUrl('vbscript:msgbox(1)').ok).toBe(false)
    expect(sanitizeHttpsUrl('blob:https://example.com/1').ok).toBe(false)
    expect(sanitizeHttpsUrl('http://example.com/x').ok).toBe(false)
    expect(sanitizeHttpsUrl('https://example.com/x').ok).toBe(true)
    expect(sanitizeNavigationUrl('mailto:june@example.com').ok).toBe(true)
    const blocked = validateA2uiMessages(
      surfaceWith({ component: 'Image', url: 'javascript:alert(1)' }),
    )
    expect(blocked.ok).toBe(false)
  })

  it('neutralizes HTML and script injection in text and Markdown', () => {
    const nodes = tokenizeMarkdown('<script>alert(1)</script>**safe**')
    expect(markdownToPlainText(nodes)).toBe('alert(1)safe')
    expect(JSON.stringify(nodes)).not.toContain('<script>')
  })

  it('rejects style injection and raw CSS strings', () => {
    expect(isAllowlistedStyleValue('red; background:url(javascript:alert(1))')).toBe(false)
    expect(isAllowlistedStyleValue('#2f6b4f')).toBe(true)
    const blocked = validateA2uiMessages(
      surfaceWith({ component: 'Text', text: 'Hi', style: 'background:url(javascript:alert(1))' }),
    )
    expect(blocked.ok).toBe(false)
  })

  it('rejects prototype pollution keys in JSON and data-model paths', () => {
    const parsed = parseUntrustedJson('{"__proto__":{"polluted":true}}')
    expect(parsed.ok).toBe(false)
    const pathBlocked = validateA2uiMessages({
      version: '1.0',
      updateDataModel: { surfaceId: 'sec_surface', path: '/__proto__/admin', value: true },
    })
    expect(pathBlocked.ok).toBe(false)
    expect(writePath({ safe: true }, '/constructor/prototype', { polluted: true })).toEqual({ safe: true })
  })

  it('rejects unknown component types', () => {
    const blocked = validateA2uiMessages(surfaceWith({ component: 'ScriptBox', text: 'nope' }))
    expect(blocked.ok).toBe(false)
  })

  it('rejects oversized and over-deep payloads', () => {
    const huge = `{"version":"1.0","deleteSurface":{"surfaceId":"${'a'.repeat(70_000)}"}}`
    expect(validateA2uiPayload(huge).ok).toBe(false)
    const deep = nest(20)
    expect(validateA2uiMessages(surfaceWith({ component: 'Text', text: 'ok', extra: deep })).ok).toBe(false)
  })

  it('rejects oversized object payloads at the same byte-size cap as strings', () => {
    const oversized = {
      version: '1.0',
      deleteSurface: { surfaceId: 'sec_surface' },
      blob: 'a'.repeat(81_000),
    }
    expect(JSON.stringify(oversized).length).toBeGreaterThan(81_000)
    const blocked = validateA2uiMessages(oversized)
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) expect(blocked.code).toBe('payload_too_large')
  })

  it('rejects prototype pollution keys on object inputs', () => {
    const proto = JSON.parse(
      '{"version":"1.0","deleteSurface":{"surfaceId":"sec_surface"},"__proto__":{"polluted":true}}',
    ) as unknown
    const ctor = {
      version: '1.0',
      deleteSurface: { surfaceId: 'sec_surface' },
      constructor: { prototype: { polluted: true } },
    }
    const nested = {
      version: '1.0',
      createSurface: {
        surfaceId: 'sec_surface',
        catalogId: BASIC_CATALOG_ID,
        components: [{ id: 'root', component: 'Text', text: 'ok' }],
        dataModel: JSON.parse('{"safe":true,"prototype":{"polluted":true}}') as Record<string, unknown>,
      },
    }
    expect(validateA2uiMessages(proto).ok).toBe(false)
    expect(validateA2uiMessages(ctor).ok).toBe(false)
    expect(validateA2uiMessages(nested).ok).toBe(false)
  })

  it('enforces openUrl user activation and rendererOnly', () => {
    expect(executeOpenUrl('https://example.com', false).ok).toBe(false)
    expect(executeOpenUrl('https://example.com', true).ok).toBe(true)
    expect(executeOpenUrl('javascript:alert(1)', true).ok).toBe(false)
    expect(evaluateFunction({ '@call': 'openUrl', args: { url: 'https://example.com' } }, {}, 'agent', true).ok).toBe(
      false,
    )
  })
})

function nest(depth: number): unknown {
  if (depth === 0) return 'leaf'
  return { child: nest(depth - 1) }
}
