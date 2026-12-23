export type Currency = 'EGP' | 'SAR' | 'KWD'

interface CurrencyInfo {
  /** Number of decimal digits in the minor unit (100 piastres = 1 pound, 1000 fils = 1 dinar). */
  decimals: number
  /** Short Arabic label shown after the amount. */
  label: string
}

const CURRENCIES: Record<Currency, CurrencyInfo> = {
  EGP: { decimals: 2, label: 'ج.م' },
  SAR: { decimals: 2, label: 'ر.س' },
  KWD: { decimals: 3, label: 'د.ك' },
}

/**
 * Unicode "first strong isolate" (LRI) and "pop directional isolate" (PDI).
 * The number is wrapped in an LTR isolate so that a leading minus sign stays
 * attached to the digits inside an RTL paragraph (otherwise "-1,234" renders as "1,234-").
 */
const LTR_ISOLATE_START = '\u2066'
const LTR_ISOLATE_END = '\u2069'

/**
 * Formats an amount for display in Arabic (RTL) pages, e.g. `1,234.50 ج.م`.
 *
 * - `minor` is an integer in minor units: piastres, halalas, fils.
 * - Thousands are grouped with `,`; all decimal digits of the currency are shown.
 * - Negative amounts (refunds) get a leading `-`.
 * - Digits are Latin (0-9), as is common for prices on Arabic commerce pages.
 */
export function formatMoney(minor: number, currency: Currency): string {
  const info = CURRENCIES[currency]
  if (info === undefined) {
    throw new RangeError(`Unsupported currency: ${String(currency)}`)
  }
  if (!Number.isInteger(minor)) {
    throw new RangeError(`minor must be an integer in minor units, got ${minor}`)
  }

  // BigInt keeps every digit exact, even beyond Number.MAX_SAFE_INTEGER.
  const digits = BigInt(Math.abs(minor)).toString().padStart(info.decimals + 1, '0')
  const whole = digits.slice(0, digits.length - info.decimals)
  const fraction = digits.slice(digits.length - info.decimals)
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

  const sign = minor < 0 ? '-' : ''
  return `${LTR_ISOLATE_START}${sign}${grouped}.${fraction}${LTR_ISOLATE_END} ${info.label}`
}
