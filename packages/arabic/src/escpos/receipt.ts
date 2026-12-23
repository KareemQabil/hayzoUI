// The receipt as data, and its totals. One document feeds the paper receipt (<Receipt>) and the raw printer
// (renderReceiptText). Every figure is Money in minor units and every operation is @hayzo/arabic/money.
// This is arithmetic: which tax rate applies, and how an authority wants it rounded, is the caller's to state.
import { add, allocate, applyDiscount, compare, isNegative, isZero, multiplyByRatio, percent, splitTax, subtract, sum, type Money, type Rate, type RoundingMode } from '../money'
import { decimal, formatNumber, fromUnscaled, roundDecimal, stripTrailingZeros, unscaledValue, type DecimalInput, type NumberNumerals } from '../number'
import { ReceiptError } from './errors'

export interface ReceiptLine {
  /** Free text; may mix scripts. */
  name: string
  /** An exact decimal: 3, '0.750'. Default 1. */
  quantity?: DecimalInput
  /** Written after the quantity («كجم»). */
  unit?: string
  unitPrice: Money
  /** Under the name: size, additions, serial number. */
  note?: string
  /** A percentage (10, '2.5') or an amount, taken off this line. */
  discount?: Rate | Money
  /** This line's own rate. Left out: the receipt's rate. `null`: no tax on this line. */
  taxRate?: Rate | null
}

export interface ReceiptTax {
  /** A percentage (14, '2.5') or an exact ratio ([14, 100]). It has no default: a rate is an input, never assumed. */
  rate: Rate
  /** What the line prices are. 'net' (default): the tax is added. 'gross': the tax is inside them. */
  amountIs?: 'net' | 'gross'
  /** Name of the tax. Default: «الضريبة» / "Tax". */
  label?: string
}

export interface ReceiptPayment {
  /** «نقدًا», «بطاقة **** 4242». */
  label: string
  amount: Money
}

export interface ReceiptMeta {
  label: string
  value: string
  /** The value is an identifier (number, code, phone): it is kept in one left-to-right piece. */
  code?: boolean
}

export interface ReceiptDocument {
  store: { name: string; lines?: readonly string[] }
  /** Receipt or invoice number. */
  number?: string
  /** Date, cashier, table… already written the way they should read. */
  meta?: readonly ReceiptMeta[]
  lines: readonly ReceiptLine[]
  /** A percentage or an amount taken off the sum of the lines, shared between the tax rates in proportion. */
  discount?: Rate | Money
  tax?: ReceiptTax
  payments?: readonly ReceiptPayment[]
  footer?: readonly string[]
  /** Needed only when `lines` is empty. */
  currency?: string
  /** How a fractional quantity and a percentage are rounded to the minor unit. Default 'half-up'. */
  rounding?: RoundingMode
  /** Totals your server already computed. They are shown as they are, after a check that they add up. */
  totals?: ReceiptTotals
}

/** What one tax rate applies to. */
export interface TaxGroup<R = Rate | null> {
  /** Null: no tax. */
  rate: R
  net: Money
  tax: Money
  gross: Money
}

export interface ReceiptTotals {
  /** Sum of the line totals, after line discounts, before the receipt's discount. */
  subtotal: Money
  discount: Money | null
  /** One group per rate, in the order the rates first appear. Empty when no tax was stated anywhere. */
  taxes: readonly TaxGroup[]
  net: Money
  tax: Money
  /** What the customer pays: net + tax. */
  gross: Money
}

export interface LineTotals {
  /** quantity × unit price. */
  gross: Money
  discount: Money | null
  /** What the line adds to the subtotal. */
  total: Money
}

/**
 * quantity × unit price, minus the line's discount. A fractional quantity is an exact ratio, and only the product
 * is rounded, once.
 *
 * ```ts
 * lineTotals({ name: 'جبنة', quantity: '0.750', unitPrice: money(18000, 'EGP') }).total // 135.00 EGP
 * ```
 */
export function lineTotals(line: ReceiptLine, options: { rounding?: RoundingMode } = {}): LineTotals {
  const rounding = options.rounding ?? 'half-up'
  const quantity = decimal(line.quantity ?? 1)
  const gross = multiplyByRatio(line.unitPrice, unscaledValue(quantity), 10n ** BigInt(quantity.scale), rounding)
  if (line.discount === undefined) return { gross, discount: null, total: gross }
  const { discount, total } = applyDiscount(gross, line.discount, { rounding })
  return { gross, discount, total }
}

const rateKey = (rate: Rate | null): string => {
  if (rate === null) return 'none'
  const [n, d] = typeof rate === 'object' ? reduce(BigInt(rate[0]), BigInt(rate[1])) : percent(rate)
  return `${n}/${d}`
}
function reduce(n: bigint, d: bigint): readonly [bigint, bigint] {
  let [a, b] = [n < 0n ? -n : n, d < 0n ? -d : d]
  while (b > 0n) [a, b] = [b, a % b]
  const divisor = a === 0n ? 1n : a
  return d < 0n ? [-n / divisor, -d / divisor] : [n / divisor, d / divisor]
}

/** Splits amounts by rate and adds them up: what TaxSummary shows. The tax is rounded once per group. */
export function taxTotals(groups: ReadonlyArray<{ amount: Money; rate: Rate | null }>, options: { amountIs?: 'net' | 'gross'; rounding?: RoundingMode } = {}): Pick<ReceiptTotals, 'taxes' | 'net' | 'tax' | 'gross'> {
  const taxes = groups.map(({ amount, rate }): TaxGroup => ({ rate, ...splitTax(amount, rate ?? 0, options) }))
  return { taxes, net: sum(taxes.map((g) => g.net)), tax: sum(taxes.map((g) => g.tax)), gross: sum(taxes.map((g) => g.gross)) }
}

function noCurrency(): never {
  throw new ReceiptError(
    'receipt/no-currency',
    { ar: 'الإيصال بلا أصناف وبلا عملة، فلا يمكن كتابة مجموعه.', en: 'The receipt has no lines and no currency, so its total has no unit.' },
    { ar: "أضف الحقل currency، مثل 'EGP'.", en: "Add `currency`, for example 'EGP'." },
  )
}

/**
 * The totals of a receipt. Tax is computed on the sum of each rate's lines, not line by line, so a receipt of many
 * small lines does not collect rounding differences.
 */
export function receiptTotals(receipt: ReceiptDocument): ReceiptTotals {
  if (receipt.totals) return checked(receipt.totals)
  const rounding = receipt.rounding ?? 'half-up'
  const { lines, tax } = receipt
  const currency = lines[0]?.unitPrice.currency ?? receipt.currency ?? noCurrency()

  const byRate = new Map<string, { rate: Rate | null; amounts: Money[] }>()
  for (const line of lines) {
    const rate = line.taxRate === undefined ? (tax?.rate ?? null) : line.taxRate
    const key = rateKey(rate)
    const group = byRate.get(key) ?? { rate, amounts: [] }
    group.amounts.push(lineTotals(line, { rounding }).total)
    byRate.set(key, group)
  }
  const groups = [...byRate.values()].map(({ rate, amounts }) => ({ rate, amount: sum(amounts, currency) as Money }))
  const subtotal = sum(groups.map((g) => g.amount), currency) as Money

  let discount: Money | null = null
  if (receipt.discount !== undefined) {
    discount = applyDiscount(subtotal, receipt.discount, { rounding }).discount
    // Nothing to share: no proportions exist when every line is free.
    let parts = groups.map(() => discount as Money)
    if (groups.length > 1 && !isZero(discount)) {
      if (groups.some((g) => isNegative(g.amount))) {
        throw new ReceiptError(
          'receipt/discount-with-returns',
          { ar: 'خصم على إيصال فيه أكثر من نسبة ضريبة ومجموع إحداها سالب: لا توجد قسمة بالتناسب.', en: 'A discount on a receipt with several tax rates where one of them sums to a negative amount cannot be shared in proportion.' },
          { ar: 'ضع الخصم على الأصناف نفسها، أو سجّل المرتجع في إيصال مستقل.', en: 'Put the discount on the lines, or issue the return on its own receipt.' },
        )
      }
      parts = allocate(discount, groups.map((g) => g.amount.minor))
    }
    groups.forEach((g, i) => (g.amount = subtract(g.amount, parts[i] as Money)))
  }

  const taxed = groups.some((g) => g.rate !== null)
  if (!taxed) {
    const gross = sum(groups.map((g) => g.amount), currency) as Money
    return { subtotal, discount, taxes: [], net: gross, tax: subtract(gross, gross), gross }
  }
  return { subtotal, discount, ...taxTotals(groups, { amountIs: tax?.amountIs ?? 'net', rounding }) }
}

function checked(totals: ReceiptTotals): ReceiptTotals {
  const ok =
    compare(add(totals.net, totals.tax), totals.gross) === 0 &&
    (totals.taxes.length === 0 || (compare(sum(totals.taxes.map((g) => g.tax)), totals.tax) === 0 && compare(sum(totals.taxes.map((g) => g.net)), totals.net) === 0))
  if (ok) return totals
  throw new ReceiptError(
    'receipt/totals-mismatch',
    { ar: 'المجاميع المعطاة لا تتطابق: الصافي مع الضريبة لا يساوي الإجمالي، أو مجموع نِسب الضريبة لا يساوي الضريبة.', en: 'The given totals do not add up: net + tax is not the gross, or the tax groups do not sum to the totals.' },
    { ar: 'صحّح المجاميع في المصدر، أو احذف الحقل totals لتُحسب من الأصناف.', en: 'Correct them at the source, or leave `totals` out to have them computed from the lines.' },
  )
}

/** What was handed over, and what is owed either way. Null when no payment is recorded. */
export function settlement(receipt: Pick<ReceiptDocument, 'payments'>, gross: Money): { paid: Money; change: Money | null; due: Money | null } | null {
  if (!receipt.payments || receipt.payments.length === 0) return null
  const paid = sum(receipt.payments.map((p) => p.amount)) as Money
  const order = compare(paid, gross)
  return { paid, change: order > 0 ? subtract(paid, gross) : null, due: order < 0 ? subtract(gross, paid) : null }
}

/**
 * A tax rate for display: 14 → «14%», [1, 40] → «2.5%». The number and its sign are one left-to-right isolate.
 * A ratio with no finite decimal form is rounded to four digits and marked with «≈».
 */
export function formatRate(rate: Rate, options: { numerals?: NumberNumerals } = {}): string {
  const [n, d] = typeof rate === 'object' ? reduce(BigInt(rate[0]), BigInt(rate[1])) : percent(rate)
  const DIGITS = 12
  const scaled = n * 100n * 10n ** BigInt(DIGITS)
  const exact = scaled % d === 0n
  const value = fromUnscaled(scaled / d, DIGITS)
  const shown = stripTrailingZeros(exact ? value : roundDecimal(value, 4, 'halfExpand'))
  const text = formatNumber(shown, { numerals: options.numerals ?? 'latn', percent: true })
  return `\u2066${exact ? '' : '≈'}${text}\u2069`
}
