import { isIsoDate } from '@hayzo/arabic/date'
import type { DisplayNumerals } from '@hayzo/arabic'

export interface Instant {
  /** The calendar day in the time zone of the reader, for DateText. */
  day: string
  /** Null when only a day was given. */
  time: string | null
  iso: string
}

const reported = new Set<string>()

/** A moment as the reader's day and time. @hayzo/arabic/date has days only, so the time of day is the platform's. */
export function instantOf(value: Date | number | string, { locale, numerals, timeZone, hourCycle }: { locale: string; numerals: DisplayNumerals; timeZone?: string; hourCycle?: string }): Instant | null {
  if (typeof value === 'string' && isIsoDate(value)) return { day: value, time: null, iso: value }
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) {
    const key = String(value)
    if (!reported.has(key)) console.warn(`[hayzo] ChatMessage: timestamp ${JSON.stringify(key)} is not a date. Pass a Date, milliseconds or an ISO 8601 string.`)
    reported.add(key)
    return null
  }
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date).map((p) => [p.type, p.value]))
  return {
    day: `${part.year!.padStart(4, '0')}-${part.month}-${part.day}`,
    time: new Intl.DateTimeFormat(locale, { timeZone, numberingSystem: numerals, hour: 'numeric', minute: '2-digit', ...(hourCycle === 'h12' || hourCycle === 'h23' ? { hourCycle } : {}) }).format(date),
    iso: date.toISOString(),
  }
}
