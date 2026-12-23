/**
 * The counted noun (العدد والمعدود): the numeral and the form of the noun that Arabic grammar asks for after it.
 * Nothing is inflected here. The caller supplies the forms; this module only picks one and writes the number.
 */
import type { DisplayNumerals } from '../digits'
import { isolateValue } from '../list/isolate'
import { PluralError, describeValue } from './errors'
import { RULES, type PluralCategory } from './rules'
import { displayWritten, readWritten } from './written'

/**
 * The forms of one Arabic noun, written by a person who knows the noun. Example, «طلب»:
 * `{ one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }`.
 */
export interface CountedNoun {
  /** Whole phrase for a count of 0, e.g. «لا طلبات». Default: the numeral and `other` («0 طلب»), as CLDR writes units. */
  readonly zero?: string
  /** Whole phrase for exactly 1: «طلب واحد», «فاتورة واحدة». «واحد/واحدة» agrees with the noun's gender, so it is written here. */
  readonly one: string
  /** Whole phrase for exactly 2, the dual: «طلبان», «فاتورتان» (or «طلبين» where the sentence needs the accusative or genitive). */
  readonly two: string
  /** After 3–10 and 103–110, 203–210, …: the plural, genitive: «طلبات», «فواتير». */
  readonly few: string
  /** After 11–99 and 111–199, …: the singular, accusative (tanween fath): «طلبًا», «فاتورةً». */
  readonly many: string
  /** After 100, 1000, 101, 102, and after fractions: the singular, genitive: «طلب», «فاتورة». */
  readonly other: string
}

export interface CountedOptions {
  /** Digits of the number. Default `'latn'` (0–9); `'arab'` writes ٠–٩. */
  numerals?: DisplayNumerals
  /**
   * How 1 and 2 are written. `'words'` (default) follows Arabic usage: no numeral, «طلب واحد» and «طلبان».
   * `'numeral'` keeps a digit for tables, badges and counters: «1 طلب», «2 طلب» (the numeral and `other`).
   */
  oneTwo?: 'words' | 'numeral'
  /** Group the integer part in threes («1,250», «١ ٢٥٠» with U+202F). Default `true`, as `formatCount` and `formatAmount` do. */
  grouping?: boolean
  /** Wrap the phrase in FSI…PDI so the number stays before its noun in any line, LTR lines included. Default `true`. */
  isolate?: boolean
}

const REQUIRED: readonly Exclude<PluralCategory, 'zero'>[] = ['one', 'two', 'few', 'many', 'other']

/**
 * A count with its noun in correct Arabic: `counted(3, order)` → «3 طلبات», `counted(11, order)` → «11 طلبًا»,
 * `counted(2, order)` → «طلبان». The number is written in the requested numerals and groups never use an ASCII space.
 *
 * `n` is a non-negative number, or a decimal string when the visible digits matter («2.50»). A number written with
 * fraction digits always keeps its numeral: «1.0 طلب», «2.5 طلب».
 */
export function counted(n: number | string, noun: CountedNoun, options: CountedOptions = {}): string {
  const { numerals = 'latn', oneTwo = 'words', grouping = true, isolate = true } = options ?? {}
  // An unknown option is refused, not guessed: `toDisplayDigits` would write ٠–٩ for anything that is not 'latn'.
  if (numerals !== 'latn' && numerals !== 'arab') {
    throw new PluralError(
      'invalid-option',
      `numerals: ${describeValue(numerals)} is not a display numbering system.`,
      `Use numerals: 'latn' (0–9) or numerals: 'arab' (٠–٩).`,
      `الخيار numerals: ${describeValue(numerals)} ليس نظام أرقام للعرض. المتاح: 'latn' للأرقام 0–9 أو 'arab' للأرقام ٠–٩.`,
    )
  }
  if (oneTwo !== 'words' && oneTwo !== 'numeral') {
    throw new PluralError(
      'invalid-option',
      `oneTwo: ${describeValue(oneTwo)} is not a way to write 1 and 2.`,
      `Use oneTwo: 'words' («طلب واحد», «طلبان») or oneTwo: 'numeral' («1 طلب», «2 طلب»).`,
      `الخيار oneTwo: ${describeValue(oneTwo)} غير معروف. المتاح: 'words' لكتابة «طلب واحد» و«طلبان»، أو 'numeral' لكتابة «1 طلب» و«2 طلب».`,
    )
  }
  const usable = (form: unknown): boolean => typeof form === 'string' && form.trim() !== ''
  const hasNoun = noun !== null && typeof noun === 'object'
  const missing: PluralCategory[] = REQUIRED.filter((category) => !hasNoun || !usable(noun[category]))
  // `zero` is optional, but when it is given it is the whole phrase the reader sees: an empty one would print nothing.
  if (hasNoun && noun.zero !== undefined && !usable(noun.zero)) missing.unshift('zero')
  if (missing.length > 0) {
    throw new PluralError(
      'missing-plural-form',
      `A counted noun needs the forms one, two, few, many and other as non-empty text (and \`zero\`, when it is given); missing: ${missing.join(', ')}.`,
      `Add ${missing.map((category) => `\`${category}\``).join(', ')}, for example { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }.`,
      `المعدود يحتاج الصيغ: one، two، few، many، other نصوصًا غير فارغة، وكذلك zero إن ذُكرت. الصيغ الناقصة أو الفارغة: ${missing.join('، ')}. مثال كامل: { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }.`,
      missing,
    )
  }
  const written = readWritten(n)
  if (written === null || written.negative) {
    throw new PluralError(
      'invalid-count',
      `${describeValue(n)} cannot be counted: a count is a finite number that is not negative.`,
      'Check the value before formatting; for a negative quantity pass its absolute value and say the direction in the sentence.',
      `القيمة ${describeValue(n)} لا تصلح عددًا للمعدود: العدد قيمة محدودة غير سالبة. يُتحقَّق من القيمة قبل التنسيق، وللكمية السالبة تُمرَّر قيمتها المطلقة ويُذكر الاتجاه في الجملة.`,
    )
  }
  const category = RULES.ar.cardinal(written)
  const inWords = written.fraction === '' && oneTwo === 'words'
  let phrase: string
  if (category === 'zero' && noun.zero !== undefined && written.fraction === '') phrase = noun.zero
  else if (category === 'one' && inWords) phrase = noun.one
  else if (category === 'two' && inWords) phrase = noun.two
  else {
    const form = category === 'few' ? noun.few : category === 'many' ? noun.many : noun.other
    phrase = `${displayWritten(written, numerals, grouping)} ${form}`
  }
  return isolate ? isolateValue(phrase) : phrase
}
