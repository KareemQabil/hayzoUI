const options = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } as const
const gregorian = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', options)
const hijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', options)

export function formatDate(iso: string): { gregorian: string; hijri: string } {
  const date = new Date(`${iso}T00:00:00Z`)
  return { gregorian: gregorian.format(date), hijri: hijri.format(date) }
}

export function parseDate(text: string): string | null {
  const clean = text
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
  const match = /^\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})\s*$/.exec(clean)
  if (!match) return null
  const [, d = '', m = '', y = ''] = match
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null
}
