/** Deterministic 53-bit string hash (cyrb53). */
export function cyrb53(input: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507)
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507)
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}

/** Stable value in [0, 1) derived from the given parts. */
export function hashUnit(...parts: Array<string | number>): number {
  return (cyrb53(parts.join('|')) % 1_000_000) / 1_000_000
}

/** Short stable id derived from the given parts. */
export function shortId(...parts: Array<string | number>): string {
  return cyrb53(parts.join('|')).toString(36)
}
