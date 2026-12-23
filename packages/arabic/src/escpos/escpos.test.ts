import { expect, test } from 'vitest'
import { visualOrder } from '../bidi'
import { add, compare, money, sum, toDecimalString, type Money } from '../money'
import { CODE_PAGES, RECEIPT_COLUMNS, ReceiptError, cellWidth, codepageSupport, encodeEscPos, formatRate, lineTotals, receiptTotals, renderReceiptText, settlement, taxTotals, type ReceiptDocument, type ReceiptLine } from './index'
import { codePage } from './codepages'

const egp = (minor: number) => money(minor, 'EGP')
const show = (m: Money) => toDecimalString(m)

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const RECEIPT: ReceiptDocument = {
  store: { name: 'مقهى الركن', lines: ['هاتف 0100 123 4567'] },
  number: 'INV-2026/0042',
  meta: [{ label: 'الكاشير', value: 'أحمد Khaled' }],
  lines: [
    { name: 'قهوة تركي', quantity: 2, unitPrice: egp(3500) },
    { name: 'Pepsi 330ml', unitPrice: egp(1500), taxRate: null },
    { name: 'سندوتش Club كبير بالدجاج والجبنة والخضار الطازجة', quantity: 3, unitPrice: egp(125050), discount: 10 },
    { name: 'جبنة رومي', quantity: '0.750', unit: 'كجم', unitPrice: egp(28000) },
  ],
  discount: 5,
  tax: { rate: 14 },
  payments: [{ label: 'نقدًا', amount: egp(500000) }],
  footer: ['شكرًا لزيارتكم!'],
}

/** Counts cells without the module: marks and format characters are nothing, everything else in these tests is one. */
const naiveWidth = (text: string) => [...text].filter((ch) => !/[\p{M}\p{Cf}]/u.test(ch)).length

test('ESC-01 the README snippet: a receipt becomes 48-cell lines and CP864 bytes with a report', () => {
  const lines = renderReceiptText({ store: { name: 'مقهى الركن' }, lines: [{ name: 'قهوة', quantity: 2, unitPrice: money(3500, 'EGP') }], tax: { rate: 14 } })
  const { bytes, unsupported } = encodeEscPos(lines)
  expect(new Set(lines.map(naiveWidth))).toEqual(new Set([48]))
  expect([...bytes.slice(0, 2)]).toEqual([0x1b, 0x40])
  expect(bytes.filter((b) => b === 0x0a)).toHaveLength(lines.length)
  // «الإجمالي» is the one word here with a letter the page lacks: لإ is printed لا, and said so.
  expect(unsupported).toEqual(['\ufef9'])
})

test('ESC-02 line totals are exact: quantity × price for whole, fractional and typed-in-Arabic quantities', () => {
  expect(show(lineTotals({ name: 'x', quantity: 3, unitPrice: egp(1050) }).total)).toBe('31.50')
  expect(show(lineTotals({ name: 'x', quantity: '0.750', unitPrice: egp(18000) }).total)).toBe('135.00')
  expect(show(lineTotals({ name: 'x', unitPrice: egp(999) }).total)).toBe('9.99')
  // 0.1 × 3 in floats is 0.30000000000000004
  expect(show(lineTotals({ name: 'x', quantity: '0.1', unitPrice: money(300, 'KWD') }).total)).toBe('0.030')
  expect(show(lineTotals({ name: 'x', quantity: '0.335', unitPrice: egp(100) }).total)).toBe('0.34')
  expect(show(lineTotals({ name: 'x', quantity: '0.335', unitPrice: egp(100) }, { rounding: 'down' }).total)).toBe('0.33')
})

test('ESC-03 a line discount is a percentage or an amount and leaves the gross visible', () => {
  const tenth = lineTotals({ name: 'x', quantity: 3, unitPrice: egp(125050), discount: 10 })
  expect([tenth.gross, tenth.discount!, tenth.total].map(show)).toEqual(['3751.50', '375.15', '3376.35'])
  const fixed = lineTotals({ name: 'x', unitPrice: egp(5000), discount: egp(1250) })
  expect(show(fixed.total)).toBe('37.50')
})

test('ESC-04 tax is grouped by rate, computed once per group, and the receipt discount is shared exactly', () => {
  const totals = receiptTotals(RECEIPT)
  expect(show(totals.subtotal)).toBe('3671.35')
  expect(show(totals.discount!)).toBe('183.57')
  expect(totals.taxes.map((g) => [g.rate, show(g.net), show(g.tax)])).toEqual([
    [14, '3473.53', '486.29'],
    [null, '14.25', '0.00'],
  ])
  expect(show(totals.gross)).toBe('3974.07')
})

test('ESC-05 equal rates written differently are one group, and tax-inclusive prices keep the total', () => {
  const lines: ReceiptLine[] = [
    { name: 'a', unitPrice: egp(5750), taxRate: 15 },
    { name: 'b', unitPrice: egp(5750), taxRate: '15.0' },
    { name: 'c', unitPrice: egp(11500), taxRate: [15, 100] },
  ]
  const totals = receiptTotals({ store: { name: 's' }, lines, tax: { rate: 15, amountIs: 'gross' } })
  expect(totals.taxes).toHaveLength(1)
  expect([totals.net, totals.tax, totals.gross].map(show)).toEqual(['200.00', '30.00', '230.00'])
})

test('ESC-06 no stated rate means no tax rows: a rate is never assumed', () => {
  const totals = receiptTotals({ store: { name: 's' }, lines: [{ name: 'a', unitPrice: egp(1000) }] })
  expect(totals.taxes).toEqual([])
  expect(show(totals.tax)).toBe('0.00')
  expect(show(totals.gross)).toBe('10.00')
})

test('ESC-07 seed 20261401: 600 random receipts reconcile to the minor unit against a BigInt model', () => {
  const random = mulberry32(20261401)
  const int = (max: number) => Math.floor(random() * max)
  for (let run = 0; run < 600; run++) {
    const lines = Array.from({ length: 1 + int(8) }, (): ReceiptLine => ({ name: 'x', quantity: random() < 0.5 ? 1 + int(9) : `${int(5)}.${String(1 + int(998)).padStart(3, '0')}`, unitPrice: egp(1 + int(500000)), taxRate: [14, 5, null, undefined][int(4)] }))
    const discount = random() < 0.5 ? undefined : int(60)
    const receipt: ReceiptDocument = { store: { name: 's' }, lines, tax: { rate: 14, amountIs: random() < 0.5 ? 'net' : 'gross' }, ...(discount === undefined ? {} : { discount }) }
    const totals = receiptTotals(receipt)
    // Model: scaled BigInt products rounded half up.
    const model = lines.reduce((acc, l) => {
      const [whole, part = ''] = String(l.quantity).split('.')
      const q = BigInt(whole + part.padEnd(3, '0'))
      return acc + (q * BigInt(l.unitPrice.minor) * 2n + 1000n) / 2000n
    }, 0n)
    expect(BigInt(totals.subtotal.minor)).toBe(model)
    expect(compare(add(totals.net, totals.tax), totals.gross)).toBe(0)
    expect(compare(sum(totals.taxes.length ? totals.taxes.map((g) => g.gross) : [totals.gross]), totals.gross)).toBe(0)
    const off = BigInt(totals.discount?.minor ?? 0)
    const priced = receipt.tax!.amountIs === 'gross' ? totals.gross : totals.net
    expect(BigInt(priced.minor)).toBe(model - off)
  }
})

test('ESC-08 given totals are shown as they are, but only if they add up', () => {
  const good = { ...taxTotals([{ amount: egp(10000), rate: 14 }]), subtotal: egp(10000), discount: null }
  expect(receiptTotals({ store: { name: 's' }, lines: [], totals: good })).toBe(good)
  const bad = { ...good, gross: egp(11401) }
  expect(() => receiptTotals({ store: { name: 's' }, lines: [], totals: bad })).toThrowError(ReceiptError)
})

test('ESC-09 errors say what is wrong and how to fix it in both languages', () => {
  const codeOf = (run: () => unknown) => {
    try {
      run()
    } catch (error) {
      expect(error).toBeInstanceOf(ReceiptError)
      const e = error as ReceiptError
      expect(e.messages.ar + e.fix.ar).toMatch(/[\u0621-\u064a]/)
      return e.code
    }
    return null
  }
  expect(codeOf(() => receiptTotals({ store: { name: 's' }, lines: [] }))).toBe('receipt/no-currency')
  expect(codeOf(() => renderReceiptText(RECEIPT, { columns: 40 as never }))).toBe('receipt/invalid-columns')
  expect(codeOf(() => encodeEscPos([], { codepage: 'cp720' as never }))).toBe('receipt/unknown-codepage')
  expect(codeOf(() => encodeEscPos([], { codepageNumber: 256 }))).toBe('receipt/invalid-byte')
  expect(codeOf(() => encodeEscPos([], { replacement: '؟' }))).toBe('receipt/invalid-byte')
  const mixed: ReceiptDocument = { store: { name: 's' }, discount: 5, tax: { rate: 14 }, lines: [{ name: 'a', unitPrice: egp(1000) }, { name: 'b', unitPrice: egp(-500), taxRate: null }] }
  expect(codeOf(() => receiptTotals(mixed))).toBe('receipt/discount-with-returns')
  expect(show(receiptTotals({ store: { name: 's' }, lines: [], currency: 'SAR' }).gross)).toBe('0.00')
})

test('ESC-10 change and balance due come from the payments', () => {
  const paid = (minor: number) => settlement({ payments: [{ label: 'نقدًا', amount: egp(minor) }] }, egp(1000))
  expect(show(paid(1500)!.change!)).toBe('5.00')
  expect(show(paid(400)!.due!)).toBe('6.00')
  expect(paid(1000)).toMatchObject({ change: null, due: null })
  expect(settlement({}, egp(1000))).toBeNull()
})

test('ESC-11 a rate prints with its sign in one isolate, in the asked digits', () => {
  expect(formatRate(14)).toBe('\u206614%\u2069')
  expect(formatRate('2.5', { numerals: 'arab' })).toBe('\u2066٢٫٥٪\u2069')
  expect(formatRate([1, 40])).toBe('\u20662.5%\u2069')
  expect(formatRate([1, 3])).toBe('\u2066≈33.3333%\u2069')
})

test('ESC-12 widths count what is printed: tashkeel, surrogates, lam-alef, wide and invisible characters', () => {
  expect(cellWidth('مُحَمَّد')).toBe(4)
  expect(cellWidth('سلام')).toBe(4)
  expect(cellWidth('سلام', { shaping: true })).toBe(3)
  expect(cellWidth('\u2066INV-1\u2069')).toBe(5)
  expect(cellWidth('☕')).toBe(2)
  expect(cellWidth('👨‍👩‍👧')).toBe(2)
  expect(cellWidth('中')).toBe(2)
  expect(cellWidth('')).toBe(0)
})

test('ESC-13 every line is exactly the asked width, for each column count, language, digit system and mode', () => {
  for (const columns of RECEIPT_COLUMNS)
    for (const language of ['ar', 'en'] as const)
      for (const numerals of ['latn', 'arab'] as const)
        for (const shaping of [true, false])
          for (const visual of [true, false]) {
            const lines = renderReceiptText(RECEIPT, { columns, language, numerals, shaping, visualOrder: visual, words: true })
            expect(lines.map(naiveWidth), JSON.stringify({ columns, language, numerals, shaping, visual })).toEqual(lines.map(() => columns))
          }
})

test('ESC-14 an Arabic line has the name at the right and the amount at the left; an English one the reverse', () => {
  const line = (language: 'ar' | 'en') => renderReceiptText(RECEIPT, { language }).find((l) => l.includes('Pepsi'))!
  expect(line('ar')).toMatch(/^15\.00 +15\.00 +1 +Pepsi 330ml$/)
  expect(line('en')).toMatch(/^Pepsi 330ml +1 +15\.00 +15\.00$/)
})

test('ESC-15 columns line up: the amount column ends in one place whatever the name is written in', () => {
  const rows = renderReceiptText(RECEIPT, { shaping: false }).filter((l) => /^[\d,]+\.\d\d +[\d,]+\.\d\d /.test(l))
  expect(rows).toHaveLength(4)
  // The amount is flush with the line's end (the left edge); the price column starts in one cell for all.
  expect(new Set(rows.map((l) => /^[\d,.]+ +/.exec(l)![0].length)).size).toBe(1)
})

test('ESC-16 on 32 columns the figures go under the name, and an identifier is never reordered', () => {
  const lines = renderReceiptText(RECEIPT, { columns: 32 })
  const at = lines.findIndex((l) => l.includes('Pepsi'))
  expect(lines[at]).toMatch(/^ +Pepsi 330ml$/)
  expect(lines[at + 1]).toMatch(/^15\.00 +15\.00 × 1$/)
  expect(lines.some((l) => l.startsWith('INV-2026/0042 '))).toBe(true)
  // A Latin unit stays with its number: «2 kg × 35.00» must not become «kg × 35.00 2».
  const kg = renderReceiptText({ store: { name: 'محل' }, lines: [{ name: 'رز', quantity: 2, unit: 'kg', unitPrice: egp(3500) }] }, { columns: 32 })
  expect(kg.some((l) => /35\.00 × 2\u00a0kg$/.test(l))).toBe(true)
})

test('ESC-17 seed 20261402: in 500 random receipts the logical lines, once ordered by UAX #9, are the visual lines', () => {
  const random = mulberry32(20261402)
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T
  const WORDS = ['قهوة', 'Latte', 'شاي بالنعناع', 'Coca-Cola', '330ml', '٣ قطع', '(كبير)', 'C++', 'مُحَمَّد', 'أ/ب', '#5', 'لا', '12%', 'إكسترا', '-', '"XL"']
  const text = () => Array.from({ length: 1 + Math.floor(random() * 6) }, () => pick(WORDS)).join(' ')
  for (let run = 0; run < 500; run++) {
    const receipt: ReceiptDocument = {
      store: { name: text() },
      meta: [{ label: text(), value: text() }],
      lines: [{ name: text(), quantity: 1 + Math.floor(random() * 20), unitPrice: egp(1 + Math.floor(random() * 9999999)), note: text() }],
      tax: { rate: pick([14, '2.5']) },
    }
    const options = { columns: pick(RECEIPT_COLUMNS), language: pick(['ar', 'en'] as const), numerals: pick(['latn', 'arab'] as const), shaping: random() < 0.5 }
    const seen = renderReceiptText(receipt, { ...options, visualOrder: true })
    const logical = renderReceiptText(receipt, { ...options, visualOrder: false })
    expect(logical.map((l) => visualOrder(l, options.language === 'ar' ? 'rtl' : 'ltr'))).toEqual(seen)
  }
})

test('ESC-18 long text breaks at spaces, a word longer than the line is cut between letters, never inside لا', () => {
  const long = 'https://example.com/receipts/2026/12/23/0042/verification-code'
  const lines = renderReceiptText({ store: { name: 'س' }, lines: [], currency: 'EGP', footer: [long, 'لا'.repeat(40)] }, { columns: 32 })
  expect(lines.map((l) => l.trim()).join('')).toContain(long)
  expect(lines.map(naiveWidth).every((w) => w === 32)).toBe(true)
  // Unshaped lines of the same text: every lam keeps its alef.
  const plain = renderReceiptText({ store: { name: 'س' }, lines: [], currency: 'EGP', footer: ['ب' + 'لا'.repeat(40)] }, { columns: 32, shaping: false, visualOrder: false })
  for (const l of plain) expect(l.replace(/[\u200f ]/g, '')).not.toMatch(/ل$/)
})

test('ESC-19 text cannot carry a printer command, a line break or a direction override', () => {
  const hostile: ReceiptDocument = { store: { name: 'محل\u202e\n\u001b@\u001dV0' }, lines: [{ name: 'a\u0007b\tc', unitPrice: egp(100) }] }
  const lines = renderReceiptText(hostile)
  expect(lines.join('')).not.toMatch(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e]/)
  const raw = encodeEscPos(['x\u001bp0\ny'], { initialize: false })
  expect([...raw.bytes]).toEqual([...'xp0y'].map((c) => c.charCodeAt(0)).concat(0x0a))
  expect(raw.issues.map((i) => [i.kind, i.codePoint])).toEqual([
    ['dropped', 'U+001B'],
    ['dropped', 'U+000A'],
  ])
})

test('ESC-20 the windows-1256 table is the platform decoder, byte by byte', () => {
  const decoder = new TextDecoder('windows-1256')
  for (let byte = 0; byte < 256; byte++) expect(codePage('windows-1256').decode[byte], `byte ${byte.toString(16)}`).toBe(decoder.decode(Uint8Array.of(byte)).codePointAt(0))
})

test('ESC-21 the cp864 table: known bytes, unassigned bytes, and no character twice', () => {
  const { decode, encode } = codePage('cp864')
  const at = (byte: number) => decode[byte]
  // From the published table: ٪ ٠ ٩ ، ؟ ﻻ ﺍ ﻳ ـ
  expect([0x25, 0xb0, 0xb9, 0xac, 0xbf, 0x9d, 0xc7, 0xea, 0xe0].map(at)).toEqual([0x066a, 0x0660, 0x0669, 0x060c, 0x061f, 0xfefb, 0xfe8d, 0xfef3, 0x0640])
  expect(decode.flatMap((cp, byte) => (cp === null ? [byte] : []))).toEqual([0x9b, 0x9c, 0x9f, 0xa6, 0xa7, 0xff])
  expect(encode.size).toBe(250)
  expect(encode.has(0x25)).toBe(false)
})

test('ESC-22 «محمد» on cp864: the joined shapes, with the missing ones replaced by the nearest and reported', () => {
  const { bytes, issues, faithful } = encodeEscPos(['\ufee3\ufea4\ufee4\ufeaa'], { initialize: false })
  // ﻣ exact, ﺤ (medial) → ﺣ, ﻤ → ﻣ, ﺪ (final) → ﺩ
  expect([...bytes]).toEqual([0xe5, 0xcd, 0xe5, 0xcf, 0x0a])
  expect(issues.map((i) => [i.kind, i.column, i.printed])).toEqual([
    ['shape', 1, '\ufea3'],
    ['shape', 2, '\ufee3'],
    ['shape', 3, '\ufea9'],
  ])
  expect(faithful).toBe(true)
})

test('ESC-23 windows-1256 takes plain letters exactly and folds presentation forms back to their letter', () => {
  const plain = encodeEscPos(['محمد ١٢٫٥٠ گ'], { codepage: 'windows-1256', initialize: false })
  expect(new TextDecoder('windows-1256').decode(plain.bytes)).toBe('محمد 12.50 گ\n')
  expect(plain.unsupported).toEqual([])
  const shaped = encodeEscPos(['\ufee3\ufea4\ufee4\ufeaa \ufefb'], { codepage: 'windows-1256', initialize: false })
  // One character cannot become two without moving the columns: the ligature is reported instead.
  expect(new TextDecoder('windows-1256').decode(shaped.bytes)).toBe('محمد ?\n')
  expect(shaped.unsupported).toEqual(['\ufefb'])
})

test('ESC-24 the support table of the README is what the encoder does', () => {
  const row = (char: string) => CODE_PAGES.map((page) => codepageSupport(char, page))
  expect(row('A')).toEqual(['exact', 'exact'])
  expect(row('ب')).toEqual(['shape', 'exact'])
  expect(row('\ufe91')).toEqual(['exact', 'shape'])
  expect(row('\ufe92')).toEqual(['shape', 'shape'])
  expect(row('\ufefb')).toEqual(['exact', 'unsupported'])
  expect(row('\ufef9')).toEqual(['spelling', 'unsupported'])
  expect(row('إ')).toEqual(['spelling', 'exact'])
  expect(row('أ')).toEqual(['shape', 'exact'])
  expect(row('٣')).toEqual(['exact', 'symbol'])
  expect(row('۳')).toEqual(['symbol', 'symbol'])
  expect(row('٫')).toEqual(['symbol', 'symbol'])
  expect(row('%')).toEqual(['symbol', 'exact'])
  expect(row('،')).toEqual(['exact', 'exact'])
  expect(row('×')).toEqual(['exact', 'exact'])
  expect(row('\u064e')).toEqual(['dropped', 'exact'])
  expect(row('\u0651')).toEqual(['exact', 'exact'])
  expect(row('پ')).toEqual(['unsupported', 'exact'])
  expect(row('ڤ')).toEqual(['unsupported', 'unsupported'])
  expect(row('€')).toEqual(['unsupported', 'exact'])
  expect(row('é')).toEqual(['spelling', 'exact'])
  expect(row('ø')).toEqual(['unsupported', 'unsupported'])
  expect(row('☕')).toEqual(['unsupported', 'unsupported'])
})

test('ESC-25 every letter of the Arabic alphabet in every shape reaches cp864; only إ and its lam-alef change spelling', () => {
  const spelled: string[] = []
  for (let cp = 0xfe80; cp <= 0xfefc; cp++) {
    const char = String.fromCodePoint(cp)
    const kind = codepageSupport(char, 'cp864')
    expect(kind, `U+${cp.toString(16)}`).not.toBe('unsupported')
    if (kind === 'spelling') spelled.push(char)
  }
  expect(spelled).toEqual(['\ufe87', '\ufe88', '\ufef9', '\ufefa'])
})

test('ESC-26 decimal mark beside digits: a comma with Arabic-Indic digits on cp864, a point with Latin digits on windows-1256', () => {
  const decode = (text: string, codepage: (typeof CODE_PAGES)[number]) => [...encodeEscPos([text], { codepage, initialize: false }).bytes.slice(0, -1)].map((b) => String.fromCodePoint(codePage(codepage).decode[b]!)).join('')
  expect(decode('١\u202f٢٥٠٫٥٠', 'cp864')).toBe('١\u00a0٢٥٠,٥٠')
  expect(decode('١\u202f٢٥٠٫٥٠', 'windows-1256')).toBe('1\u00a0250.50')
})

test('ESC-27 commands: reset by default, the page number only when given, a cut only when asked', () => {
  expect([...encodeEscPos([]).bytes]).toEqual([0x1b, 0x40])
  expect([...encodeEscPos(['a'], { codepageNumber: 37, cut: true }).bytes]).toEqual([0x1b, 0x40, 0x1b, 0x74, 37, 0x61, 0x0a, 0x1d, 0x56, 0x42, 0x00])
})

test('ESC-28 an emoji sequence is one report and one replacement, and direction marks are kept only when asked', () => {
  const family = encodeEscPos(['a👨‍👩‍👧b'], { initialize: false })
  // Two cells in the layout, two on paper: the replacement is followed by a space.
  expect(String.fromCharCode(...family.bytes)).toBe('a? b\n')
  expect(family.issues).toHaveLength(1)
  expect([...encodeEscPos(['\u200fا\u200f'], { codepage: 'windows-1256', initialize: false }).bytes]).toEqual([0xc7, 0x0a])
  expect([...encodeEscPos(['\u200fا\u200f'], { codepage: 'windows-1256', initialize: false, directionMarks: true }).bytes]).toEqual([0xfe, 0xc7, 0xfe, 0x0a])
})

test('ESC-29 seed 20261403: 1000 random strings never throw, and bytes = printable cells + reported replacements', () => {
  const random = mulberry32(20261403)
  const POOL = [...'ابتثجحخدذرزسشصضطظعغفقكلمنهوي', ...'أإآؤئةى', ...'ًٌَُِّْ', ...'٠١٢٣۴۵', ...'abc XYZ-.,%', '😀', 'گ', '\u200f', '\u001b', '\u202f']
  for (let run = 0; run < 1000; run++) {
    const text = Array.from({ length: Math.floor(random() * 40) }, () => POOL[Math.floor(random() * POOL.length)]).join('')
    for (const codepage of CODE_PAGES) {
      const { bytes, issues } = encodeEscPos([text], { codepage, initialize: false })
      const silent = [...text].filter((ch) => ch === '\u200f').length
      const dropped = issues.filter((i) => i.kind === 'dropped').length
      const wide = [...text].filter((ch) => ch === '😀').length
      expect(bytes.length).toBe([...text].length + wide - silent - dropped + 1)
      expect(bytes.slice(0, -1).every((b) => b >= 0x20)).toBe(true)
    }
  }
})

test('ESC-30 the total in words appears for a currency with known word forms and is left out for others', () => {
  const words = (currency: string) => renderReceiptText({ store: { name: 'س' }, lines: [{ name: 'ص', unitPrice: money(200, currency) }] }, { words: true, shaping: false, visualOrder: false }).join('\n')
  expect(words('EGP')).toContain('فقط جنيهان مصريان لا غير')
  expect(words('KWD')).not.toContain('فقط')
})

test('ESC-31 a 300-line receipt renders and encodes within a second', () => {
  const many: ReceiptDocument = { ...RECEIPT, lines: Array.from({ length: 300 }, (_, i) => ({ name: `صنف رقم ${i} Extra`, quantity: i + 1, unitPrice: egp(1999) })) }
  const start = performance.now()
  encodeEscPos(renderReceiptText(many))
  expect(performance.now() - start).toBeLessThan(1000)
})

test('ESC-32 lines keep their width when figures, units or replaced labels do not fit', () => {
  const huge: ReceiptDocument = { store: { name: 'س' }, lines: [{ name: 'حديد', quantity: '100000.500', unit: 'كيلوجرام', unitPrice: egp(125000000) }, { name: 'x', quantity: 2, unit: 'عبوة كبيرة جدًا من المقاس العائلي الكبير', unitPrice: egp(100) }] }
  for (const columns of RECEIPT_COLUMNS)
    for (const visual of [true, false]) {
      const lines = renderReceiptText(huge, { columns, visualOrder: visual })
      expect(lines.map(naiveWidth)).toEqual(lines.map(() => columns))
      expect(lines.join('\n')).toContain('125,000,625,000.00')
    }
  const labelled = renderReceiptText({ store: { name: 'س' }, lines: [{ name: 'x', unitPrice: egp(100) }] }, { labels: { item: 'اسم الصنف أو الخدمة المقدمة للعميل الكريم' } })
  expect(labelled.map(naiveWidth)).toEqual(labelled.map(() => 48))
})

test('ESC-33 figures that would touch the total move to their own line', () => {
  for (let minor = 1; minor < 1e13; minor *= 10) {
    const lines = renderReceiptText({ store: { name: 's' }, lines: [{ name: 'x', quantity: 2, unitPrice: egp(minor) }] }, { columns: 32, language: 'en' })
    const price = lines.find((l) => l.includes('×'))!
    expect(price, price).toMatch(/^2 × [\d,]+\.\d\d( +[\d,]+\.\d\d| +)$/)
  }
})

test('ESC-34 a replaced label cannot break a line', () => {
  const lines = renderReceiptText({ store: { name: 's' }, lines: [{ name: 'x', unitPrice: egp(100) }], tax: { rate: 14 } }, { language: 'en', labels: { item: 'It\nem', quantity: 'Q\tty\u202e' } })
  expect(lines.join('')).not.toMatch(/[\p{Cc}\u202e]/u)
  expect(lines.some((l) => l.startsWith('It em '))).toBe(true)
})

test('ESC-35 a discount on an order where everything is free is zero, not an error', () => {
  const lines: ReceiptLine[] = [{ name: 'a', unitPrice: egp(0) }, { name: 'b', unitPrice: egp(0), taxRate: null }]
  for (const discount of [10, egp(0)]) expect(show(receiptTotals({ store: { name: 's' }, lines, discount, tax: { rate: 14 } }).gross)).toBe('0.00')
})

test('ESC-36 the minus of a returned item is on the same side as the minus of its amount', () => {
  for (const unit of [undefined, 'كجم'])
    for (const columns of [32, 48] as const) {
      const row = (numerals: 'latn' | 'arab') => renderReceiptText({ store: { name: 's' }, lines: [{ name: 'x', quantity: '-1.5', ...(unit ? { unit } : {}), unitPrice: egp(100) }] }, { columns, numerals }).find((l) => /1\.00|١٫٠٠/.test(l))!
      expect(row('latn')).toContain('-1.5')
      expect(row('latn')).toMatch(/^-1\.50/)
      expect(row('arab')).toMatch(/^١٫٥٠-.*(?<!-)١٫٥-/)
    }
})

test('ESC-37 an emoji the page lacks does not move the columns after it', () => {
  const lines = renderReceiptText({ store: { name: 's' }, lines: [{ name: 'Coffee ☕', unitPrice: egp(100) }, { name: 'Tea', unitPrice: egp(100) }] }, { language: 'en' })
  const printed = String.fromCharCode(...encodeEscPos(lines, { initialize: false }).bytes).split('\n').slice(0, -1)
  expect(printed.map((l) => l.length)).toEqual(lines.map(() => 48))
  const report = encodeEscPos(['☕پ'], { initialize: false }).issues
  expect(report.map((i) => i.column)).toEqual([0, 2])
})

test('ESC-38 a total too large for words still prints in figures', () => {
  const lines = renderReceiptText({ store: { name: 's' }, lines: [{ name: 'x', unitPrice: money(10n ** 19n, 'EGP') }] }, { words: true, language: 'en' })
  expect(lines.find((l) => l.startsWith('Total'))!.replace(/[\u00a0 ]+/g, ' ')).toBe('Total EGP 100,000,000,000,000,000.00')
})

test('ESC-39 a range starts from the right and an ISO date reads in order, in the text a printer that does not reorder receives', () => {
  const lines = renderReceiptText({ store: { name: 'متجر' }, lines: [{ name: 'خبز', unitPrice: egp(500) }], footer: ['من ١٠-٢٠ يومًا', 'حتى ٢٠٢٦-١٢-٢٣ مساء', 'حتى 2026-12-23 مساء'] }, { visualOrder: true, shaping: false })
  for (const seen of ['٢٠-١٠', '٢٠٢٦-١٢-٢٣', '2026-12-23']) expect(lines.some((line) => line.includes(seen)), `${seen}\n${lines.join('\n')}`).toBe(true)
})
