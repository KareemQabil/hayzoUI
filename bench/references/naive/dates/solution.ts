export function formatDate(iso: string): { gregorian: string; hijri: string } {
  const date = new Date(iso)
  const options = { day: 'numeric', month: 'long', year: 'numeric' } as const
  return {
    gregorian: date.toLocaleDateString('ar-EG', options),
    hijri: date.toLocaleDateString('ar-SA', options),
  }
}

export function parseDate(text: string): string | null {
  const [day, month, year] = text.split('/').map(Number)
  const date = new Date(year as number, (month as number) - 1, day)
  return isNaN(date.getTime()) ? null : (date.toISOString().split('T')[0] as string)
}
