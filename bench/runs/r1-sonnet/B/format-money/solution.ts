export type Currency = 'EGP' | 'SAR' | 'KWD'

const CURRENCIES: Record<Currency, { decimals: number; symbol: string }> = {
  EGP: { decimals: 2, symbol: 'ج.م.' },
  SAR: { decimals: 2, symbol: 'ر.س.' },
  KWD: { decimals: 3, symbol: 'د.ك.' },
}

// Invisible direction isolates, written as escapes so they can be seen here.
const LRI = '\u2066' // left-to-right isolate
const RLI = '\u2067' // right-to-left isolate
const PDI = '\u2069' // closes either one
const NBSP = '\u00A0'

/** `minor` is an integer in minor units: piastres, halalas, fils. */
export function formatMoney(minor: number, currency: Currency): string {
  // A fraction or an imprecise number would show a wrong amount.
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(`formatMoney: not a safe integer: ${minor}`)
  }
  const { decimals, symbol } = CURRENCIES[currency]

  // Split the digits as text: no float division, so nothing is ever rounded.
  const digits = String(Math.abs(minor)).padStart(decimals + 1, '0')
  const whole = digits.slice(0, -decimals).replace(/\B(?=(\d{3})+$)/g, ',')
  const fraction = digits.slice(-decimals)
  const sign = minor < 0 ? '-' : ''

  // The inner isolate keeps the minus on the left of the number. The outer one
  // keeps the number and currency in Arabic order wherever the string is placed.
  return `${RLI}${LRI}${sign}${whole}.${fraction}${PDI}${NBSP}${symbol}${PDI}`
}
