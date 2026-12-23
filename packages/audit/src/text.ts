// Small text helpers shared by every analyser. No dependencies.

/** Maps UTF-16 offsets to 1-based line and column. */
export class LineIndex {
  readonly text: string
  private readonly starts: number[]

  constructor(text: string) {
    this.text = text
    const starts = [0]
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) === 10) starts.push(i + 1)
    }
    this.starts = starts
  }

  get lineCount(): number {
    return this.starts.length
  }

  /** 1-based line and column of an offset. */
  position(offset: number): { line: number; column: number } {
    const o = Math.max(0, Math.min(offset, this.text.length))
    let lo = 0
    let hi = this.starts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if ((this.starts[mid] as number) <= o) lo = mid
      else hi = mid - 1
    }
    return { line: lo + 1, column: o - (this.starts[lo] as number) + 1 }
  }

  /** Text of a 1-based line without its line break. */
  lineText(line: number): string {
    const start = this.starts[line - 1]
    if (start === undefined) return ''
    const next = this.starts[line]
    let end = next === undefined ? this.text.length : next - 1
    if (end > start && this.text.charCodeAt(end - 1) === 13) end--
    return this.text.slice(start, end)
  }

  lineStart(line: number): number {
    return this.starts[line - 1] ?? this.text.length
  }
}

// Explicit bidi formatting characters. Embeddings/overrides: U+202A–U+202E. Isolates: U+2066–U+2069.
export const BIDI_EMBED_OVERRIDE = /[\u202A-\u202E]/
export const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/
export const BIDI_CONTROLS_G = /[\u202A-\u202E\u2066-\u2069]/g
const BIDI_AND_MARKS_G = /[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g

const BIDI_NAMES: Readonly<Record<number, string>> = {
  0x202a: 'LRE', 0x202b: 'RLE', 0x202c: 'PDF', 0x202d: 'LRO', 0x202e: 'RLO',
  0x2066: 'LRI', 0x2067: 'RLI', 0x2068: 'FSI', 0x2069: 'PDI',
  0x200e: 'LRM', 0x200f: 'RLM', 0x061c: 'ALM',
}

export function bidiName(code: number): string {
  return BIDI_NAMES[code] ?? 'BIDI'
}

export function codePointLabel(code: number): string {
  return 'U+' + code.toString(16).toUpperCase().padStart(4, '0')
}

/** Replaces invisible direction characters with visible `<U+202E>` text, so a report can never be reordered by its input. */
export function neutraliseBidi(s: string): string {
  return s.replace(BIDI_AND_MARKS_G, (c) => `<${codePointLabel(c.charCodeAt(0))}>`)
}

export const ARABIC_LETTER = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/

export function hasArabicLetters(s: string): boolean {
  return ARABIC_LETTER.test(s)
}

export const LRI = '\u2066'
export const RLI = '\u2067'
export const FSI = '\u2068'
export const PDI = '\u2069'

/** Wraps left-to-right material (a path, an id, code) so it keeps its order inside right-to-left text. */
export function isolateLtr(s: string): string {
  return LRI + s + PDI
}

/** Splits `camelCase`, `snake_case`, `kebab-case` and dotted paths into lower-case words. */
export function words(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9\u0600-\u06FF]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase())
}

/** Running state of `hash16`, so a long shared prefix (a minified line) is hashed once and reused. */
export interface HashState {
  readonly h1: number
  readonly h2: number
  /** Number of UTF-16 code units consumed so far. */
  readonly length: number
}

export const HASH_START: HashState = { h1: 0x811c9dc5, h2: 0x01000193, length: 0 }

/** Feeds more text into a hash state. `hashUpdate(hashUpdate(HASH_START, a), b)` equals hashing `a + b`. */
export function hashUpdate(state: HashState, s: string): HashState {
  let h1 = state.h1
  let h2 = state.h2
  const base = state.length
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 ^= c
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= c + base + i
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return { h1, h2, length: base + s.length }
}

export function hashDigest(state: HashState): string {
  return (state.h1 >>> 0).toString(16).padStart(8, '0') + (state.h2 >>> 0).toString(16).padStart(8, '0')
}

/** Simple deterministic hash (FNV-1a, 32-bit, two rounds → 16 hex chars). Not cryptographic; used for fingerprints. */
export function hash16(s: string): string {
  return hashDigest(hashUpdate(HASH_START, s))
}

export function toPosix(p: string): string {
  return p.replace(/\\/g, '/')
}

/**
 * Shortens a line for display without cutting a surrogate pair in half or separating a letter from its
 * combining marks (tashkeel).
 */
export function truncateForDisplay(s: string, max: number): string {
  if (s.length <= max) return s
  let end = max
  while (end > 0 && (/[\uDC00-\uDFFF]/.test(s[end] as string) || /\p{M}/u.test(s[end] as string))) end--
  return s.substring(0, end) + '\u2026'
}
