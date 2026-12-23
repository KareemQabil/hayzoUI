export type Country = 'EG' | 'SA'

export function normalizeMobile(text: string, country: Country): string | null {
  const digits = text.replace(/[\s-]/g, '')
  if (country === 'EG') {
    const match = /^(?:\+20|0020|0)(1[0125]\d{8})$/.exec(digits)
    return match ? `+20${match[1]}` : null
  }
  const match = /^(?:\+966|00966|0)(5\d{8})$/.exec(digits)
  return match ? `+966${match[1]}` : null
}
