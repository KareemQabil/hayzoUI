export type Currency = 'EGP' | 'SAR' | 'KWD'

const DECIMALS = { EGP: 2, SAR: 2, KWD: 3 }

export function formatMoney(minor: number, currency: Currency): string {
  // A decimal string, so that large amounts do not pass through a float.
  const amount = `${minor}e-${DECIMALS[currency]}` as Intl.StringNumericLiteral
  return new Intl.NumberFormat('ar-EG-u-nu-latn', { style: 'currency', currency }).format(amount)
}
