/**
 * @hayzo/arabic/money — the amount in words (التفقيط).
 *
 * The expected strings in the tables below were written by hand from the grammar rules R1–R10 documented at the
 * top of words.ts; each row names the rule it exercises. They are the claim under test, and they are also the
 * list a native-language reviewer should read (see README.md): they have not had that review.
 */
import { describe, expect, test } from 'vitest'
import {
  AMOUNT_WORD_NOUNS,
  CURRENCY_CODES,
  CURRENCY_TABLE,
  MAX_WORDS_INTEGER,
  MoneyError,
  amountInWords,
  hasAmountWords,
  money,
  numberInWords,
  type CurrencyWordNouns,
} from './index'

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const errorCode = (fn: () => unknown): string => {
  try {
    fn()
  } catch (error) {
    if (error instanceof MoneyError) return error.code
    throw error
  }
  return 'no error'
}

const pounds = (n: number | bigint) => amountInWords(money(BigInt(n) * 100n, 'EGP'))
const piastres = (n: number) => amountInWords(money(n, 'EGP'))
const halalas = (n: number) => amountInWords(money(n, 'SAR'))

describe('Arabic: whole pounds (masculine noun)', () => {
  // [pounds, expected, rule exercised]
  const table: [number, string, string][] = [
    [0, 'صفر جنيه مصري', 'R10 zero is «صفر» + singular'],
    [1, 'جنيه مصري واحد', 'R1 one: singular noun, «واحد» after it'],
    [2, 'جنيهان مصريان', 'R1 two: the dual of the noun, no numeral'],
    [3, 'ثلاثة جنيهات مصرية', 'R2 3–10: numeral with ة for a masculine noun, plural noun'],
    [4, 'أربعة جنيهات مصرية', 'R2'],
    [5, 'خمسة جنيهات مصرية', 'R2'],
    [6, 'ستة جنيهات مصرية', 'R2'],
    [7, 'سبعة جنيهات مصرية', 'R2'],
    [8, 'ثمانية جنيهات مصرية', 'R2'],
    [9, 'تسعة جنيهات مصرية', 'R2'],
    [10, 'عشرة جنيهات مصرية', 'R2 ten behaves like 3–9'],
    [11, 'أحد عشر جنيهًا مصريًا', 'R3 eleven agrees in both parts; R5 accusative singular'],
    [12, 'اثنا عشر جنيهًا مصريًا', 'R3 twelve agrees in both parts'],
    [13, 'ثلاثة عشر جنيهًا مصريًا', 'R3 13–19: unit opposite, «عشر» agrees'],
    [14, 'أربعة عشر جنيهًا مصريًا', 'R3'],
    [15, 'خمسة عشر جنيهًا مصريًا', 'R3'],
    [16, 'ستة عشر جنيهًا مصريًا', 'R3'],
    [17, 'سبعة عشر جنيهًا مصريًا', 'R3'],
    [18, 'ثمانية عشر جنيهًا مصريًا', 'R3'],
    [19, 'تسعة عشر جنيهًا مصريًا', 'R3'],
    [20, 'عشرون جنيهًا مصريًا', 'R4 tens; R5'],
    [21, 'واحد وعشرون جنيهًا مصريًا', 'R4 unit before ten, 1 agrees'],
    [22, 'اثنان وعشرون جنيهًا مصريًا', 'R4 2 agrees'],
    [25, 'خمسة وعشرون جنيهًا مصريًا', 'R4 3–9 opposite gender'],
    [30, 'ثلاثون جنيهًا مصريًا', 'R4'],
    [40, 'أربعون جنيهًا مصريًا', 'R4'],
    [50, 'خمسون جنيهًا مصريًا', 'R4'],
    [60, 'ستون جنيهًا مصريًا', 'R4'],
    [70, 'سبعون جنيهًا مصريًا', 'R4'],
    [80, 'ثمانون جنيهًا مصريًا', 'R4'],
    [90, 'تسعون جنيهًا مصريًا', 'R4'],
    [99, 'تسعة وتسعون جنيهًا مصريًا', 'R4, R5'],
    [100, 'مائة جنيه مصري', 'R6 after a hundred the noun is singular'],
    [101, 'مائة وجنيه مصري واحد', 'R9 last two digits 01'],
    [102, 'مائة وجنيهان مصريان', 'R9 last two digits 02'],
    [103, 'مائة وثلاثة جنيهات مصرية', 'R9 last two digits 03–10 → plural'],
    [110, 'مائة وعشرة جنيهات مصرية', 'R9'],
    [111, 'مائة وأحد عشر جنيهًا مصريًا', 'R9 last two digits 11–99 → accusative'],
    [150, 'مائة وخمسون جنيهًا مصريًا', 'R8, R9'],
    [200, 'مائتا جنيه مصري', 'R6 dual hundred loses its ن before the noun'],
    [250, 'مائتان وخمسون جنيهًا مصريًا', 'R6 the ن stays when «و» follows'],
    [300, 'ثلاثمائة جنيه مصري', 'R6; «مائة» is feminine so the unit has no ة'],
    [400, 'أربعمائة جنيه مصري', 'R6'],
    [500, 'خمسمائة جنيه مصري', 'R6'],
    [600, 'ستمائة جنيه مصري', 'R6'],
    [700, 'سبعمائة جنيه مصري', 'R6'],
    [800, 'ثمانمائة جنيه مصري', 'R6'],
    [900, 'تسعمائة جنيه مصري', 'R6'],
    [999, 'تسعمائة وتسعة وتسعون جنيهًا مصريًا', 'R8'],
    [1000, 'ألف جنيه مصري', 'R7 one thousand is «ألف» alone'],
    [1001, 'ألف وجنيه مصري واحد', 'R9'],
    [1002, 'ألف وجنيهان مصريان', 'R9'],
    [1010, 'ألف وعشرة جنيهات مصرية', 'R9'],
    [1100, 'ألف ومائة جنيه مصري', 'R8, R6'],
    [1500, 'ألف وخمسمائة جنيه مصري', 'R8, R6'],
    [2000, 'ألفا جنيه مصري', 'R7 dual thousand; R6 loses its ن before the noun'],
    [2500, 'ألفان وخمسمائة جنيه مصري', 'R6 the ن stays when «و» follows'],
    [3000, 'ثلاثة آلاف جنيه مصري', 'R7 3–10 thousands: plural «آلاف»'],
    [5000, 'خمسة آلاف جنيه مصري', 'R7'],
    [8000, 'ثمانية آلاف جنيه مصري', 'R7'],
    [10000, 'عشرة آلاف جنيه مصري', 'R7'],
    [11000, 'أحد عشر ألف جنيه مصري', 'R7 11–99 thousands: singular, no tanween before the noun'],
    [11500, 'أحد عشر ألفًا وخمسمائة جنيه مصري', 'R7 tanween kept when «و» follows'],
    [12000, 'اثنا عشر ألف جنيه مصري', 'R7'],
    [15000, 'خمسة عشر ألف جنيه مصري', 'R7'],
    [20000, 'عشرون ألف جنيه مصري', 'R7'],
    [21000, 'واحد وعشرون ألف جنيه مصري', 'R7, R4'],
    [25000, 'خمسة وعشرون ألف جنيه مصري', 'R7'],
    [99000, 'تسعة وتسعون ألف جنيه مصري', 'R7'],
    [100000, 'مائة ألف جنيه مصري', 'R7 hundreds of thousands: singular «ألف»'],
    [101000, 'مائة ألف وألف جنيه مصري', 'R9 scale word, full pattern'],
    [102000, 'مائة ألف وألفا جنيه مصري', 'R9 scale word; R6 dual before the noun'],
    [110000, 'مائة وعشرة آلاف جنيه مصري', 'R7'],
    [200000, 'مائتا ألف جنيه مصري', 'R6 «مائتا» before «ألف»'],
    [250000, 'مائتان وخمسون ألف جنيه مصري', 'R6, R7'],
    [999999, 'تسعمائة وتسعة وتسعون ألفًا وتسعمائة وتسعة وتسعون جنيهًا مصريًا', 'R7, R8'],
    [1000000, 'مليون جنيه مصري', 'R7'],
    [1001001, 'مليون وألف وجنيه مصري واحد', 'R8, R9'],
    [1200000, 'مليون ومائتا ألف جنيه مصري', 'R6, R8'],
    [1234567, 'مليون ومائتان وأربعة وثلاثون ألفًا وخمسمائة وسبعة وستون جنيهًا مصريًا', 'all of R4–R8'],
    [2000000, 'مليونا جنيه مصري', 'R7 dual million; R6'],
    [2002002, 'مليونان وألفان وجنيهان مصريان', 'R6 no ن dropped: «و» follows each dual'],
    [3000000, 'ثلاثة ملايين جنيه مصري', 'R7 plural «ملايين»'],
    [10000000, 'عشرة ملايين جنيه مصري', 'R7'],
    [11000000, 'أحد عشر مليون جنيه مصري', 'R7'],
    [100000000, 'مائة مليون جنيه مصري', 'R7'],
    [1000000000, 'مليار جنيه مصري', 'R7 default «مليار»'],
    [2000000000, 'مليارا جنيه مصري', 'R7, R6'],
    [3000000000, 'ثلاثة مليارات جنيه مصري', 'R7'],
    [1000000000000, 'تريليون جنيه مصري', 'R7'],
  ]

  test(`TFQ-01 ${table.length} whole amounts from 0 to a trillion read as the grammar rules say`, () => {
    for (const [n, expected, rule] of table) expect(pounds(n), `${n} (${rule})`).toBe(expected)
  })

  test('TFQ-02 the EGP unit forms used are exactly the count forms CLDR states for EGP (corpus agreement)', () => {
    const cldr = CURRENCY_TABLE.EGP.countForms.ar
    const noun = AMOUNT_WORD_NOUNS.EGP?.unit.ar
    expect(cldr).not.toBeNull()
    expect(noun?.singular).toBe(cldr?.one)
    expect(noun?.dual).toBe(cldr?.two)
    expect(noun?.plural).toBe(cldr?.few)
    expect(noun?.accusative).toBe(cldr?.many)
    expect(AMOUNT_WORD_NOUNS.EGP?.unit.en).toEqual(CURRENCY_TABLE.EGP.countForms.en)
    expect(AMOUNT_WORD_NOUNS.SAR?.unit.en).toEqual(CURRENCY_TABLE.SAR.countForms.en)
    expect(AMOUNT_WORD_NOUNS.SAR?.unit.ar.singular).toBe(CURRENCY_TABLE.SAR.name.ar)
  })

  test('TFQ-03 the subunit forms equal the corpus forms (which the corpus marks needs-review) and are minor units', () => {
    for (const c of ['EGP', 'SAR'] as const) {
      const corpus = CURRENCY_TABLE[c].subunit
      const noun = AMOUNT_WORD_NOUNS[c]?.subunit
      expect(corpus?.isMinorUnit, c).toBe(true)
      expect(noun?.ar.singular, c).toBe(corpus?.countFormsAr.one)
      expect(noun?.ar.dual, c).toBe(corpus?.countFormsAr.two)
      expect(noun?.ar.plural, c).toBe(corpus?.countFormsAr.few)
      expect(noun?.ar.accusative, c).toBe(corpus?.countFormsAr.many)
      expect(noun?.en.one, c).toBe(corpus?.name.en)
      expect(corpus?.countFormsConfidence, c).toBe('needs-review')
    }
  })

  test('TFQ-04 tanween is written before its alif (ًا), as CLDR writes it, and never after', () => {
    const sample = [pounds(11), pounds(11500), amountInWords(money(1150, 'SAR')), piastres(50), numberInWords(11000000)].join(' ')
    expect(sample).toMatch(/\u064b\u0627/)
    expect(sample).not.toMatch(/\u0627\u064b/)
  })
})

describe('Arabic: subunits and feminine nouns', () => {
  test('TFQ-05 piastres (masculine) follow the same rules as pounds', () => {
    const table: [number, string, string][] = [
      [1, 'قرش واحد', 'R1; R10 zero pounds are not read'],
      [2, 'قرشان', 'R1'],
      [5, 'خمسة قروش', 'R2'],
      [10, 'عشرة قروش', 'R2'],
      [11, 'أحد عشر قرشًا', 'R3, R5'],
      [50, 'خمسون قرشًا', 'R4, R5'],
      [99, 'تسعة وتسعون قرشًا', 'R4, R5'],
    ]
    for (const [n, expected, rule] of table) expect(piastres(n), `${n} (${rule})`).toBe(expected)
  })

  test('TFQ-06 halalas (feminine): numerals drop ة for 3–10, 1 and 2 and the teens take feminine forms, tanween shows no alif', () => {
    const table: [number, string, string][] = [
      [1, 'هللة واحدة', 'R1 «واحدة» agrees'],
      [2, 'هللتان', 'R1 feminine dual'],
      [3, 'ثلاث هللات', 'R2 no ة with a feminine noun'],
      [8, 'ثماني هللات', 'R2 «ثماني» keeps its ياء before the noun'],
      [10, 'عشر هللات', 'R2'],
      [11, 'إحدى عشرة هللة', 'R3; R5 no alif after ة'],
      [12, 'اثنتا عشرة هللة', 'R3'],
      [13, 'ثلاث عشرة هللة', 'R3 unit opposite, «عشرة» agrees'],
      [18, 'ثماني عشرة هللة', 'R3'],
      [19, 'تسع عشرة هللة', 'R3'],
      [20, 'عشرون هللة', 'R4 tens do not change'],
      [21, 'إحدى وعشرون هللة', 'R4 1 agrees'],
      [22, 'اثنتان وعشرون هللة', 'R4 2 agrees'],
      [28, 'ثمانٍ وعشرون هللة', 'R4 feminine 8 before «و»'],
      [75, 'خمس وسبعون هللة', 'R4'],
      [99, 'تسع وتسعون هللة', 'R4'],
    ]
    for (const [n, expected, rule] of table) expect(halalas(n), `${n} (${rule})`).toBe(expected)
  })

  test('TFQ-07 units and subunits are joined by «و»; riyals are masculine, their halalas feminine', () => {
    const table: [number, 'EGP' | 'SAR', string][] = [
      [150050, 'EGP', 'ألف وخمسمائة جنيه مصري وخمسون قرشًا'],
      [101, 'EGP', 'جنيه مصري واحد وقرش واحد'],
      [202, 'EGP', 'جنيهان مصريان وقرشان'],
      [1275, 'EGP', 'اثنا عشر جنيهًا مصريًا وخمسة وسبعون قرشًا'],
      [100, 'SAR', 'ريال سعودي واحد'],
      [200, 'SAR', 'ريالان سعوديان'],
      [300, 'SAR', 'ثلاثة ريالات سعودية'],
      [1100, 'SAR', 'أحد عشر ريالًا سعوديًا'],
      [10000, 'SAR', 'مائة ريال سعودي'],
      [115075, 'SAR', 'ألف ومائة وخمسون ريالًا سعوديًا وخمس وسبعون هللة'],
      [303, 'SAR', 'ثلاثة ريالات سعودية وثلاث هللات'],
      [1212, 'SAR', 'اثنا عشر ريالًا سعوديًا واثنتا عشرة هللة'],
    ]
    for (const [minor, currency, expected] of table) expect(amountInWords(money(minor, currency)), `${minor} ${currency}`).toBe(expected)
  })

  test('TFQ-08 bigint amounts are read exactly; the limit is 999 trillion units', () => {
    expect(amountInWords(money(999_999_999_999_999_99n, 'EGP'))).toBe(
      'تسعمائة وتسعة وتسعون تريليونًا وتسعمائة وتسعة وتسعون مليارًا وتسعمائة وتسعة وتسعون مليونًا وتسعمائة وتسعة وتسعون ألفًا وتسعمائة وتسعة وتسعون جنيهًا مصريًا وتسعة وتسعون قرشًا',
    )
    // 2^53 + 1 halalas: not representable as a JavaScript number.
    expect(amountInWords(money(9_007_199_254_740_993n, 'SAR'), { locale: 'en' })).toBe(
      'ninety trillion seventy-one billion nine hundred ninety-two million five hundred forty-seven thousand four hundred nine Saudi riyals and ninety-three halalas',
    )
    expect(amountInWords(money(9_007_199_254_740_993n, 'SAR'))).toBe(
      'تسعون تريليونًا وواحد وسبعون مليارًا وتسعمائة واثنان وتسعون مليونًا وخمسمائة وسبعة وأربعون ألفًا وأربعمائة وتسعة ريالات سعودية وثلاث وتسعون هللة',
    )
    expect(errorCode(() => amountInWords(money((MAX_WORDS_INTEGER + 1n) * 100n, 'EGP')))).toBe('words-out-of-range')
    expect(errorCode(() => numberInWords(10n ** 15n))).toBe('words-out-of-range')
  })
})

describe('Arabic: options that are conventions', () => {
  const amount = money(280850, 'EGP') // 2,808.50

  test('TFQ-10 the closing formula is off by default; true or "suffix" appends «فقط لا غير», "wrap" surrounds', () => {
    const plain = 'ألفان وثمانمائة وثمانية جنيهات مصرية وخمسون قرشًا'
    expect(amountInWords(amount)).toBe(plain)
    expect(amountInWords(amount, { closing: true })).toBe(`${plain} فقط لا غير`)
    expect(amountInWords(amount, { closing: 'suffix' })).toBe(`${plain} فقط لا غير`)
    expect(amountInWords(amount, { closing: 'wrap' })).toBe(`فقط ${plain} لا غير`)
    expect(amountInWords(amount, { closing: false })).toBe(plain)
    expect(errorCode(() => amountInWords(amount, { closing: 'prefix' as 'wrap' }))).toBe('invalid-option')
  })

  test('TFQ-11 «مئة» instead of «مائة», and separate instead of joined hundreds', () => {
    expect(amountInWords(amount, { hundred: 'مئة' })).toBe('ألفان وثمانمئة وثمانية جنيهات مصرية وخمسون قرشًا')
    expect(amountInWords(amount, { hundreds: 'separate' })).toBe('ألفان وثماني مائة وثمانية جنيهات مصرية وخمسون قرشًا')
    expect(amountInWords(amount, { hundred: 'مئة', hundreds: 'separate' })).toBe('ألفان وثماني مئة وثمانية جنيهات مصرية وخمسون قرشًا')
    expect(numberInWords(100, { hundred: 'مئة' })).toBe('مئة')
    expect(numberInWords(200, { hundred: 'مئة' })).toBe('مئتان')
    expect(amountInWords(money(20000, 'EGP'), { hundred: 'مئة' })).toBe('مئتا جنيه مصري')
    expect(numberInWords(300, { hundreds: 'separate' })).toBe('ثلاث مائة')
    expect(numberInWords(900, { hundred: 'مئة', hundreds: 'separate' })).toBe('تسع مئة')
    expect(numberInWords(345, { hundred: 'مئة' })).toBe('ثلاثمئة وخمسة وأربعون')
    expect(errorCode(() => numberInWords(100, { hundred: 'ماية' as 'مئة' }))).toBe('invalid-option')
  })

  test('TFQ-12 the short currency name, the explicit two, «بليون», and output without tanween marks', () => {
    expect(amountInWords(amount, { currencyName: 'short' })).toBe('ألفان وثمانمائة وثمانية جنيهات وخمسون قرشًا')
    expect(amountInWords(money(1100, 'SAR'), { currencyName: 'short' })).toBe('أحد عشر ريالًا')
    expect(amountInWords(money(202, 'EGP'), { explicitTwo: true })).toBe('جنيهان مصريان اثنان وقرشان اثنان')
    expect(amountInWords(money(202, 'SAR'), { explicitTwo: true, currencyName: 'short' })).toBe('ريالان اثنان وهللتان اثنتان')
    expect(amountInWords(money(300000000000, 'EGP'), { billion: 'بليون' })).toBe('ثلاثة بلايين جنيه مصري')
    expect(amountInWords(money(200000000000, 'EGP'), { billion: 'بليون' })).toBe('بليونا جنيه مصري')
    expect(amountInWords(money(1150, 'EGP'), { tanween: false })).toBe('أحد عشر جنيها مصريا وخمسون قرشا')
    expect(amountInWords(money(28, 'SAR'), { tanween: false })).toBe('ثمان وعشرون هللة')
  })

  test('TFQ-13 a negative amount is «سالب» + the amount; zero subunits are not read', () => {
    expect(amountInWords(money(-150050, 'EGP'))).toBe('سالب ألف وخمسمائة جنيه مصري وخمسون قرشًا')
    expect(amountInWords(money(-50, 'EGP'), { closing: 'wrap' })).toBe('فقط سالب خمسون قرشًا لا غير')
    expect(amountInWords(money(150000, 'EGP'))).toBe('ألف وخمسمائة جنيه مصري')
    expect(amountInWords(money(0, 'SAR'))).toBe('صفر ريال سعودي')
  })
})

describe('currencies and errors', () => {
  test('TFQ-15 only EGP and SAR are built in; every other currency is refused with a fix, never guessed', () => {
    expect(CURRENCY_CODES.filter(hasAmountWords)).toEqual(['EGP', 'SAR'])
    for (const c of CURRENCY_CODES) {
      if (c === 'EGP' || c === 'SAR') continue
      expect(errorCode(() => amountInWords(money(100, c))), c).toBe('words-unsupported-currency')
    }
    try {
      amountInWords(money(1500, 'KWD'))
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(MoneyError)
      const e = error as MoneyError
      expect(e.fix).toContain('nouns')
      expect(e.message).toContain('EGP, SAR')
      expect(e.ar.message).toMatch(/[\u0621-\u064a]/)
    }
    expect(errorCode(() => amountInWords(money(100, 'TRY')))).toBe('unknown-currency')
    expect(errorCode(() => amountInWords(money(100, 'EGP'), { locale: 'fr' as 'en' }))).toBe('unsupported-locale')
    expect(errorCode(() => amountInWords({ minor: 1.5, currency: 'EGP' }))).toBe('invalid-minor')
    expect(errorCode(() => numberInWords(1.5))).toBe('invalid-minor')
  })

  test('TFQ-16 your own nouns make another currency readable; three minor digits are read as a whole number of subunits', () => {
    const kwd: CurrencyWordNouns = {
      unit: {
        ar: { gender: 'masculine', singular: 'دينار كويتي', dual: 'ديناران كويتيان', plural: 'دنانير كويتية', accusative: 'دينارًا كويتيًا' },
        en: { one: 'Kuwaiti dinar', other: 'Kuwaiti dinars' },
      },
      subunit: {
        ar: { gender: 'masculine', singular: 'فلس', dual: 'فلسان', plural: 'فلوس', accusative: 'فلسًا' },
        en: { one: 'fils', other: 'fils' },
      },
    }
    expect(amountInWords(money(1250500, 'KWD'), { nouns: kwd })).toBe('ألف ومائتان وخمسون دينارًا كويتيًا وخمسمائة فلس')
    expect(amountInWords(money(3005, 'KWD'), { nouns: kwd })).toBe('ثلاثة دنانير كويتية وخمسة فلوس')
    expect(amountInWords(money(1250500, 'KWD'), { nouns: kwd, locale: 'en' })).toBe('one thousand two hundred fifty Kuwaiti dinars and five hundred fils')
    expect(amountInWords(money(1250500, 'KWD'), { nouns: kwd, currencyName: 'short' })).toBe('ألف ومائتان وخمسون دينارًا كويتيًا وخمسمائة فلس')
    const noSubunit: CurrencyWordNouns = { unit: kwd.unit, subunit: null }
    expect(amountInWords(money(3000, 'KWD'), { nouns: noSubunit })).toBe('ثلاثة دنانير كويتية')
    expect(errorCode(() => amountInWords(money(3005, 'KWD'), { nouns: noSubunit }))).toBe('words-unsupported-currency')
    const franc: CurrencyWordNouns = {
      unit: { ar: { gender: 'masculine', singular: 'فرنك', dual: 'فرنكان', plural: 'فرنكات', accusative: 'فرنكًا' }, en: { one: 'franc', other: 'francs' } },
      subunit: null,
    }
    expect(amountInWords(money(15, 'DJF'), { nouns: franc })).toBe('خمسة عشر فرنكًا')
  })
})

describe('numberInWords', () => {
  test('TFQ-18 a bare number: masculine counting by default, feminine on request, scale words unaffected by gender', () => {
    const table: [number, string, string][] = [
      [0, 'صفر', 'صفر'],
      [1, 'واحد', 'واحدة'],
      [2, 'اثنان', 'اثنتان'],
      [3, 'ثلاثة', 'ثلاث'],
      [8, 'ثمانية', 'ثمانٍ'],
      [10, 'عشرة', 'عشر'],
      [11, 'أحد عشر', 'إحدى عشرة'],
      [12, 'اثنا عشر', 'اثنتا عشرة'],
      [15, 'خمسة عشر', 'خمس عشرة'],
      [21, 'واحد وعشرون', 'إحدى وعشرون'],
      [101, 'مائة وواحد', 'مائة وواحدة'],
      [102, 'مائة واثنان', 'مائة واثنتان'],
      [200, 'مائتان', 'مائتان'],
      [1250, 'ألف ومائتان وخمسون', 'ألف ومائتان وخمسون'],
      [2000, 'ألفان', 'ألفان'],
      [11000, 'أحد عشر ألفًا', 'أحد عشر ألفًا'],
      [13003, 'ثلاثة عشر ألفًا وثلاثة', 'ثلاثة عشر ألفًا وثلاث'],
      [200000, 'مائتا ألف', 'مائتا ألف'],
      [2000000, 'مليونان', 'مليونان'],
    ]
    for (const [n, masculine, feminine] of table) {
      expect(numberInWords(n), String(n)).toBe(masculine)
      expect(numberInWords(n, { gender: 'feminine' }), String(n)).toBe(feminine)
    }
    expect(numberInWords(-5)).toBe('سالب خمسة')
    expect(numberInWords(5n)).toBe('خمسة')
    expect(numberInWords(11000, { tanween: false })).toBe('أحد عشر ألفا')
    expect(numberInWords(1250, { locale: 'en' })).toBe('one thousand two hundred fifty')
    expect(numberInWords(-21, { locale: 'en' })).toBe('minus twenty-one')
  })
})

describe('English', () => {
  test('TFQ-20 English wording: hyphenated tens, singular for exactly one, units and subunits joined by "and"', () => {
    const table: [number, 'EGP' | 'SAR', string][] = [
      [0, 'EGP', 'zero Egyptian pounds'],
      [1, 'EGP', 'one piastre'],
      [2, 'EGP', 'two piastres'],
      [100, 'EGP', 'one Egyptian pound'],
      [101, 'SAR', 'one Saudi riyal and one halala'],
      [200, 'EGP', 'two Egyptian pounds'],
      [1100, 'EGP', 'eleven Egyptian pounds'],
      [1900, 'EGP', 'nineteen Egyptian pounds'],
      [2000, 'EGP', 'twenty Egyptian pounds'],
      [2100, 'EGP', 'twenty-one Egyptian pounds'],
      [9900, 'EGP', 'ninety-nine Egyptian pounds'],
      [10000, 'EGP', 'one hundred Egyptian pounds'],
      [10500, 'EGP', 'one hundred five Egyptian pounds'],
      [100000, 'EGP', 'one thousand Egyptian pounds'],
      [150050, 'EGP', 'one thousand five hundred Egyptian pounds and fifty piastres'],
      [1100000, 'SAR', 'eleven thousand Saudi riyals'],
      [100000000, 'SAR', 'one million Saudi riyals'],
      [123456789, 'EGP', 'one million two hundred thirty-four thousand five hundred sixty-seven Egyptian pounds and eighty-nine piastres'],
      [100000000000, 'EGP', 'one billion Egyptian pounds'],
    ]
    for (const [minor, currency, expected] of table) expect(amountInWords(money(minor, currency), { locale: 'en' }), `${minor} ${currency}`).toBe(expected)
  })

  test('TFQ-21 English options: British "and", the closing "only", the short name, a negative amount', () => {
    expect(amountInWords(money(10500, 'EGP'), { locale: 'en', and: true })).toBe('one hundred and five Egyptian pounds')
    expect(amountInWords(money(100100, 'EGP'), { locale: 'en', and: true })).toBe('one thousand and one Egyptian pounds')
    expect(amountInWords(money(123456700, 'EGP'), { locale: 'en', and: true })).toBe('one million two hundred and thirty-four thousand five hundred and sixty-seven Egyptian pounds')
    expect(amountInWords(money(150050, 'EGP'), { locale: 'en', closing: true })).toBe('one thousand five hundred Egyptian pounds and fifty piastres only')
    expect(amountInWords(money(150050, 'EGP'), { locale: 'en', closing: 'wrap' })).toBe('one thousand five hundred Egyptian pounds and fifty piastres only')
    expect(amountInWords(money(150050, 'SAR'), { locale: 'en', currencyName: 'short' })).toBe('one thousand five hundred riyals and fifty halalas')
    expect(amountInWords(money(-100, 'EGP'), { locale: 'en' })).toBe('minus one Egyptian pound')
  })
})

// ------------------------------------------------------------------------------------------------------------
// A naive reader, written independently of words.ts: it turns the produced words back into a number by adding
// up a dictionary. Used as the model for the property tests (default style only).

const AR_VALUES: Record<string, number> = {
  صفر: 0,
  واحد: 1, واحدة: 1, إحدى: 1, أحد: 1,
  اثنان: 2, اثنتان: 2, اثنا: 2, اثنتا: 2,
  ثلاثة: 3, ثلاث: 3, أربعة: 4, أربع: 4, خمسة: 5, خمس: 5, ستة: 6, ست: 6, سبعة: 7, سبع: 7,
  ثمانية: 8, ثماني: 8, 'ثمانٍ': 8, تسعة: 9, تسع: 9, عشرة: 10, عشر: 10,
  عشرون: 20, ثلاثون: 30, أربعون: 40, خمسون: 50, ستون: 60, سبعون: 70, ثمانون: 80, تسعون: 90,
  مائة: 100, مائتان: 200, مائتا: 200, ثلاثمائة: 300, أربعمائة: 400, خمسمائة: 500, ستمائة: 600, سبعمائة: 700, ثمانمائة: 800, تسعمائة: 900,
}
/** scale word → [multiplier, units the word itself stands for (0 = multiply what came before, or one)] */
const AR_SCALES: Record<string, [bigint, number]> = {
  ألف: [1000n, 0], 'ألفًا': [1000n, 0], آلاف: [1000n, 0], ألفان: [1000n, 2], ألفا: [1000n, 2],
  مليون: [10n ** 6n, 0], 'مليونًا': [10n ** 6n, 0], ملايين: [10n ** 6n, 0], مليونان: [10n ** 6n, 2], مليونا: [10n ** 6n, 2],
  مليار: [10n ** 9n, 0], 'مليارًا': [10n ** 9n, 0], مليارات: [10n ** 9n, 0], ملياران: [10n ** 9n, 2], مليارا: [10n ** 9n, 2],
  تريليون: [10n ** 12n, 0], 'تريليونًا': [10n ** 12n, 0], تريليونات: [10n ** 12n, 0], تريليونان: [10n ** 12n, 2], تريليونا: [10n ** 12n, 2],
}

function readArabicNumber(tokens: string[]): bigint {
  let total = 0n
  let group = 0
  for (const raw of tokens) {
    const token = raw in AR_VALUES || raw in AR_SCALES ? raw : raw.replace(/^و/, '')
    const scale = AR_SCALES[token]
    if (scale !== undefined) {
      const count = scale[1] === 2 ? 2 : group === 0 ? 1 : group
      total += BigInt(count) * scale[0]
      group = 0
      continue
    }
    const value = AR_VALUES[token]
    if (value === undefined) throw new Error(`unknown word «${raw}»`)
    group += value
  }
  return total + BigInt(group)
}

interface ReaderNoun { words: string[]; dual: string }
const READER: Record<'EGP' | 'SAR', { unit: ReaderNoun; adjectives: string[]; subunit: ReaderNoun }> = {
  EGP: {
    unit: { words: ['جنيه', 'جنيهات', 'جنيهًا'], dual: 'جنيهان' },
    adjectives: ['مصري', 'مصريان', 'مصرية', 'مصريًا'],
    subunit: { words: ['قرش', 'قروش', 'قرشًا'], dual: 'قرشان' },
  },
  SAR: {
    unit: { words: ['ريال', 'ريالات', 'ريالًا'], dual: 'ريالان' },
    adjectives: ['سعودي', 'سعوديان', 'سعودية', 'سعوديًا'],
    subunit: { words: ['هللة', 'هللات'], dual: 'هللتان' },
  },
}

/** Words → minor units, for the default Arabic style. */
function readArabicAmount(text: string, currency: 'EGP' | 'SAR'): bigint {
  const { unit, adjectives, subunit } = READER[currency]
  const bare = (token: string) => token.replace(/^و/, '')
  let major = 0n
  let minor = 0n
  let current: string[] = []
  let extra = 0
  const tokens = text.split(' ')
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] ?? ''
    const word = bare(token)
    const isUnit = unit.words.includes(word) || word === unit.dual
    const isSubunit = subunit.words.includes(word) || word === subunit.dual
    if (adjectives.includes(token)) continue
    if (!isUnit && !isSubunit) {
      current.push(token)
      continue
    }
    if (word === unit.dual || word === subunit.dual) extra = 2
    // «واحد/واحدة» after the noun (and its adjective) belongs to this noun.
    let next = i + 1
    while (adjectives.includes(tokens[next] ?? '')) next++
    if (tokens[next] === 'واحد' || tokens[next] === 'واحدة') {
      extra = 1
      i = next
    }
    const value = readArabicNumber(current) + BigInt(extra)
    if (isUnit) major = value
    else minor = value
    current = []
    extra = 0
  }
  if (current.length > 0) throw new Error(`words left over: ${current.join(' ')}`)
  return major * 100n + minor
}

const EN_VALUES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
}
const EN_SCALE_VALUES: Record<string, bigint> = { thousand: 1000n, million: 10n ** 6n, billion: 10n ** 9n, trillion: 10n ** 12n }

function readEnglishAmount(text: string): bigint {
  let major = 0n
  let minor = 0n
  let total = 0n
  let group = 0
  for (const token of text.split(/[ -]/)) {
    if (token === 'and' || token === 'Egyptian' || token === 'Saudi') continue
    if (token === 'hundred') group *= 100
    else if (token in EN_SCALE_VALUES) {
      total += BigInt(group) * (EN_SCALE_VALUES[token] ?? 1n)
      group = 0
    } else if (/^(pounds?|riyals?)$/.test(token)) {
      major = total + BigInt(group)
      total = 0n
      group = 0
    } else if (/^(piastres?|halalas?)$/.test(token)) {
      minor = total + BigInt(group)
      total = 0n
      group = 0
    } else {
      const value = EN_VALUES[token]
      if (value === undefined) throw new Error(`unknown word "${token}"`)
      group += value
    }
  }
  return major * 100n + minor
}

describe('properties', () => {
  test('TFQ-25 every amount from 0.00 to 1,200.00 reads back to itself in Arabic (EGP and SAR) and in English: 120 001 values each', () => {
    const arabic = new Set<string>()
    const english = new Set<string>()
    for (let minor = 0; minor <= 120000; minor++) {
      const egp = amountInWords(money(minor, 'EGP'))
      if (readArabicAmount(egp, 'EGP') !== BigInt(minor)) throw new Error(`EGP ${minor}: ${egp}`)
      const sar = amountInWords(money(minor, 'SAR'))
      if (readArabicAmount(sar, 'SAR') !== BigInt(minor)) throw new Error(`SAR ${minor}: ${sar}`)
      const en = amountInWords(money(minor, 'EGP'), { locale: 'en' })
      if (readEnglishAmount(en) !== BigInt(minor)) throw new Error(`en ${minor}: ${en}`)
      arabic.add(egp)
      english.add(en)
    }
    // Injective: no two amounts share a wording.
    expect(arabic.size).toBe(120001)
    expect(english.size).toBe(120001)
  })

  test('TFQ-26 seed 20261230, 5000 random amounts up to 999 trillion: Arabic and English are injective and read back to the amount', () => {
    const r = rng(20261230)
    const seen = new Map<bigint, { ar: string; en: string }>()
    while (seen.size < 5000) {
      const digits = 1 + Math.floor(r() * 17)
      let value = 0n
      for (let k = 0; k < digits; k++) {
        // Favour 0, 1 and 2: the digits whose grammar is special.
        const pickDigit = r() < 0.5 ? Math.floor(r() * 3) : Math.floor(r() * 10)
        value = value * 10n + BigInt(pickDigit)
      }
      if (seen.has(value)) continue
      const currency = r() < 0.5 ? 'EGP' : 'SAR'
      const ar = amountInWords(money(value, currency))
      const en = amountInWords(money(value, currency), { locale: 'en' })
      if (readArabicAmount(ar, currency) !== value) throw new Error(`${currency} ${value}: ${ar}`)
      if (readEnglishAmount(en) !== value) throw new Error(`${currency} ${value}: ${en}`)
      seen.set(value, { ar: `${currency} ${ar}`, en: `${currency} ${en}` })
    }
    expect(new Set([...seen.values()].map((v) => v.ar)).size).toBe(seen.size)
    expect(new Set([...seen.values()].map((v) => v.en)).size).toBe(seen.size)
  })

  test('TFQ-27 seed 20261231, 2000 amounts: wording invariants — no double space, «و» always attached, tanween only as ًا or ثمانٍ, no digit', () => {
    const r = rng(20261231)
    for (let i = 0; i < 2000; i++) {
      const value = BigInt(Math.floor(r() * 10 ** (1 + Math.floor(r() * 15))))
      const currency = r() < 0.5 ? 'EGP' : 'SAR'
      const text = amountInWords(money(value, currency), { closing: r() < 0.3, hundred: r() < 0.5 ? 'مائة' : 'مئة', hundreds: r() < 0.5 ? 'joined' : 'separate' })
      expect(text, String(value)).not.toMatch(/ {2}|^ | $/)
      expect(text, String(value)).not.toMatch(/(^| )و( |$)/)
      expect(text, String(value)).not.toMatch(/[0-9\u0660-\u0669\u06f0-\u06f9]/)
      expect(text.replace(/\u064b\u0627/g, '').replace(/ثمانٍ/g, ''), String(value)).not.toMatch(/[\u064b-\u0652]/)
      expect(text, String(value)).toMatch(/^[\u0621-\u064a\u064b\u064d ]+$/)
      // The plain-skeleton form differs only by the two tanween marks.
      expect(amountInWords(money(value, currency), { tanween: false })).not.toMatch(/[\u064b-\u0652]/)
    }
  })

  test('TFQ-28 budget: 20 000 amounts in words (Arabic and English) take well under three seconds', () => {
    const started = performance.now()
    let length = 0
    for (let i = 0; i < 10000; i++) {
      length += amountInWords(money(i * 7919 + 13, 'EGP')).length
      length += amountInWords(money(i * 104729 + 7, 'SAR'), { locale: 'en' }).length
    }
    expect(length).toBeGreaterThan(0)
    expect(performance.now() - started).toBeLessThan(3000)
  })
})
