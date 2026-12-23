/**
 * arabic.money.v1 — an amount in words (التفقيط), for invoices, receipts and cheques.
 *
 * The Arabic is generated from grammar rules, not looked up, and is written in the nominative: the form used
 * when the amount stands on its own line («فقط … لا غير»). The rules, each exercised by words.test.ts:
 *
 *  R1  1 and 2 are not numerals placed before the noun: the noun itself is singular or dual, and «واحد/واحدة» follows
 *      it as an adjective that agrees in gender («جنيه واحد», «هللة واحدة», «جنيهان», «هللتان»).
 *  R2  3–10 take the opposite gender of the counted noun (masculine noun → «ثلاثة», feminine → «ثلاث») and the
 *      noun is plural («ثلاثة جنيهات», «ثلاث هللات»). «ثماني» keeps its ياء before the noun («ثماني هللات»).
 *  R3  11 and 12 agree with the noun in both parts («أحد عشر», «إحدى عشرة», «اثنا عشر», «اثنتا عشرة»). In 13–19 the
 *      unit takes the opposite gender and «عشر/عشرة» agrees («ثلاثة عشر جنيهًا», «ثلاث عشرة هللة»).
 *  R4  The tens are the same for both genders. Units come before tens, joined by «و» («خمسة وعشرون»); 1 and 2
 *      agree with the noun («واحد وعشرون», «إحدى وعشرون», «اثنتان وعشرون»), 3–9 take the opposite gender.
 *      Feminine 8 before «و» is «ثمانٍ».
 *  R5  After 11–99 the noun is singular and accusative (تمييز), written with its tanween («عشرون جنيهًا»);
 *      a noun ending in ة shows no alif («عشرون هللة»).
 *  R6  After a hundred, a thousand, a million… the noun is singular («مائة جنيه», «ألف جنيه»). A dual that is
 *      directly followed by what it counts loses its ن («مائتا جنيه», «ألفا جنيه», «مليونا جنيه», «مائتا ألف»); when «و»
 *      follows instead, the ن stays («ألفان وخمسمائة»).
 *  R7  ألف / مليون / مليار / تريليون are themselves counted nouns (masculine) and follow R1–R6: «ألف», «ألفان»,
 *      «ثلاثة آلاف», «أحد عشر ألفًا», «مائة ألف». The tanween of «ألفًا» is dropped when the noun follows it directly
 *      («أحد عشر ألف جنيه») and kept when «و» follows («أحد عشر ألفًا وخمسمائة جنيه»).
 *  R8  Groups are read from the largest down and joined by «و», written attached to the next word.
 *  R9  The last two digits decide the noun: 101 → «مائة وجنيه واحد», 102 → «مائة وجنيهان», 103 → «مائة وثلاثة
 *      جنيهات», 111 → «مائة وأحد عشر جنيهًا», 100 → «مائة جنيه». For a scale word the full classical pattern is
 *      used, because the short one would be ambiguous: 101 000 → «مائة ألف وألف».
 *  R10 Zero units are not read when there are subunits («خمسون قرشًا»); zero subunits are not read at all; an
 *      amount of zero is «صفر» followed by the singular noun.
 *
 * Choices that are conventions, not rules, are options with a documented default: «مائة» or «مئة», joined or
 * separate hundreds, «مليار» or «بليون», the nationality adjective, the closing formula, written tanween.
 *
 * The wording has not been reviewed by a native-language editor; see README.md.
 */
import { CURRENCY_CODES, type KnownCurrencyCode } from '../generated/currencies'
import { requireCurrency } from './currency'
import { fail, show } from './errors'
import { minorOf, type Money } from './money'

export interface ArabicCountedNoun {
  gender: 'masculine' | 'feminine'
  /** After a hundred / thousand / million, after «صفر», and before «واحد»: «جنيه مصري». */
  singular: string
  /** Nominative dual: «جنيهان مصريان». */
  dual: string
  /** After 3–10: «جنيهات مصرية». */
  plural: string
  /** After 11–99, accusative singular with its tanween: «جنيهًا مصريًا». */
  accusative: string
}

export interface EnglishCountedNoun {
  one: string
  other: string
}

export interface CurrencyWordNouns {
  /** The currency unit with its nationality adjective. */
  unit: { ar: ArabicCountedNoun; en: EnglishCountedNoun }
  /** The unit without the adjective («جنيه»). Used when `currencyName` is 'short'; falls back to `unit`. */
  shortUnit?: { ar: ArabicCountedNoun; en: EnglishCountedNoun }
  /** The noun of one ISO minor unit, or null for a currency without one. */
  subunit: { ar: ArabicCountedNoun; en: EnglishCountedNoun } | null
}

/**
 * Nouns written for this module. EGP's full unit forms are the ones CLDR states (checked by a test against the
 * generated table); the subunit forms equal the corpus's hand-written ones (needs-review there); SAR's unit
 * forms are stated by no source in the corpus and are written here from the regular rules.
 */
export const AMOUNT_WORD_NOUNS: Readonly<Partial<Record<KnownCurrencyCode, CurrencyWordNouns>>> = {
  EGP: {
    unit: {
      ar: { gender: 'masculine', singular: 'جنيه مصري', dual: 'جنيهان مصريان', plural: 'جنيهات مصرية', accusative: 'جنيهًا مصريًا' },
      en: { one: 'Egyptian pound', other: 'Egyptian pounds' },
    },
    shortUnit: {
      ar: { gender: 'masculine', singular: 'جنيه', dual: 'جنيهان', plural: 'جنيهات', accusative: 'جنيهًا' },
      en: { one: 'pound', other: 'pounds' },
    },
    subunit: {
      ar: { gender: 'masculine', singular: 'قرش', dual: 'قرشان', plural: 'قروش', accusative: 'قرشًا' },
      en: { one: 'piastre', other: 'piastres' },
    },
  },
  SAR: {
    unit: {
      ar: { gender: 'masculine', singular: 'ريال سعودي', dual: 'ريالان سعوديان', plural: 'ريالات سعودية', accusative: 'ريالًا سعوديًا' },
      en: { one: 'Saudi riyal', other: 'Saudi riyals' },
    },
    shortUnit: {
      ar: { gender: 'masculine', singular: 'ريال', dual: 'ريالان', plural: 'ريالات', accusative: 'ريالًا' },
      en: { one: 'riyal', other: 'riyals' },
    },
    subunit: {
      ar: { gender: 'feminine', singular: 'هللة', dual: 'هللتان', plural: 'هللات', accusative: 'هللة' },
      en: { one: 'halala', other: 'halalas' },
    },
  },
}

export interface WordsStyleOptions {
  /** 'ar' (default) or 'en'. */
  locale?: 'ar' | 'en'
  /** Spelling of 100. Both are correct: «مائة» (default, the traditional spelling) or «مئة». */
  hundred?: 'مائة' | 'مئة'
  /** 300–900 as one word («ثلاثمائة», default) or two («ثلاث مائة»). Both are in use. */
  hundreds?: 'joined' | 'separate'
  /** 10^9: «مليار» (default) or «بليون». */
  billion?: 'مليار' | 'بليون'
  /** Write the tanween marks («جنيهًا», «ثمانٍ»). Default true; false gives «جنيها», «ثمان». */
  tanween?: boolean
  /** English only: British «one hundred and five». Default false («one hundred five»). */
  and?: boolean
}

export interface AmountInWordsOptions extends WordsStyleOptions {
  /**
   * The conventional closing formula. false (default): none. true or 'suffix': «… فقط لا غير» / "… only".
   * 'wrap': «فقط … لا غير» (English is the same as 'suffix').
   */
  closing?: boolean | 'suffix' | 'wrap'
  /** 'full' (default): «جنيه مصري»; 'short': «جنيه». */
  currencyName?: 'full' | 'short'
  /** Say «جنيهان اثنان» instead of «جنيهان» for exactly two. Default false. */
  explicitTwo?: boolean
  /** Nouns for a currency this module has none for. They are your wording: nothing is checked. */
  nouns?: CurrencyWordNouns
}

export interface NumberInWordsOptions extends WordsStyleOptions {
  /** Gender of what is being counted. Default 'masculine' («ثلاثة», «أحد عشر»); 'feminine' gives «ثلاث», «إحدى عشرة». */
  gender?: 'masculine' | 'feminine'
}

// ------------------------------------------------------------------------------------------------- Arabic

// Index = the number. Counting a masculine noun (3–10 carry ة) and a feminine noun (3–10 without ة).
const ONES_M = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة'] as const
const ONES_F = ['', 'واحدة', 'اثنتان', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمانٍ', 'تسع', 'عشر'] as const
// Index = the number − 11.
const TEENS_M = ['أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'] as const
const TEENS_F = ['إحدى عشرة', 'اثنتا عشرة', 'ثلاث عشرة', 'أربع عشرة', 'خمس عشرة', 'ست عشرة', 'سبع عشرة', 'ثماني عشرة', 'تسع عشرة'] as const
// Index = the tens digit.
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'] as const
// Index = the hundreds digit − 3. «مائة» is feminine, so the unit has no ة.
const HUNDRED_STEMS = ['ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع'] as const

interface ScaleNoun {
  singular: string
  dual: string
  /** The dual without its ن, used when what it counts follows directly. */
  dualConstruct: string
  plural: string
  accusative: string
}

const THOUSAND: ScaleNoun = { singular: 'ألف', dual: 'ألفان', dualConstruct: 'ألفا', plural: 'آلاف', accusative: 'ألفًا' }
const MILLION: ScaleNoun = { singular: 'مليون', dual: 'مليونان', dualConstruct: 'مليونا', plural: 'ملايين', accusative: 'مليونًا' }
const MILLIARD: ScaleNoun = { singular: 'مليار', dual: 'ملياران', dualConstruct: 'مليارا', plural: 'مليارات', accusative: 'مليارًا' }
const BILLION: ScaleNoun = { singular: 'بليون', dual: 'بليونان', dualConstruct: 'بليونا', plural: 'بلايين', accusative: 'بليونًا' }
const TRILLION: ScaleNoun = { singular: 'تريليون', dual: 'تريليونان', dualConstruct: 'تريليونا', plural: 'تريليونات', accusative: 'تريليونًا' }

/** Largest whole number that can be put in words: 999 trillion and the rest. */
export const MAX_WORDS_INTEGER = 10n ** 15n - 1n

interface ArabicStyle {
  hundred: 'مائة' | 'مئة'
  joined: boolean
  billion: ScaleNoun
  explicitTwo: boolean
}

/** The numeral words for 3–99 (R2, R3, R4). `beforeNoun` is true when a plural noun follows directly. */
function belowHundred(r: number, feminine: boolean, beforeNoun: boolean): string {
  if (r <= 10) {
    if (feminine && r === 8 && beforeNoun) return 'ثماني'
    return (feminine ? ONES_F : ONES_M)[r] ?? ''
  }
  if (r < 20) return (feminine ? TEENS_F : TEENS_M)[r - 11] ?? ''
  const unit = r % 10
  const ten = TENS[Math.floor(r / 10)] ?? ''
  if (unit === 0) return ten
  const unitWord = feminine ? (unit === 1 ? 'إحدى' : ONES_F[unit] ?? '') : ONES_M[unit] ?? ''
  return `${unitWord} و${ten}`
}

/** 100–900. `construct` is true when the counted word follows directly, which shortens the dual (R6). */
function hundredsWord(h: number, construct: boolean, style: ArabicStyle): string {
  if (h === 1) return style.hundred
  if (h === 2) return `${style.hundred === 'مائة' ? 'مائت' : 'مئت'}${construct ? 'ا' : 'ان'}`
  const stem = HUNDRED_STEMS[h - 3] ?? ''
  if (style.joined) return `${stem}${style.hundred}`
  return `${h === 8 ? 'ثماني' : stem} ${style.hundred}`
}

/** A group 1–999 counting a scale word (ألف, مليون, …). `construct`: the final noun follows it directly. */
function scaleGroup(c: number, noun: ScaleNoun, construct: boolean, style: ArabicStyle): string {
  const h = Math.floor(c / 100)
  const r = c % 100
  const dual = construct ? noun.dualConstruct : noun.dual
  if (r === 0) return `${hundredsWord(h, true, style)} ${noun.singular}`
  if (h === 0) {
    if (r === 1) return noun.singular
    if (r === 2) return dual
  } else {
    if (r === 1) return `${hundredsWord(h, true, style)} ${noun.singular} و${noun.singular}`
    if (r === 2) return `${hundredsWord(h, true, style)} ${noun.singular} و${dual}`
  }
  const lead = h === 0 ? '' : `${hundredsWord(h, false, style)} و`
  if (r <= 10) return `${lead}${belowHundred(r, false, true)} ${noun.plural}`
  return `${lead}${belowHundred(r, false, false)} ${construct ? noun.singular : noun.accusative}`
}

/** The last group 1–999 with the counted noun itself (R1–R6, R9). */
function nounGroup(c: number, noun: ArabicCountedNoun, style: ArabicStyle): string {
  const feminine = noun.gender === 'feminine'
  const h = Math.floor(c / 100)
  const r = c % 100
  if (r === 0) return `${hundredsWord(h, true, style)} ${noun.singular}`
  const lead = h === 0 ? '' : `${hundredsWord(h, false, style)} و`
  if (r === 1) return `${lead}${noun.singular} ${feminine ? 'واحدة' : 'واحد'}`
  if (r === 2) return `${lead}${noun.dual}${style.explicitTwo ? (feminine ? ' اثنتان' : ' اثنان') : ''}`
  if (r <= 10) return `${lead}${belowHundred(r, feminine, true)} ${noun.plural}`
  return `${lead}${belowHundred(r, feminine, false)} ${noun.accusative}`
}

/** The last group 1–999 with no noun after it: the bare number. */
function bareGroup(c: number, feminine: boolean, style: ArabicStyle): string {
  const h = Math.floor(c / 100)
  const r = c % 100
  if (r === 0) return hundredsWord(h, false, style)
  const lead = h === 0 ? '' : `${hundredsWord(h, false, style)} و`
  if (r <= 2) return `${lead}${(feminine ? ONES_F : ONES_M)[r] ?? ''}`
  return `${lead}${belowHundred(r, feminine, false)}`
}

/** n ≥ 0 in Arabic words; with a noun, n of that noun. */
function arabicCount(n: bigint, noun: ArabicCountedNoun | null, feminine: boolean, style: ArabicStyle): string {
  if (n === 0n) return noun === null ? 'صفر' : `صفر ${noun.singular}`
  const scales: readonly (ScaleNoun | null)[] = [null, THOUSAND, MILLION, style.billion, TRILLION]
  const groups: number[] = []
  for (let rest = n; rest > 0n; rest /= 1000n) groups.push(Number(rest % 1000n))
  const parts: string[] = []
  for (let i = groups.length - 1; i >= 1; i--) {
    const count = groups[i] ?? 0
    const scale = scales[i]
    if (count === 0 || scale == null) continue
    const nothingBelow = groups.slice(0, i).every((g) => g === 0)
    parts.push(scaleGroup(count, scale, nothingBelow && noun !== null, style))
  }
  const last = groups[0] ?? 0
  if (last > 0) parts.push(noun === null ? bareGroup(last, feminine, style) : nounGroup(last, noun, style))
  const text = parts.join(' و')
  return last === 0 && noun !== null ? `${text} ${noun.singular}` : text
}

// ------------------------------------------------------------------------------------------------ English

const EN_SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'] as const
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'] as const
const EN_SCALES = ['', 'thousand', 'million', 'billion', 'trillion'] as const

function englishBelowHundred(r: number): string {
  if (r < 20) return EN_SMALL[r] ?? ''
  const unit = r % 10
  const ten = EN_TENS[Math.floor(r / 10)] ?? ''
  return unit === 0 ? ten : `${ten}-${EN_SMALL[unit] ?? ''}`
}

function englishGroup(c: number, and: boolean): string {
  const h = Math.floor(c / 100)
  const r = c % 100
  if (h === 0) return englishBelowHundred(r)
  const hundreds = `${EN_SMALL[h] ?? ''} hundred`
  return r === 0 ? hundreds : `${hundreds}${and ? ' and ' : ' '}${englishBelowHundred(r)}`
}

function englishCount(n: bigint, and: boolean): string {
  if (n === 0n) return 'zero'
  const groups: number[] = []
  for (let rest = n; rest > 0n; rest /= 1000n) groups.push(Number(rest % 1000n))
  const parts: string[] = []
  for (let i = groups.length - 1; i >= 0; i--) {
    const count = groups[i] ?? 0
    if (count === 0) continue
    const words = englishGroup(count, and)
    if (i > 0) parts.push(`${words} ${EN_SCALES[i] ?? ''}`)
    else parts.push(and && parts.length > 0 && count < 100 ? `and ${words}` : words)
  }
  return parts.join(' ')
}

// ------------------------------------------------------------------------------------------------- public

function arabicStyle(options: WordsStyleOptions, explicitTwo: boolean, where: string): ArabicStyle {
  const hundred = options.hundred ?? 'مائة'
  const hundreds = options.hundreds ?? 'joined'
  const billion = options.billion ?? 'مليار'
  const check = (name: string, value: unknown, allowed: readonly unknown[]): void => {
    if (!allowed.includes(value)) {
      fail(
        'invalid-option',
        { message: `${where}: option ${name} is ${show(value)}.`, fix: `Use one of: ${allowed.map(show).join(', ')}.` },
        { message: `${where}: قيمة الخيار ${name} هي ${show(value)}.`, fix: `استخدم إحدى القيم: ${allowed.map(show).join('، ')}.` },
      )
    }
  }
  check('hundred', hundred, ['مائة', 'مئة'])
  check('hundreds', hundreds, ['joined', 'separate'])
  check('billion', billion, ['مليار', 'بليون'])
  return { hundred, joined: hundreds === 'joined', billion: billion === 'مليار' ? MILLIARD : BILLION, explicitTwo }
}

function checkLocale(locale: unknown, where: string): 'ar' | 'en' {
  if (locale === undefined) return 'ar'
  if (locale === 'ar' || locale === 'en') return locale
  return fail(
    'unsupported-locale',
    { message: `${where}: locale ${show(locale)} is not supported for words.`, fix: `Use 'ar' or 'en'.` },
    { message: `${where}: اللغة ${show(locale)} غير مدعومة في التفقيط.`, fix: `استخدم 'ar' أو 'en'.` },
  )
}

function checkRange(magnitude: bigint, where: string): void {
  if (magnitude > MAX_WORDS_INTEGER) {
    fail(
      'words-out-of-range',
      { message: `${where}: ${magnitude} is beyond 999 trillion, the largest number this module puts in words.`, fix: `Show the amount in digits with formatMoney().` },
      { message: `${where}: العدد ${magnitude} أكبر من 999 تريليون، وهو أقصى ما يُكتب بالحروف هنا.`, fix: `اعرض المبلغ بالأرقام باستخدام formatMoney().` },
    )
  }
}

const stripTanween = (text: string): string => text.replace(/[\u064b\u064d]/g, '')

/** True when amountInWords can spell this currency without being given nouns. */
export function hasAmountWords(currency: string): boolean {
  return Object.prototype.hasOwnProperty.call(AMOUNT_WORD_NOUNS, currency)
}

/**
 * A whole number in words.
 *
 *   numberInWords(1250)                        // ألف ومائتان وخمسون
 *   numberInWords(13, { gender: 'feminine' })  // ثلاث عشرة
 *   numberInWords(1250, { locale: 'en' })      // one thousand two hundred fifty
 */
export function numberInWords(value: number | bigint, options: NumberInWordsOptions = {}): string {
  const where = 'numberInWords()'
  if (typeof value !== 'bigint' && !(typeof value === 'number' && Number.isSafeInteger(value))) {
    fail(
      'invalid-minor',
      { message: `${where}: expected a whole number (a safe integer or a bigint), got ${show(value)}.`, fix: `Fractions are not read: pass the integer part, or use amountInWords() for money.` },
      { message: `${where}: المتوقع عدد صحيح (عدد صحيح آمن أو bigint)، والقيمة المستلمة ${show(value)}.`, fix: `الكسور لا تُقرأ: مرِّر الجزء الصحيح، أو استخدم amountInWords() للمبالغ.` },
    )
  }
  const n = BigInt(value)
  const magnitude = n < 0n ? -n : n
  checkRange(magnitude, where)
  const locale = checkLocale(options.locale, where)
  if (locale === 'en') return `${n < 0n ? 'minus ' : ''}${englishCount(magnitude, options.and ?? false)}`
  const text = arabicCount(magnitude, null, options.gender === 'feminine', arabicStyle(options, false, where))
  const signed = `${n < 0n ? 'سالب ' : ''}${text}`
  return options.tanween === false ? stripTanween(signed) : signed
}

/**
 * A Money value in words.
 *
 *   amountInWords(money(150050, 'EGP'))                     // ألف وخمسمائة جنيه مصري وخمسون قرشًا
 *   amountInWords(money(150050, 'EGP'), { closing: true })  // … فقط لا غير
 *   amountInWords(money(150050, 'EGP'), { locale: 'en' })   // one thousand five hundred Egyptian pounds and fifty piastres
 *
 * Built-in nouns exist for EGP and SAR. Any other currency throws `words-unsupported-currency` unless you pass
 * `nouns`: unit and subunit forms are not guessed.
 */
export function amountInWords(amount: Money, options: AmountInWordsOptions = {}): string {
  const where = 'amountInWords()'
  const value = minorOf(amount, where)
  const record = requireCurrency(amount.currency)
  const locale = checkLocale(options.locale, where)
  const nouns = options.nouns ?? AMOUNT_WORD_NOUNS[record.code]
  if (nouns === undefined) {
    const known = CURRENCY_CODES.filter(hasAmountWords).join(', ')
    return fail(
      'words-unsupported-currency',
      {
        message: `${where}: there are no verified unit and subunit nouns for ${record.code}, so it is not put in words.`,
        fix: `Built in: ${known}. For ${record.code} pass your own wording in the nouns option (singular, dual, plural and accusative forms).`,
      },
      {
        message: `${where}: لا توجد صيغ موثَّقة لاسم العملة ${record.code} وكسرها، فلا يُكتب المبلغ بالحروف.`,
        fix: `المتاح: ${known}. للعملة ${record.code} مرِّر الصيغ بنفسك في الخيار nouns (المفرد والمثنى والجمع والتمييز المنصوب).`,
      },
    )
  }
  const negative = value < 0n
  const magnitude = negative ? -value : value
  const scale = 10n ** BigInt(record.minorDigits)
  const major = magnitude / scale
  const minor = magnitude % scale
  checkRange(major, where)
  if (minor > 0n && nouns.subunit === null) {
    return fail(
      'words-unsupported-currency',
      { message: `${where}: the amount has minor units but no subunit noun was given for ${record.code}.`, fix: `Add subunit to the nouns option.` },
      { message: `${where}: في المبلغ كسور ولم تُحدَّد صيغ اسم الكسر للعملة ${record.code}.`, fix: `أضف subunit إلى الخيار nouns.` },
    )
  }
  const closing = options.closing === true ? 'suffix' : options.closing === undefined || options.closing === false ? 'none' : options.closing
  if (closing !== 'none' && closing !== 'suffix' && closing !== 'wrap') {
    fail(
      'invalid-option',
      { message: `${where}: option closing is ${show(options.closing)}.`, fix: `Use true, false, 'suffix' or 'wrap'.` },
      { message: `${where}: قيمة الخيار closing هي ${show(options.closing)}.`, fix: `استخدم true أو false أو 'suffix' أو 'wrap'.` },
    )
  }
  const unit = options.currencyName === 'short' ? nouns.shortUnit ?? nouns.unit : nouns.unit
  const showMajor = major > 0n || minor === 0n

  if (locale === 'en') {
    const and = options.and ?? false
    const parts: string[] = []
    if (showMajor) parts.push(`${englishCount(major, and)} ${major === 1n ? unit.en.one : unit.en.other}`)
    if (minor > 0n && nouns.subunit !== null) parts.push(`${englishCount(minor, and)} ${minor === 1n ? nouns.subunit.en.one : nouns.subunit.en.other}`)
    return `${negative ? 'minus ' : ''}${parts.join(' and ')}${closing === 'none' ? '' : ' only'}`
  }

  const style = arabicStyle(options, options.explicitTwo ?? false, where)
  const parts: string[] = []
  if (showMajor) parts.push(arabicCount(major, unit.ar, false, style))
  if (minor > 0n && nouns.subunit !== null) parts.push(arabicCount(minor, nouns.subunit.ar, false, style))
  const phrase = `${negative ? 'سالب ' : ''}${parts.join(' و')}`
  const text = closing === 'suffix' ? `${phrase} فقط لا غير` : closing === 'wrap' ? `فقط ${phrase} لا غير` : phrase
  return options.tanween === false ? stripTanween(text) : text
}
