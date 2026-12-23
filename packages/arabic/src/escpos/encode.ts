// Lines → bytes for a receipt printer in text mode, with a report of everything that is not exactly what was asked.
//
// Byte-level unit-verified; not tested on hardware. The three commands used (ESC @, ESC t n, GS V) are the common
// ESC/POS ones; the number of a code page in ESC t differs between makers, so it is written only when you give it.
import { formsOf } from '../shaping/data'
import { graphemes } from '../text'
import { cellWidth } from './layout'
import { codePage, type CodePage, type CodePageId } from './codepages'
import { ReceiptError } from './errors'

export type EscPosIssueKind =
  /** The same letter in another of its shapes: the page lacks this one. */
  | 'shape'
  /** The same digit or mark written the page's way: ٣ → 3, % → ٪. */
  | 'symbol'
  /** A letter written as its plain form: إ → ا, é → e. The spelling changes. */
  | 'spelling'
  /** Nothing was printed for it: tashkeel the page lacks, or a control character. */
  | 'dropped'
  /** Not in the page: `replacement` was printed. */
  | 'unsupported'

export interface EscPosIssue {
  kind: EscPosIssueKind
  /** Index of the line, and cell position in it, both from 0. */
  line: number
  column: number
  /** What was asked for. */
  char: string
  /** «U+0625». */
  codePoint: string
  /** What was printed instead; '' when nothing was. */
  printed: string
}

export interface EncodeEscPosOptions {
  /** Default 'cp864'. */
  codepage?: CodePageId
  /** Printed for a character the page does not have. One ASCII character, default '?'. */
  replacement?: string
  /** Start with ESC @ (reset the printer). Default true. */
  initialize?: boolean
  /** The number of the code page in the printer's own table: writes ESC t n. Left out, no selection is sent. */
  codepageNumber?: number
  /** End with GS V 66 0 (feed and partial cut). Default false. */
  cut?: boolean
  /** Keep U+200E and U+200F where the page has them (windows-1256), for a printer that orders text itself. Default false. */
  directionMarks?: boolean
}

export interface EscPosResult {
  bytes: Uint8Array
  issues: readonly EscPosIssue[]
  /** The distinct characters that were not printed as themselves or as the same letter: the ones to look at. */
  unsupported: readonly string[]
  /** True when every character was written exactly, or as the same letter or digit in another form. */
  faithful: boolean
}

const DIRECTION = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/
const JOINERS = /[\u200b-\u200d\u2060\ufeff]/
const MARK = /\p{M}/u
const CONTROL = /[\p{Cc}\u2028\u2029]/u
/** Spellings that lose a hamza or a variant shape, never the letter. Latin letters lose their accent the same way. */
const PLAIN: Readonly<Record<string, string>> = { إ: 'ا', أ: 'ا', آ: 'ا', ٱ: 'ا', ؤ: 'و', ئ: 'ي', ک: 'ك', ی: 'ي', ﻹ: 'ﻻ', ﻺ: 'ﻼ' }
const SYMBOLS: Readonly<Record<string, string>> = { '%': '٪', '٪': '%', '٬': ',', '–': '-', '—': '-', '−': '-', '‘': "'", '’': "'", '“': '"', '”': '"', '•': '·', '\u202f': '\u00a0', '\u2007': '\u00a0', '\u2009': '\u00a0' }

const hex = (cp: number): string => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`

/** The letter's other shapes, nearest first: a final looks most like the isolated form, a medial like the initial. */
const NEAREST: readonly (readonly number[])[] = [
  [1, 2, 3], // isolated → final, initial, medial
  [0, 3, 2], // final → isolated, medial, initial
  [3, 0, 1], // initial → medial, isolated, final
  [2, 1, 0], // medial → initial, final, isolated
]

/** A base letter (one code point) of a presentation form; null for lam-alef and for anything else. */
function letterOf(char: string): string | null {
  const cp = char.codePointAt(0) as number
  if (cp < 0xfb50 || cp > 0xfefc) return null
  const base = char.normalize('NFKC')
  return [...base].length === 1 ? base : null
}

function sameLetter(char: string, page: CodePage): number | undefined {
  const base = letterOf(char)
  if (page.letters === 'letters') return base === null ? undefined : page.encode.get(base.codePointAt(0) as number)
  const row = formsOf((base ?? char).codePointAt(0) as number)
  if (!row) return undefined
  const at = base === null ? 0 : Math.max(0, row.indexOf(char.codePointAt(0) as number))
  for (const form of base === null ? [0, ...(NEAREST[0] as readonly number[])] : (NEAREST[at] as readonly number[])) {
    // 0 in the row means «this letter has no such shape», and byte 0 is a real entry of the page.
    const byte = row[form] ? page.encode.get(row[form]) : undefined
    if (byte !== undefined) return byte
  }
  return undefined
}

/** The plain spelling of a letter in the same shape: ﺇ → ﺍ. */
function plainSpelling(char: string): string | undefined {
  const direct = PLAIN[char]
  if (direct !== undefined) return direct
  const base = letterOf(char)
  // «Café» without its accent is still the name; «Caf?» is not.
  if (/^\p{Script=Latin}$/u.test(char)) return [...char.normalize('NFD')][0]
  const plain = base === null ? undefined : PLAIN[base]
  if (base === null || plain === undefined) return undefined
  const from = formsOf(base.codePointAt(0) as number)
  const to = formsOf(plain.codePointAt(0) as number)
  const form = from ? from.indexOf(char.codePointAt(0) as number) : -1
  const target = to?.[form]
  return target ? String.fromCodePoint(target) : plain
}

function symbolOf(char: string, page: CodePage): string | undefined {
  const cp = char.codePointAt(0) as number
  if (cp >= 0x0660 && cp <= 0x0669) return String(cp - 0x0660)
  if (cp >= 0x06f0 && cp <= 0x06f9) return page.arabicIndicDigits ? String.fromCodePoint(0x0660 + cp - 0x06f0) : String(cp - 0x06f0)
  // Beside Arabic-Indic digits a full stop looks like a zero, and the comma is the nearest thing to «٫».
  if (char === '٫') return page.arabicIndicDigits ? ',' : '.'
  return SYMBOLS[char]
}

const byteArgument = (name: string, value: number): number => {
  if (Number.isInteger(value) && value >= 0 && value <= 255) return value
  throw new ReceiptError('receipt/invalid-byte', { ar: `قيمة ${name} ليست بايتًا: ${String(value)}.`, en: `${name} is not a byte: ${String(value)}.` }, { ar: 'مرّر عددًا صحيحًا من 0 إلى 255 من دليل الطابعة.', en: "Pass a whole number from 0 to 255, from the printer's manual." })
}

/**
 * Encodes lines (from `renderReceiptText`, or your own) for a printer, one LF after each.
 *
 * ```ts
 * const { bytes, unsupported } = encodeEscPos(renderReceiptText(receipt))
 * if (unsupported.length > 0) log('not on this code page:', unsupported)
 * ```
 *
 * Nothing changes in silence: whatever is not written exactly is in `issues`, with its line, its position and what
 * was printed. Control characters inside the text never reach the printer, so a product name cannot carry a command.
 */
export function encodeEscPos(lines: readonly string[], options: EncodeEscPosOptions = {}): EscPosResult {
  const page = codePage(options.codepage ?? 'cp864')
  const replacement = options.replacement ?? '?'
  if (!/^[\x20-\x7e]$/.test(replacement)) {
    throw new ReceiptError('receipt/invalid-byte', { ar: 'البديل ليس محرف ASCII واحدًا ظاهرًا.', en: 'The replacement is not one printable ASCII character.' }, { ar: "مرّر محرفًا واحدًا مثل '?'.", en: "Pass one character such as '?'." })
  }
  const bytes: number[] = []
  const issues: EscPosIssue[] = []
  const unsupported = new Set<string>()
  if (options.initialize ?? true) bytes.push(0x1b, 0x40)
  if (options.codepageNumber !== undefined) bytes.push(0x1b, 0x74, byteArgument('codepageNumber', options.codepageNumber))

  lines.forEach((text, line) => {
    let column = 0
    for (const cluster of graphemes(text)) {
      let first = true
      let missing = false
      for (const char of cluster) {
        const cp = char.codePointAt(0) as number
        const report = (kind: EscPosIssueKind, printed: string) => {
          issues.push({ kind, line, column, char, codePoint: hex(cp), printed })
          if (kind === 'unsupported' || kind === 'spelling') unsupported.add(char)
        }
        if (DIRECTION.test(char)) {
          // Instructions for ordering, not characters: they have done their work, or the page cannot carry them.
          const mark = options.directionMarks ? page.encode.get(cp) : undefined
          if (mark !== undefined) bytes.push(mark)
          continue
        }
        if (JOINERS.test(char)) continue
        if (CONTROL.test(char)) {
          report('dropped', '')
          continue
        }
        const exact = page.encode.get(cp)
        if (exact !== undefined) {
          bytes.push(exact)
          first = false
          continue
        }
        if (MARK.test(char)) {
          report('dropped', '')
          continue
        }
        const write = (byte: number, kind: EscPosIssueKind) => {
          bytes.push(byte)
          if (kind === 'unsupported') missing = true
          report(kind, kind === 'unsupported' ? replacement : String.fromCodePoint(page.decode[byte] as number))
          first = false
        }
        const shape = sameLetter(char, page)
        if (shape !== undefined) {
          write(shape, 'shape')
          continue
        }
        const symbol = symbolOf(char, page)
        const symbolByte = symbol === undefined ? undefined : page.encode.get(symbol.codePointAt(0) as number)
        if (symbolByte !== undefined) {
          write(symbolByte, 'symbol')
          continue
        }
        const plain = plainSpelling(char)
        const plainByte = plain === undefined ? undefined : (page.encode.get(plain.codePointAt(0) as number) ?? sameLetter(plain, page))
        if (plainByte !== undefined) {
          write(plainByte, 'spelling')
          continue
        }
        // The rest of an emoji sequence belongs to the one replacement already printed for it.
        if (first || !/\p{Extended_Pictographic}|[\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]/u.test(char)) write(replacement.charCodeAt(0), 'unsupported')
      }
      const wide = cellWidth(cluster) === 2
      // A two-cell character (an emoji) was measured as two: its one replacement gets a space, so the columns after it stay.
      if (missing && wide) bytes.push(0x20)
      if (!/^[\p{Cf}\p{Cc}]+$/u.test(cluster)) column += wide ? 2 : 1
    }
    bytes.push(0x0a)
  })
  if (options.cut) bytes.push(0x1d, 0x56, 0x42, 0x00)
  return { bytes: Uint8Array.from(bytes), issues, unsupported: [...unsupported], faithful: !issues.some((i) => i.kind === 'unsupported' || i.kind === 'spelling') }
}

/** How a character would be written on a page: exactly, in another form, in a plainer spelling, or not at all. */
export function codepageSupport(char: string, codepage: CodePageId): 'exact' | EscPosIssueKind {
  return encodeEscPos([char], { codepage, initialize: false }).issues[0]?.kind ?? 'exact'
}
