export type Currency = 'EGP' | 'SAR' | 'KWD'

const CURRENCIES: Record<Currency, { decimals: number; symbol: string }> = {
  EGP: { decimals: 2, symbol: 'ج.م' },
  SAR: { decimals: 2, symbol: 'ر.س' },
  KWD: { decimals: 3, symbol: 'د.ك' },
}

// Invisible bidi controls (Unicode isolates).
const LRI = '\u2066' // left-to-right isolate
const RLI = '\u2067' // right-to-left isolate
const PDI = '\u2069' // closes either one
const NBSP = '\u00A0' // keeps the amount and the currency on one line

/** `minor` is an integer in minor units: piastres, halalas, fils. */
export function formatMoney(minor: number, currency: Currency): string {
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(`formatMoney: expected a safe integer in minor units, got ${minor}`)
  }

  const { decimals, symbol } = CURRENCIES[currency]

  // Split the digits as text: no division, so no floating-point rounding.
  const digits = String(Math.abs(minor)).padStart(decimals + 1, '0')
  const whole = digits.slice(0, -decimals).replace(/\B(?=(\d{3})+$)/g, ',')
  const fraction = digits.slice(-decimals)
  const sign = minor < 0 ? '-' : ''

  // The LTR isolate keeps the minus sign to the left of the digits inside Arabic text.
  // The outer RTL isolate keeps the currency after the amount (on its left) wherever
  // the string is placed, without affecting the surrounding text.
  return `${RLI}${LRI}${sign}${whole}.${fraction}${PDI}${NBSP}${symbol}${PDI}`
}
