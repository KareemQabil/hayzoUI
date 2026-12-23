/**
 * arabic.number.v1 — what to tell the person for each parse error: what is wrong, and how to fix it.
 * Arabic and English. Digits inside a message follow the requested numerals and are never separated by an
 * ASCII space. These are defaults; a product can replace the wording and keep the codes.
 */
import { formatNumber, transliterateDigits, type NumberNumerals } from './format'
import type { NumberError } from './parse'

export interface NumberErrorText {
  code: NumberError['code']
  /** What is wrong. */
  message: string
  /** What to do about it. */
  fix: string
}

export interface DescribeNumberErrorOptions {
  /** Default "ar". */
  language?: 'ar' | 'en'
  /** Numerals for any figure inside the message. Default "latn". */
  numerals?: NumberNumerals
}

export function describeNumberError(error: NumberError, options: DescribeNumberErrorOptions = {}): NumberErrorText {
  const ar = (options.language ?? 'ar') === 'ar'
  const numerals = options.numerals ?? 'latn'
  const n = (count: number | undefined): string => transliterateDigits(String(count ?? 0), numerals)
  // A negative bound is isolated (U+2066 … U+2069): inside an Arabic sentence a bare "-50" is drawn as "50-".
  const bound = error.bound === undefined ? '' : formatNumber(error.bound, { numerals, isolate: error.bound.startsWith('-') })
  const char = error.char ?? ''
  const say = (arMessage: string, arFix: string, enMessage: string, enFix: string): NumberErrorText => ({
    code: error.code,
    message: ar ? arMessage : enMessage,
    fix: ar ? arFix : enFix,
  })
  switch (error.code) {
    case 'invalid-character':
      return say(`الرمز «${char}» لا يصلح في رقم.`, 'اكتب أرقامًا فقط، مع علامة عشرية واحدة عند الحاجة.', `The character "${char}" cannot be part of a number.`, 'Use digits only, with one decimal separator if needed.')
    case 'ambiguous-comma':
      return say(
        'الفاصلة هنا تحتمل معنيين: علامة عشرية أو فاصل آلاف.',
        'اختر القراءة المقصودة من الاقتراحات، أو اكتب العلامة العشرية «٫» أو نقطة.',
        'The comma here can be read two ways: as a decimal separator or as a thousands separator.',
        'Pick the reading you mean from the suggestions, or write the decimal separator as "." or "٫".',
      )
    case 'multiple-decimal':
      return say('في الرقم أكثر من علامة عشرية.', 'أبقِ علامة عشرية واحدة.', 'The number has more than one decimal separator.', 'Keep a single decimal separator.')
    case 'invalid-grouping':
      return say(
        'فواصل الآلاف في غير موضعها.',
        'اجعل كل مجموعة بعد الأولى ثلاثة أرقام، أو احذف الفواصل.',
        'The thousands separators are in the wrong places.',
        'Make every group after the first exactly three digits, or remove the separators.',
      )
    case 'negative-not-allowed':
      return say('لا يُقبل هنا رقم سالب.', 'احذف علامة السالب.', 'A negative number is not accepted here.', 'Remove the minus sign.')
    case 'percent-not-allowed':
      return say('لا تُقبل هنا علامة النسبة المئوية.', 'احذف العلامة واكتب الرقم وحده.', 'A percent sign is not accepted here.', 'Remove the sign and write the number alone.')
    case 'sign-position':
      return say('علامة الإشارة في غير موضعها.', 'اكتب الإشارة مرة واحدة قبل الرقم.', 'The sign is in the wrong place.', 'Write the sign once, before the number.')
    case 'too-many-fraction-digits':
      if (error.maxFractionDigits === 0) {
        return say('يُقبل هنا عدد صحيح فقط.', 'احذف الكسر العشري.', 'Only a whole number is accepted here.', 'Remove the decimal part.')
      }
      return say(
        'الخانات العشرية أكثر من المسموح.',
        `الحد الأقصى للخانات العشرية: ${n(error.maxFractionDigits)}.`,
        'There are too many digits after the decimal separator.',
        `Maximum digits after the decimal separator: ${n(error.maxFractionDigits)}.`,
      )
    case 'too-large':
      return say('الرقم أطول من المسموح.', `الحد الأقصى للخانات الصحيحة: ${n(error.maxIntegerDigits)}.`, 'The number is too long.', `Maximum digits before the decimal separator: ${n(error.maxIntegerDigits)}.`)
    case 'no-digits':
      return say('لا يوجد رقم.', 'اكتب رقمًا.', 'There is no number here.', 'Type a number.')
    case 'below-min':
      return say('القيمة أقل من الحد الأدنى.', `اكتب قيمة لا تقل عن ${bound}.`, 'The value is below the minimum.', `Enter a value of at least ${bound}.`)
    case 'above-max':
      return say('القيمة أكبر من الحد الأقصى.', `اكتب قيمة لا تزيد على ${bound}.`, 'The value is above the maximum.', `Enter a value of at most ${bound}.`)
  }
}
