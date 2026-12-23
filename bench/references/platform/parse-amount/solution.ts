export type Currency = 'EGP' | 'SAR' | 'KWD'

const DECIMALS = { EGP: 2, SAR: 2, KWD: 3 }

export function parseAmount(text: string, currency: Currency): number | null {
  const decimals = DECIMALS[currency]
  const clean = text
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, '.')
    .replace(/[\u00a0\u202f\u2009]/g, ' ')
    .trim()
  // Thousands: one kind of mark, groups of three. A comma without a dot after it could be a decimal mark: ask again.
  const match = /^(\d+|\d{1,3}(?:([,\u066c ])\d{3})(?:\2\d{3})*)(?:\.(\d*))?$/.exec(clean) ?? /^()()\.(\d+)$/.exec(clean)
  if (!match) return null
  const [, whole = '', group, fraction = ''] = match
  if (group === ',' && !clean.includes('.')) return null
  if (fraction.length > decimals) return null
  const minor = Number(whole.replace(/\D/g, '') + fraction.padEnd(decimals, '0'))
  return Number.isSafeInteger(minor) ? minor : null
}
