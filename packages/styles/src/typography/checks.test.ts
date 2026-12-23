/**
 * typographyChecks: rules over CSS declarations for Arabic text. Unit-level only — whether an engine really
 * breaks joins or clips a pixel row is not tested here.
 */
import { expect, test } from 'vitest'
import { detectScript, detectTashkeel, typographyChecks, type TypographyFinding } from './index'

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const codes = (findings: readonly TypographyFinding[]): string[] => findings.map((f) => `${f.code}:${f.severity}`)
const PLEX = '"IBM Plex Sans Arabic", "IBM Plex Sans", system-ui, sans-serif'

test('TYP-60 letter-spacing on Arabic is an error whatever the unit or sign; zero and normal are fine', () => {
  const findings = typographyChecks({ 'letter-spacing': '0.05em' })
  expect(findings).toHaveLength(1)
  expect(findings[0]).toMatchObject({ code: 'TYP_LETTER_SPACING_ARABIC', severity: 'error', property: 'letter-spacing', value: '0.05em', expected: '0' })
  expect(findings[0]?.message.ar).toContain('متصلة')
  expect(findings[0]?.fix.en).toContain('letter-spacing to 0')
  for (const value of ['1px', '-0.01em', '.5px', '0.1rem']) expect(codes(typographyChecks({ 'letter-spacing': value })), value).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])
  for (const value of ['0', '0px', '0em', '-0', 'normal', 'inherit', 0]) expect(typographyChecks({ 'letter-spacing': value }), String(value)).toEqual([])
})

test('TYP-61 the script decides: Latin text is left alone, mixed and Arabic text are checked, and a sample overrides the stated script', () => {
  expect(typographyChecks({ 'letter-spacing': '0.08em', 'text-transform': 'uppercase' }, { script: 'latin' })).toEqual([])
  expect(typographyChecks({ 'letter-spacing': '0.08em' }, { text: 'INVOICE' })).toEqual([])
  expect(codes(typographyChecks({ 'letter-spacing': '0.08em' }, { text: 'فاتورة INVOICE' }))).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])
  expect(codes(typographyChecks({ 'letter-spacing': '0.08em' }, { text: 'فاتورة', script: 'latin' }))).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])
  // Digits alone carry no script: the stated one (or the Arabic default) applies.
  expect(codes(typographyChecks({ 'letter-spacing': '1px' }, { text: '١٢٣٫٥' }))).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])
  expect(typographyChecks({ 'letter-spacing': '1px' }, { text: '۱۲۳', script: 'latin' })).toEqual([])
})

test('TYP-62 declarations are accepted as kebab-case or camelCase objects or as pairs, and !important is ignored', () => {
  expect(codes(typographyChecks({ letterSpacing: '1px' }))).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])
  expect(codes(typographyChecks([['letter-spacing', '1px !important']]))).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])
  expect(typographyChecks([['letter-spacing', '1px !important']])[0]?.value).toBe('1px')
  expect(typographyChecks({ letterSpacing: undefined, wordSpacing: null })).toEqual([])
})

test('TYP-63 a value the check cannot evaluate is reported as not evaluated, never passed silently', () => {
  expect(codes(typographyChecks({ 'letter-spacing': 'var(--tracking)' }))).toEqual(['TYP_VALUE_NOT_EVALUATED:info'])
  expect(codes(typographyChecks({ 'font-family': PLEX, 'line-height': 'calc(1em + 4px)' }))).toEqual(['TYP_VALUE_NOT_EVALUATED:info'])
  // A px line-height needs the font size; without it the ratio is unknown.
  expect(codes(typographyChecks({ 'font-family': PLEX, 'line-height': '20px' }))).toEqual(['TYP_VALUE_NOT_EVALUATED:info'])
  expect(codes(typographyChecks({ 'font-family': PLEX, 'line-height': '1.5rem' }))).toEqual(['TYP_VALUE_NOT_EVALUATED:info'])
})

test('TYP-64 a truncated single line below the font\'s containment bound is an error with the bound as the expected value', () => {
  const findings = typographyChecks({ 'font-family': PLEX, 'line-height': '1.2', overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' })
  expect(codes(findings)).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:error', 'TYP_ELLIPSIS_CONNECTED:info'])
  // IBM Plex Sans Arabic, one clipping line, no tashkeel: 1.72 (TYP-12).
  expect(findings[0]).toMatchObject({ property: 'line-height', value: '1.2', expected: '1.72' })
  expect(findings[0]?.message.en).toContain('IBM Plex Sans Arabic')
  // At the bound nothing is cut by metrics.
  expect(codes(typographyChecks({ 'font-family': PLEX, 'line-height': '1.72', overflow: 'hidden', 'white-space': 'nowrap' }))).toEqual([])
  // overflow-x alone does not clip vertically.
  expect(codes(typographyChecks({ 'font-family': PLEX, 'line-height': '1.5', 'overflow-x': 'hidden', 'white-space': 'nowrap' }))).toEqual([])
})

test('TYP-65 a paragraph is held to the stacking bound, as a warning; percent, em and px line heights are converted', () => {
  // IBM Plex Sans Arabic between lines, no tashkeel: 1.46.
  const tight = typographyChecks({ 'font-family': PLEX, 'line-height': '1.2' })
  expect(codes(tight)).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:warning'])
  expect(tight[0]?.expected).toBe('1.46')
  expect(typographyChecks({ 'font-family': PLEX, 'line-height': '1.5' })).toEqual([])
  expect(typographyChecks({ 'font-family': PLEX, 'line-height': '146%' })).toEqual([])
  expect(codes(typographyChecks({ 'font-family': PLEX, 'line-height': '120%' }))).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:warning'])
  expect(codes(typographyChecks({ 'font-family': PLEX, 'line-height': '1.3em' }))).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:warning'])
  // 20px / 15px = 1.333; 22px / 15px = 1.467
  expect(codes(typographyChecks({ 'font-family': PLEX, 'font-size': '15px', 'line-height': '20px' }))).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:warning'])
  expect(typographyChecks({ 'font-family': PLEX, 'font-size': '15px', 'line-height': '22px' })).toEqual([])
  expect(typographyChecks({ 'font-family': PLEX, 'line-height': '20px' }, { fontSizePx: 13 })).toEqual([])
})

test('TYP-66 tashkeel in the text raises the bound: a line height that is safe for bare text is not for vocalised text', () => {
  const declarations = { 'font-family': PLEX, 'line-height': '2' }
  expect(typographyChecks(declarations, { text: 'محمد رسول' })).toEqual([])
  // Single marks: 2.22. Full stack (shadda with a vowel): 2.44.
  expect(typographyChecks(declarations, { text: 'شكرًا جزيلًا' })[0]?.expected).toBe('2.22')
  expect(typographyChecks(declarations, { text: 'مُحَمَّدٌ رَسُولُ' })[0]?.expected).toBe('2.44')
  expect(typographyChecks(declarations, { tashkeel: true })[0]?.expected).toBe('2.44')
  expect(typographyChecks(declarations, { tashkeel: 'sparse' })).toEqual([])
})

test('TYP-67 with a font size, a clipping line that covers the metric bound but not the pixel allowance is reported as info', () => {
  // IBM Plex Sans Arabic at 15px: 1.712 × 15 + 2 = 27.68 → 28px → 1.867.
  const findings = typographyChecks({ 'font-family': PLEX, 'font-size': '15px', 'line-height': '1.72', overflow: 'hidden', 'white-space': 'nowrap' })
  expect(codes(findings)).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:info'])
  expect(findings[0]?.expected).toBe('1.867')
  expect(typographyChecks({ 'font-family': PLEX, 'font-size': '15px', 'line-height': '1.87', overflow: 'hidden', 'white-space': 'nowrap' })).toEqual([])
})

test('TYP-68 a text input is one clipping line: the field recipe\'s 1.4 is below the default family\'s 1.72', () => {
  const findings = typographyChecks({ 'font-family': PLEX, 'line-height': '1.4' }, { element: 'input' })
  expect(codes(findings)).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:error'])
  expect(findings[0]?.expected).toBe('1.72')
  // The same declaration on running text passes the paragraph bound only just: 1.4 < 1.46.
  expect(codes(typographyChecks({ 'font-family': PLEX, 'line-height': '1.4' }))).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:warning'])
})

test('TYP-69 line-height: normal is a warning, and names the platform disagreement when the font has one', () => {
  const tajawal = typographyChecks({ 'font-family': 'Tajawal, sans-serif', 'line-height': 'normal' })
  expect(codes(tajawal)).toEqual(['TYP_LINE_HEIGHT_NORMAL:warning'])
  expect(tajawal[0]?.message.en).toContain('hhea differs')
  expect(tajawal[0]?.expected).toBe('1.53')
  const unknown = typographyChecks({ 'font-family': 'system-ui', 'line-height': 'normal' })
  expect(codes(unknown)).toEqual(['TYP_LINE_HEIGHT_NORMAL:warning'])
  expect(unknown[0]?.expected).toBeUndefined()
  // A family the table does not know gets no numeric line-height finding: its bound is unknown, not assumed.
  expect(typographyChecks({ 'font-family': 'Dubai, system-ui', 'line-height': '1.1' })).toEqual([])
})

test('TYP-70 a line-clamped block is checked at its edges: the last line\'s descenders need padding', () => {
  // IBM Plex Sans Arabic at 1.5, unvocalised [934, 521], k = 670:
  //   top    0.934 − (1.5 + 0.67)/2 = −0.151 → 0
  //   bottom 0.521 − (1.5 − 0.67)/2 =  0.106 → 0.11em
  const declarations = { 'font-family': PLEX, 'line-height': '1.5', overflow: 'hidden', display: '-webkit-box', '-webkit-line-clamp': '2' }
  const findings = typographyChecks(declarations)
  expect(codes(findings)).toEqual(['TYP_CLAMP_EDGE_CLIPPED:error'])
  expect(findings[0]).toMatchObject({ property: '-webkit-line-clamp', value: '2', expected: 'padding-block: 0em 0.11em' })
  expect(typographyChecks({ ...declarations, 'padding-block': '0.2em' })).toEqual([])
  expect(typographyChecks({ ...declarations, 'padding-bottom': '0.11em' })).toEqual([])
  expect(codes(typographyChecks({ ...declarations, 'padding-block': '0 0.05em' }))).toEqual(['TYP_CLAMP_EDGE_CLIPPED:error'])
  // A padding the check cannot read is not assumed to be zero.
  expect(typographyChecks({ ...declarations, padding: '4px 8px' })).toEqual([])
})

test('TYP-71 justification: justify is a warning, spacing between characters is an error', () => {
  expect(codes(typographyChecks({ 'text-align': 'justify' }))).toEqual(['TYP_JUSTIFY_ARABIC:warning'])
  expect(codes(typographyChecks({ textAlignLast: 'justify' }))).toEqual(['TYP_JUSTIFY_ARABIC:warning'])
  expect(codes(typographyChecks({ 'text-align': 'justify', 'text-justify': 'inter-character' }))).toEqual(['TYP_JUSTIFY_INTER_CHARACTER:error', 'TYP_JUSTIFY_ARABIC:warning'])
  expect(typographyChecks({ 'text-align': 'start', 'text-justify': 'inter-word' })).toEqual([])
  expect(typographyChecks({ 'text-align': 'justify' })[0]?.message.ar).toContain('كشيدة')
})

test('TYP-72 text-transform: info on Arabic (no effect), warning on mixed text (it rewrites the Latin inside it)', () => {
  expect(codes(typographyChecks({ 'text-transform': 'uppercase' }))).toEqual(['TYP_TEXT_TRANSFORM:info'])
  expect(codes(typographyChecks({ 'text-transform': 'capitalize' }, { text: 'رقم الطلب sku-12a' }))).toEqual(['TYP_TEXT_TRANSFORM:warning'])
  expect(typographyChecks({ 'text-transform': 'none' })).toEqual([])
})

test('TYP-73 ellipsis on joined text is flagged, and inside an ltr element it is a warning: the beginning of the sentence is what gets cut', () => {
  expect(codes(typographyChecks({ 'text-overflow': 'ellipsis', overflow: 'hidden', 'white-space': 'nowrap' }))).toEqual(['TYP_ELLIPSIS_CONNECTED:info'])
  expect(codes(typographyChecks({ 'text-overflow': 'ellipsis', overflow: 'hidden', 'white-space': 'nowrap', direction: 'ltr' }))).toEqual(['TYP_ELLIPSIS_CONNECTED:info', 'TYP_ELLIPSIS_DIRECTION:warning'])
  expect(codes(typographyChecks({ 'text-overflow': 'ellipsis' }, { direction: 'ltr' }))).toEqual(['TYP_ELLIPSIS_CONNECTED:info', 'TYP_ELLIPSIS_DIRECTION:warning'])
  expect(codes(typographyChecks({ 'text-overflow': 'ellipsis' }, { direction: 'rtl' }))).toEqual(['TYP_ELLIPSIS_CONNECTED:info'])
  expect(typographyChecks({ 'text-overflow': 'clip' })).toEqual([])
})

test('TYP-74 synthetic italic and bold are detected from the family\'s measured styles and weights', () => {
  // Cairo has no italic; Amiri has one.
  expect(codes(typographyChecks({ 'font-family': 'Cairo', 'font-style': 'italic' }))).toEqual(['TYP_SYNTHETIC_ITALIC:warning'])
  expect(typographyChecks({ 'font-family': 'Amiri', 'font-style': 'italic' })).toEqual([])
  expect(codes(typographyChecks({ 'font-style': 'oblique 10deg' }))).toEqual(['TYP_SYNTHETIC_ITALIC:info'])
  expect(typographyChecks({ 'font-family': 'Cairo', 'font-style': 'italic', 'font-synthesis': 'none' })).toEqual([])
  expect(typographyChecks({ 'font-family': 'Cairo', 'font-style': 'italic', 'font-synthesis': 'weight' })).toEqual([])
  expect(typographyChecks({ 'font-family': 'Cairo', 'font-style': 'italic', 'font-synthesis-style': 'none' })).toEqual([])
  // Lalezar has one weight, 400; Cairo reaches 1000.
  const bold = typographyChecks({ 'font-family': 'Lalezar', 'font-weight': 'bold' })
  expect(codes(bold)).toEqual(['TYP_SYNTHETIC_BOLD:warning'])
  expect(bold[0]?.expected).toBe('400')
  expect(typographyChecks({ 'font-family': 'Lalezar', 'font-weight': '700', 'font-synthesis': 'style' })).toEqual([])
  expect(typographyChecks({ 'font-family': 'Cairo', 'font-weight': '800' })).toEqual([])
  expect(typographyChecks({ 'font-weight': '700' }, { font: 'Lalezar' })[0]?.code).toBe('TYP_SYNTHETIC_BOLD')
})

test('TYP-75 breaking inside words and negative word spacing are warnings', () => {
  expect(codes(typographyChecks({ 'word-break': 'break-all' }))).toEqual(['TYP_WORD_BREAK_ARABIC:warning'])
  expect(codes(typographyChecks({ 'line-break': 'anywhere' }))).toEqual(['TYP_WORD_BREAK_ARABIC:warning'])
  expect(typographyChecks({ 'overflow-wrap': 'anywhere', 'word-break': 'normal' })).toEqual([])
  expect(codes(typographyChecks({ 'word-spacing': '-0.1em' }))).toEqual(['TYP_WORD_SPACING_NEGATIVE:warning'])
  expect(typographyChecks({ 'word-spacing': '0.1em' })).toEqual([])
})

test('TYP-76 findings come in rule order and every one carries a message and a fix in Arabic and in English', () => {
  const findings = typographyChecks(
    { 'font-family': 'Lalezar', 'letter-spacing': '1px', 'word-spacing': '-1px', 'line-height': '1', overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap', 'text-align': 'justify', 'text-justify': 'distribute', 'text-transform': 'uppercase', direction: 'ltr', 'font-style': 'italic', 'font-weight': '900', 'word-break': 'break-all' },
    { text: 'عرض SALE' },
  )
  expect(findings.map((f) => f.code)).toEqual([
    'TYP_LETTER_SPACING_ARABIC',
    'TYP_WORD_SPACING_NEGATIVE',
    'TYP_LINE_HEIGHT_BELOW_SAFE',
    'TYP_JUSTIFY_INTER_CHARACTER',
    'TYP_JUSTIFY_ARABIC',
    'TYP_TEXT_TRANSFORM',
    'TYP_ELLIPSIS_CONNECTED',
    'TYP_ELLIPSIS_DIRECTION',
    'TYP_SYNTHETIC_ITALIC',
    'TYP_SYNTHETIC_BOLD',
    'TYP_WORD_BREAK_ARABIC',
  ])
  for (const finding of findings) {
    expect(/[\u0600-\u06ff]/.test(finding.message.ar) && /[\u0600-\u06ff]/.test(finding.fix.ar), finding.code).toBe(true)
    expect(finding.message.en.length > 20 && finding.fix.en.length > 10, finding.code).toBe(true)
  }
  // The recommended declarations produce no finding at all.
  expect(typographyChecks({ 'font-family': PLEX, 'letter-spacing': '0', 'word-spacing': '0', 'line-height': '1.86', 'text-align': 'start', 'text-transform': 'none', 'font-style': 'normal', 'font-weight': '600' })).toEqual([])
})

test('TYP-77 detectScript and detectTashkeel on Arabic cases: tashkeel, tatweel, both digit sets, mixed script', () => {
  expect(detectScript('مرحبا')).toBe('arabic')
  expect(detectScript('مـــرحبا')).toBe('arabic')
  expect(detectScript('Hello')).toBe('latin')
  expect(detectScript('طلب #A-12')).toBe('mixed')
  expect(detectScript('١٢٣٤٥')).toBeNull()
  expect(detectScript('۱۲۳۴۵')).toBeNull()
  expect(detectScript('12.5 %')).toBeNull()
  expect(detectScript('پیام گچ')).toBe('arabic')
  expect(detectTashkeel('مرحبا')).toBe('none')
  expect(detectTashkeel('مـــرحبا ١٢٣')).toBe('none')
  expect(detectTashkeel('شكرًا')).toBe('single')
  expect(detectTashkeel('مَرْحَبًا')).toBe('single')
  expect(detectTashkeel('مُحَمَّد')).toBe('full')
  expect(detectTashkeel('مدّة')).toBe('single')
  expect(detectTashkeel('Hello')).toBe('none')
})

test('TYP-78 property (mulberry32 seed 606, 600 values): letter-spacing is flagged exactly when the number is not zero', () => {
  const random = mulberry32(606)
  const units = ['', 'px', 'em', 'rem', 'ch']
  for (let i = 0; i < 600; i += 1) {
    const zero = random() < 0.3
    const magnitude = zero ? 0 : Math.round((random() * 4 + 0.001) * 1000) / 1000
    const sign = random() < 0.4 ? '-' : random() < 0.2 ? '+' : ''
    const text = `${sign}${random() < 0.2 && magnitude < 1 && magnitude > 0 ? String(magnitude).replace(/^0/, '') : String(magnitude)}${units[Math.floor(random() * units.length)] as string}`
    // Naive model: the number in front of the unit, read by parseFloat.
    const flagged = Number.parseFloat(text) !== 0
    expect(typographyChecks({ 'letter-spacing': text }).some((f) => f.code === 'TYP_LETTER_SPACING_ARABIC'), text).toBe(flagged)
    expect(typographyChecks({ 'letter-spacing': text }, { script: 'latin' }), text).toEqual([])
  }
})
