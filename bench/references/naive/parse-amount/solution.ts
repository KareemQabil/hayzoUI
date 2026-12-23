export type Currency = 'EGP' | 'SAR' | 'KWD'

export function parseAmount(text: string, currency: Currency): number | null {
  const value = parseFloat(text)
  if (isNaN(value) || value < 0) return null
  return Math.round(value * (currency === 'KWD' ? 1000 : 100))
}
