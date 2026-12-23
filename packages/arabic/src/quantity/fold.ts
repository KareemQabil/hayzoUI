/**
 * A folded view of a text with a map back to the original, and the tokens of that view.
 *
 * Folding is for reading only. Every token knows the exact [start, end) UTF-16 range it came from, so whatever is
 * found is reported as a span of the ORIGINAL text. Bidi controls and invisible characters are located by
 * ../security and skipped here; the same module tells the caller whether they were suspicious.
 */
import { scanBidiControls, scanInvisibles } from '../security/index'

export interface FoldedText {
  original: string
  /** Letters folded (أ إ آ → ا, ة → ه, ى → ي …), ASCII digits, lower case, no tashkeel, tatweel or controls. */
  text: string
  /** For UTF-16 unit i of `text`: where its character starts and ends in `original`. */
  start: number[]
  end: number[]
}

const FOLD: Readonly<Record<string, string>> = {
  أ: 'ا', إ: 'ا', آ: 'ا', ٱ: 'ا', ى: 'ي', ی: 'ي', ے: 'ي', ئ: 'ي', ؤ: 'و', ة: 'ه', ہ: 'ه', ۂ: 'ه', ۀ: 'ه', ە: 'ه', ھ: 'ه',
  ک: 'ك', پ: 'ب', چ: 'ج', ڤ: 'ف',
  '،': ',', '؛': ';', '؟': '?', '٪': '%', '٫': '.', '−': '-', '–': '-', '—': '-', '×': 'x', '✕': 'x', '✖': 'x', '\u2028': '\n', '\u2029': '\n', '\r': ' ',
}
/** Dropped, and the character before them grows to include them. */
const SILENT = /^[\p{M}\u0640\u0621]$/u
const PLAIN = /^[\x20-\x7e\n\u0621-\u063a\u0641-\u064a\u0660-\u0669\u060c]*$/

export function foldText(original: string): FoldedText {
  const skip = new Set<number>()
  if (!PLAIN.test(original)) {
    for (const c of scanBidiControls(original).controls) skip.add(c.index)
    for (const c of scanInvisibles(original)) if (c.kind !== 'separator' && c.kind !== 'variation-selector') skip.add(c.index)
  }
  let text = ''
  const start: number[] = []
  const end: number[] = []
  const put = (out: string, from: number, to: number): void => {
    for (let k = 0; k < out.length; k++) {
      start.push(from)
      end.push(to)
    }
    text += out
  }
  for (let i = 0; i < original.length; ) {
    const cp = original.codePointAt(i) as number
    const size = cp > 0xffff ? 2 : 1
    const at = i
    i += size
    if (skip.has(at)) continue
    const ch = String.fromCodePoint(cp)
    if (cp >= 0x80 && SILENT.test(ch)) {
      // A mark belongs to the letter before it, so a span that ends on the letter includes the mark.
      if (cp !== 0x0621 || (at > 0 && end[end.length - 1] === at)) if (end.length > 0) end[end.length - 1] = at + size
      continue
    }
    if (cp >= 0x0660 && cp <= 0x0669) put(String(cp - 0x0660), at, i)
    else if (cp >= 0x06f0 && cp <= 0x06f9) put(String(cp - 0x06f0), at, i)
    else if ((cp >= 0xfb50 && cp <= 0xfdff) || (cp >= 0xfe70 && cp <= 0xfeff)) {
      let out = ''
      for (const c of ch.normalize('NFKC')) if (!SILENT.test(c)) out += FOLD[c] ?? c
      put(out, at, i)
    } else if (cp < 0x80) put(ch === '\r' ? ' ' : ch === '\t' ? ' ' : ch.toLowerCase(), at, i)
    else if (FOLD[ch] !== undefined) put(FOLD[ch] as string, at, i)
    else if (cp === 0xa0 || cp === 0x202f || cp === 0x2009) put('\u00a0', at, i)
    else if (/\s/u.test(ch)) put(' ', at, i)
    else put(ch.toLowerCase(), at, i)
  }
  return { original, text, start, end }
}

/** The folded form of a single word or phrase, for building lookup tables. */
export const foldWord = (word: string): string => foldText(word).text.replace(/\u00a0/g, ' ').trim()

export interface Token {
  kind: 'num' | 'word' | 'punct' | 'nl'
  /** Folded text. */
  text: string
  /** Offsets in the folded text. */
  a: number
  b: number
  /** No white space between this token and the one before it. */
  glued: boolean
}

const VULGAR = '¼½¾⅓⅔⅛⅜⅝⅞'
// «.5 كيلو» is half a kilo, so a point that opens a number is part of it.
const TOKEN = new RegExp(String.raw`((?:\d|(?<![^\s(])\.(?=\d))\d*(?:[.,\u066c]\d+|\u00a0\d{3}(?!\d))*)|((?:(?=\p{L})[\u0600-\u06ff\u0750-\u077f])+|\p{Script=Latin}+|[${VULGAR}])|(\n)|([^\s])`, 'gu')

export function tokenize(folded: FoldedText): Token[] {
  const out: Token[] = []
  let last = -1
  for (const m of folded.text.matchAll(TOKEN)) {
    const a = m.index
    const text = m[0]
    const kind: Token['kind'] = m[1] !== undefined ? 'num' : m[2] !== undefined ? 'word' : m[3] !== undefined ? 'nl' : 'punct'
    out.push({ kind, text, a, b: a + text.length, glued: a === last })
    last = a + text.length
  }
  return out
}

/** The span of folded offsets [a, b) in the original text. */
export function originalSpan(folded: FoldedText, a: number, b: number): [number, number] {
  if (b <= a) {
    const at = folded.start[a] ?? folded.original.length
    return [at, at]
  }
  return [folded.start[a] as number, folded.end[b - 1] as number]
}
