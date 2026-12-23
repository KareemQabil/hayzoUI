import { money } from '@hayzo/arabic/money'
import { prepareForDumbDisplay, toPresentationForms } from '@hayzo/arabic/shaping'
import { stripIsolates } from '@hayzo/arabic/messages'
import { graphemes } from '@hayzo/arabic/text'
import { describe, expect, test } from 'vitest'
import { CASES, type FitCase } from './fixtures/cases'
import { FitError, columns, cutVariants, estimator, fitGroup, fitText, moneyVariants, negationsIn, numberVariants, numbersIn, reviewVariants, type FitItem, type FitVariant, type GroupFit, type Measure } from './index'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const caught = (run: () => unknown): FitError => {
  try {
    run()
  } catch (error) {
    if (error instanceof FitError) return error
    throw error
  }
  throw new Error('nothing was thrown')
}
const due = ['المبلغ المستحق شامل الضريبة', 'المبلغ المستحق', 'المستحق']
const px = estimator({ fontSize: 14 })
const textOf = (variant: FitVariant) => (typeof variant === 'string' ? variant : variant.text)
const clean = (text: string) => stripIsolates(text).replace(/[\u00a0\u202f]/g, ' ').replace(/[\u061c\u200e\u200f]/g, '')

describe('fit — one label', () => {
  test('FIT-01 the README snippet: the fullest wording that fits, what was lost, and an explicit «does not fit»', () => {
    const wide = fitText(due, 32, columns)
    const narrow = fitText(due, 16, columns)
    const none = fitText(due, 5, columns)
    expect([wide.fits, wide.text, wide.fits && wide.lost]).toEqual([true, 'المبلغ المستحق شامل الضريبة', null])
    expect(narrow).toMatchObject({ fits: true, text: 'المبلغ المستحق', level: 1, width: 14, lost: { full: due[0], words: ['شامل', 'الضريبة'], approximate: false } })
    expect(none).toMatchObject({ fits: false, text: null, overflowBy: 2, narrowest: { text: 'المستحق' }, full: due[0] })
  })

  test('FIT-02 the minimum is a floor: a critical label is reported as not fitting rather than shortened below it', () => {
    expect(fitText(due, 10, columns, { minimum: 1 })).toMatchObject({ fits: false, narrowest: { text: 'المبلغ المستحق' }, overflowBy: 4 })
    expect(fitText(due, 14, columns, { minimum: 1 })).toMatchObject({ fits: true, level: 1 })
    expect(fitText('اسم المنتج', 3, columns)).toMatchObject({ fits: false, overflowBy: 7 })
  })

  test('FIT-03 a wording that loses a number or a negation is never shown, and the refusal says which word', () => {
    const refusals = (...variants: FitVariant[]) => reviewVariants(variants).refused.map((r) => [r.level, r.reason, r.missing])
    expect(refusals('الفاتورة غير مدفوعة', 'مدفوعة')).toEqual([[1, 'changes-negation', ['غير']]])
    expect(refusals('لا يمكن الاسترجاع', 'الاسترجاع')).toEqual([[1, 'changes-negation', ['لا']]])
    expect(refusals('قهوةٌ بِلا سُكَّر', 'قهوة بسكر')).toEqual([[1, 'changes-negation', ['بلا']]])
    expect(refusals('متاح الآن', 'غير متاح')).toEqual([[1, 'changes-negation', ['غير']]])
    expect(refusals('كل الأيام إلا الجمعة', 'كل الأيام')).toEqual([[1, 'changes-negation', ['إلا']]])
    expect(refusals('خلال 30 يومًا', 'خلال شهر', '٣٠ يومًا', '3 أيام')).toEqual([[1, 'drops-number', ['30']], [3, 'drops-number', ['30']]])
    expect(refusals("This can't be undone", 'Can be undone')).toEqual([[1, 'changes-negation', ["can't"]]])
    expect(refusals('Order No. 5', 'Order 5')).toEqual([])
    expect(refusals('غير متوفر', { text: 'نفد', keepsMeaning: true })).toEqual([])
    expect(refusals('السعر', '  ')).toEqual([[1, 'empty', []]])
    // The refused wording would have fitted; the engine says «does not fit» instead.
    expect(fitText(['الفاتورة غير مدفوعة', 'مدفوعة'], 8, columns)).toMatchObject({ fits: false, refused: [{ level: 1 }] })
  })

  test('FIT-04 words that only look like negations are left alone, and attached conjunctions are seen through', () => {
    expect(negationsIn('غيرها ولاية لمسة عدمت لاحقًا بلال')).toEqual([])
    expect(negationsIn('ولا يُرد وغير قابل فلن بغير لعدم')).toEqual(['ولا', 'وغير', 'فلن', 'بغير', 'لعدم'])
    expect(numbersIn('١\u202f٢٣٤٫٥٠ و1,234.50 و۷')).toEqual(['1234.50', '1234.50', '7'])
  })

  test('FIT-05 the longer wording comes back only with room to spare, and the shorter one arrives at once', () => {
    const w = columns(due[1] as string)
    let state = fitText(due, w - 1, columns)
    expect(state).toMatchObject({ level: 2 })
    state = fitText(due, w, columns, { previous: state })
    expect(state).toMatchObject({ level: 2 })
    expect(fitText(due, w, columns)).toMatchObject({ level: 1 })
    state = fitText(due, w + 2, columns, { previous: state })
    expect(state).toMatchObject({ level: 1 })
    state = fitText(due, w, columns, { previous: state })
    expect(state).toMatchObject({ level: 1 })
    expect(fitText(due, w, columns, { previous: fitText(due, 8, columns), hysteresis: 0 })).toMatchObject({ level: 1 })
  })

  test('FIT-06 mistakes in the call are typed and bilingual', () => {
    expect(caught(() => fitText([], 10, columns)).code).toBe('invalid-variants')
    expect(caught(() => fitText(due, Number.NaN, columns)).code).toBe('invalid-width')
    expect(caught(() => fitText(due, 10, () => Number.NaN)).code).toBe('invalid-measure')
    expect(caught(() => fitText(due, 10, undefined as unknown as Measure)).messageAr).toContain('دالة')
    expect(caught(() => fitText(due, 10, columns, { minimum: -1 })).code).toBe('invalid-option')
    expect(caught(() => estimator({} as never)).code).toBe('invalid-option')
    expect(caught(() => fitGroup([{ id: 'a', variants: 'أ' }, { id: 'a', variants: 'ب' }], 10, columns)).code).toBe('invalid-item')
    expect(caught(() => fitGroup([{ id: 'a', variants: 'أ' }], [1, 2], columns)).code).toBe('invalid-width')
    expect(fitText(due, Infinity, columns)).toMatchObject({ level: 0 })
    expect(fitGroup([], 0, columns)).toMatchObject({ fits: true, items: [], width: 0 })
  })
})

describe('fit — numbers', () => {
  const texts = (variants: readonly FitVariant[]) => variants.map((v) => clean(textOf(v)))

  test('FIT-07 a number is exact unless the caller allows a compact form, and the compact form is marked approximate', () => {
    expect(texts(numberVariants(1_234_567, { numerals: 'arab' }))).toEqual(['١ ٢٣٤ ٥٦٧'])
    expect(texts(numberVariants(1_234_567, { numerals: 'arab', compact: true }))).toEqual(['١ ٢٣٤ ٥٦٧', '١٫٢ مليون'])
    expect(texts(numberVariants(-1_234_567, { locale: 'en', compact: true }))).toEqual(['-1,234,567', '-1.2M'])
    const short = (n: number) => texts(numberVariants(n, { compact: true }))[1]
    expect([999, 1200, 3000, 10_400, 123_456, 999_950, 5_000_000, 2_500_000_000].map(short)).toEqual([undefined, '1.2 ألف', '3 آلاف', '10.4 ألف', '123 ألف', '1 مليون', '5 ملايين', '2.5 مليار'])
    expect(fitText(numberVariants(1_234_567_890, { compact: true }), 9, columns)).toMatchObject({ fits: true, level: 1, lost: { approximate: true } })
    expect(fitText(numberVariants(1_234_567), 8, columns)).toMatchObject({ fits: false })
  })

  test('FIT-08 money that is paid is never compact: asking for it is an error, and a statistic has to say it is one', () => {
    const amount = money(123_456_700, 'EGP')
    expect(caught(() => moneyVariants(amount, { compact: true })).code).toBe('compact-payable')
    expect(texts(moneyVariants(amount))).toEqual(['1,234,567.00 ج.م'])
    expect(texts(moneyVariants(amount, { currencyShown: true }))).toEqual(['1,234,567.00 ج.م', '1,234,567.00'])
    expect(texts(moneyVariants(amount, { purpose: 'statistic', compact: true, numerals: 'arab' }))).toEqual(['١ ٢٣٤ ٥٦٧٫٠٠ ج.م', '١٫٢ مليون ج.م'])
    expect(texts(moneyVariants(amount, { purpose: 'statistic', compact: true, locale: 'en' }))).toEqual(['EGP 1,234,567.00', 'EGP 1.2M'])
  })

  test('FIT-09 a compact form that is not narrower than the exact one is passed over', () => {
    const fit = fitText(numberVariants(1234, { compact: true }), 5, columns)
    expect(columns('1,234')).toBe(5)
    expect(fit).toMatchObject({ fits: true, level: 0 })
    expect(fitText(numberVariants(1234, { compact: true }), 4, columns)).toMatchObject({ fits: false, narrowest: { level: 0 } })
  })
})

describe('fit — free text as a last resort', () => {
  test('FIT-10 a name is cut between words, or between letters that do not join, never inside a joined group', () => {
    expect(cutVariants('محمد عبد الرحمن السيد')).toEqual(['محمد عبد الرحمن السيد', 'محمد عبد الرحمن…', 'محمد عبد…', 'محمد…'])
    expect(cutVariants('دار مروان', { at: 'letters' })).toEqual(['دار مروان', 'دار مروا…', 'دار مرو…', 'دار مر…', 'دار…', 'دا…', 'د…'])
    expect(cutVariants('شقة 12 برج النيل')).toEqual(['شقة 12 برج النيل', 'شقة 12 برج…', 'شقة 12…'])
    expect(cutVariants('توصيل بدون رنين الجرس')).toEqual(['توصيل بدون رنين الجرس', 'توصيل بدون رنين…', 'توصيل بدون…'])
    expect(cutVariants('\u2068نص\u2069 معزول')).toEqual(['\u2068نص\u2069 معزول'])
    expect(cutVariants(Array.from({ length: 500 }, () => 'كلمة').join(' '))).toHaveLength(61)
  })

  test('FIT-11 seed 11, 600 random mixed texts: every cut is on a grapheme edge, leaves the joining as it was, and keeps numbers and negations', () => {
    const random = mulberry32(11)
    const alphabet = [...'ابتجحدذرزسشعفقكلمنهويىةءأإآؤئ', 'لا', 'مُ', 'سَّ', 'ـ', 'a', 'é', '👨‍👩‍👧', '5', '٧', ' ', ' ', ' ', ' غير ', ' لا ']
    let cuts = 0
    for (let run = 0; run < 600; run++) {
      const text = Array.from({ length: 4 + Math.floor(random() * 16) }, () => alphabet[Math.floor(random() * alphabet.length)]).join('').trim() || 'نص'
      const shaped = toPresentationForms(text)
      const edges = new Set<string>()
      graphemes(text).reduce((sum, cluster) => (edges.add(sum + cluster), sum + cluster), '')
      for (const variant of cutVariants(text, { at: 'letters' }).slice(1)) {
        cuts++
        const kept = textOf(variant).slice(0, -1)
        expect(edges.has(kept), JSON.stringify([text, kept])).toBe(true)
        expect(shaped.startsWith(toPresentationForms(kept)), JSON.stringify([text, kept])).toBe(true)
        expect(numbersIn(kept)).toEqual(numbersIn(text))
        expect(negationsIn(kept)).toHaveLength(negationsIn(text).length)
      }
    }
    expect(cuts).toBeGreaterThan(1000)
  })
})

describe('fit — several labels', () => {
  const toolbar: FitItem[] = [
    { id: 'save', variants: ['حفظ التغييرات', 'حفظ'], priority: 2 },
    { id: 'print', variants: ['طباعة الفاتورة', 'طباعة'] },
    { id: 'share', variants: ['مشاركة مع العميل', 'مشاركة'] },
  ]
  const shown = (fit: GroupFit) => (fit.fits ? fit.items.map((item) => item.text) : null)

  test('FIT-12 less important labels shorten first and siblings shorten together', () => {
    const full = columns('حفظ التغييرات') + columns('طباعة الفاتورة') + columns('مشاركة مع العميل') + 2
    expect(shown(fitGroup(toolbar, full, columns, { gap: 1 }))).toEqual(['حفظ التغييرات', 'طباعة الفاتورة', 'مشاركة مع العميل'])
    const one = fitGroup(toolbar, full - 1, columns, { gap: 1 })
    expect(shown(one)).toEqual(['حفظ التغييرات', 'طباعة', 'مشاركة'])
    expect(one).toMatchObject({ fits: true, shortened: ['print', 'share'], width: 26 })
    expect(shown(fitGroup(toolbar, 25, columns, { gap: 1 }))).toEqual(['حفظ', 'طباعة', 'مشاركة'])
    expect(fitGroup(toolbar, 10, columns, { gap: 1 })).toMatchObject({ fits: false, items: null, overflowBy: 6 })
  })

  test('FIT-13 cells of a table header: siblings go down together because of the narrowest cell; a minimum holds one of them back', () => {
    const header: FitItem[] = [{ id: 'due', variants: due }, { id: 'date', variants: ['تاريخ الاستحقاق', 'الاستحقاق', 'التاريخ'] }]
    expect(shown(fitGroup(header, [40, 7], columns))).toEqual(['المستحق', 'التاريخ'])
    expect(shown(fitGroup([{ ...header[0]!, minimum: 1 }, header[1]!], [40, 7], columns))).toEqual(['المبلغ المستحق', 'التاريخ'])
    expect(shown(fitGroup([{ ...header[0]!, siblings: 'money' }, header[1]!], [40, 7], columns))).toEqual([due[0], 'التاريخ'])
    expect(fitGroup(header, [40, 5], columns)).toMatchObject({ fits: false, overflowing: ['date'], overflowBy: 2 })
  })

  test('FIT-14 «fill» gives left-over room to a less important label; «steady» leaves it so that widening never shortens', () => {
    const items: FitItem[] = [{ id: 'main', variants: ['aaaaaaaaaaaaaaaaaaaa', 'aaaaa'], priority: 1 }, { id: 'side', variants: ['bbbbb', 'b'] }]
    expect(shown(fitGroup(items, 12, columns))).toEqual(['aaaaa', 'b'])
    expect(shown(fitGroup(items, 12, columns, { use: 'fill' }))).toEqual(['aaaaa', 'bbbbb'])
  })
})

// ------------------------------------------------------------------------------------------------ properties

/** Random labels whose widths are arbitrary numbers, fractions included. */
function randomGroup(random: () => number): { items: FitItem[]; measure: Measure; full: number } {
  const widths = new Map<string, number>()
  const items = Array.from({ length: 1 + Math.floor(random() * 7) }, (_, i): FitItem => {
    let width = 20 + random() * 200
    const variants = Array.from({ length: 1 + Math.floor(random() * 4) }, (_, k) => {
      const text = `${String.fromCharCode(97 + i)}${'xyzw'[k]}`
      widths.set(text, width)
      width *= 0.4 + random() * 0.75
      return text
    })
    return { id: `i${i}`, variants, priority: Math.floor(random() * 3), ...(random() < 0.3 ? { minimum: Math.floor(random() * 3) } : {}), ...(random() < 0.3 ? { siblings: `s${Math.floor(random() * 2)}` } : {}) }
  })
  widths.set('00', 6)
  const measure = (text: string) => widths.get(text) as number
  return { items, measure, full: items.reduce((sum, item) => sum + measure(item.variants[0] as string), 0) }
}
const minimumWidth = (item: FitItem, measure: Measure) => Math.min(...(item.variants as string[]).slice(0, (item.minimum ?? 9) + 1).map(measure))

test('FIT-20 seed 20261223, 800 random groups at 40 widths: what is chosen always fits, «does not fit» is true, minimums hold, and wider never says less', () => {
  const random = mulberry32(20261223)
  for (let run = 0; run < 800; run++) {
    const { items, measure, full } = randomGroup(random)
    const gap = Math.floor(random() * 10)
    const least = items.reduce((sum, item) => sum + minimumWidth(item, measure), 0) + gap * (items.length - 1)
    let last: readonly number[] = items.map(() => 9)
    for (let k = 0; k <= 40; k++) {
      const width = ((full + gap * items.length) * k) / 40
      const fit = fitGroup(items, width, measure, { gap })
      if (Math.abs(least - width) > 1e-6) expect(fit.fits, String(run)).toBe(least < width)
      if (!fit.fits) continue
      const used = fit.items.reduce((sum, item) => sum + measure(item.text), 0) + gap * (items.length - 1)
      expect(used).toBeLessThanOrEqual(width + 1e-9)
      const levels = fit.items.map((item) => item.level)
      levels.forEach((level, i) => {
        expect(level).toBeLessThanOrEqual(last[i] as number)
        expect(level).toBeLessThanOrEqual(items[i]?.minimum ?? 9)
      })
      last = levels
      const filled = fitGroup(items, width, measure, { gap, use: 'fill' })
      if (!filled.fits) throw new Error('fill lost a fit')
      expect(filled.width).toBeLessThanOrEqual(width)
      filled.items.forEach((item, i) => expect(item.level).toBeLessThanOrEqual(levels[i] as number))
    }
    expect(last.every((level) => level === 0)).toBe(true)
  }
})

test('FIT-21 seed 8, 600 random groups: the most important labels are as full as they could be with everything else at its shortest', () => {
  const random = mulberry32(8)
  for (let run = 0; run < 600; run++) {
    const group = randomGroup(random)
    // Without named sets and minimums, each priority is one set, and the best level of the top one can be found by trying.
    const items = group.items.map(({ id, variants, priority }) => ({ id, variants, priority: priority ?? 0 }))
    const width = group.full * random()
    const fit = fitGroup(items, width, group.measure)
    if (!fit.fits) continue
    const top = Math.max(...items.map((item) => item.priority))
    const atMost = (item: (typeof items)[number], level: number) => Math.min(...(item.variants as string[]).slice(0, level + 1).map(group.measure))
    const best = [0, 1, 2, 3].find((level) => items.reduce((sum, item) => sum + atMost(item, item.priority === top ? level : 9), 0) <= width) as number
    items.forEach((item, i) => item.priority === top && expect(group.measure(fit.items[i]?.text as string)).toBe(atMost(item, best)))
  }
})

test('FIT-22 seed 5, 600 random resizes with memory: the choice always fits, and shaking the edge by less than the spare room changes the wording at most once', () => {
  const random = mulberry32(5)
  for (let run = 0; run < 600; run++) {
    const { items, measure, full } = randomGroup(random)
    let previous: GroupFit | null = null
    for (let k = 0; k < 12; k++) {
      const width = full * random()
      previous = fitGroup(items, width, measure, { previous })
      if (previous.fits) expect(previous.width).toBeLessThanOrEqual(width)
    }
    // Around the width where nothing fits any more the answer has to follow the truth, so the shaking stays above it.
    const at = items.reduce((sum, item) => sum + minimumWidth(item, measure), 0) + 3 + full * random()
    let changes = 0
    let seen = ''
    let state = fitGroup(items, at, measure, { previous })
    for (let k = 0; k < 20; k++) {
      state = fitGroup(items, at + (random() - 0.5) * 5.9, measure, { previous: state })
      const now = JSON.stringify(state.fits && state.items.map((item) => item.level))
      if (seen !== '' && now !== seen) changes++
      seen = now
    }
    expect(changes, String(run)).toBeLessThanOrEqual(1)
  }
})

test('FIT-23 cells: every chosen wording fits its own cell and widening all cells never shortens (seed 31, 600 cases)', () => {
  const random = mulberry32(31)
  for (let run = 0; run < 600; run++) {
    const { items, measure } = randomGroup(random)
    const base = items.map(() => 10 + random() * 200)
    let last = items.map(() => 9)
    for (let k = 1; k <= 12; k++) {
      const cells = base.map((width) => (width * k) / 6)
      const fit = fitGroup(items, cells, measure)
      expect(fit.fits).toBe(items.every((item, i) => minimumWidth(item, measure) <= (cells[i] as number)))
      if (!fit.fits) continue
      fit.items.forEach((item, i) => {
        expect(measure(item.text)).toBeLessThanOrEqual(cells[i] as number)
        expect(item.level).toBeLessThanOrEqual(last[i] as number)
      })
      last = fit.items.map((item) => item.level)
    }
  }
})

test('FIT-24 fifty items of four wordings, 200 widths of a resize, stay within budget and measure each wording once per call', () => {
  let calls = 0
  const measure: Measure = (text) => (calls++, px(text))
  const items: FitItem[] = Array.from({ length: 50 }, (_, i) => ({ id: `i${i}`, siblings: `s${i}`, priority: i % 5, variants: [`عنوان طويل جدًا للعمود رقم ${i}`, `عنوان العمود رقم ${i}`, `عمود رقم ${i}`, `رقم ${i}`] }))
  const start = performance.now()
  let previous: GroupFit | null = null
  for (let k = 0; k < 200; k++) previous = fitGroup(items, 2500 + k * 40, measure, { previous, gap: 8 })
  const each = (performance.now() - start) / 200
  if (process.env.FIT_TIMES) console.log({ msPerCall: each })
  expect(calls).toBeLessThanOrEqual(200 * 201)
  expect(each).toBeLessThan(50)
})

// ------------------------------------------------------------------------------------------------ measuring

describe('fit — widths without a DOM', () => {
  test('FIT-25 columns are what the receipt printer prints: letters, one cell for lam-alef, none for tashkeel and controls', () => {
    expect([columns('سلام'), columns('المُسْتَحَقّ'), columns('\u2067١٢٫٥\u2069'), columns('')]).toEqual([3, 7, 4, 0])
    expect(columns('漢字')).toBe(4)
    for (const { items } of CASES) for (const item of items) for (const variant of item.variants as readonly FitVariant[]) expect(columns(textOf(variant)), textOf(variant)).toBe([...prepareForDumbDisplay(textOf(variant), 'rtl')].length)
  })

  test('FIT-26 the estimate follows the joined form of each letter, ignores tashkeel, grows with the size and knows its fonts', () => {
    const one = estimator({ fontSize: 100 })
    expect(one('ععع')).toBeLessThan(3 * one('ع'))
    expect(one('مُحَمَّد')).toBe(one('محمد'))
    expect(estimator({ fontSize: 200 })('محمد')).toBeCloseTo(2 * one('محمد'))
    expect(estimator({ fontSize: 100, font: 'Cairo' })('محمد')).toBeGreaterThan(one('محمد'))
    expect(estimator({ fontSize: 100, bold: true })('محمد')).toBeGreaterThan(one('محمد'))
    // HarfBuzz widths of IBM Plex Sans Arabic Regular at this size (recorded 2026-12-23).
    for (const [text, width] of HARFBUZZ) {
      expect(one(text), text).toBeGreaterThanOrEqual(width)
      expect(one(text), text).toBeLessThan(width * 1.35)
    }
  })
})
const HARFBUZZ: readonly (readonly [string, number])[] = [['المبلغ المستحق شامل الضريبة', 1137.1], ['المبلغ المستحق', 597.8], ['حفظ التغييرات', 532.8], ['طباعة الفاتورة', 507.4], ['كريم', 164.0], ['شركة النور للاستيراد والتصدير', 1036.5], ['١٢٣٤٥٫٥٠', 347.0], ['فاتورة رقم 1042', 637.1], ['iPhone 16 Pro', 629.1], ['لا يمكن التراجع', 543.1], ['المُسْتَحَقّ', 352.9], ['پیتزا گرم', 280.4]]

// ------------------------------------------------------------------------------- against cutting with an ellipsis

const wordsOf = (text: string) => clean(text).split(/\s+/).filter(Boolean)

interface Loss {
  cut: number
  insideJoined: number
  numbers: number
  negations: number
  words: number
}

/**
 * What CSS does with the full label: neighbours shrink in proportion to their width, then the text ends in «…». With
 * `keepAmounts` the figures do not shrink (`flex-shrink: 0`), as a careful author would write it.
 */
function ellipsis(sample: FitCase, measure: Measure, keepAmounts: boolean): { loss: Loss; texts: string[] } {
  const full = sample.items.map((item) => textOf((item.variants as readonly FitVariant[])[0] as FitVariant))
  const widths = full.map(measure)
  const room = typeof sample.width === 'number' ? sample.width - (sample.gap ?? 0) * (full.length - 1) : 0
  const kept = sample.items.map((item) => keepAmounts && typeof sample.width === 'number' && (item.id === 'amount' || item.id === 'value'))
  const fixed = widths.reduce((a, width, i) => a + (kept[i] ? width : 0), 0)
  const sum = widths.reduce((a, b) => a + b, 0) - fixed
  const loss: Loss = { cut: 0, insideJoined: 0, numbers: 0, negations: 0, words: 0 }
  const texts = full.map((text, i) => {
    const width = widths[i] as number
    const space = typeof sample.width === 'number' ? (kept[i] || sum + fixed <= room ? width : (width * Math.max(0, room - fixed)) / sum) : (sample.width[i] as number)
    if (width <= space) return text
    let start = ''
    for (const cluster of graphemes(text)) {
      if (measure(`${start}${cluster}…`) > space) break
      start += cluster
    }
    loss.cut++
    if (toPresentationForms(start) + toPresentationForms(text.slice(start.length)) !== toPresentationForms(text)) loss.insideJoined++
    const seen = numbersIn(start)
    if (numbersIn(text).some((number, k) => seen[k] !== number)) loss.numbers++
    if (negationsIn(start).length < negationsIn(text).length) loss.negations++
    const whole = wordsOf(start)
    loss.words += wordsOf(text).filter((word, k) => whole[k] !== word).length
    return `${start}…`
  })
  return { loss, texts }
}

test('FIT-30 thirty toolbars, table headers and receipt lines: an ellipsis cuts through words and numbers, the engine shows whole wordings only', () => {
  expect(CASES).toHaveLength(30)
  const none = (): Loss => ({ cut: 0, insideJoined: 0, numbers: 0, negations: 0, words: 0 })
  const plain = none()
  const careful = none()
  const engine = { labels: 0, shortened: 0, words: 0, approximate: 0, unfit: 0, refused: 0 }
  const table: string[] = []
  for (const sample of CASES) {
    const measure = sample.kind === 'receipt' ? columns : px
    const cut = ellipsis(sample, measure, true)
    for (const [total, loss] of [[plain, ellipsis(sample, measure, false).loss], [careful, cut.loss]] as const) for (const key of Object.keys(total) as (keyof Loss)[]) total[key] += loss[key]
    const fit = fitGroup(sample.items, sample.width, measure, { gap: sample.gap ?? 0 })
    engine.labels += sample.items.length
    engine.refused += fit.refused.length
    if (!fit.fits) engine.unfit++
    for (const item of fit.fits ? fit.items : []) {
      expect(item.text).not.toContain('…')
      if (item.lost === null) continue
      engine.shortened++
      const shown = wordsOf(item.text)
      engine.words += wordsOf(item.full).filter((word) => !shown.includes(word)).length
      if (item.lost.approximate) engine.approximate++
      else {
        expect(numbersIn(item.full).filter((number) => !numbersIn(item.text).includes(number))).toEqual([])
        expect(negationsIn(item.text)).toHaveLength(negationsIn(item.full).length)
      }
    }
    table.push(`${sample.name}: ${cut.texts.map(clean).join(' | ')}  ⇒  ${fit.fits ? fit.items.map((item) => clean(item.text)).join(' | ') : 'does not fit'}`)
  }
  if (process.env.FIT_TIMES) console.log(table.join('\n'), { plain, careful, engine })
  expect({ plain, careful, engine }).toEqual({
    plain: { cut: 62, insideJoined: 21, numbers: 14, negations: 0, words: 109 },
    careful: { cut: 52, insideJoined: 25, numbers: 10, negations: 1, words: 100 },
    engine: { labels: 77, shortened: 50, words: 94, approximate: 1, unfit: 0, refused: 0 },
  })
})
