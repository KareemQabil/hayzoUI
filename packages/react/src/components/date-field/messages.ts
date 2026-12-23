/**
 * Why a typed date is not accepted, as sentences. The codes that already exist come from the shared catalogue of
 * @hayzo/arabic/messages; the ones below extend it for a date typed in three parts. Not reviewed by a native editor.
 */
import { builtinMessages, type FormatOptions } from '@hayzo/arabic/messages'

export type DateFieldIssueCode =
  /** Some segments are filled and some are not. */
  | 'date-incomplete'
  /** Fewer than four digits in the year. The century is never guessed. */
  | 'date-short-year'
  | 'date-invalid-month'
  /** No month of this calendar has this day. */
  | 'date-invalid-day'
  /** A real day number, but this month of this year is shorter (30 in a 29-day Safar, 31 April). */
  | 'date-day-out-of-month'
  /** Outside the years this calendar has data for (Umm al-Qura: 1300–1600). */
  | 'date-out-of-range'
  /** The stored value is a real date that the calendar on display cannot express. */
  | 'date-not-in-calendar'
  /** Pasted text that is not one unambiguous date. */
  | 'invalid-date'
  | 'date-before-min'
  | 'date-after-max'
  | 'date-unavailable'
  /** Typed as Gregorian, but the year is far more likely Hijri. There is no value until the person says which. */
  | 'date-year-looks-hijri'
  | 'date-end-before-start'
  /** A typed range runs over a day that cannot be booked. */
  | 'date-range-unavailable'

export interface DateFieldIssue {
  code: DateFieldIssueCode
  /** The sentence for the user, in the field's language and digits. */
  message: string
}

const DATE_MESSAGES = builtinMessages.extend({
  'date-incomplete': {
    ar: 'التاريخ ناقص. يلزم ملء اليوم والشهر والسنة، أو مسح الخانات الثلاث.',
    en: 'This date is incomplete. Fill in the day, the month and the year, or clear all three.',
  },
  'date-short-year': {
    ar: 'السنة غير مكتملة. تُكتب بأربعة أرقام، مثل {example}.',
    en: 'The year is incomplete. Write it with four digits, such as {example}.',
  },
  'date-invalid-month': {
    ar: 'رقم الشهر غير صحيح. الشهر من {min} إلى {max}.',
    en: 'There is no such month. The month is a number from {min} to {max}.',
  },
  'date-invalid-day': {
    ar: 'رقم اليوم غير صحيح. اليوم من {min} إلى {max}.',
    en: 'There is no such day. The day is a number from {min} to {max}.',
  },
  'date-day-out-of-month': {
    ar: 'اليوم {day} غير موجود في {month}. آخر يوم فيه {max}.',
    en: '{month} has no day {day}. Its last day is {max}.',
  },
  'date-out-of-range': {
    ar: 'السنة خارج نطاق التقويم. السنوات المتاحة من {min} إلى {max}.',
    en: 'The year is outside this calendar. Years {min} to {max} are available.',
  },
  'date-not-in-calendar': {
    ar: 'التاريخ المحفوظ {date} خارج جدول تقويم أم القرى، فلا مقابل هجري له هنا. يمكن عرضه بالتقويم الميلادي.',
    en: 'The stored date, {date}, is outside the Umm al-Qura table, so it has no Hijri form here. It can be shown in the Gregorian calendar.',
  },
  'date-unavailable': {
    ar: 'هذا اليوم غير متاح. يمكن اختيار يوم آخر.',
    en: 'This day is not available. Choose another one.',
  },
  'date-year-looks-hijri': {
    ar: 'السنة {year} تبدو هجرية، وهذا الحقل ميلادي. أي التاريخين هو المقصود؟',
    en: 'The year {year} looks like a Hijri year, and this field is Gregorian. Which date is meant?',
  },
  'date-end-before-start': {
    ar: 'تاريخ النهاية قبل تاريخ البداية. يلزم أن تكون النهاية في يوم البداية أو بعده.',
    en: 'The end date is before the start date. It has to be on the start date or after it.',
  },
  'date-range-unavailable': {
    ar: 'المدة تشمل يومًا غير متاح أو أكثر. يمكن اختيار مدة أخرى.',
    en: 'This range includes a day that is not available. Choose another range.',
  },
})

export function dateFieldIssue(code: DateFieldIssueCode, params: Readonly<Record<string, string | number>>, options: FormatOptions): DateFieldIssue {
  return { code, message: DATE_MESSAGES.format(code as string, params, options) }
}
