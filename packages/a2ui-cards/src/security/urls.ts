const BLOCKED_SCHEMES = ['javascript:', 'data:', 'vbscript:', 'blob:', 'http:', 'file:', 'about:']
const CONTROL_OR_SPACE = /[\u0000-\u001F\u007F\u0080-\u009F\u00A0\s\\]/

export type SafeUrl =
  | { readonly ok: true; readonly href: string; readonly kind: 'https' | 'mailto' }
  | { readonly ok: false; readonly reason: string }

export function sanitizeHttpsUrl(raw: string): SafeUrl {
  return sanitizeUrl(raw, false)
}

export function sanitizeNavigationUrl(raw: string): SafeUrl {
  return sanitizeUrl(raw, true)
}

function sanitizeUrl(raw: string, allowMailto: boolean): SafeUrl {
  if (raw.length === 0) return { ok: false, reason: 'empty' }
  if (CONTROL_OR_SPACE.test(raw)) return { ok: false, reason: 'unsafe_characters' }
  const lowered = raw.toLowerCase()
  if (BLOCKED_SCHEMES.some((scheme) => lowered.startsWith(scheme))) {
    return { ok: false, reason: 'blocked_scheme' }
  }
  if (raw.startsWith('//')) return { ok: false, reason: 'protocol_relative' }
  return parseAbsoluteUrl(raw, allowMailto)
}

function parseAbsoluteUrl(raw: string, allowMailto: boolean): SafeUrl {
  const parsed = tryParseUrl(raw)
  if (parsed === null) return { ok: false, reason: 'unparseable' }
  if (parsed.username !== '' || parsed.password !== '') return { ok: false, reason: 'userinfo' }
  if (parsed.protocol === 'https:') return httpsResult(parsed)
  if (allowMailto && parsed.protocol === 'mailto:') return mailtoResult(parsed)
  return { ok: false, reason: 'scheme_not_allowed' }
}

function httpsResult(parsed: URL): SafeUrl {
  if (parsed.host === '') return { ok: false, reason: 'missing_host' }
  if (!parsed.href.startsWith('https://')) return { ok: false, reason: 'blocked_scheme' }
  return { ok: true, href: parsed.href, kind: 'https' }
}

function mailtoResult(parsed: URL): SafeUrl {
  if (parsed.pathname === '' && parsed.href === 'mailto:') return { ok: false, reason: 'empty_mailto' }
  return { ok: true, href: parsed.href, kind: 'mailto' }
}

function tryParseUrl(raw: string): URL | null {
  try {
    return new URL(raw)
  } catch {
    return null
  }
}

export function isSafeHttpsUrl(raw: string): boolean {
  return sanitizeHttpsUrl(raw).ok
}
