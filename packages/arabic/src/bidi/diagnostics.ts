// Diagnostics built on the resolver: they answer "what will the reader actually see?" without a browser.
// Pure. Every suggested fix is checked with the resolver before it is offered; an unverified fix is `null`.
import { AL, AN, B, CS, EN, ES, ET, L, ON, R, S, WS, bidiClassId } from './data'
import { assertDirection, type BilingualText, type ParagraphDirection } from './errors'
import { LRI, PDI, RLI } from './isolate'
import { reorderVisual, visualOrder } from './reorder'
import { resolveLevels, type ResolvedLevels } from './resolve'

const NBSP = '\u00a0'
const DIGIT = /\p{Nd}/u

/**
 * U+2028 LINE SEPARATOR and U+000C FORM FEED have Bidi_Class WS but force a line break (line-break class BK):
 * digits on both sides are on different lines, are not one number, and must not be glued by a no-break space.
 */
const isLineBreakUnit = (unit: number) => unit === 0x2028 || unit === 0x000c

const isBidiControlUnit = (unit: number) => unit === 0x200e || unit === 0x200f || unit === 0x061c || (unit >= 0x202a && unit <= 0x202e) || (unit >= 0x2066 && unit <= 0x2069)

export interface DiagnosticFix {
  /** UTF-16 range of the original text to replace. */
  start: number
  end: number
  /** What to put there. Applying it was checked with the resolver: the finding disappears. */
  replacement: string
  kind: 'no-break-space' | 'isolate-ltr' | 'isolate-rtl'
}

export interface DigitGroup {
  start: number
  end: number
  text: string
}

export interface ReorderedDigitGroups {
  code: 'bidi/reordered-digit-groups'
  /** UTF-16 range covering the first to the last group. */
  start: number
  end: number
  /** The groups in logical (typed, stored) order. */
  groups: DigitGroup[]
  /** `text.slice(start, end)`: what was written. */
  logical: string
  /** The same characters in the order they are drawn, left to right. */
  visual: string
  /** A verified replacement for `[start, end)`, or null when neither a no-break space nor an isolate restores the order. */
  fix: DiagnosticFix | null
  message: BilingualText
}

export interface DigitGroupOptions {
  /**
   * What may stand between two groups for them to count as parts of one number.
   * `'space'` (default): whitespace only — the phone / card / amount case of rule R-BIDI-003.
   * `'any'`: any characters that are neither letters nor digits («-», «/», «.» …) — also catches dates and
   * hyphenated numbers, but flags numeric ranges, which are meant to read right to left in Arabic text.
   */
  separators?: 'space' | 'any'
}

interface Decoded {
  resolved: ResolvedLevels
  /** Bidi_Class id per UTF-16 code unit (a low surrogate repeats its high surrogate's class). */
  classes: Uint8Array
  /** Visual string with mirroring, and the maps. */
  visualText: string
  logicalToVisual: number[]
  visualToLogical: number[]
}

function decode(text: string, direction: ParagraphDirection): Decoded {
  const resolved = resolveLevels(text, direction)
  const classes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!
    const id = bidiClassId(cp)
    classes[i] = id
    if (cp > 0xffff) classes[i + 1] = id
    i += cp > 0xffff ? 2 : 1
  }
  const visual = reorderVisual(text, resolved, { mirror: true })
  return { resolved, classes, visualText: visual.text, logicalToVisual: visual.logicalToVisual, visualToLogical: visual.visualToLogical }
}

/** The code units of `[start, end)` that satisfy `keep`, read in visual order. */
function drawn(decoded: Decoded, start: number, end: number, keep: (offset: number) => boolean): string {
  const positions: number[] = []
  for (let i = start; i < end; i++) if (keep(i)) positions.push(decoded.logicalToVisual[i]!)
  positions.sort((a, b) => a - b)
  let out = ''
  let previous = -1
  for (const p of positions) {
    // A mirrored character may have another UTF-16 length than the original (U+221D ↔ U+1DB10): two logical
    // units can share one visual unit, and one logical unit can be drawn as two.
    if (p === previous) continue
    previous = p
    out += decoded.visualText[p]
    if (decoded.visualToLogical[p + 1] === decoded.visualToLogical[p]) out += decoded.visualText[p + 1]
  }
  return out
}

function digitGroups(text: string): DigitGroup[] {
  const groups: DigitGroup[] = []
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!
    const size = cp > 0xffff ? 2 : 1
    if (!DIGIT.test(String.fromCodePoint(cp))) {
      i += size
      continue
    }
    let j = i + size
    while (j < text.length) {
      const next = text.codePointAt(j)!
      if (!DIGIT.test(String.fromCodePoint(next))) break
      j += next > 0xffff ? 2 : 1
    }
    groups.push({ start: i, end: j, text: text.slice(i, j) })
    i = j
  }
  return groups
}

/** True when groups a then b (logical order) are drawn with b to the left of a. */
function drawnReversed(decoded: Decoded, a: DigitGroup, b: DigitGroup): boolean {
  return decoded.logicalToVisual[b.start]! < decoded.logicalToVisual[a.start]!
}

/**
 * Finds numbers whose digit groups are drawn in a different order than they were written — rule R-BIDI-003:
 * an ordinary space between two groups of digits is a neutral that takes the right-to-left direction, so
 * «010 1234 5678» inside Arabic text is drawn «5678 1234 010».
 *
 * ```ts
 * detectReorderedDigitGroups('هاتف: 010 1234 5678')
 * // [{ code: 'bidi/reordered-digit-groups', logical: '010 1234 5678', visual: '5678 1234 010',
 * //    fix: { kind: 'no-break-space', replacement: '010\u00a01234\u00a05678', … }, … }]
 * ```
 *
 * `direction` is the direction of the paragraph the text will be shown in. It defaults to `'rtl'` — an
 * Arabic interface — and not to `'auto'`, because a string of digits alone has no strong character, resolves
 * to left-to-right under `'auto'`, and would hide exactly this defect.
 *
 * A finding means: if these groups are parts of one number, the reader sees them in the wrong order. A list
 * of separate numbers in Arabic text («5 10 15») is drawn the same way on purpose; the function cannot tell
 * the two apart and reports both.
 */
export function detectReorderedDigitGroups(text: string, direction: ParagraphDirection = 'rtl', options: DigitGroupOptions = {}): ReorderedDigitGroups[] {
  assertDirection(direction, 'direction')
  const anySeparator = options.separators === 'any'
  const groups = digitGroups(text)
  if (groups.length < 2) return []
  const decoded = decode(text, direction)

  /** Can groups a and b be parts of one number? */
  const linked = (a: DigitGroup, b: DigitGroup): boolean => {
    for (let i = a.end; i < b.start; i++) {
      const type = decoded.classes[i]!
      if (isLineBreakUnit(text.charCodeAt(i))) return false
      if (anySeparator) {
        if (type === L || type === R || type === AL || type === B || type === S || isBidiControlUnit(text.charCodeAt(i))) return false
      } else if (type !== WS) return false
    }
    return true
  }

  const findings: ReorderedDigitGroups[] = []
  /** Index of the paragraph that holds the current chain; chains come in text order. */
  let paragraphIndex = 0
  for (let g = 0; g < groups.length; ) {
    let last = g
    while (last + 1 < groups.length && linked(groups[last]!, groups[last + 1]!)) last++
    const chain = groups.slice(g, last + 1)
    g = last + 1
    if (chain.length < 2) continue
    let reversed = false
    for (let i = 0; i + 1 < chain.length; i++) if (drawnReversed(decoded, chain[i]!, chain[i + 1]!)) reversed = true
    if (!reversed) continue

    const start = chain[0]!.start
    const end = chain[chain.length - 1]!.end
    const logical = text.slice(start, end)

    // Candidate fixes, each verified by resolving the repaired text. Paragraphs are resolved independently, so
    // only the paragraph that holds the chain is resolved again (a chain never crosses a paragraph separator).
    while (decoded.resolved.paragraphs[paragraphIndex]!.end <= start) paragraphIndex++
    const paragraph = decoded.resolved.paragraphs[paragraphIndex]!
    const stillReversed = (replacement: string, offset: number, map: (position: number) => number): boolean => {
      const repaired = text.slice(paragraph.start, start) + replacement + text.slice(end, paragraph.end)
      const again = decode(repaired, direction)
      for (let i = 0; i + 1 < chain.length; i++) {
        const a = start - paragraph.start + offset + map(chain[i]!.start - start)
        const b = start - paragraph.start + offset + map(chain[i + 1]!.start - start)
        if (again.logicalToVisual[b]! < again.logicalToVisual[a]!) return true
      }
      return false
    }
    let fix: DiagnosticFix | null = null
    let spacesOnly = true
    for (let i = 0; i + 1 < chain.length; i++) {
      for (let j = chain[i]!.end; j < chain[i + 1]!.start; j++) if (decoded.classes[j]! !== WS) spacesOnly = false
    }
    if (spacesOnly) {
      // Same length: every whitespace character becomes U+00A0, so offsets and caret positions stay valid.
      let replacement = ''
      for (let i = start; i < end; i++) replacement += decoded.classes[i]! === WS ? NBSP : text[i]
      if (!stillReversed(replacement, 0, (p) => p)) fix = { start, end, replacement, kind: 'no-break-space' }
    }
    if (fix === null) {
      const replacement = LRI + logical + PDI
      if (!stillReversed(replacement, 1, (p) => p)) fix = { start, end, replacement, kind: 'isolate-ltr' }
    }

    const visual = drawn(decoded, start, end, () => true)
    // The message is itself shown in a line of text: quoted with its ordinary spaces, the number would be reversed there.
    const quoted = logical.replace(/ /g, '\u00a0')
    findings.push({
      code: 'bidi/reordered-digit-groups',
      start,
      end,
      groups: chain,
      logical,
      visual,
      fix,
      message: {
        ar:
          `مجموعات الأرقام «${quoted}» تُرسم بترتيب مختلف عن ترتيب كتابتها. ` +
          (fix === null
            ? 'لا المسافة غير المنكسرة ولا العزل يصلحان الترتيب هنا: استخدم فاصلًا واحدًا من U+00A0 أو U+202F بين كل مجموعتين، أو أرقامًا لاتينية داخل عزل LTR.'
            : fix.kind === 'no-break-space'
              ? 'استبدل المسافة العادية بين المجموعات بـU+00A0 (أو U+202F في المبالغ).'
              : 'اعزل الرقم كله باتجاه LTR (‏LRI…PDI أو <bdi dir="ltr">).'),
        en:
          `The digit groups "${quoted}" are drawn in a different order than they are written. ` +
          (fix === null
            ? 'Neither a no-break space nor an isolate restores the order here: use a single U+00A0 or U+202F between groups, or Latin digits inside an LTR isolate.'
            : fix.kind === 'no-break-space'
              ? 'Replace the ordinary space between the groups with U+00A0 (or U+202F in amounts).'
              : 'Isolate the whole number as LTR (LRI…PDI, or <bdi dir="ltr">).'),
      },
    })
  }
  return findings
}

export interface PunctuationDrift {
  code: 'bidi/punctuation-drift'
  /**
   * UTF-16 range of the affected text: a word (run of non-space characters), or the stretch of consecutive
   * same-direction words it belongs to.
   */
  start: number
  end: number
  /** `text.slice(start, end)`. */
  text: string
  /** The direction of that text: its letters, or `'ltr'` for European digits and `'rtl'` for Arabic-Indic digits. */
  direction: 'ltr' | 'rtl'
  /** How it is drawn on its own, left to right. */
  expected: string
  /** How its characters are drawn in this text, left to right. */
  actual: string
  /** A verified isolate around `[start, end)`; null if isolating does not restore the expected drawing. */
  fix: DiagnosticFix | null
  message: BilingualText
}

/** Sentence punctuation: at the end of a word it may belong to the sentence rather than to the word. */
const SENTENCE_END = new Set([0x2e, 0x2c, 0x21, 0x3f, 0x3a, 0x3b, 0x060c, 0x061b, 0x061f, 0x2026, 0x06d4])

interface Token {
  start: number
  end: number
  /** Own direction; null when the token has no letters or digits (pure punctuation). */
  direction: 'ltr' | 'rtl' | null
  /** Letters of both directions, or European and Arabic-Indic digits without letters. */
  mixed: boolean
  hasPunctuation: boolean
}

function describeToken(text: string, classes: Uint8Array, start: number, end: number): Token {
  let ltr = false
  let rtl = false
  let european = false
  let arabic = false
  let punctuation = false
  for (let i = start; i < end; i++) {
    const unit = text.charCodeAt(i)
    if (isBidiControlUnit(unit)) continue
    if (unit >= 0xdc00 && unit <= 0xdfff) continue // low surrogate: counted with its high surrogate
    switch (classes[i]!) {
      case L:
        ltr = true
        break
      case R:
      case AL:
        rtl = true
        break
      case EN:
        european = true
        break
      case AN:
        arabic = true
        break
      case ES:
      case ET:
      case CS:
      case ON:
        punctuation = true
        break
      default:
    }
  }
  const token: Token = { start, end, direction: null, mixed: false, hasPunctuation: punctuation }
  if (ltr && rtl) token.mixed = true
  else if (ltr) token.direction = 'ltr'
  else if (rtl) token.direction = 'rtl'
  else if (european && arabic) token.mixed = true
  else if (european) token.direction = 'ltr'
  else if (arabic) token.direction = 'rtl'
  return token
}

function stripControls(text: string): string {
  return text.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '')
}

/** Is `[start, end)` drawn in this text exactly as it would be drawn alone in its own direction? */
function drawnAsAlone(text: string, decoded: Decoded, start: number, end: number, direction: 'ltr' | 'rtl'): { same: boolean; expected: string; actual: string } {
  const expected = visualOrder(stripControls(text.slice(start, end)), direction)
  const actual = drawn(decoded, start, end, (i) => !isBidiControlUnit(text.charCodeAt(i)))
  return { same: expected === actual, expected, actual }
}

/**
 * Finds text whose punctuation is drawn on the wrong side — «C++» shown as «++C», «-5» as «5-», «Hello!» as
 * «!Hello» — because the punctuation is a neutral that followed the paragraph instead of its word.
 *
 * ```ts
 * detectPunctuationDrift('أكتب بلغة C++ يوميًا')
 * // [{ code: 'bidi/punctuation-drift', text: 'C++', expected: 'C++', actual: '++C',
 * //    fix: { kind: 'isolate-ltr', replacement: '\u2066C++\u2069', … }, … }]
 * ```
 *
 * How it decides. A word is a run of non-space characters; its direction is that of its letters (European
 * digits alone count as left-to-right, Arabic-Indic digits alone as right-to-left). Consecutive words of one
 * direction form a stretch. A stretch is reported when (1) one of its words has punctuation attached and is
 * drawn differently in the text than that word is drawn on its own, and (2) the stretch as a whole is also
 * drawn differently than on its own — so brackets mirrored into place and quotes around a phrase are not
 * reported: they look the same. A sentence mark («.», «،», «؟» …) that ends a foreign stretch inside a paragraph
 * that has letters of its own direction belongs to the sentence and is not judged.
 *
 * `direction` is the direction of the paragraph the text will be shown in; it defaults to `'rtl'` — an Arabic
 * interface.
 */
export function detectPunctuationDrift(text: string, direction: ParagraphDirection = 'rtl'): PunctuationDrift[] {
  assertDirection(direction, 'direction')
  if (text === '') return []
  const decoded = decode(text, direction)
  const { classes, resolved } = decoded
  const isSpace = (i: number) => {
    const type = classes[i]!
    return type === WS || type === B || type === S
  }

  const findings: PunctuationDrift[] = []
  for (const paragraph of resolved.paragraphs) {
    const paragraphDirection = paragraph.level === 1 ? 'rtl' : 'ltr'
    // Does the paragraph hold visible letters of its own direction?
    let ownLetters = false
    for (let i = paragraph.start; i < paragraph.end && !ownLetters; i++) {
      if (isBidiControlUnit(text.charCodeAt(i))) continue
      const type = classes[i]!
      ownLetters = paragraphDirection === 'rtl' ? type === R || type === AL : type === L
    }

    const tokens: Token[] = []
    for (let i = paragraph.start; i < paragraph.end; ) {
      if (isSpace(i)) {
        i++
        continue
      }
      let j = i + 1
      while (j < paragraph.end && !isSpace(j)) j++
      tokens.push(describeToken(text, classes, i, j))
      i = j
    }

    // Stretches: consecutive words of one direction; pure punctuation between two of them stays inside.
    for (let t = 0; t < tokens.length; ) {
      const first = tokens[t]!
      if (first.direction === null) {
        t++
        continue
      }
      const stretchDirection = first.direction
      let last = t
      for (let u = t + 1; u < tokens.length; u++) {
        const token = tokens[u]!
        if (token.mixed || (token.direction !== null && token.direction !== stretchDirection)) break
        if (token.direction === stretchDirection) last = u
      }
      const from = t
      t = last + 1

      const start = first.start
      let end = tokens[last]!.end
      if (stretchDirection !== paragraphDirection && ownLetters) {
        // Trailing sentence marks belong to the sentence of the paragraph's direction: judge the stretch without them.
        while (end > tokens[last]!.start && SENTENCE_END.has(text.charCodeAt(end - 1))) end--
        // A last word made of sentence marks only («؟» typed after a space) is gone entirely: the stretch ends
        // with the word before it, not with the space between them.
        while (end > start && isSpace(end - 1)) end--
      }

      // (1) a word with punctuation that is not drawn as it is on its own …
      let wordDrifts = false
      for (let u = from; u <= last && !wordDrifts; u++) {
        const token = tokens[u]!
        if (token.direction === null) continue
        const tokenEnd = u === last ? end : token.end
        const judged = tokenEnd === token.end ? token : describeToken(text, classes, token.start, tokenEnd)
        if (judged.direction === null || !judged.hasPunctuation) continue
        wordDrifts = !drawnAsAlone(text, decoded, token.start, tokenEnd, stretchDirection).same
      }
      if (!wordDrifts) continue
      // (2) … inside a stretch that is not drawn as it is on its own either.
      const check = drawnAsAlone(text, decoded, start, end, stretchDirection)
      if (check.same) continue

      const kind = stretchDirection === 'ltr' ? 'isolate-ltr' : 'isolate-rtl'
      const replacement = (stretchDirection === 'ltr' ? LRI : RLI) + text.slice(start, end) + PDI
      // Paragraphs are resolved independently: only this paragraph is resolved again.
      const repaired = text.slice(paragraph.start, start) + replacement + text.slice(end, paragraph.end)
      // In the repaired paragraph the stretch sits one code unit further, after the initiator.
      const local = start - paragraph.start + 1
      const verified = drawnAsAlone(repaired, decode(repaired, direction), local, local + (end - start), stretchDirection).same
      const fix: DiagnosticFix | null = verified ? { start, end, replacement, kind } : null

      const shown = stripControls(text.slice(start, end))
      const name = stretchDirection === 'ltr' ? 'LTR' : 'RTL'
      const initiatorName = stretchDirection === 'ltr' ? 'LRI' : 'RLI'
      findings.push({
        code: 'bidi/punctuation-drift',
        start,
        end,
        text: text.slice(start, end),
        direction: stretchDirection,
        expected: check.expected,
        actual: check.actual,
        fix,
        message: {
          ar:
            `علامات الترقيم في «${shown}» تُرسم في غير موضعها. ` +
            (fix === null
              ? 'العزل وحده لا يصلحها هنا؛ راجع اتجاه الفقرة أو أعد صياغة النص.'
              : `اعزل «${shown}» باتجاه ${name} (‏${initiatorName}…PDI أو <bdi dir="${stretchDirection}">).`),
          en:
            `The punctuation of "${shown}" is drawn out of place. ` +
            (fix === null
              ? 'An isolate alone does not repair it here; check the paragraph direction or reword the text.'
              : `Isolate "${shown}" as ${name} (${initiatorName}…PDI, or <bdi dir="${stretchDirection}">).`),
        },
      })
    }
  }
  return findings
}
