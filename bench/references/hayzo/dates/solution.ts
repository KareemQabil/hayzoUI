import { formatDate as format, parseDateText } from '@hayzo/arabic/date'

export function formatDate(iso: string): { gregorian: string; hijri: string } {
  return {
    gregorian: format(iso, { locale: 'ar-SA' }),
    hijri: format(iso, { locale: 'ar-SA', calendar: 'islamic-umalqura' }),
  }
}

export function parseDate(text: string): string | null {
  const result = parseDateText(text, { order: 'dmy', calendar: 'gregory' })
  return result.ok ? (result.value?.iso ?? null) : null
}
