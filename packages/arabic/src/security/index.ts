/**
 * @hayzo/arabic/security — what a string hides: explicit bidi controls (the "Trojan Source" class), numbers that
 * mix digit systems, and invisible characters. Pure: no DOM, no locale data.
 *
 * Nothing here deletes blindly. ZWNJ and ZWJ are part of correct Persian and Arabic spelling, and LRM/RLM are
 * ordinary formatting; each character is classified where it stands. Stored text is never changed: the scanners
 * report, and `sanitizeForDisplay` returns a view for display.
 */
import { JT_C, JT_D, JT_L, JT_R, joiningType } from '../shaping/data'

export interface BilingualText {
  ar: string
  en: string
}

// ------------------------------------------------------------------------------------------------------------
// Bidi controls
// ------------------------------------------------------------------------------------------------------------

export type BidiControlName = 'LRM' | 'RLM' | 'ALM' | 'LRE' | 'RLE' | 'PDF' | 'LRO' | 'RLO' | 'LRI' | 'RLI' | 'FSI' | 'PDI'
export type BidiControlKind = 'mark' | 'embedding' | 'override' | 'isolate' | 'pop-embedding' | 'pop-isolate'
/**
 * - `ok`: a mark, or an opener and its closer that found each other inside one paragraph.
 * - `unclosed`: an embedding, override or isolate still open at the end of its paragraph.
 * - `orphan`: a PDF or PDI that closes nothing.
 */
export type BidiControlStatus = 'ok' | 'unclosed' | 'orphan'

export interface BidiControl {
  /** UTF-16 offset in the scanned text. */
  index: number
  /** 'U+202E' */
  codePoint: string
  name: BidiControlName
  kind: BidiControlKind
  status: BidiControlStatus
  /** Offset of the control this one is paired with; null for marks, unclosed openers and orphans. */
  pairIndex: number | null
}

/**
 * - `none`: no bidi control.
 * - `marks`: only LRM / RLM / ALM. They cannot reorder across their neighbours.
 * - `balanced`: embeddings or isolates, every one closed, no override.
 * - `override`: an LRO or RLO is present and everything is closed. The text is displayed in an order that is
 *   not its logical order: treat as hostile in file names, identifiers, links and code.
 * - `unbalanced`: something is unclosed or closes nothing. Unless the text is isolated, it reorders what follows.
 */
export type BidiVerdict = 'none' | 'marks' | 'balanced' | 'override' | 'unbalanced'

export interface BidiControlScan {
  controls: BidiControl[]
  count: number
  /** True when an opener is not closed in its paragraph or a closer closes nothing. */
  unbalanced: boolean
  unclosed: number
  orphans: number
  /** Number of LRO and RLO characters. */
  overrides: number
  /** Deepest nesting reached. UAX #9 stops honouring openers beyond 125. */
  maxDepth: number
  depthExceeded: boolean
  verdict: BidiVerdict
}

const BIDI_NAMES: Readonly<Record<number, readonly [BidiControlName, BidiControlKind]>> = {
  0x061c: ['ALM', 'mark'],
  0x200e: ['LRM', 'mark'],
  0x200f: ['RLM', 'mark'],
  0x202a: ['LRE', 'embedding'],
  0x202b: ['RLE', 'embedding'],
  0x202c: ['PDF', 'pop-embedding'],
  0x202d: ['LRO', 'override'],
  0x202e: ['RLO', 'override'],
  0x2066: ['LRI', 'isolate'],
  0x2067: ['RLI', 'isolate'],
  0x2068: ['FSI', 'isolate'],
  0x2069: ['PDI', 'pop-isolate'],
}

/** UAX #9 maximum explicit depth. */
export const MAX_BIDI_DEPTH = 125

function isBidiControlCode(code: number): boolean {
  return code === 0x061c || code === 0x200e || code === 0x200f || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)
}

/** Paragraph separators (bidi class B): explicit embeddings and isolates end with the paragraph. */
function isParagraphSeparator(code: number): boolean {
  return code === 0x0a || code === 0x0d || (code >= 0x1c && code <= 0x1e) || code === 0x85 || code === 0x2029
}

function hex(cp: number): string {
  return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0')
}

/**
 * Reports every explicit bidi control and whether embeddings, overrides and isolates are balanced, paragraph by
 * paragraph, with the pairing rules of UAX #9: PDF closes the last embedding or override opened inside the
 * current isolate; PDI closes the last isolate and every embedding opened inside it.
 */
export function scanBidiControls(text: string): BidiControlScan {
  const controls: BidiControl[] = []
  let stack: BidiControl[] = []
  let unclosed = 0
  let orphans = 0
  let overrides = 0
  let maxDepth = 0
  const endParagraph = (): void => {
    for (const open of stack) {
      open.status = 'unclosed'
      unclosed++
    }
    stack = []
  }
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code < 0x061c) {
      if (code === 0x0a || code === 0x0d || (code >= 0x1c && code <= 0x1e) || code === 0x85) endParagraph()
      continue
    }
    if (code === 0x2029) {
      endParagraph()
      continue
    }
    if (!isBidiControlCode(code)) continue
    const entry = BIDI_NAMES[code]
    if (!entry) continue
    const control: BidiControl = { index: i, codePoint: hex(code), name: entry[0], kind: entry[1], status: 'ok', pairIndex: null }
    controls.push(control)
    switch (control.kind) {
      case 'mark':
        break
      case 'override':
        overrides++
        stack.push(control)
        break
      case 'embedding':
      case 'isolate':
        stack.push(control)
        break
      case 'pop-embedding': {
        const top = stack[stack.length - 1]
        if (top && top.kind !== 'isolate') {
          stack.pop()
          top.pairIndex = i
          control.pairIndex = top.index
        } else {
          control.status = 'orphan'
          orphans++
        }
        break
      }
      case 'pop-isolate': {
        let at = stack.length - 1
        while (at >= 0 && (stack[at] as BidiControl).kind !== 'isolate') at--
        if (at < 0) {
          control.status = 'orphan'
          orphans++
        } else {
          // Embeddings opened inside the isolate end with it (UAX #9 X6a): closed, though not by a PDF.
          for (let k = stack.length - 1; k > at; k--) (stack[k] as BidiControl).pairIndex = i
          const open = stack[at] as BidiControl
          open.pairIndex = i
          control.pairIndex = open.index
          stack.length = at
        }
        break
      }
    }
    if (stack.length > maxDepth) maxDepth = stack.length
  }
  endParagraph()
  const unbalanced = unclosed > 0 || orphans > 0
  let verdict: BidiVerdict = 'none'
  if (unbalanced) verdict = 'unbalanced'
  else if (overrides > 0) verdict = 'override'
  else if (controls.some((c) => c.kind !== 'mark')) verdict = 'balanced'
  else if (controls.length > 0) verdict = 'marks'
  return { controls, count: controls.length, unbalanced, unclosed, orphans, overrides, maxDepth, depthExceeded: maxDepth > MAX_BIDI_DEPTH, verdict }
}

// ------------------------------------------------------------------------------------------------------------
// Mixed digit systems
// ------------------------------------------------------------------------------------------------------------

/** `latn` 0-9, `arab` ٠-٩ (U+0660), `arabext` ۰-۹ (U+06F0, Persian and Urdu), `other` any other decimal digit. */
export type DigitSystem = 'latn' | 'arab' | 'arabext' | 'other'

export interface MixedDigitNumber {
  /** [start, end) UTF-16 offsets of the number, separators included. */
  start: number
  end: number
  text: string
  /** Systems in order of first appearance; always two or more. */
  systems: DigitSystem[]
  /**
   * True when the minority digits are drawn like the majority ones in most fonts, so the mix cannot be seen:
   * Arabic-Indic and Extended Arabic-Indic share the shapes of 0 1 2 3 7 8 9 and differ only in 4 5 6.
   */
  lookalike: boolean
  /** The number with every `latn`, `arab` and `arabext` digit as ASCII; null when it holds an `other` digit. */
  ascii: string | null
}

const DECIMAL_DIGIT = /\p{Nd}/u

function digitSystemOf(cp: number): DigitSystem | null {
  if (cp >= 0x30 && cp <= 0x39) return 'latn'
  if (cp >= 0x0660 && cp <= 0x0669) return 'arab'
  if (cp >= 0x06f0 && cp <= 0x06f9) return 'arabext'
  if (cp < 0x80) return null
  return DECIMAL_DIGIT.test(String.fromCodePoint(cp)) ? 'other' : null
}

/** A single one of these between two digits keeps them in one number: 1,234.5  ١٬٢٣٤٫٥  2026/12/23  10:30  010-1234 */
function isNumberJoiner(code: number): boolean {
  return (
    code === 0x2e || // .
    code === 0x2c || // ,
    code === 0x2f || // /
    code === 0x3a || // :
    code === 0x2d || // -
    code === 0x27 || // '
    code === 0x066b || // ٫
    code === 0x066c || // ٬
    code === 0x060c || // ،
    code === 0xa0 ||
    code === 0x202f
  )
}

/**
 * Numbers written with digits from more than one numbering system («١٢3٤», «۴۵٦»). One number is a run of
 * decimal digits in which single separators (. , / : - ' ٫ ٬ ، U+00A0 U+202F) may stand between digits; an
 * ordinary space ends it. Invisible characters inside a number do not hide the mix: bidi controls and zero-width
 * characters are skipped while reading the run.
 */
export function scanMixedDigits(text: string): MixedDigitNumber[] {
  const out: MixedDigitNumber[] = []
  const n = text.length
  let i = 0
  while (i < n) {
    const cp = text.codePointAt(i) as number
    const width = cp > 0xffff ? 2 : 1
    if (digitSystemOf(cp) === null) {
      i += width
      continue
    }
    const start = i
    let end = i
    const systems: DigitSystem[] = []
    const counts: Record<DigitSystem, number> = { latn: 0, arab: 0, arabext: 0, other: 0 }
    const digits: Array<[DigitSystem, number]> = []
    let j = i
    let pendingJoiner = false
    while (j < n) {
      const c = text.codePointAt(j) as number
      const w = c > 0xffff ? 2 : 1
      const system = digitSystemOf(c)
      if (system !== null) {
        if (!systems.includes(system)) systems.push(system)
        counts[system]++
        digits.push([system, c])
        j += w
        end = j
        pendingJoiner = false
        continue
      }
      if (isBidiControlCode(c) || c === 0x200b || c === 0x200c || c === 0x200d || c === 0x2060 || c === 0xfeff) {
        j += w
        continue
      }
      if (!pendingJoiner && isNumberJoiner(c)) {
        pendingJoiner = true
        j += w
        continue
      }
      break
    }
    if (systems.length > 1) {
      const slice = text.slice(start, end)
      let ascii: string | null = ''
      for (const ch of slice) {
        const c = ch.codePointAt(0) as number
        const system = digitSystemOf(c)
        if (system === 'other') {
          ascii = null
          break
        }
        if (system === 'arab') ascii += String.fromCharCode(0x30 + c - 0x0660)
        else if (system === 'arabext') ascii += String.fromCharCode(0x30 + c - 0x06f0)
        else if (!isBidiControlCode(c) && c !== 0x200b && c !== 0x200c && c !== 0x200d && c !== 0x2060 && c !== 0xfeff) ascii += ch
      }
      out.push({ start, end, text: slice, systems, lookalike: isLookalikeMix(systems, counts, digits), ascii })
    }
    i = end > start ? end : start + width
  }
  return out
}

function isLookalikeMix(systems: readonly DigitSystem[], counts: Readonly<Record<DigitSystem, number>>, digits: ReadonlyArray<[DigitSystem, number]>): boolean {
  if (systems.length !== 2 || !systems.includes('arab') || !systems.includes('arabext')) return false
  let arabDistinct = false
  let arabextDistinct = false
  for (const [system, cp] of digits) {
    const value = cp - (system === 'arab' ? 0x0660 : 0x06f0)
    if (value !== 4 && value !== 5 && value !== 6) continue
    if (system === 'arab') arabDistinct = true
    else arabextDistinct = true
  }
  // With as many digits of one system as of the other there is no minority: «٤۳» and «٣۴» are the same case, and
  // each reads as written in one system throughout.
  if (counts.arab === counts.arabext) return !arabDistinct || !arabextDistinct
  return counts.arab < counts.arabext ? !arabDistinct : !arabextDistinct
}

// ------------------------------------------------------------------------------------------------------------
// Invisible characters
// ------------------------------------------------------------------------------------------------------------

export type InvisibleKind =
  | 'join-control' // ZWNJ, ZWJ
  | 'zero-width-space'
  | 'word-joiner'
  | 'bom'
  | 'soft-hyphen'
  | 'variation-selector'
  | 'tag'
  | 'filler'
  | 'invisible-operator'
  | 'deprecated-format'
  | 'separator'
  | 'control'

/**
 * - `legitimate`: the character does its job where it stands (a ZWNJ that keeps two Persian letters apart, a ZWJ
 *   inside an emoji sequence, a variation selector after its base).
 * - `redundant`: it changes nothing visible here; typical of habit or of a paste. Harmless, safe to drop.
 * - `suspicious`: nothing explains it at this position: inside a Latin word, in a number, alone.
 */
export type InvisibleVerdict = 'legitimate' | 'redundant' | 'suspicious'

export type InvisibleReason =
  | 'breaks-a-join'
  | 'no-join-to-break'
  | 'requests-a-joining-form'
  | 'letters-join-anyway'
  | 'emoji-sequence'
  | 'indic-conjunct-control'
  | 'outside-a-joining-script'
  | 'hyphenation-hint'
  | 'arabic-is-not-hyphenated'
  | 'no-word-to-hyphenate'
  | 'line-break-opportunity'
  | 'no-reason-here'
  | 'leading-byte-order-mark'
  | 'stray-byte-order-mark'
  | 'follows-its-base'
  | 'no-base'
  | 'emoji-tag-sequence'
  | 'formatting-only'
  | 'blank-that-looks-empty'
  | 'control-character'

export interface InvisibleCharacter {
  /** UTF-16 offset. */
  index: number
  codePoint: string
  name: string
  kind: InvisibleKind
  verdict: InvisibleVerdict
  reason: InvisibleReason
}

const MARK = /\p{M}/u
const LETTER = /\p{L}/u
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u
const INDIC = /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}]/u
const ARABIC_SCRIPT = /\p{Script=Arabic}/u
const NO_SPACE_SCRIPT = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u

interface Neighbour {
  cp: number
  ch: string
}

/** Nearest character before `index`, skipping combining marks, variation selectors and emoji modifiers. */
function before(text: string, index: number, skipEmojiParts: boolean): Neighbour | null {
  let i = index
  while (i > 0) {
    let start = i - 1
    const low = text.charCodeAt(start)
    if (low >= 0xdc00 && low <= 0xdfff && start > 0) {
      const high = text.charCodeAt(start - 1)
      if (high >= 0xd800 && high <= 0xdbff) start--
    }
    const cp = text.codePointAt(start) as number
    const ch = String.fromCodePoint(cp)
    i = start
    if (MARK.test(ch)) continue
    if (skipEmojiParts && ((cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0x1f3fb && cp <= 0x1f3ff))) continue
    return { cp, ch }
  }
  return null
}

function after(text: string, index: number): Neighbour | null {
  if (index >= text.length) return null
  const cp = text.codePointAt(index) as number
  return { cp, ch: String.fromCodePoint(cp) }
}

function joinsForward(cp: number): boolean {
  const t = joiningType(cp)
  return t === JT_D || t === JT_L || t === JT_C
}

function joinsBackward(cp: number): boolean {
  const t = joiningType(cp)
  return t === JT_D || t === JT_R || t === JT_C
}

function classifyZwnj(prev: Neighbour | null, next: Neighbour | null): [InvisibleVerdict, InvisibleReason] {
  if (prev && INDIC.test(prev.ch)) return ['legitimate', 'indic-conjunct-control']
  if (prev && joinsForward(prev.cp)) {
    if (next && joinsBackward(next.cp)) return ['legitimate', 'breaks-a-join']
    return ['redundant', 'no-join-to-break']
  }
  if (prev && next && joiningType(prev.cp) === JT_R && (ARABIC_SCRIPT.test(next.ch) || joinsBackward(next.cp))) return ['redundant', 'no-join-to-break']
  return ['suspicious', 'outside-a-joining-script']
}

function classifyZwj(prev: Neighbour | null, next: Neighbour | null, emojiPrev: Neighbour | null): [InvisibleVerdict, InvisibleReason] {
  if (emojiPrev && next && PICTOGRAPHIC.test(emojiPrev.ch) && PICTOGRAPHIC.test(next.ch)) return ['legitimate', 'emoji-sequence']
  if ((prev && INDIC.test(prev.ch)) || (next && INDIC.test(next.ch))) return ['legitimate', 'indic-conjunct-control']
  const prevJoins = prev !== null && joinsForward(prev.cp) && prev.cp !== 0x200d
  const nextJoins = next !== null && joinsBackward(next.cp) && next.cp !== 0x200d
  if (prevJoins && nextJoins) return ['redundant', 'letters-join-anyway']
  // «ه‍» for the Hijri year, «‍ة» in grammar books: one side has a joining letter and the ZWJ gives it the joined shape.
  if (prevJoins || nextJoins) return ['legitimate', 'requests-a-joining-form']
  return ['suspicious', 'outside-a-joining-script']
}

function classifyAt(text: string, index: number, cp: number): Omit<InvisibleCharacter, 'index' | 'codePoint'> | null {
  const width = cp > 0xffff ? 2 : 1
  switch (cp) {
    case 0x200c: {
      const [verdict, reason] = classifyZwnj(before(text, index, false), after(text, index + width))
      return { name: 'ZERO WIDTH NON-JOINER', kind: 'join-control', verdict, reason }
    }
    case 0x200d: {
      const [verdict, reason] = classifyZwj(before(text, index, false), after(text, index + width), before(text, index, true))
      return { name: 'ZERO WIDTH JOINER', kind: 'join-control', verdict, reason }
    }
    case 0x200b: {
      const prev = before(text, index, false)
      const next = after(text, index + width)
      const ok = prev !== null && next !== null && NO_SPACE_SCRIPT.test(prev.ch) && NO_SPACE_SCRIPT.test(next.ch)
      return { name: 'ZERO WIDTH SPACE', kind: 'zero-width-space', verdict: ok ? 'legitimate' : 'suspicious', reason: ok ? 'line-break-opportunity' : 'no-reason-here' }
    }
    case 0x2060:
      return { name: 'WORD JOINER', kind: 'word-joiner', verdict: 'redundant', reason: 'formatting-only' }
    case 0xfeff:
      return index === 0
        ? { name: 'ZERO WIDTH NO-BREAK SPACE (BOM)', kind: 'bom', verdict: 'redundant', reason: 'leading-byte-order-mark' }
        : { name: 'ZERO WIDTH NO-BREAK SPACE (BOM)', kind: 'bom', verdict: 'suspicious', reason: 'stray-byte-order-mark' }
    case 0x00ad: {
      const prev = before(text, index, false)
      const next = after(text, index + width)
      if (!prev || !next || !LETTER.test(prev.ch) || !LETTER.test(next.ch)) return { name: 'SOFT HYPHEN', kind: 'soft-hyphen', verdict: 'suspicious', reason: 'no-word-to-hyphenate' }
      if (ARABIC_SCRIPT.test(prev.ch) || ARABIC_SCRIPT.test(next.ch)) return { name: 'SOFT HYPHEN', kind: 'soft-hyphen', verdict: 'suspicious', reason: 'arabic-is-not-hyphenated' }
      return { name: 'SOFT HYPHEN', kind: 'soft-hyphen', verdict: 'legitimate', reason: 'hyphenation-hint' }
    }
    case 0x034f:
      return { name: 'COMBINING GRAPHEME JOINER', kind: 'word-joiner', verdict: 'redundant', reason: 'formatting-only' }
    case 0x180e:
      return { name: 'MONGOLIAN VOWEL SEPARATOR', kind: 'zero-width-space', verdict: 'suspicious', reason: 'no-reason-here' }
    case 0x2028:
      return { name: 'LINE SEPARATOR', kind: 'separator', verdict: 'redundant', reason: 'formatting-only' }
    case 0x2029:
      return { name: 'PARAGRAPH SEPARATOR', kind: 'separator', verdict: 'redundant', reason: 'formatting-only' }
    case 0x115f:
    case 0x1160:
    case 0x3164:
    case 0xffa0:
      return { name: 'HANGUL FILLER', kind: 'filler', verdict: 'suspicious', reason: 'blank-that-looks-empty' }
    case 0x2800:
      return { name: 'BRAILLE PATTERN BLANK', kind: 'filler', verdict: 'suspicious', reason: 'blank-that-looks-empty' }
  }
  if (cp >= 0x2061 && cp <= 0x2064) return { name: 'INVISIBLE MATHEMATICAL OPERATOR', kind: 'invisible-operator', verdict: 'suspicious', reason: 'no-reason-here' }
  if (cp >= 0x206a && cp <= 0x206f) return { name: 'DEPRECATED FORMAT CHARACTER', kind: 'deprecated-format', verdict: 'suspicious', reason: 'no-reason-here' }
  if (cp >= 0xfff9 && cp <= 0xfffb) return { name: 'INTERLINEAR ANNOTATION CONTROL', kind: 'deprecated-format', verdict: 'suspicious', reason: 'no-reason-here' }
  if ((cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef)) {
    const prev = before(text, index, false)
    const ok = prev !== null && !/\s/u.test(prev.ch) && classifyAt(text, index - prev.ch.length, prev.cp) === null && !isBidiControlCode(prev.cp)
    return { name: 'VARIATION SELECTOR', kind: 'variation-selector', verdict: ok ? 'legitimate' : 'suspicious', reason: ok ? 'follows-its-base' : 'no-base' }
  }
  if (cp >= 0xe0000 && cp <= 0xe007f) {
    // Tag characters spell the region of a subdivision flag after U+1F3F4; anywhere else they carry hidden text.
    let i = index
    while (i >= 2) {
      const p = text.codePointAt(i - 2) as number
      if (p >= 0xe0020 && p <= 0xe007f) i -= 2
      else break
    }
    const flag = i >= 2 && text.codePointAt(i - 2) === 0x1f3f4
    return { name: 'TAG CHARACTER', kind: 'tag', verdict: flag ? 'legitimate' : 'suspicious', reason: flag ? 'emoji-tag-sequence' : 'no-reason-here' }
  }
  if ((cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d) || (cp >= 0x7f && cp <= 0x9f)) {
    return { name: 'CONTROL CHARACTER', kind: 'control', verdict: 'suspicious', reason: 'control-character' }
  }
  return null
}

/**
 * Every invisible character that is not a bidi control (those are `scanBidiControls`' subject), each with a
 * verdict for the position it stands in. Tab, line feed and carriage return are ordinary whitespace and are not
 * reported.
 */
export function scanInvisibles(text: string): InvisibleCharacter[] {
  const out: InvisibleCharacter[] = []
  const n = text.length
  let i = 0
  while (i < n) {
    const code = text.charCodeAt(i)
    // Fast path: printable ASCII and the Arabic block hold nothing this scanner reports.
    if ((code >= 0x20 && code < 0x7f) || (code >= 0x0600 && code <= 0x06ff) || code === 0x09 || code === 0x0a || code === 0x0d) {
      i++
      continue
    }
    const cp = text.codePointAt(i) as number
    const found = classifyAt(text, i, cp)
    if (found) out.push({ index: i, codePoint: hex(cp), ...found })
    i += cp > 0xffff ? 2 : 1
  }
  return out
}

// ------------------------------------------------------------------------------------------------------------
// One call: findings with a code and a fix
// ------------------------------------------------------------------------------------------------------------

export type TextFindingCode = 'bidi-override' | 'bidi-unclosed' | 'bidi-orphan' | 'bidi-depth' | 'mixed-digits' | 'invisible-suspicious'

export interface TextFinding {
  code: TextFindingCode
  /** [start, end) UTF-16 offsets of what the finding is about. */
  start: number
  end: number
  /** 'U+202E', or the mixed number itself. */
  subject: string
  message: BilingualText
  fix: BilingualText
}

export interface TextScan {
  /** True when there is no finding. Marks, balanced isolates and legitimate join controls are not findings. */
  safe: boolean
  findings: TextFinding[]
  bidi: BidiControlScan
  mixedDigits: MixedDigitNumber[]
  invisibles: InvisibleCharacter[]
}

const FINDING_TEXT: Readonly<Record<TextFindingCode, { message: BilingualText; fix: BilingualText }>> = {
  'bidi-override': {
    message: { ar: 'النص يحتوي محرف «تجاوز الاتجاه» ({subject}) فيُعرض بترتيب غير ترتيبه الفعلي.', en: 'The text holds a directional override ({subject}), so it is displayed in an order that is not its real order.' },
    fix: {
      ar: 'في أسماء الملفات والمعرّفات والروابط: اعرضه بـ sanitizeForDisplay(text, "strip") أو "reveal". في النص الحر: اعرضه داخل عنصر عازل (bdi).',
      en: 'For file names, identifiers and links: display it with sanitizeForDisplay(text, "strip") or "reveal". For free text: render it inside an isolate (bdi).',
    },
  },
  'bidi-unclosed': {
    message: { ar: 'محرف اتجاه ({subject}) فُتح ولم يُغلق في فقرته، فيقلب ترتيب ما بعده.', en: 'A directional control ({subject}) is opened and never closed in its paragraph, so it reorders what follows.' },
    fix: { ar: 'اعرض النص بـ sanitizeForDisplay(text) ليُغلق ما فُتح، أو داخل عنصر عازل (bdi).', en: 'Display the text with sanitizeForDisplay(text), which closes what is open, or inside an isolate (bdi).' },
  },
  'bidi-orphan': {
    message: { ar: 'محرف إغلاق اتجاه ({subject}) لا يقابله فتح، وقد يُغلق عزلًا وضعته الواجهة حول النص.', en: 'A closing directional control ({subject}) has no opener and may close an isolate the interface put around the text.' },
    fix: { ar: 'اعرض النص بـ sanitizeForDisplay(text) ليُحذف الإغلاق اليتيم.', en: 'Display the text with sanitizeForDisplay(text), which drops the orphan closer.' },
  },
  'bidi-depth': {
    message: { ar: 'تداخل محارف الاتجاه تجاوز ١٢٥ مستوى، وهو الحد الأقصى في UAX #9.', en: 'Directional controls nest deeper than 125 levels, the maximum of UAX #9.' },
    fix: { ar: 'نص كهذا لا يكتبه إنسان: ارفضه أو اعرضه بـ sanitizeForDisplay(text, "strip").', en: 'No person writes this: reject it or display it with sanitizeForDisplay(text, "strip").' },
  },
  'mixed-digits': {
    message: { ar: 'العدد «{subject}» مكتوب بأرقام من أكثر من نظام عددي.', en: 'The number «{subject}» is written with digits from more than one numbering system.' },
    fix: { ar: 'اطلب إعادة كتابته بنظام واحد، أو حلّله بدوال الأرقام في @hayzo/arabic واعرض القيمة المحلَّلة.', en: 'Ask for it to be retyped in one system, or parse it with the number functions of @hayzo/arabic and show the parsed value.' },
  },
  'invisible-suspicious': {
    message: { ar: 'محرف غير مرئي ({subject}) في موضع لا مبرر له.', en: 'An invisible character ({subject}) stands where nothing explains it.' },
    fix: { ar: 'اعرض النص بـ sanitizeForDisplay(text, "strip") أو "reveal"، وقارن المعرّفات بعد حذف المحارف غير المرئية.', en: 'Display the text with sanitizeForDisplay(text, "strip") or "reveal", and compare identifiers after removing invisible characters.' },
  },
}

function finding(code: TextFindingCode, start: number, end: number, subject: string): TextFinding {
  const t = FINDING_TEXT[code]
  const fill = (s: string): string => s.replace('{subject}', subject)
  return { code, start, end, subject, message: { ar: fill(t.message.ar), en: fill(t.message.en) }, fix: t.fix }
}

/**
 * Everything at once, as findings a screen can show: each has a code, where it is, what is wrong and how to fix it,
 * in Arabic and English. `scanText(input).safe` is the whole check for a name, a comment or a file name.
 */
export function scanText(text: string): TextScan {
  const bidi = scanBidiControls(text)
  const mixedDigits = scanMixedDigits(text)
  const invisibles = scanInvisibles(text)
  const findings: TextFinding[] = []
  for (const c of bidi.controls) {
    if (c.kind === 'override') findings.push(finding('bidi-override', c.index, c.index + 1, `${c.codePoint} ${c.name}`))
    if (c.status === 'unclosed') findings.push(finding('bidi-unclosed', c.index, c.index + 1, `${c.codePoint} ${c.name}`))
    else if (c.status === 'orphan') findings.push(finding('bidi-orphan', c.index, c.index + 1, `${c.codePoint} ${c.name}`))
  }
  if (bidi.depthExceeded) findings.push(finding('bidi-depth', 0, text.length, String(bidi.maxDepth)))
  for (const m of mixedDigits) findings.push(finding('mixed-digits', m.start, m.end, m.text))
  for (const inv of invisibles) {
    if (inv.verdict === 'suspicious') findings.push(finding('invisible-suspicious', inv.index, inv.index + (inv.codePoint.length > 6 ? 2 : 1), inv.codePoint))
  }
  findings.sort((a, b) => a.start - b.start)
  return { safe: findings.length === 0, findings, bidi, mixedDigits, invisibles }
}

// ------------------------------------------------------------------------------------------------------------
// A safe view for display
// ------------------------------------------------------------------------------------------------------------

/**
 * - `balance` (default, free text): orphan closers are dropped and whatever is still open at the end of a
 *   paragraph is closed there. Marks, balanced isolates and embeddings, and every invisible character stay.
 * - `strip` (file names, identifiers, links, codes): all twelve bidi controls and every suspicious or redundant
 *   invisible character are removed. Legitimate ZWNJ, ZWJ and variation selectors stay.
 * - `reveal` (review screens, logs): the same characters are replaced by a visible tag such as `[U+202E]`.
 */
export type DisplayPolicyName = 'balance' | 'strip' | 'reveal'

export interface DisplayPolicy {
  /** What to do with bidi controls. Default 'balance'. */
  bidi?: 'balance' | 'strip' | 'reveal' | 'keep'
  /** With `bidi: 'balance'`: what to do with LRO / RLO and the PDF that closes them. Default 'keep'. */
  overrides?: 'keep' | 'strip' | 'reveal'
  /** What to do with invisible characters that are not legitimate where they stand. Default 'keep'. */
  invisible?: 'keep' | 'strip' | 'reveal'
}

const POLICIES: Readonly<Record<DisplayPolicyName, Required<DisplayPolicy>>> = {
  balance: { bidi: 'balance', overrides: 'keep', invisible: 'keep' },
  strip: { bidi: 'strip', overrides: 'strip', invisible: 'strip' },
  reveal: { bidi: 'reveal', overrides: 'reveal', invisible: 'reveal' },
}

export type SecurityErrorCode = 'security/unknown-policy'

/** Thrown for a policy name that does not exist: a typed code, what is wrong and how to fix it, in Arabic and English. */
export class SecurityError extends Error {
  readonly code: SecurityErrorCode
  readonly messages: BilingualText
  readonly fix: BilingualText
  constructor(code: SecurityErrorCode, messages: BilingualText, fix: BilingualText) {
    super(`[${code}] ${messages.en} ${fix.en}`)
    this.name = 'SecurityError'
    this.code = code
    this.messages = messages
    this.fix = fix
  }
}

function unknownPolicy(policy: string): SecurityError {
  return new SecurityError(
    'security/unknown-policy',
    { ar: `sanitizeForDisplay: «${policy}» ليست سياسة معروفة.`, en: `sanitizeForDisplay: «${policy}» is not a policy.` },
    {
      ar: "استخدم 'balance' أو 'strip' أو 'reveal'، أو كائنًا { bidi, overrides, invisible }.",
      en: "Use 'balance', 'strip' or 'reveal', or an object { bidi, overrides, invisible }.",
    },
  )
}

function tag(cp: number): string {
  return `[${hex(cp)}]`
}

/**
 * A view of `text` that cannot disturb what is displayed around it. The stored value is not touched: keep it,
 * and call this where the text is rendered.
 *
 * With no policy: unbalanced controls are neutralised (closed, or dropped when they close nothing) and nothing
 * legitimate is deleted. The result is the same string when there is nothing to do, and applying the function
 * twice gives the same result as once.
 */
export function sanitizeForDisplay(text: string, policy: DisplayPolicyName | DisplayPolicy = 'balance'): string {
  let p: Required<DisplayPolicy>
  if (typeof policy === 'string') {
    const named = (POLICIES as Record<string, Required<DisplayPolicy> | undefined>)[policy]
    if (!named) throw unknownPolicy(policy)
    p = named
  } else {
    p = { bidi: policy.bidi ?? 'balance', overrides: policy.overrides ?? 'keep', invisible: policy.invisible ?? 'keep' }
  }

  let out = sanitizeOnce(text, p, false)
  if (p.invisible === 'keep' || out === text) return out
  // The verdict of an invisible character depends on its neighbours, and a neighbour may be one of the characters
  // just removed («ب» ZWSP PDI ZWJ «ب»: the ZWJ only becomes redundant once the PDI is gone). Repeat until nothing
  // changes, so that 'strip' leaves nothing the scanner would still report and the result is a fixed point.
  for (let pass = 0; pass < 8; pass++) {
    const next = sanitizeOnce(out, p, false)
    if (next === out) return out
    out = next
  }
  // Not settled after eight passes: no person writes this. Every reported invisible character goes, whatever its verdict.
  return sanitizeOnce(out, p, true)
}

function sanitizeOnce(text: string, p: Required<DisplayPolicy>, everyInvisible: boolean): string {
  /** index → replacement ('' removes). */
  const edits = new Map<number, string>()
  /** index → text inserted before the character at that index (or at text.length). */
  const inserts = new Map<number, string>()

  if (p.bidi !== 'keep') {
    const scan = scanBidiControls(text)
    if (scan.count > 0) {
      if (p.bidi === 'strip') for (const c of scan.controls) edits.set(c.index, '')
      else if (p.bidi === 'reveal') for (const c of scan.controls) edits.set(c.index, tag(text.charCodeAt(c.index)))
      else {
        const removed = new Set<number>()
        for (const c of scan.controls) {
          if (c.status === 'orphan') {
            edits.set(c.index, '')
            removed.add(c.index)
          } else if (c.kind === 'override' && p.overrides !== 'keep') {
            edits.set(c.index, p.overrides === 'strip' ? '' : tag(text.charCodeAt(c.index)))
            removed.add(c.index)
            // The PDF that closes only this override goes with it. A PDI that ended it also ends an isolate: it stays.
            if (c.pairIndex !== null && text.charCodeAt(c.pairIndex) === 0x202c) {
              edits.set(c.pairIndex, p.overrides === 'strip' ? '' : tag(0x202c))
              removed.add(c.pairIndex)
            }
          }
        }
        if (scan.unclosed > 0) {
          // Close, innermost first, at the end of the paragraph the opener belongs to.
          const open = scan.controls.filter((c) => c.status === 'unclosed' && !removed.has(c.index))
          // One walk from the end of the text finds every paragraph end, so thousands of unclosed openers on one
          // line stay linear.
          let end = text.length
          let k = open.length - 1
          for (let i = text.length - 1; i >= 0 && k >= 0; i--) {
            if (isParagraphSeparator(text.charCodeAt(i))) end = i
            else if (i === (open[k] as BidiControl).index) {
              const c = open[k] as BidiControl
              inserts.set(end, (inserts.get(end) ?? '') + (c.kind === 'isolate' ? '\u2069' : '\u202c'))
              k--
            }
          }
        }
      }
    }
  }

  if (p.invisible !== 'keep') {
    for (const inv of scanInvisibles(text)) {
      if (inv.verdict === 'legitimate' && !everyInvisible) continue
      // Line and paragraph separators are whitespace a reader relies on: revealed, never removed.
      if (inv.kind === 'separator' && p.invisible === 'strip') continue
      const cp = text.codePointAt(inv.index) as number
      edits.set(inv.index, p.invisible === 'strip' ? '' : tag(cp))
      if (cp > 0xffff) edits.set(inv.index + 1, '')
    }
  }

  if (edits.size === 0 && inserts.size === 0) return text
  let out = ''
  let last = 0
  const points = [...new Set([...edits.keys(), ...inserts.keys()])].sort((a, b) => a - b)
  for (const at of points) {
    out += text.slice(last, at)
    const ins = inserts.get(at)
    if (ins !== undefined) out += ins
    const edit = edits.get(at)
    if (edit !== undefined) {
      out += edit
      last = at + 1
    } else last = at
  }
  return out + text.slice(last)
}
