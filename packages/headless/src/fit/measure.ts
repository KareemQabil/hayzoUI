/** Widths without a DOM: an estimate from font metrics, and character cells for receipt printers. */
import { toPresentationForms } from '@hayzo/arabic/shaping'
import { graphemes } from '@hayzo/arabic/text'
import { FitError } from './errors'
import { ARABIC_DIGITS, ASCII, EXTENDED_DIGITS, FORMS_A, FORMS_B, OTHER } from './metrics'

/** The width of one line of text, in any unit, as long as it is the unit of the width to fit. */
export type Measure = (text: string) => number

const ZERO_WIDTH = /[\p{M}\p{Cf}\p{Cc}]/u
const WIDE = /[\p{Extended_Pictographic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\uff01-\uff60]/u

/** Letters and signs the table does not have: a width on the large side, so the estimate errs toward «does not fit». */
const UNKNOWN = 900

function advance(cp: number): number {
  if (cp >= 0x20 && cp <= 0x7e) return ASCII[cp - 0x20] as number
  if (cp >= 0xfe80 && cp <= 0xfefc) return FORMS_B[cp - 0xfe80] as number
  if (cp >= 0x660 && cp <= 0x669) return ARABIC_DIGITS[cp - 0x660] as number
  if (cp >= 0x6f0 && cp <= 0x6f9) return EXTENDED_DIGITS[cp - 0x6f0] as number
  const other = OTHER[cp]
  if (other !== undefined) return other
  for (const [first, widths] of FORMS_A) if (cp >= first && cp < first + widths.length) return widths[cp - first] as number
  const ch = String.fromCodePoint(cp)
  if (ZERO_WIDTH.test(ch)) return 0
  if (WIDE.test(ch)) return 1300
  const base = ch.normalize('NFD').codePointAt(0) as number
  return base !== cp && base <= 0x7e ? advance(base) : UNKNOWN
}

/**
 * How wide each family runs against the table: letters and digits, regular then bold. Each factor is the smallest one
 * that kept the estimate at or above HarfBuzz's width for all 159 wordings of the test corpus, so the estimate is on
 * the safe side there: a median of 6 to 17% too wide, never too narrow. Other text can still exceed it slightly.
 * Measured on the @fontsource packages 5.3.1, weights 400 and 700, on 2026-12-23.
 */
export const FONT_SCALE = {
  'IBM Plex Sans Arabic': { regular: [1.06, 1], bold: [1.2, 1.06] },
  'Noto Sans Arabic': { regular: [1.14, 1.62], bold: [1.26, 1.6] },
  'Noto Naskh Arabic': { regular: [1.1, 1.24], bold: [1.13, 1.36] },
  Cairo: { regular: [1.27, 1.06], bold: [1.39, 1.16] },
  Almarai: { regular: [1.25, 1.02], bold: [1.33, 1.09] },
  Tajawal: { regular: [1.21, 0.79], bold: [1.34, 0.93] },
} as const satisfies Record<string, Record<'regular' | 'bold', readonly [letters: number, digits: number]>>

export type EstimatedFont = keyof typeof FONT_SCALE

export interface EstimatorOptions {
  /** In the unit of the width to fit, normally CSS pixels. Required: a guessed size would be a wrong answer. */
  fontSize: number
  /** Default 'IBM Plex Sans Arabic'. For another family pass your own factors: { letters: 1.2, digits: 1.1 }. */
  font?: EstimatedFont | { readonly letters: number; readonly digits: number }
  /** Default false. Ignored with your own factors. */
  bold?: boolean
}

const isDigit = (cp: number) => (cp >= 0x30 && cp <= 0x39) || (cp >= 0x660 && cp <= 0x669) || (cp >= 0x6f0 && cp <= 0x6f9)

/**
 * A `measure` for servers and tests: `estimator({ fontSize: 16 })`. Letters are measured in the form they take next to
 * their neighbours, so «عـ» and «ع» differ as they do on screen. It is an estimate that leans toward «too wide»: no
 * kerning, no fallback fonts. In a browser measure the real text instead.
 */
export function estimator(options: EstimatorOptions): Measure {
  const { fontSize, font = 'IBM Plex Sans Arabic', bold = false } = options ?? ({} as EstimatorOptions)
  const known = typeof font === 'string' && Object.hasOwn(FONT_SCALE, font) ? FONT_SCALE[font][bold ? 'bold' : 'regular'] : null
  const [letters, digits] = known ?? (font !== null && typeof font === 'object' ? [font.letters, font.digits] : [Number.NaN, Number.NaN])
  const positive = (value: unknown) => typeof value === 'number' && value > 0 && Number.isFinite(value)
  if (!positive(fontSize) || !positive(letters) || !positive(digits)) {
    throw new FitError('invalid-option', `estimator() needs a font size, and a known font or positive factors; got ${JSON.stringify({ fontSize, font })}.`, `Write estimator({ fontSize: 16 }); fonts: ${Object.keys(FONT_SCALE).join(', ')}.`, `تحتاج estimator إلى حجم خط موجب، وخط معروف أو معاملين موجبين. مثال: estimator({ fontSize: 16 }).`)
  }
  return (text) => {
    let total = 0
    for (const ch of toPresentationForms(text)) {
      const cp = ch.codePointAt(0) as number
      total += advance(cp) * (isDigit(cp) ? digits : letters)
    }
    return (total * fontSize) / 1000
  }
}

/**
 * Character cells, for a receipt line of 32, 42 or 48 columns: `fitText(variants, 32, columns)`. Counts what
 * `prepareForDumbDisplay` prints: one cell per letter, one for the lam-alef ligature, none for tashkeel and invisible
 * controls, two for wide signs.
 */
export const columns: Measure = (text) => {
  let cells = 0
  for (const cluster of graphemes(toPresentationForms(text, { tashkeel: 'strip' }))) {
    if (WIDE.test(cluster)) cells += 2
    else if ([...cluster].some((ch) => !ZERO_WIDTH.test(ch))) cells += 1
  }
  return cells
}
