import * as reference from '@hayzo/arabic'
import { parseNumber } from '@hayzo/arabic/number'
import { counted } from '@hayzo/arabic/plural'
import { describe, expect, test } from 'vitest'
import { amountReadings, asciiDigits, dominantDir, foldForSearch, toArabicIndic, toExtended } from '../src/arabic.ts'
import { classifyField } from '../src/classify.ts'
import { countedPhrases, textIssues } from '../src/counts.ts'
import { decodePng, encodePng, inkLoss } from '../src/png.ts'
import { judgeFonts } from '../src/probes/rendering.ts'
import { keepOrder, parts, quote } from '../src/quote.ts'
import { isKnownSelector, RULES, selector } from '../src/rules.ts'
import { commaAsDecimal, compareValue, errorTextProblem, isDangerousLink, looksDangerous, PLANS, searchVariants } from '../src/values.ts'

function mulberry32(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('language helpers', () => {
  test('PRB-01 every rule id is unique, has both languages and belongs to its area', () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length)
    for (const r of RULES) {
      expect(r.id).toMatch(new RegExp(`^HZP-${r.area}-\\d{3}$`))
      for (const text of [r.title, r.fix]) {
        expect(text.en).toMatch(/[A-Za-z]/)
        expect(text.ar).toMatch(/\p{Script=Arabic}/u)
      }
    }
  })

  test('PRB-02 the local helpers agree with @hayzo/arabic on 600 seeded texts (seed 20261223)', () => {
    const random = mulberry32(20261223)
    const alphabet = [...'أإآابتةهىيمسل ABcd .,+', ...'0123456789', ...'٠١٢٣٤٥٦٧٨٩', ...'۰۱۲۳۴۵۶۷۸۹', '\u0640', '\u064e']
    for (let i = 0; i < 600; i++) {
      const text = Array.from({ length: 1 + Math.floor(random() * 14) }, () => alphabet[Math.floor(random() * alphabet.length)]!).join('')
      expect(asciiDigits(text)).toBe(reference.normalizeDigits(text).text)
      expect(dominantDir(text)).toBe(reference.dominantDir(text))
    }
    for (const [a, b] of [['أحمد', 'احمد'], ['ليلى', 'ليلي'], ['مكتبة', 'مكتبه'], ['مُحَمَّد', 'محمد']] as const) {
      expect(foldForSearch(a)).toBe(foldForSearch(b))
      expect(reference.matchText(b, a, { ...reference.DUPLICATE_CHECK, ignoreSpaces: false }).match).toBe(true)
    }
  })

  test('PRB-03 amountReadings reads what parseNumber reads, for 500 seeded amounts in three digit sets (seed 7)', () => {
    const random = mulberry32(7)
    for (let i = 0; i < 500; i++) {
      const value = `${Math.floor(random() * 1e6)}.${1 + Math.floor(random() * 98)}`.replace(/0$/, '1')
      for (const text of [value, toArabicIndic(value).replace('.', '٫'), toExtended(value).replace('.', '٫')]) {
        const parsed = parseNumber(text)
        if (parsed.canonical === null) continue
        expect(amountReadings(text)).toContain(parsed.canonical.replace(/^(\d+)\.0+$/, '$1'))
      }
    }
    expect(amountReadings('١٬٢٥٠٫٥٠')).toEqual(['1250.5'])
    expect(amountReadings('1.250,50')).toEqual(['1250.5'])
    expect(amountReadings('1,250')).toEqual(['1250', '1.25'])
    expect(amountReadings('1,250.50 ج.م')).toEqual(['1250.5'])
    expect(amountReadings('NaN')).toEqual([])
  })

  test('PRB-04 compareValue accepts another spelling of the same value and nothing else', () => {
    expect(compareValue('amount', '1,250.50', '1250.5')).toBe('same')
    expect(compareValue('amount', '12505', '1250.5')).toBe('different')
    expect(compareValue('amount', '', '1250.5')).toBe('empty')
    expect(compareValue('phone', '+20 101 234 5678', '01012345678')).toBe('same')
    expect(compareValue('phone', '0101234567', '01012345678')).toBe('different')
    expect(compareValue('date', '2026-12-23', '23/12/2026')).toBe('same')
    expect(compareValue('iban', 'EG38 0019 0005 0000 0000 2631 8000 2', 'EG380019000500000000263180002')).toBe('same')
  })

  test('PRB-34 commaAsDecimal recognises 1,250.5 kept as 1.25 and no other loss', () => {
    for (const [entered, held] of [['\u200f1,250.5\u00a0', '1.25'], ['1,250.5', '1.250'], ['1,250.5', '1.2505'], ['1,250.5', '1.2'], ['12,500', '12.5'], ['١٬٢٥٠٫٥', '1.25']] as const) expect(commaAsDecimal(entered, held), `${entered} ${held}`).toBe(true)
    for (const [entered, held] of [['1,250.5', '1250.5'], ['1,250.5', '1'], ['1,250.5', ''], ['1,250.5', '250.5'], ['1,250.5', '1.05'], ['1250.5', '1.25'], ['12,5', '12.5']] as const) expect(commaAsDecimal(entered, held), `${entered} ${held}`).toBe(false)
  })

  test('PRB-05 every trial of every plan means the same as its control', () => {
    for (const [kind, plan] of Object.entries(PLANS))
      for (const control of plan!.controls) for (const trial of plan!.trials(control)) expect(compareValue(kind as 'amount', trial.text, control), `${kind} ${control} ${trial.text}`).toBe('same')
  })

  test('PRB-06 fields are recognised from Arabic and English words, names, types and autocomplete', () => {
    const kind = (s: Parameters<typeof classifyField>[0]): string => classifyField(s).kind
    expect(kind({ label: 'المبلغ' })).toBe('amount')
    expect(kind({ label: 'Unit price' })).toBe('amount')
    expect(kind({ name: 'phoneNumber' })).toBe('phone')
    expect(kind({ label: 'رقم الجوال' })).toBe('phone')
    expect(kind({ placeholder: 'ابحث عن منتج' })).toBe('search')
    expect(kind({ label: 'الكمية' })).toBe('integer')
    expect(kind({ label: 'تاريخ الميلاد' })).toBe('date')
    expect(kind({ label: 'رقم الآيبان' })).toBe('iban')
    expect(kind({ label: 'الاسم الأول' })).toBe('name')
    expect(kind({ autocomplete: 'one-time-code' })).toBe('code')
    expect(kind({ type: 'password', label: 'المبلغ' })).toBe('password')
    expect(kind({ autocomplete: 'cc-number' })).toBe('card')
    expect(kind({ inputmode: 'decimal' })).toBe('amount')
    expect(kind({})).toBe('unknown')
  })

  test('PRB-07 buttons that save, pay, delete, send or log out are refused in both languages, and so is one without a name', () => {
    for (const label of ['حفظ', 'احفظ التغييرات', 'ادفع الآن', 'حذف الحساب', 'إرسال', 'تسجيل الخروج', 'إتمام الشراء', 'Save', 'Pay now', 'Delete', 'Send', 'Log out', 'Sign out', 'Submit', ''])
      expect(looksDangerous(label), label).toBe(true)
    for (const label of ['المزيد', 'القائمة', 'More', 'Details', 'الخيارات']) expect(looksDangerous(label), label).toBe(false)
    expect(isDangerousLink('/account/logout', 'خروج')).toBe(true)
    expect(isDangerousLink('/logout', '')).toBe(true)
    expect(isDangerousLink('/products', 'المنتجات')).toBe(false)
  })

  test('PRB-08 a search variant differs from the word and folds to the same key', () => {
    for (const word of ['أحمر', 'ليلى', 'علي', 'مدرسة', 'عَسَل', 'قميص', '20', '٢٠']) {
      const variants = searchVariants(word)
      expect(variants.length).toBeGreaterThan(0)
      for (const v of variants) {
        expect(v.query).not.toBe(word)
        expect(foldForSearch(v.query)).toBe(foldForSearch(word))
      }
    }
  })

  test('PRB-09 the noun forms agree with @hayzo/arabic/plural and wrong ones are reported', () => {
    const order = { one: 'طلب', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }
    for (const n of [3, 7, 10, 11, 57, 99, 100, 103, 111, 200, 1000]) {
      const right = counted(n, order, { isolate: false })
      expect(countedPhrases(right).filter((p) => p.issue), right).toEqual([])
    }
    const proven = (t: string): number => countedPhrases(t).filter((p) => p.issue?.status === 'proven').length
    expect(proven('3 طلب')).toBe(1)
    expect(proven('٥ منتج في السلة')).toBe(1)
    expect(proven('11 طلبات')).toBe(1)
    expect(proven('100 منتجات')).toBe(1)
    expect(proven('الساعة 5 يوم الأحد')).toBe(0)
    expect(proven('صفحة 3 منتجات')).toBe(0)
  })

  test('PRB-10 programming values and mixed digits are told apart from prose about them', () => {
    const rules = (t: string): string[] => textIssues(t, true).map((i) => i.rule)
    expect(rules('NaN ج.م')).toEqual(['HZP-NUM-003'])
    expect(rules('تعيد الدالة parseFloat القيمة NaN حين تقرأ رقمًا مكتوبًا بالأرقام العربية')).toEqual([])
    expect(rules('الطلب 10٢٥')).toEqual(['HZP-NUM-002'])
    expect(rules('الطلب 1025 أو ١٠٢٥')).toEqual([])
    expect(rules('يصل 23 December 2026')).toEqual(['HZP-NUM-004'])
  })

  test('PRB-11 an error message is judged by its language and by leaked internals only', () => {
    expect(errorTextProblem('Please enter a valid number')).toBe('english')
    expect(errorTextProblem('القيمة NaN غير صحيحة')).toBe('technical')
    expect(errorTextProblem('اكتب الرقم بالأرقام فقط')).toBeNull()
  })

  test('PRB-12 a rule or an area can be selected with or without the prefix', () => {
    expect(selector(['INP'])('HZP-INP-001')).toBe(true)
    expect(selector(['REN-001'])('HZP-REN-002')).toBe(false)
    expect(selector(['HZP-REN-001'])('HZP-REN')).toBe(true)
    expect(isKnownSelector('XYZ')).toBe(false)
    expect(isKnownSelector('HZP-REN-0')).toBe(false)
  })

  test('PRB-13 fonts are blamed only when the page declares a web font and the letters came from a font it never names', () => {
    const used = (family: string, custom = false, glyphs = 9): { family: string; custom: boolean; glyphs: number } => ({ family, custom, glyphs })
    expect(judgeFonts(['Inter', 'sans-serif'], {}, [used('DejaVu Sans')])).toBe('ok')
    expect(judgeFonts(['Shop', 'sans-serif'], { Shop: 'loaded' }, [used('DejaVu Sans')])).toBe('fallback')
    expect(judgeFonts(['Shop', 'sans-serif'], { Shop: 'loaded' }, [used('DejaVu Sans'), used('Shop', true, 2)], 2)).toBe('fallback')
    expect(judgeFonts(['Shop'], { Shop: 'loaded' }, [used('DejaVu Sans', false, 1), used('Shop', true, 8)], 2)).toBe('partial')
    expect(judgeFonts(['Shop', 'DejaVu Sans'], { Shop: 'loaded' }, [used('DejaVu Sans')])).toBe('ok')
    expect(judgeFonts(['Shop'], { Shop: 'error' }, [used('DejaVu Sans')])).toBe('not-loaded')
  })
})

describe('pictures and quotations', () => {
  test('PRB-14 a PNG survives encoding and decoding, and lost ink is counted only inside the region', () => {
    const paint = (rows: number): { width: number; height: number; data: Uint8Array } => {
      const data = new Uint8Array(20 * 20 * 4).fill(255)
      for (let y = 5; y < rows; y++) for (let x = 4; x < 16; x++) data.set([0, 0, 0], (y * 20 + x) * 4)
      return { width: 20, height: 20, data }
    }
    const full = decodePng(encodePng(paint(15)))
    expect(full).toEqual(paint(15))
    const loss = inkLoss(paint(12), full, { x0: 0, x1: 20, y0: 0, y1: 20 })
    expect(loss).toEqual({ lost: 36, total: 120, rows: 3, columns: 12 })
    expect(inkLoss(paint(12), full, { x0: 0, x1: 20, y0: 0, y1: 12 }).lost).toBe(0)
  })

  test('PRB-15 text from the page cannot close its quotation or reorder the report', () => {
    const q = quote('a\u2069\u202eb\u200e')
    expect(q).toBe('\u2068a<U+2069><U+202E>b<U+200E>\u2069')
    expect(parts(`قبل ${q} بعد \u200edir="rtl"\u200e.`).map((p) => p.kind)).toEqual(['text', 'quote', 'text', 'code', 'text'])
    expect(keepOrder('هاتف +20 10', (n) => `[${n}]`)).toBe('هاتف [+20\u00a010]')
  })
})
