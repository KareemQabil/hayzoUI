/** Values, times and labels as text, in the reader's language and numerals. */
import { formatDate } from '@hayzo/arabic/date'
import { formatMoney, getCurrency, type MoneyLocale } from '@hayzo/arabic/money'
import { formatNumber, transliterateDigits, type Decimal } from '@hayzo/arabic/number'
import { isolateValue } from '@hayzo/arabic/messages'
import { ISO_TIME } from './engine'
import { errors } from './errors'
import { terminating, type Exact } from './exact'
import type { TraceLabel, TraceTextOptions } from './types'

export interface Voice {
  readonly language: 'ar' | 'en'
  readonly numerals: 'latn' | 'arab' | 'arabext'
  readonly isolate: boolean
  /** Digits of a counted phrase; the messages module writes latn and arab. */
  digits(text: string): string
  label(label: TraceLabel | undefined, id: string): string
  /** An amount or a number. `percent` writes 14% for 14. */
  value(value: Exact, percent?: boolean): string
  time(iso: string): string
}

const NUMBER = /[0-9\u0660-\u0669][0-9\u0660-\u0669.,\u066b\u202f]*/

/** The value as a decimal, and whether something had to be left out to write it (one third of a piastre). */
function written(n: bigint, d: bigint): { decimal: Decimal; about: boolean } {
  const whole = terminating(n, d)
  if (whole && whole.scale <= 8) return { decimal: whole, about: false }
  // Six places, cut toward zero. This is text only: the exact fraction stays in the value.
  return { decimal: terminating((n * 1_000_000n) / d, 1_000_000n) as Decimal, about: true }
}

export function voice(options: TraceTextOptions = {}): Voice {
  const locale = options.locale ?? 'ar'
  const language = /^ar\b/i.test(locale) ? 'ar' : /^en\b/i.test(locale) ? 'en' : null
  if (language === null) throw errors.option(`Explanations exist in Arabic and English, not in ${JSON.stringify(locale)}.`, `Pass locale: 'ar' or 'en'.`, `الشرح متاح بالعربية والإنجليزية فقط. المقبول: 'ar' أو 'en'.`)
  const numerals = options.numerals ?? 'latn'
  if (numerals !== 'latn' && numerals !== 'arab' && numerals !== 'arabext') throw errors.option(`numerals: ${JSON.stringify(numerals)} is not a display numbering system.`, `Use 'latn', 'arab' or 'arabext'.`, `نظام الأرقام غير معروف. المتاح: 'latn' أو 'arab' أو 'arabext'.`)
  const tag: MoneyLocale = language === 'en' ? 'en-US' : /-SA$/i.test(locale) ? 'ar-SA' : 'ar-EG'
  const digits = (text: string) => (numerals === 'arabext' ? transliterateDigits(text, 'arabext') : text)
  const base = numerals === 'latn' ? 'latn' : 'arab'
  const about = (text: string) => (language === 'ar' ? `نحو ${text}` : `about ${text}`)

  return {
    language,
    numerals,
    isolate: options.isolate !== false,
    digits,
    label: (label, id) => (label === undefined ? id : typeof label === 'string' ? label : label[language]),
    value: (value, percent = false) => {
      if (value.currency === null) {
        const shown = written(value.n, value.d)
        const text = formatNumber(shown.decimal, { numerals, percent, isolate: true })
        return shown.about ? about(text) : text
      }
      if (value.d === 1n) return digits(formatMoney({ minor: value.n, currency: value.currency }, { locale: tag, numerals: base, isolate: true }))
      // A fraction of a minor unit: the money formatter's own sign, symbol and isolates around a longer number.
      const shown = written(value.n, value.d * 10n ** BigInt(getCurrency(value.currency)?.minorDigits ?? 0))
      const frame = formatMoney({ minor: value.n < 0n ? -1 : 1, currency: value.currency }, { locale: tag, numerals: base, isolate: true })
      const text = digits(frame.replace(NUMBER, formatNumber(shown.decimal, { numerals: base, signDisplay: 'never', minFractionDigits: getCurrency(value.currency)?.minorDigits ?? 0 })))
      return shown.about ? about(text) : text
    },
    time: (iso) => {
      if (options.formatTime) return options.formatTime(iso)
      const [, date = iso, clock, zone] = ISO_TIME.exec(iso) ?? []
      const day = formatDate(date, { locale: tag, numerals, calendar: options.calendar ?? 'gregory' })
      if (clock === undefined) return day
      // The clock as it was written. «Z» is said, because reading it as local time would be wrong.
      const hour = isolateValue(transliterateDigits(clock, numerals) + (zone === 'Z' ? ' UTC' : ''))
      return language === 'ar' ? `${day}، الساعة ${hour}` : `${day} at ${hour}`
    },
  }
}
