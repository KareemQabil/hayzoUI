/**
 * arabic.date — typed problems. Every failure carries a code, a sentence saying what is wrong and a sentence
 * saying how to fix it, in Arabic and English.
 *
 * Two shapes, one vocabulary:
 *   - `DateResult<T>`  returned by functions whose failure depends on user data (parsing, calendar conversion).
 *   - `DateError`      thrown by convenience functions that return a plain value (`addDays`, `formatDate`, …)
 *                      when they are handed something that can never work. Each has a non-throwing `try*` twin
 *                      where the failure can depend on data.
 */

export type DateErrorCode =
  /** A value that should be a canonical `YYYY-MM-DD` date is not one. */
  | 'invalid-iso'
  /** Typed text does not have the shape of a date (three number groups, known separators). */
  | 'invalid-format'
  /** Typed text holds a character that is neither a digit, a separator nor an era mark. */
  | 'invalid-character'
  /** The year is not written with four digits (or two, when a pivot is given). */
  | 'invalid-year'
  /** Month outside 1…12. */
  | 'invalid-month'
  /** Day outside 1…31 (Gregorian) or 1…30 (Hijri) — no month has it. */
  | 'invalid-day'
  /** The day is a real day number, but this month of this year is shorter. */
  | 'day-out-of-month'
  /** Two-digit year without a pivot: the century is unknown. */
  | 'two-digit-year'
  /** Day/month order is not pinned and more than one reading is a real date. */
  | 'ambiguous-order'
  /** The text names one calendar (هـ / م) and the field is set to the other. */
  | 'calendar-mismatch'
  /** Some date parts are filled in and some are not. */
  | 'incomplete'
  /** Outside the range this calendar has data for (Umm al-Qura: 1300–1600 AH), or outside 0001–9999. */
  | 'out-of-range'
  | 'unsupported-calendar'
  | 'unsupported-locale'
  | 'unsupported-region'
  /** A programming mistake: a non-integer amount, a bad option value. */
  | 'invalid-argument'

export interface DateMessage {
  ar: string
  en: string
}

/** A plain-data description of what went wrong. Safe to store, log or send. */
export interface DateIssue {
  code: DateErrorCode
  /** What is wrong. */
  message: DateMessage
  /** What to do about it. */
  fix: DateMessage
  /** Machine-readable context: offending value, limits, the reading the error was found under. */
  details: Readonly<Record<string, string | number | null>>
}

export type DateResult<T> = { ok: true; value: T } | { ok: false; error: DateIssue }

export class DateError extends Error {
  readonly code: DateErrorCode
  readonly issue: DateIssue
  constructor(issue: DateIssue) {
    super(`[${issue.code}] ${issue.message.en} ${issue.fix.en}`)
    this.name = 'DateError'
    this.code = issue.code
    this.issue = issue
  }
  /** How to fix it, in Arabic and English. */
  get fix(): DateMessage {
    return this.issue.fix
  }
}

export function ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value }
}

export function fail(issue: DateIssue): { ok: false; error: DateIssue } {
  return { ok: false, error: issue }
}

/** Returns the value of a result or throws its issue as a `DateError`. */
export function unwrap<T>(result: DateResult<T>): T {
  if (result.ok) return result.value
  throw new DateError(result.error)
}

type Details = Record<string, string | number | null>

const TEXT: Record<DateErrorCode, (d: Details) => { message: DateMessage; fix: DateMessage }> = {
  'invalid-iso': (d) => ({
    message: {
      ar: `القيمة «${d.value}» ليست تاريخًا بالصيغة القياسية YYYY-MM-DD.`,
      en: `"${d.value}" is not a canonical YYYY-MM-DD date.`,
    },
    fix: {
      ar: 'مرّر تاريخًا ميلاديًّا حقيقيًّا بأرقام لاتينية مثل 2026-11-11، أو استخدم parseDateText لقراءة ما يكتبه المستخدم.',
      en: 'Pass a real Gregorian date in ASCII digits such as 2026-11-11, or use parseDateText for text typed by a user.',
    },
  }),
  'invalid-format': () => ({
    message: { ar: 'النص لا يشبه تاريخًا: المطلوب يوم وشهر وسنة.', en: 'The text is not shaped like a date: a day, a month and a year are expected.' },
    fix: {
      ar: 'اكتب ثلاثة أرقام يفصل بينها «/» أو «-» أو «.» أو مسافة، مثل 11/11/2026.',
      en: 'Type three numbers separated by "/", "-", "." or a space, for example 11/11/2026.',
    },
  }),
  'invalid-character': (d) => ({
    message: { ar: `الحرف «${d.char}» لا يصلح في تاريخ.`, en: `The character "${d.char}" does not belong in a date.` },
    fix: {
      ar: 'استخدم الأرقام والفواصل «/ - .» فقط، ويمكن إضافة «هـ» أو «م» في آخر التاريخ.',
      en: 'Use digits and the separators "/ - ." only; "هـ"/"AH" or "م"/"AD" may follow the date.',
    },
  }),
  'invalid-year': (d) => ({
    message: { ar: `السنة «${d.value}» غير مكتوبة بأربعة أرقام.`, en: `The year "${d.value}" is not written with four digits.` },
    fix: { ar: 'اكتب السنة كاملة بأربعة أرقام، مثل 2026 أو 1448.', en: 'Write the full four-digit year, for example 2026 or 1448.' },
  }),
  'invalid-month': (d) => ({
    message: { ar: `الشهر ${d.month} غير موجود.`, en: `There is no month ${d.month}.` },
    fix: { ar: 'الشهر رقم من 1 إلى 12.', en: 'The month is a number from 1 to 12.' },
  }),
  'invalid-day': (d) => ({
    message: { ar: `اليوم ${d.day} غير موجود في أي شهر.`, en: `No month has a day ${d.day}.` },
    fix: { ar: `اليوم رقم من 1 إلى ${d.max}.`, en: `The day is a number from 1 to ${d.max}.` },
  }),
  'day-out-of-month': (d) => ({
    message: {
      ar: `الشهر ${d.month} من سنة ${d.year} فيه ${d.max} يومًا فقط، واليوم المكتوب ${d.day}.`,
      en: `Month ${d.month} of year ${d.year} has only ${d.max} days; day ${d.day} does not exist.`,
    },
    fix: { ar: `اختر يومًا من 1 إلى ${d.max}.`, en: `Choose a day from 1 to ${d.max}.` },
  }),
  'two-digit-year': (d) => ({
    message: { ar: `السنة في «${d.value}» مكتوبة برقمين، والقرن غير معروف.`, en: `The year in "${d.value}" has two digits; the century is unknown.` },
    fix: {
      ar: 'اكتب السنة بأربعة أرقام. (للمطوّر: مرّر pivotYear لقبول السنة المختصرة.)',
      en: 'Write the year with four digits. (Developer: pass pivotYear to accept two-digit years.)',
    },
  }),
  'ambiguous-order': () => ({
    message: {
      ar: 'ترتيب اليوم والشهر غير واضح: النص يُقرأ بأكثر من تاريخ صحيح.',
      en: 'The day/month order is unclear: the text reads as more than one real date.',
    },
    fix: {
      ar: 'اختر إحدى القراءات المعروضة. (للمطوّر: ثبّت الترتيب بالخيار order أو locale.)',
      en: 'Pick one of the offered readings. (Developer: pin the order with the order or locale option.)',
    },
  }),
  'calendar-mismatch': (d) => ({
    message: {
      ar: `النص مكتوب بتقويم (${d.typed}) والحقل مضبوط على تقويم آخر (${d.expected}).`,
      en: `The text is marked as ${d.typed} but the field expects ${d.expected}.`,
    },
    fix: {
      ar: 'احذف علامة التقويم من آخر التاريخ أو اكتب التاريخ بتقويم الحقل.',
      en: 'Remove the era mark or type the date in the calendar of the field.',
    },
  }),
  incomplete: (d) => ({
    message: { ar: 'التاريخ ناقص: بعض الخانات فارغة.', en: `The date is incomplete: ${d.missing} is missing.` },
    fix: { ar: 'أكمل اليوم والشهر والسنة، أو امسح الخانات كلها.', en: 'Fill in the day, the month and the year, or clear all of them.' },
  }),
  'out-of-range': (d) => ({
    message: {
      ar: `التاريخ خارج النطاق المدعوم لهذا التقويم (${d.calendar}): من ${d.min} إلى ${d.max}.`,
      en: `The date is outside the supported range of ${d.calendar}: ${d.min} to ${d.max}.`,
    },
    fix:
      d.calendar === 'islamic-umalqura'
        ? {
            ar: 'جدول أم القرى يغطي السنوات 1300–1600 هـ فقط. اعرض التاريخ بالميلادي، أو استخدم toHijriTabular لتقريب حسابي معنون بأنه ليس أم القرى.',
            en: 'The Umm al-Qura table covers 1300–1600 AH only. Show the Gregorian date, or use toHijriTabular for an arithmetic approximation that is labelled as not Umm al-Qura.',
          }
        : { ar: 'استخدم تاريخًا داخل النطاق.', en: 'Use a date inside the range.' },
  }),
  'unsupported-calendar': (d) => ({
    message: { ar: `التقويم «${d.value}» غير مدعوم.`, en: `The calendar "${d.value}" is not supported.` },
    fix: { ar: 'المدعوم: gregory و islamic-umalqura.', en: 'Supported: gregory and islamic-umalqura.' },
  }),
  'unsupported-locale': (d) => ({
    message: { ar: `اللغة/المنطقة «${d.value}» غير مدعومة في التواريخ.`, en: `The locale "${d.value}" is not supported for dates.` },
    fix: {
      ar: 'المدعوم في هذا الإصدار: ar-EG و ar-SA و en-US. لا نخمّن أسماء الشهور لمنطقة أخرى.',
      en: 'Supported in this release: ar-EG, ar-SA and en-US. Month names for other regions are not guessed.',
    },
  }),
  'unsupported-region': (d) => ({
    message: { ar: `المنطقة «${d.value}» غير مدعومة.`, en: `The region "${d.value}" is not supported.` },
    fix: {
      ar: 'المدعوم في هذا الإصدار: EG و SA. مرّر أول يوم في الأسبوع صراحةً لأي منطقة أخرى.',
      en: 'Supported in this release: EG and SA. Pass the first day of the week explicitly for any other region.',
    },
  }),
  'invalid-argument': (d) => ({
    message: { ar: `قيمة غير صالحة للخيار ${d.name}: «${d.value}».`, en: `Invalid value for ${d.name}: "${d.value}".` },
    fix: { ar: `المتوقع: ${d.expected}.`, en: `Expected: ${d.expected}.` },
  }),
}

/** Builds the issue for a code. `details` feeds the sentences and is returned as is. */
export function dateIssue(code: DateErrorCode, details: Details = {}): DateIssue {
  const { message, fix } = TEXT[code](details)
  return { code, message, fix, details }
}
