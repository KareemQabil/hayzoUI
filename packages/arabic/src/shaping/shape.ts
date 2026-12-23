// Arabic contextual shaping without a shaping engine: letters → Arabic Presentation Forms.
// FOR LEGACY OUTPUT DEVICES ONLY (thermal receipt printers, character LCDs, plain-text exports read by software
// that neither shapes nor reorders). Never use the result for text shown in a browser, a native text view or a
// PDF library: those shape and reorder by themselves, search and copy would break, and screen readers would
// read presentation forms badly. Pure.
import { B, NSM, bidiClassId } from '../bidi/data'
import { assertDirection, type ParagraphDirection } from '../bidi/errors'
import { reorderVisual } from '../bidi/reorder'
import { resolveLevels } from '../bidi/resolve'
import { JT_C, JT_D, JT_L, JT_R, JT_T, JT_U, composeHamza, formsOf, joiningType, lamAlefOf, type FormRow } from './data'

export interface ShapeOptions {
  /**
   * Tashkeel (Arabic combining marks: fathatan … sukun, superscript alef, Quranic marks).
   * `'keep'` passes them through after their letter; `'strip'` removes them. Either way they never break joining.
   * A combining maddah or hamza (U+0653–0655) on a letter it composes with is not tashkeel: ا + U+0654 is the
   * letter أ in decomposed spelling (NFD) and is always shaped as أ.
   * Default: `'keep'` for `toPresentationForms`, `'strip'` for `prepareForDumbDisplay`.
   */
  tashkeel?: 'keep' | 'strip'
  /** Replace lam + alef (ا أ إ آ) by the mandatory ligature ﻻ ﻷ ﻹ ﻵ. Default true. */
  lamAlef?: boolean
  /**
   * Which presentation-form blocks the device's font has.
   * `'A+B'` (default): Forms-B (U+FE70–FEFF, the Arabic alphabet) plus the single-letter forms of Forms-A
   * (U+FB50–FBFF: پ چ ژ ڤ گ ک ی …). `'B'`: Forms-B only — letters that have no complete set there are
   * left unjoined and listed in `unshaped`.
   */
  forms?: 'A+B' | 'B'
}

export interface UnshapedLetter {
  /** UTF-16 offset in the input. */
  index: number
  char: string
}

export interface ShapedText {
  /** The text in logical order with letters replaced by presentation forms. */
  text: string
  /**
   * For each UTF-16 code unit of `text`: the offset of the input code unit it came from (a ligature points at its
   * lam; a letter composed from a decomposed spelling — ا + U+0654 — points at the base letter).
   */
  sourceIndex: number[]
  /**
   * Letters that should have joined a neighbour but were left unjoined, because the chosen form set does not
   * encode the form they needed. Empty for Arabic-language text with the default form set.
   */
  unshaped: UnshapedLetter[]
}

const LAM = 0x0644
const isFormsB = (cp: number) => cp >= 0xfe70 && cp <= 0xfeff
const ARABIC_MARK = /\p{Mn}/u
const isArabicBlock = (cp: number) => (cp >= 0x0600 && cp <= 0x06ff) || (cp >= 0x0750 && cp <= 0x077f) || (cp >= 0x0870 && cp <= 0x08ff)
/** Tashkeel: a nonspacing mark of the Arabic blocks. */
const isTashkeel = (cp: number) => isArabicBlock(cp) && ARABIC_MARK.test(String.fromCodePoint(cp))
/**
 * Marks that canonical ordering puts between a letter and its U+0653–0655 without blocking the composition:
 * fathatan … sukun and superscript alef (combining classes 27–35), and a hamza below that did not compose
 * (class 220, below the 230 of maddah and hamza above).
 */
const isVowelMark = (cp: number) => (cp >= 0x064b && cp <= 0x0652) || cp === 0x0670 || cp === 0x0655

const NO_FORMS: FormRow = [0, 0, 0, 0]

/**
 * Shapes `text` and reports how: the shaped string, a map back to the input, and the letters that could not
 * be shaped with the chosen form set. `toPresentationForms` is the short form.
 */
export function shapeArabic(text: string, options: ShapeOptions = {}): ShapedText {
  const strip = options.tashkeel === 'strip'
  const ligate = options.lamAlef !== false
  const onlyB = options.forms === 'B'

  // Code points that take part (tashkeel already dropped when stripping).
  const cps: number[] = []
  const offsets: number[] = []
  /** Index in `cps` of the letter a following U+0653–0655 would compose with; -1 when something else intervened. */
  let composable = -1
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!
    const size = cp > 0xffff ? 2 : 1
    // Decomposed text (NFD) spells أ as ا + U+0654, possibly with the vowel marks in between. That mark is part
    // of the letter, not tashkeel: compose it, so that it is neither stripped nor left as a floating mark.
    const composed = composable >= 0 ? composeHamza(cps[composable]!, cp) : undefined
    if (composed !== undefined) {
      cps[composable] = composed
      composable = -1
    } else {
      const kept = !(strip && isTashkeel(cp))
      // Vowel marks do not stand in the way of a composition; any other character ends the chance.
      if (!isVowelMark(cp)) composable = kept ? cps.length : -1
      if (kept) {
        cps.push(cp)
        offsets.push(i)
      }
    }
    i += size
  }
  const n = cps.length

  // Effective joining type and available forms of each character.
  const joining = new Uint8Array(n)
  const forms: FormRow[] = new Array<FormRow>(n)
  /** Characters whose joining type had to be lowered because the form set lacks some of their forms. */
  const lowered: number[] = []
  for (let i = 0; i < n; i++) {
    const cp = cps[i]!
    const type = joiningType(cp)
    let row = formsOf(cp) ?? NO_FORMS
    if (onlyB && row !== NO_FORMS) row = [isFormsB(row[0]) ? row[0] : 0, isFormsB(row[1]) ? row[1] : 0, isFormsB(row[2]) ? row[2] : 0, isFormsB(row[3]) ? row[3] : 0]
    forms[i] = row
    let effective = type
    if (type === JT_D) effective = row[1] !== 0 && row[2] !== 0 && row[3] !== 0 ? JT_D : row[1] !== 0 ? JT_R : JT_U
    else if (type === JT_R) effective = row[1] !== 0 ? JT_R : JT_U
    else if (type === JT_L) effective = JT_U // no left-joining letter has presentation forms
    if (effective !== type && isArabicBlock(cp)) lowered.push(i)
    joining[i] = effective
  }

  // Neighbours, skipping transparent characters.
  const previous = new Int32Array(n)
  const next = new Int32Array(n)
  for (let i = 0, last = -1; i < n; i++) {
    previous[i] = last
    if (joining[i]! !== JT_T) last = i
  }
  for (let i = n - 1, last = -1; i >= 0; i--) {
    next[i] = last
    if (joining[i]! !== JT_T) last = i
  }
  const joinsPrevious = (i: number): boolean => {
    const type = joining[i]!
    if (type !== JT_D && type !== JT_R) return false
    const p = previous[i]!
    if (p < 0) return false
    const other = joining[p]!
    return other === JT_D || other === JT_L || other === JT_C
  }
  const joinsNext = (i: number): boolean => {
    const type = joining[i]!
    if (type !== JT_D && type !== JT_L) return false
    const q = next[i]!
    if (q < 0) return false
    const other = joining[q]!
    return other === JT_D || other === JT_R || other === JT_C
  }

  // A lowered letter is reported only where the lowering changed its shape: a neighbour would have joined it.
  const unshaped: UnshapedLetter[] = []
  for (const i of lowered) {
    const type = joiningType(cps[i]!)
    const p = previous[i]!
    const q = next[i]!
    const wantedPrevious = (type === JT_D || type === JT_R) && p >= 0 && (joining[p]! === JT_D || joining[p]! === JT_L || joining[p]! === JT_C)
    const wantedNext = (type === JT_D || type === JT_L) && q >= 0 && (joining[q]! === JT_D || joining[q]! === JT_R || joining[q]! === JT_C)
    if (wantedPrevious !== joinsPrevious(i) || wantedNext !== joinsNext(i)) unshaped.push({ index: offsets[i]!, char: String.fromCodePoint(cps[i]!) })
  }

  let out = ''
  const sourceIndex: number[] = []
  const emit = (cp: number, source: number) => {
    out += String.fromCodePoint(cp)
    sourceIndex.push(source)
    if (cp > 0xffff) sourceIndex.push(source + 1)
  }
  const consumed = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (consumed[i]! === 1) continue
    const cp = cps[i]!
    const type = joining[i]!
    if (type === JT_T || type === JT_C || type === JT_U) {
      const isolated = type === JT_U ? forms[i]![0] : 0
      emit(isolated !== 0 ? isolated : cp, offsets[i]!)
      continue
    }
    const before = joinsPrevious(i)
    if (ligate && cp === LAM && next[i]! >= 0) {
      const ligature = lamAlefOf(cps[next[i]!]!)
      if (ligature !== undefined) {
        emit(before ? ligature[1] : ligature[0], offsets[i]!)
        consumed[next[i]!] = 1
        continue
      }
    }
    const after = joinsNext(i)
    const form = forms[i]![before ? (after ? 3 : 1) : after ? 2 : 0]
    emit(form !== 0 ? form : cp, offsets[i]!)
  }
  return { text: out, sourceIndex, unshaped }
}

/**
 * Maps Arabic letters to their contextual presentation forms (isolated, initial, medial, final) and lam-alef
 * to its ligature, for a device that has Arabic glyphs but no shaping engine.
 *
 * ```ts
 * toPresentationForms('محمد') // 'ﻣﺤﻤﺪ' = U+FEE3 U+FEA4 U+FEE4 U+FEAA, still in logical order
 * ```
 *
 * The result is still in logical order: reorder it with `reorderVisual`, or use `prepareForDumbDisplay` which
 * does both. LEGACY DEVICES ONLY — never for text shown in a browser.
 */
export function toPresentationForms(text: string, options: ShapeOptions = {}): string {
  return shapeArabic(text, options).text
}

/**
 * Everything a display without Arabic support needs, in one call: shapes the letters, resolves the
 * bidirectional order, mirrors brackets, drops invisible controls, and returns the characters in the order
 * the device must print them, left to right.
 *
 * ```ts
 * printer.writeLine(prepareForDumbDisplay('فاتورة رقم 123'))
 * ```
 *
 * - `direction` is the base direction of each line: `'auto'` (default) lets the first strong character decide;
 *   pass `'rtl'` for a receipt that is Arabic throughout, so that lines starting with a number or a Latin word
 *   still run right to left.
 * - Tashkeel is stripped by default (a device that cannot shape cannot place marks either); with
 *   `tashkeel: 'keep'` each mark is emitted after its letter (UAX #9 L3).
 * - Each line (paragraph) is reordered on its own. Break long text into lines *before* calling, and pad on
 *   the left to right-align an RTL line.
 *
 * LEGACY DEVICES ONLY. A browser, a native text view or a PDF library would shape and reorder the result a
 * second time, and search, copy and screen readers would break.
 */
export function prepareForDumbDisplay(text: string, direction: ParagraphDirection = 'auto', options: ShapeOptions = {}): string {
  assertDirection(direction, 'direction')
  const keepMarks = options.tashkeel === 'keep'
  // Joiners have done their work once the letters are shaped; a dumb device would print them as boxes.
  const shaped = shapeArabic(text, { ...options, tashkeel: keepMarks ? 'keep' : 'strip' }).text.replace(/[\u200c\u200d]/g, '')
  const resolved = resolveLevels(shaped, direction)
  const visual = reorderVisual(shaped, resolved, { mirror: true, stripControls: true })

  // L3: in a right-to-left run the marks now precede their letter; put each letter before its marks again.
  // Also without `tashkeel: 'keep'`: marks that are not tashkeel (Hebrew points, variation selectors) are still there.
  const cps: number[] = []
  const levels: number[] = []
  for (let i = 0; i < visual.text.length; ) {
    const cp = visual.text.codePointAt(i)!
    cps.push(cp)
    levels.push(resolved.levels[visual.visualToLogical[i]!]!)
    i += cp > 0xffff ? 2 : 1
  }
  for (let i = 0; i < cps.length; ) {
    if ((levels[i]! & 1) === 0 || bidiClassId(cps[i]!) !== NSM) {
      i++
      continue
    }
    let j = i
    while (j < cps.length && levels[j]! === levels[i]! && bidiClassId(cps[j]!) === NSM) j++
    // cps[i, j) are marks; cps[j] is their letter when it is in the same run.
    if (j < cps.length && levels[j]! === levels[i]! && bidiClassId(cps[j]!) !== B) {
      for (let a = i, b = j; a < b; a++, b--) {
        const swap = cps[a]!
        cps[a] = cps[b]!
        cps[b] = swap
      }
      j++
    }
    i = j
  }
  // In pieces: spreading a long line into String.fromCodePoint overflows the call stack.
  let out = ''
  for (let i = 0; i < cps.length; i += 4096) out += String.fromCodePoint(...cps.slice(i, i + 4096))
  return out
}
