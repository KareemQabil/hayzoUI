/**
 * The built-in catalogue: Arabic and English for every error code `@hayzo/arabic` returns today (amount, Egyptian
 * mobile phone) and for the validation codes a form needs.
 *
 * Wording rules (handoff decision D14, corpus rules R-CNT-001/002/005/007 — all `needs-review` by a native editor):
 * say what went wrong and what to do about it; whole sentences, never fragments; Arabic punctuation («،» «؛» «…»);
 * no Latin words in Arabic text; forms that do not depend on the reader's gender where they read naturally.
 * The `amount.*` and `phone.*` Arabic sentences are kept word for word from the existing catalogue
 * (src/content/messages.ts) so nothing a user already sees changes; some of them use the imperative — see README.
 */
import { CURRENCIES, MAX_INTEGER_DIGITS, formatAmount, type CurrencyCode, type CurrencyDef } from '../amount'
import { NBSP, numericSpaces } from '../digits'
import { EG_MOBILE_PREFIXES } from '../phone'
import { defineMessages, type MessageTools } from './engine'
import { MessageError } from './errors'

function currencyOf(code: unknown): CurrencyDef {
  if (typeof code === 'string' && Object.hasOwn(CURRENCIES, code)) return CURRENCIES[code as CurrencyCode]
  const known = Object.keys(CURRENCIES).join(', ')
  throw new MessageError(
    'invalid-param',
    `currency: ${JSON.stringify(code)} is not a supported currency.`,
    `Pass one of ${known}.`,
    `العملة ${JSON.stringify(code)} غير مدعومة. العملات المتاحة: ${known}.`,
  )
}

function boundOf(bound: unknown): number {
  if (typeof bound === 'number' && Number.isSafeInteger(bound)) return bound
  throw new MessageError(
    'invalid-param',
    `bound: ${String(bound)} is not an amount in minor units.`,
    'Pass the bound as an integer number of minor units (piastres, halalas), for example 150 for 1.50.',
    `الحد ${String(bound)} ليس مبلغًا بالوحدات الصغرى. يُمرَّر الحد عددًا صحيحًا بالوحدات الصغرى (قروش، هللات)، مثل 150 للمبلغ 1.50.`,
  )
}

/** «رقمين», «ثلاثة أرقام»: the object of «يقبل», so the forms are accusative. 1–3 keep the existing spelled-out wording. */
function fractionDigitsAr(count: number, t: MessageTools<'ar'>): string {
  if (count === 3) return 'ثلاثة أرقام'
  const n = t.n(count)
  return t.plural(count, { zero: `${n} رقم`, one: 'رقمًا واحدًا', two: 'رقمين', few: `${n} أرقام`, many: `${n} رقمًا`, other: `${n} رقم` })
}

/** «010 1234 5678» in the display numerals, groups joined by U+00A0, isolated like every phone number. */
function examplePhone(t: MessageTools): string {
  return t.v(t.n(numericSpaces('010 1234 5678')))
}

interface CharParams {
  /** The character that was rejected, exactly as typed. */
  char: string
}
export interface CurrencyParams {
  currency: CurrencyCode
}
export interface BoundParams extends CurrencyParams {
  /** The bound in minor units, as `parseAmount` reports it. */
  bound: number
}

export const builtinMessages = defineMessages({
  // ── Form validation ────────────────────────────────────────────────────────────────────────────────────────
  required: {
    ar: 'هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.',
    en: 'This field is required. Fill it in to continue.',
  },
  'too-short': {
    ar: {
      plural: 'min',
      zero: 'النص أقصر من المطلوب. أقل طول مقبول {min} حرف.',
      one: 'النص أقصر من المطلوب. أقل طول مقبول حرف واحد.',
      two: 'النص أقصر من المطلوب. أقل طول مقبول حرفان.',
      few: 'النص أقصر من المطلوب. أقل طول مقبول {min} أحرف.',
      many: 'النص أقصر من المطلوب. أقل طول مقبول {min} حرفًا.',
      other: 'النص أقصر من المطلوب. أقل طول مقبول {min} حرف.',
    },
    en: {
      plural: 'min',
      one: 'This text is too short. Use at least {min} character.',
      other: 'This text is too short. Use at least {min} characters.',
    },
  },
  'too-long': {
    ar: {
      plural: 'max',
      zero: 'النص أطول من المسموح. أقصى طول مقبول {max} حرف.',
      one: 'النص أطول من المسموح. أقصى طول مقبول حرف واحد.',
      two: 'النص أطول من المسموح. أقصى طول مقبول حرفان.',
      few: 'النص أطول من المسموح. أقصى طول مقبول {max} أحرف.',
      many: 'النص أطول من المسموح. أقصى طول مقبول {max} حرفًا.',
      other: 'النص أطول من المسموح. أقصى طول مقبول {max} حرف.',
    },
    en: {
      plural: 'max',
      one: 'This text is too long. Use at most {max} character.',
      other: 'This text is too long. Use at most {max} characters.',
    },
  },
  min: {
    ar: 'القيمة أقل من الحد الأدنى. أقل قيمة مقبولة {min}.',
    en: 'This value is too low. The lowest value accepted is {min}.',
  },
  max: {
    ar: 'القيمة أعلى من الحد الأقصى. أعلى قيمة مقبولة {max}.',
    en: 'This value is too high. The highest value accepted is {max}.',
  },
  pattern: {
    ar: 'الصيغة المكتوبة لا تطابق الصيغة المطلوبة. يمكن تعديلها وفق المثال أو التعليمات المرفقة بالحقل.',
    en: 'This does not match the expected format. Edit it to follow the example or the hint shown with the field.',
  },
  'invalid-number': {
    ar: 'القيمة المكتوبة ليست رقمًا صالحًا. تُكتب بالأرقام فقط، مع فاصلة عشرية واحدة عند الحاجة.',
    en: 'This is not a valid number. Use digits only, with one decimal separator if needed.',
  },
  'invalid-date': {
    ar: 'التاريخ المكتوب غير صالح. يمكن اختياره من التقويم أو كتابته بالصيغة الموضّحة مع الحقل.',
    en: 'This date is not valid. Pick it from the calendar or type it in the format shown with the field.',
  },
  'date-before-min': {
    ar: 'التاريخ قبل أول موعد مسموح. أول تاريخ مقبول {min}.',
    en: 'This date is too early. The earliest date accepted is {min}.',
  },
  'date-after-max': {
    ar: 'التاريخ بعد آخر موعد مسموح. آخر تاريخ مقبول {max}.',
    en: 'This date is too late. The latest date accepted is {max}.',
  },
  'invalid-phone': {
    ar: 'رقم الهاتف غير صالح. يُكتب بالأرقام فقط، مع مفتاح الدولة أو من دونه.',
    en: 'This phone number is not valid. Use digits only, with or without the country code.',
  },
  'invalid-iban': {
    ar: 'رقم الحساب الدولي (الآيبان) غير صالح. يمكن مطابقته حرفًا حرفًا لما في كشف الحساب أو تطبيق البنك.',
    en: 'This IBAN is not valid. Compare it character by character with your bank statement or banking app.',
  },
  'unsupported-region': {
    ar: 'المنطقة {region} غير مدعومة في هذا الإصدار. المناطق المدعومة: مصر والسعودية.',
    en: 'The region {region} is not supported in this release. Supported regions: Egypt and Saudi Arabia.',
  },

  // ── Amount (AmountErrorCode in ../amount) ──────────────────────────────────────────────────────────────────
  'amount.required': {
    ar: 'أدخل المبلغ.',
    en: 'Enter the amount.',
  },
  'amount.invalid-character': {
    ar: '«{char}» ليس رقمًا ولا فاصلة مدعومة. اكتب المبلغ بالأرقام فقط؛ العملة محددة بجانب الحقل.',
    en: '“{char}” is not a digit or a supported separator. Type the amount in digits only; the currency is set next to the field.',
  },
  'amount.ambiguous-comma': {
    ar: 'الفاصلة «{char}» قد تعني فاصلة عشرية أو فاصل آلاف، لذلك لم نفسّرها. استخدم «.» أو «٫» للكسور، أو اختر المعنى المقصود.',
    en: 'The comma “{char}” could be a decimal separator or a thousands separator, so it was not interpreted. Use “.” for decimals, or choose the meaning you intended.',
  },
  'amount.multiple-decimal': {
    ar: 'في المبلغ أكثر من فاصلة عشرية، فلا يمكن تحديد قيمته. أبقِ فاصلة واحدة فقط.',
    en: 'The amount has more than one decimal separator, so its value cannot be determined. Keep only one.',
  },
  'amount.invalid-grouping': {
    ar: (_p: unknown, t) => `فاصل الآلاف في غير موضعه. اكتب المبلغ دون فواصل، مثل ${t.n('1234.50')}.`,
    en: (_p: unknown, t) => `A thousands separator is in the wrong place. Type the amount without separators, for example ${t.n('1234.50')}.`,
  },
  'amount.negative-not-allowed': {
    ar: 'هذا الحقل لا يقبل المبالغ السالبة.',
    en: 'This field does not accept negative amounts. Remove the minus sign.',
  },
  'amount.sign-position': {
    ar: 'ضع علامة السالب قبل الرقم، لا بعده.',
    en: 'Put the minus sign before the number, not after it.',
  },
  'amount.too-many-fraction-digits': {
    ar: (p: CurrencyParams, t) => {
      const currency = currencyOf(p.currency)
      if (currency.minorDigits === 0) return `لا يقبل ${currency.nameAr} كسورًا عشرية. يُكتب المبلغ عددًا صحيحًا.`
      return `يقبل ${currency.nameAr} ${fractionDigitsAr(currency.minorDigits, t)} بعد الفاصلة كحد أقصى. لم نقرّب المبلغ حتى لا تتغير قيمته.`
    },
    en: (p: CurrencyParams, t) => {
      const currency = currencyOf(p.currency)
      if (currency.minorDigits === 0) return `${t.v(currency.code)} does not accept decimals. Type a whole amount.`
      const places = t.plural(currency.minorDigits, { one: `${t.n(currency.minorDigits)} decimal place`, other: `${t.n(currency.minorDigits)} decimal places` })
      return `${t.v(currency.code)} accepts at most ${places}. The amount was not rounded, so its value has not changed.`
    },
  },
  'amount.too-large': {
    ar: (_p: unknown, t) => `المبلغ أطول من الحد المدعوم (${t.n(MAX_INTEGER_DIGITS)} رقمًا قبل الفاصلة).`,
    en: (_p: unknown, t) => `The amount is longer than the supported limit (${t.n(MAX_INTEGER_DIGITS)} digits before the decimal separator).`,
  },
  'amount.no-digits': {
    ar: 'أدخل رقمًا.',
    en: 'Enter a number.',
  },
  'amount.below-min': {
    ar: (p: BoundParams, t) => `أقل مبلغ مسموح به ${t.v(formatAmount(boundOf(p.bound), { currency: currencyOf(p.currency).code, numerals: t.numerals, symbol: true }))}.`,
    en: (p: BoundParams, t) => `The lowest amount allowed is ${t.v(formatAmount(boundOf(p.bound), { currency: currencyOf(p.currency).code, numerals: t.numerals }) + NBSP + p.currency)}.`,
  },
  'amount.above-max': {
    ar: (p: BoundParams, t) => `أعلى مبلغ مسموح به ${t.v(formatAmount(boundOf(p.bound), { currency: currencyOf(p.currency).code, numerals: t.numerals, symbol: true }))}.`,
    en: (p: BoundParams, t) => `The highest amount allowed is ${t.v(formatAmount(boundOf(p.bound), { currency: currencyOf(p.currency).code, numerals: t.numerals }) + NBSP + p.currency)}.`,
  },

  // ── Egyptian mobile phone (PhoneErrorCode in ../phone) ─────────────────────────────────────────────────────
  'phone.required': {
    ar: 'أدخل رقم المحمول.',
    en: 'Enter the mobile number.',
  },
  'phone.invalid-character': {
    ar: '«{char}» ليس رقمًا. أدخل رقم المحمول بالأرقام فقط.',
    en: '“{char}” is not a digit. Enter the mobile number in digits only.',
  },
  'phone.too-short': {
    ar: (_p: unknown, t) => `الرقم أقصر من رقم المحمول المصري (${t.n(11)} رقمًا، مثل ${examplePhone(t)}).`,
    en: (_p: unknown, t) => `This number is shorter than an Egyptian mobile number (${t.n(11)} digits, for example ${examplePhone(t)}).`,
  },
  'phone.too-long': {
    ar: (_p: unknown, t) => `الرقم أطول من رقم المحمول المصري (${t.n(11)} رقمًا، مثل ${examplePhone(t)}).`,
    en: (_p: unknown, t) => `This number is longer than an Egyptian mobile number (${t.n(11)} digits, for example ${examplePhone(t)}).`,
  },
  'phone.invalid-prefix': {
    ar: (_p: unknown, t) => `يبدأ رقم المحمول المصري بـ ${t.list(EG_MOBILE_PREFIXES.map(t.n), 'disjunction')}.`,
    en: (_p: unknown, t) => `Egyptian mobile numbers start with ${t.list(EG_MOBILE_PREFIXES.map(t.n), 'disjunction')}.`,
  },
})

/** Every code of the built-in catalogue. */
export type MessageCode = (typeof builtinMessages.codes)[number]
