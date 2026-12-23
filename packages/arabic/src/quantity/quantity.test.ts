import { describe, expect, test } from 'vitest'
import { compareRational, convertValue, findQuantities, parseQuantity, rational, toSpeech, UNITS, type Quantity, type QuantityReading } from './index'

const show = (q: Quantity): string => `${q.decimal ?? `${q.value.num}/${q.value.den}`}${q.unit ? ` ${q.unit}` : ''}`
const showReading = (r: QuantityReading): string => (r.kind === 'exact' ? show(r.quantity) : `${show(r.from)}..${show(r.to)}`)
/** One line per result, so a table reads like the language it tests. */
function read(text: string): string {
  const r = parseQuantity(text)
  if (r.quantity) return show(r.quantity)
  if (r.range) return `${show(r.range.from)}..${show(r.range.to)}`
  if (r.approximate) return `~${r.approximate.about ? showReading(r.approximate.about) : `?${r.approximate.unit ? ` ${r.approximate.unit}` : ''}`}`
  if (r.status === 'ambiguous') return `? ${r.candidates.map(showReading).join(' | ')}`
  return r.error?.code ?? r.status
}
const table = (rows: Record<string, string>): void => {
  for (const [text, expected] of Object.entries(rows)) expect(`${text} → ${read(text)}`).toBe(`${text} → ${expected}`)
}

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('reading', () => {
  test('QTY-01 the README snippet runs as printed', () => {
    expect(parseQuantity('خمسة ونص كيلو').quantity).toEqual({ value: { num: '11', den: '2' }, decimal: '5.5', unit: 'kg', implied: false })
    expect(parseQuantity('ألف ونص').status).toBe('ambiguous')
    expect(toSpeech({ value: rational(11, 2), unit: 'kg' }, { dialect: 'egyptian' })).toBe('خمسة كيلو ونص')
  })

  test('QTY-02 digits of any system are read, alone or joined to a unit', () => {
    table({ '٣': '3', '۳ كيلو': '3 kg', '3كيلو': '3 kg', '٢٫٥ لتر': '2.5 l', '٢٥٠ جم': '250 g', '٢ ك': '2 kg', '1/2 كيلو': '0.5 kg', '1 1/2 كيلو': '1.5 kg', '½ كيلو': '0.5 kg', '٣ ½': '3.5', '٥ آلاف': '5000', '1.5 مليون': '1500000' })
  })

  test('QTY-03 standard number words', () => {
    table({
      واحد: '1', اثنان: '2', ثلاثة: '3', 'أحد عشر': '11', 'اثنا عشر': '12', 'خمسة عشر': '15', 'خمسة وعشرون': '25', مئة: '100', مائة: '100',
      مئتان: '200', مئتين: '200', 'ثلاثمائة وخمسة وسبعون': '375', 'ثلاث مئة': '300', ألف: '1000', ألفان: '2000', 'ثلاثة آلاف وخمسمائة': '3500',
      'عشرون ألفًا': '20000', 'مئتا ألف': '200000', مليون: '1000000', 'مليونان ومئتا ألف وخمسة': '2200005', صفر: '0',
    })
  })

  test('QTY-04 Egyptian number words, typed as they sound', () => {
    table({
      تلاتة: '3', تمانية: '8', حداشر: '11', اتناشر: '12', خمستاشر: '15', تسعتاشر: '19', 'خمسة وعشرين': '25', مية: '100', ميه: '100', ميتين: '200', تلتميه: '300',
      ربعمية: '400', 'خمسميت جنيه': 'unexpected-text', 'ميه وخمسين': '150', 'ألف ومية وخمسين': '1150', 'تلت تلاف': '3000', 'ربع تلاف': '4000', 'خمس تلاف وميتين': '5200', خمستلاف: '5000', 'نص مليون': '500000', 'مليون ونص': '1500000',
    })
  })

  test('QTY-05 Gulf number words', () => {
    table({ ثنتين: '2', احدعش: '11', اثنعش: '12', ثلاثطعش: '13', خمسطعش: '15', ثمانطعش: '18', 'أربع مية': '400', 'حبه وحده': '1 piece', 'درزن': '1 dozen' })
  })

  test('QTY-06 halves, quarters and thirds, added or taken away', () => {
    table({
      نص: '0.5', 'خمسة ونص': '5.5', '٣ ونص': '3.5', '٣ و نص كيلو': '3.5 kg', 'كيلو ونص': '1.5 kg', 'كيلو وربع': '1.25 kg', 'كيلو إلا ربع': '0.75 kg', '٣ إلا ربع': '2.75', 'خمسة كيلو إلا ربع': '4.75 kg',
      'ثلث كيلو': '1/3 kg', 'كيلو وتلت': '4/3 kg', 'تلات تربع كيلو': '0.75 kg', 'نص وتمن كيلو': '0.625 kg', 'كيلوين وربع': '2.25 kg', '٣ كيلو ونص كيلو': '3.5 kg',
    })
  })

  test('QTY-07 a unit alone is one, and says that the one was not written', () => {
    expect(parseQuantity('كيلو').quantity).toMatchObject({ decimal: '1', unit: 'kg', implied: true })
    expect(parseQuantity('علبة واحدة').quantity).toMatchObject({ decimal: '1', unit: 'box', implied: false })
  })

  test('QTY-08 duals, dozens and compound units', () => {
    table({ كيلوين: '2 kg', علبتين: '2 box', 'علبتين اتنين': '2 box', دستة: '1 dozen', 'نص دستة': '0.5 dozen', دستتين: '2 dozen', '٣ علب': '3 box', 'تلت علب': '3 box', 'كيلو و٢٠٠ جرام': '1.2 kg', 'دستة و٣ حبات': '1.25 dozen' })
  })

  test('QTY-09 a range is a range, in words or digits, and shares its unit', () => {
    table({ 'من ٣ ل ٥': '3..5', '٣-٥': '3..5', '٣ – ٥ كيلو': '3 kg..5 kg', 'من تلاتة لخمسة كيلو': '3 kg..5 kg', 'من كيلو لاتنين': '1 kg..2 kg', 'بين ٣ و٥': '3..5', '3 الى 5': '3..5' })
  })

  test('QTY-10 an estimate is flagged and never becomes a value', () => {
    table({ 'حوالي ٥ كيلو': '~5 kg', '٥ كيلو تقريبا': '~5 kg', 'كام كيلو': '~? kg', كام: '~?', 'تلاتة أربعة كيلو': '~3 kg..4 kg', '٣ على الأقل': '~3', 'في حدود عشرين': '~20', 'أكتر من ٣ كيلو': '~3 kg', '.5 كيلو': '0.5 kg', '٫٢٥ كيلو': '0.25 kg' })
    expect(parseQuantity('حوالي ٥ كيلو').quantity).toBeNull()
  })

  test('QTY-11 an ambiguity returns its readings and chooses none', () => {
    table({
      'ألف ونص': '? 1500 | 1000.5', 'تلت كيلو': '? 1/3 kg | 3 kg', 'تمن كيلو': '? 0.125 kg | 8 kg', '1,5 كيلو': '? 1.5 kg', '1,250': '? 1.250 | 1250'.replace('1.250', '1.25'), '٣ أو ٤': '? 3 | 4',
      'مية خمسين': '? 150', '٥-٣': '? 3..5', 'عشرين وخمسة': '? 25 | 20', '10 000': '? 10000',
    })
    expect(parseQuantity('ألف ونص').quantity).toBeNull()
  })

  test('QTY-12 what is not a quantity is an error that says where and how to fix it', () => {
    table({ '': 'empty', '   ': 'empty', صباح: 'no-quantity', '-5': 'negative', '1.2.3': 'invalid-number', '٣ كيلو طماطم': 'unexpected-text' })
    const r = parseQuantity('٣ كيلو طماطم')
    expect('٣ كيلو طماطم'.slice(r.error?.start, r.error?.end)).toBe('طماطم')
    expect(r.candidates.map(showReading)).toEqual(['3 kg'])
    expect(r.error?.fix.ar).toContain('findQuantities')
  })

  test('QTY-13 tashkeel, tatweel, bidi controls and Persian letters do not change the reading', () => {
    table({ 'خَمْسَة': '5', 'كيـــلو': '1 kg', '\u202b٣ كيلو\u202c': '3 kg', '٣\u200f كيلو': '3 kg', '۳ کیلو': '3 kg', 'ﺧﻤﺴﺔ': '5' })
  })

  test('QTY-14 a unit of your own is read before the built-in ones', () => {
    const units = [{ id: 'tray', dimension: 'count', factor: 30, forms: ['كرتونة بيض', 'صينية'], dual: ['صينيتين'] }]
    expect(parseQuantity('صينيتين', { units }).quantity).toMatchObject({ decimal: '2', unit: 'tray' })
    expect(convertValue(rational(2), 'tray', 'piece', units)).toEqual(rational(60))
    expect(() => parseQuantity('٣', { units: [{ id: 'x', dimension: 'x', factor: 0.5, forms: ['x'] }] })).toThrow(/whole number/)
  })
})

describe('units and exactness', () => {
  test('QTY-22 a tray is a unit of its own, with its dual and its broken plural', () => {
    table({ 'صينية': '1 tray', 'صينيتين': '2 tray', '٣ صواني': '3 tray' })
    expect(convertValue(rational(1), 'tray', 'piece')).toBeNull()
  })

  test('QTY-15 conversions are exact and exist only inside one dimension', () => {
    expect(convertValue(rational(3, 2), 'kg', 'g')).toEqual(rational(1500))
    expect(convertValue(rational(1, 3), 'dozen', 'piece')).toEqual(rational(4))
    expect(convertValue(rational(1), 'carton', 'piece')).toBeNull()
    expect(convertValue(rational(1), 'kg', 'l')).toBeNull()
  })

  test('QTY-16 a value is a JSON-safe rational in lowest terms and never a float', () => {
    expect(rational(6, -4)).toEqual({ num: '-3', den: '2' })
    expect(compareRational(rational(1, 3), rational(33333, 100000))).toBe(1)
    const q = parseQuantity('تلات كيلو وتلت').quantity as Quantity
    expect(JSON.parse(JSON.stringify(q))).toEqual(q)
    expect(q.value).toEqual({ num: '10', den: '3' })
    expect(q.decimal).toBeNull()
  })
})

describe('inside a longer text', () => {
  test('QTY-17 findQuantities reports the exact place of each quantity', () => {
    const text = 'هات كيلوين طماطم ونص كيلو خيار وحوالي ٣ علب شاي'
    const found = findQuantities(text)
    expect(found.map((f) => f.text)).toEqual(['كيلوين', 'نص كيلو', 'حوالي ٣ علب'])
    expect(found.map((f) => f.status)).toEqual(['valid', 'valid', 'approximate'])
    for (const f of found) expect(text.slice(f.start, f.end)).toBe(f.text)
  })
})

describe('saying it back', () => {
  test('QTY-18 toSpeech agrees the noun with the number in both registers', () => {
    const say = (n: number, unit: string, dialect: 'standard' | 'egyptian'): string => toSpeech({ value: rational(n), unit }, { dialect })
    expect([1, 2, 3, 11, 25, 100].map((n) => say(n, 'box', 'standard'))).toEqual(['علبة', 'علبتان', 'ثلاث علب', 'إحدى عشرة علبة', 'خمس وعشرون علبة', 'مئة علبة'])
    expect([1, 2, 3, 11, 25, 100].map((n) => say(n, 'box', 'egyptian'))).toEqual(['علبة', 'علبتين', 'تلات علب', 'حداشر علبة', 'خمسة وعشرين علبة', 'مية علبة'])
    expect(say(5, 'kg', 'standard')).toBe('خمسة كيلوغرامات')
  })

  test('QTY-19 what words would leave unclear is written in digits', () => {
    expect(toSpeech({ value: rational(2001, 2), unit: null })).toBe('1000.5')
    expect(toSpeech({ value: rational(47, 20), unit: 'kg' }, { dialect: 'egyptian', numerals: 'arab' })).toBe('٢٫٣٥ كيلو')
    expect(() => toSpeech({ value: rational(1), unit: 'رطل' })).toThrow(/unknown unit/)
  })

  test('QTY-20 property (seed 20261223, 4000 cases): parseQuantity reads back exactly what toSpeech says', () => {
    const rnd = mulberry32(20261223)
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)] as T
    let inWords = 0
    for (let i = 0; i < 4000; i++) {
      const whole = Math.floor(rnd() * 10 ** pick([1, 2, 3, 5, 7, 11]))
      const [n, d] = pick([[0, 1], [0, 1], [1, 2], [1, 4], [3, 4], [1, 3], [2, 3], [1, 8], [7, 20], [5, 7]] as const)
      const value = rational(BigInt(whole) * BigInt(d) + BigInt(n), d)
      const unit = pick([null, ...UNITS.map((u) => u.id)])
      const dialect = pick(['standard', 'egyptian'] as const)
      const said = toSpeech({ value, unit }, { dialect, numerals: pick(['latn', 'arab'] as const) })
      if (!/\d|[٠-٩]/.test(said)) inWords++
      const back = parseQuantity(said)
      expect({ said, value: back.quantity?.value, unit: back.quantity?.unit }).toEqual({ said, value, unit })
    }
    expect(inWords).toBeGreaterThan(2500)
  })

  test('QTY-21 property (seed 77, 2000 cases): random Unicode never throws and every span is a slice of the input', () => {
    const rnd = mulberry32(77)
    const pool = ['٣', '5', '۷', ' ', ' ', '\n', 'كيلو', 'ونص', 'إلا', 'ربع', 'ألف', 'و', 'ل', '-', '/', ',', '.', '\u200f', '\u202e', '\u0651', 'ـ', '😀', '\ud83d', 'ﻻ', '½', 'x', 'تلت', 'خمسة']
    for (let i = 0; i < 2000; i++) {
      let text = ''
      for (let k = Math.floor(rnd() * 14); k >= 0; k--) text += rnd() < 0.15 ? String.fromCharCode(Math.floor(rnd() * 0xffff)) : pool[Math.floor(rnd() * pool.length)]
      parseQuantity(text)
      let last = 0
      for (const f of findQuantities(text)) {
        expect(text.slice(f.start, f.end)).toBe(f.text)
        expect(f.start).toBeGreaterThanOrEqual(last)
        expect(f.end).toBeGreaterThan(f.start)
        last = f.end
      }
    }
  })
})
