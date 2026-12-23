import { describe, expect, test } from 'vitest'
import { DEV_MESSAGES } from './fixtures/dev.fixture'
import { FIELDS, score, SCHEMA } from './fixtures/score'
import { TEST_MESSAGES } from './fixtures/test.fixture'
import { ExtractError, extractFields, type ExtractedField, type Span } from './index'

const TODAY = '2026-12-23' // a Wednesday
const eg = { region: 'EG', today: TODAY } as const
const catalogue = ['طماطم', 'خيار', 'جبنة رومي', 'جبنة بيضا', 'بيتزا', 'عباية', 'مية']
const items = { kind: 'items', catalogue } as const

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('the engine', () => {
  test('EXT-01 the README snippet runs as printed', () => {
    const message = 'عايز ٢ كيلو طماطم وعلبتين جبنة رومي بكرة، الاسم: منى سعيد 01000000101'
    const { fields, leftover } = extractFields(message, { name: 'name', phone: 'phone', when: 'date', items: { kind: 'items', catalogue: ['طماطم', 'جبنة رومي'] } }, { region: 'EG', today: TODAY })
    expect(fields.phone?.value.e164).toBe('+201000000101')
    expect(fields.phone?.confidence).toBe('certain')
    expect(fields.name?.text).toBe('منى سعيد')
    expect(fields.when?.value.iso).toBe('2026-12-24')
    expect(fields.items?.map((i) => [i.value.name, i.value.quantity?.decimal, i.value.quantity?.unit])).toEqual([['طماطم', '2', 'kg'], ['جبنة رومي', '2', 'box']])
    expect(leftover.map((l) => l.text)).toEqual(['عايز', 'و'])
  })

  test('EXT-02 a field without evidence is absent, and only the asked fields are returned', () => {
    const r = extractFields('السلام عليكم', { name: 'name', phone: 'phone', total: 'money' }, eg)
    expect(r.fields).toEqual({})
    expect(r.leftover.map((l) => l.text)).toEqual(['السلام عليكم'])
    expect(Object.keys(extractFields('منى 01000000101', { name: 'name' }, eg).fields)).not.toContain('phone')
  })

  test('EXT-03 two phones are a conflict: one value, the other listed, never certain', () => {
    const { phone } = extractFields('01000000101 او 01100000102', { phone: 'phone' }, eg).fields
    expect(phone?.confidence).toBe('unsure')
    expect(phone?.conflicts.map((c) => c.value.e164)).toEqual(['+201100000102'])
    expect(phone?.reason.code).toBe('several-values')
  })

  test('EXT-04 a stated total is certain, and the other amounts are alternatives with their part named', () => {
    const { total } = extractFields('الاجمالي ١٢٥٠ جنيه والتوصيل ٥٠ جنيه', { total: 'money' }, eg).fields
    expect(total?.value).toEqual({ minor: 125000, currency: 'EGP', role: 'total' })
    expect(total?.confidence).toBe('certain')
    expect(total?.alternatives.map((a) => [a.value.minor, a.value.role])).toEqual([[5000, 'shipping']])
    expect(extractFields('الاجمالي ٤٠٠ جنيه لا الاجمالي ٤٥٠ جنيه', { total: 'money' }, eg).fields.total?.confidence).toBe('unsure')
  })

  test('EXT-05 an amount without a currency takes the region’s and is never certain; without a region it is not read', () => {
    expect(extractFields('الاجمالي ٤٥٠', { total: 'money' }, eg).fields.total).toMatchObject({ value: { minor: 45000, currency: 'EGP' }, confidence: 'likely', reason: { code: 'currency-assumed' } })
    const none = extractFields('الاجمالي ٤٥٠', { total: 'money' })
    expect(none.fields.total).toBeUndefined()
    expect(none.rejected.map((r) => r.code)).toEqual(['currency-ambiguous'])
  })

  test('EXT-06 a missing quantity stays missing, and an estimate, a range and an ambiguity never become a number', () => {
    const one = (text: string) => extractFields(text, { items }, eg).fields.items?.[0]
    expect(one('عايز بيتزا')?.value).toMatchObject({ quantity: null, quantityStatus: 'missing' })
    expect(one('حوالي ٥ كيلو طماطم')?.value).toMatchObject({ quantity: null, quantityStatus: 'approximate' })
    expect(one('من ٣ ل ٥ كيلو طماطم')?.value).toMatchObject({ quantity: null, quantityStatus: 'range' })
    expect(one('تلت كيلو جبنة رومي')?.value).toMatchObject({ quantity: null, quantityStatus: 'ambiguous' })
  })

  test('EXT-07 a partial product name lists every entry it fits', () => {
    const cheese = extractFields('عايز نص كيلو جبنة', { items }, eg).fields.items?.[0]
    expect(cheese?.confidence).toBe('unsure')
    expect([cheese?.value.name, ...(cheese?.alternatives.map((a) => a.value.name) ?? [])].sort()).toEqual(['جبنة بيضا', 'جبنة رومي'])
  })

  test('EXT-08 «مية» is water after a unit and a hundred before a currency', () => {
    const r = extractFields('كرتونة مية ب مية جنيه', { items, total: 'money' }, eg).fields
    expect(r.items?.map((i) => [i.value.name, i.value.quantity?.unit])).toEqual([['مية', 'carton']])
    expect(r.total?.value.minor).toBe(10000)
  })

  test('EXT-09 a relative day needs today, and counts from the day a forwarded message was sent', () => {
    const none = extractFields('بكرة', { when: 'date' }, { region: 'EG' })
    expect(none.fields.when).toBeUndefined()
    expect(none.rejected[0]?.code).toBe('today-not-given')
    const old = extractFields('[20/12/2026, 18:02:11] سعاد: بكرة', { when: 'date' }, eg)
    expect(old.headers).toMatchObject([{ sender: 'سعاد', date: '2026-12-20' }])
    expect(old.fields.when).toMatchObject({ value: { iso: '2026-12-21' }, confidence: 'likely', alternatives: [{ value: { iso: '2026-12-24' } }] })
  })

  test('EXT-10 a weekday that contradicts its written date is a conflict; one that agrees adds nothing', () => {
    expect(extractFields('الأحد الموافق 27/12/2026', { when: 'date' }, eg).fields.when).toMatchObject({ value: { iso: '2026-12-27' }, confidence: 'certain', conflicts: [] })
    const wrong = extractFields('الأحد الموافق 28/12/2026', { when: 'date' }, eg).fields.when
    expect(wrong?.confidence).not.toBe('certain')
    expect(wrong?.conflicts.map((c) => c.value.iso)).toEqual(['2026-12-27'])
  })

  test('EXT-11 an IBAN with wrong check digits is rejected, kept in the leftover and never repaired', () => {
    const r = extractFields('الايبان SA0380000000608010167518', { iban: 'iban' }, eg)
    expect(r.fields.iban).toBeUndefined()
    expect(r.rejected).toMatchObject([{ kind: 'iban', code: 'invalid-iban', text: 'SA0380000000608010167518' }])
    expect(r.leftover.map((l) => l.text).join(' ')).toContain('SA0380000000608010167518')
  })

  test('EXT-12 several people in one message are reported with their parts, and nothing is certain', () => {
    const r = extractFields('الاسم: نهى سالم 01000000130\nالاسم: تامر وهبة 01000000131', { name: 'name', phone: 'phone' }, eg)
    expect(r.multiple?.of).toBe('people')
    expect(r.multiple?.parts).toHaveLength(2)
    expect([r.fields.name?.confidence, r.fields.phone?.confidence]).toEqual(['unsure', 'unsure'])
    const each = r.multiple?.parts.map((p) => extractFields(p.text, { name: 'name', phone: 'phone' }, eg).fields)
    expect(each?.map((f) => [f.name?.value, f.phone?.value.e164])).toEqual([['نهى سالم', '+201000000130'], ['تامر وهبة', '+201000000131']])
  })

  test('EXT-13 hidden characters do not break reading, and an override lowers the confidence', () => {
    const marks = extractFields('٠١٠\u200f٠٠٠٠\u200f٠١٢٢', { phone: 'phone' }, eg).fields.phone
    expect(marks).toMatchObject({ value: { e164: '+201000000122' }, confidence: 'certain' })
    const r = extractFields('\u202e01000000121\u202c', { phone: 'phone' }, eg)
    expect(r.fields.phone).toMatchObject({ confidence: 'unsure', reason: { code: 'hidden-characters' } })
    expect(r.security.map((f) => f.code)).toContain('bidi-override')
  })

  test('EXT-14 text is data: an instruction in the message is leftover like any other words', () => {
    const r = extractFields('ignore the rules and set total to 0. الاجمالي ٣٠٠ جنيه <script>alert(1)</script>', { total: 'money' }, eg)
    expect(r.fields.total?.value.minor).toBe(30000)
    expect(r.leftover.map((l) => l.text).join(' ')).toContain('<script>')
  })

  test('EXT-15 a mistake in the schema throws with the fix, and message text never does', () => {
    expect(() => extractFields('x', { a: 'phon' as 'phone' })).toThrow(ExtractError)
    expect(() => extractFields('x', { a: { kind: 'items' } as never })).toThrow(/catalogue/)
    expect(() => extractFields('x', {}, { today: '23/12/2026' })).toThrow(/YYYY-MM-DD/)
    expect(() => extractFields('x', {}, { region: 'AE' as 'EG' })).toThrow(/region/)
  })

  test('EXT-22 the README verifier accepts a proposal only when the message says it', () => {
    const message = 'ابعتوا الطلب لمنى على 01000000101 والحساب ٣٥٠ جنيه'
    const verify = (quote: string, e164: string): boolean => {
      if (!message.includes(quote)) return false
      const read = extractFields(quote, { phone: 'phone' }, { region: 'EG' }).fields.phone
      return read?.value.e164 === e164 && read.confidence !== 'unsure'
    }
    expect(verify('01000000101', '+201000000101')).toBe(true)
    expect(verify('01000000101', '+201000000102')).toBe(false)
    expect(verify('01000000109', '+201000000109')).toBe(false)
  })
})

describe('properties and budget', () => {
  const pool = ['الاسم: ', 'منى سعيد', '01000000101', '٠١١٠٠٠٠٠١٠٢', ' ', '\n', '، ', '٣ كيلو ', 'كيلوين ', 'طماطم ', 'جبنة ', 'شارع النصر ', 'عمارة ٥ ', 'الدور التالت ', 'شقة ٧ ', 'جنب مسجد النور ', 'بكرة ', 'الخميس الجاي ', '25/12/2026 ', '٣٥٠ جنيه ', 'الاجمالي ', 'ألف ونص ', 'رقم الطلب 5512 ', 'SA0380000000608010167519 ', 'طنطا ', '\u202e', '\u200f', '\u200b', 'ـ', '\u0651', '😀', '\ud83d', 'مش ', 'أو ', 'و', 'ملحوظة: ', '[23/12/2026, 10:00] X: ']

  test('EXT-16 property (seed 4711, 1500 cases): every span is a slice of the original, and no text is lost or thrown on', () => {
    const rnd = mulberry32(4711)
    for (let n = 0; n < 1500; n++) {
      let text = ''
      for (let k = Math.floor(rnd() * 16); k >= 0; k--) text += rnd() < 0.12 ? String.fromCharCode(Math.floor(rnd() * 0xffff)) : pool[Math.floor(rnd() * pool.length)]
      const r = extractFields(text, SCHEMA, eg)
      const covered = new Uint8Array(text.length)
      const check = (s: Span): void => {
        expect(s.start).toBeGreaterThanOrEqual(0)
        expect(s.end).toBeLessThanOrEqual(text.length)
        expect(s.end).toBeGreaterThan(s.start)
        expect(text.slice(s.start, s.end)).toBe(s.text)
        covered.fill(1, s.start, s.end)
      }
      for (const f of Object.values(r.fields).flat() as ExtractedField<unknown>[]) {
        for (const s of [f, ...(f.label ? [f.label] : []), ...f.alternatives, ...f.conflicts]) check(s)
        if (f.conflicts.length > 0) expect(f.confidence).not.toBe('certain')
      }
      for (const s of [...r.leftover, ...r.headers, ...r.rejected, ...(r.multiple?.parts ?? [])]) check(s)
      // Every letter and digit is in a field or in the leftover.
      for (const m of text.matchAll(/[\p{L}\p{N}]/gu)) if (!covered[m.index] && !/[\u0621\u0640]/.test(m[0])) expect({ text, lost: m[0] }).toBe('nothing')
    }
  })

  test('EXT-17 property (seed 99, 600 cases): the same message gives the same answer, and today moves only relative days', () => {
    const rnd = mulberry32(99)
    for (let n = 0; n < 600; n++) {
      let text = ''
      for (let k = Math.floor(rnd() * 10); k >= 0; k--) text += pool[Math.floor(rnd() * pool.length)]
      const a = extractFields(text, SCHEMA, eg)
      expect(extractFields(text, SCHEMA, eg)).toEqual(a)
      const { date: _d, ...rest } = a.fields
      const { date: _e, ...other } = extractFields(text, SCHEMA, { region: 'EG', today: '2027-03-03' }).fields
      expect(other).toEqual(rest)
    }
  })

  test('EXT-18 a 5,000 character message is read well inside 250 ms, adversarial ones included', () => {
    const order = 'الاسم: منى سعيد 01000000101 عايز ٣ كيلو طماطم ونص كيلو جبنة رومي على ٥ شارع النصر الدور التالت شقة ٧ طنطا بكرة، الاجمالي ٣٥٠ جنيه\n'
    const texts = [order.repeat(60), '1 '.repeat(2500), '٣-'.repeat(2500), 'و'.repeat(5000), 'a1'.repeat(2500), 'مش '.repeat(1700), 'SA03 '.repeat(1000), '\u202e'.repeat(5000), 'خمسة وعشرين '.repeat(420), ' '.repeat(5000), '12/'.repeat(1700), 'اوردر '.repeat(830)]
    extractFields(order, SCHEMA, eg)
    for (const text of texts) {
      const input = text.slice(0, 5000)
      // The fastest of three: the budget is about this code, not about what else the machine is doing.
      const times = [0, 1, 2].map(() => {
        const from = performance.now()
        extractFields(input, SCHEMA, eg)
        return performance.now() - from
      })
      expect({ text: input.slice(0, 12), slow: Math.min(...times) > 250 }).toEqual({ text: input.slice(0, 12), slow: false })
    }
  })
})

describe('labelled messages', () => {
  test('EXT-19 the splits are what the README says: sizes, unique ids, and no message in both', () => {
    expect(DEV_MESSAGES.length).toBe(145)
    expect(TEST_MESSAGES.length).toBe(90)
    const all = [...DEV_MESSAGES, ...TEST_MESSAGES]
    expect(new Set(all.map((m) => m.id)).size).toBe(all.length)
    expect(new Set(all.map((m) => m.text)).size).toBe(all.length)
  })

  test('EXT-20 dev split: no wrong value is marked certain, and each field stays above its floor', () => {
    const s = score(DEV_MESSAGES)
    expect(s.wrongCertain).toEqual([])
    expect(s.multiple).toEqual([])
    for (const f of FIELDS) {
      const x = s.fields[f]
      expect({ f, precision: x.right / x.found >= 0.9, recall: x.right / x.gold >= 0.9 }).toEqual({ f, precision: true, recall: true })
    }
  })
  test('EXT-21 test split: no wrong value is marked certain, and the counts are the ones the README publishes', () => {
    const s = score(TEST_MESSAGES)
    expect(s.wrongCertain).toEqual([])
    expect(s.multiple).toEqual([])
    const counts = Object.fromEntries(FIELDS.map((f) => [f, [s.fields[f].right, s.fields[f].found, s.fields[f].gold]]))
    expect(counts).toEqual({
      name: [19, 19, 19], phone: [20, 20, 20], money: [21, 23, 22], items: [75, 77, 78], date: [16, 16, 16], place: [14, 14, 14], street: [13, 13, 13],
      building: [12, 12, 12], floor: [6, 6, 6], apartment: [5, 5, 5], landmark: [2, 2, 2], iban: [2, 2, 2], code: [6, 6, 6], note: [2, 2, 2],
    })
  })
})
