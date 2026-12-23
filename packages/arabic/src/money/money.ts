/**
 * arabic.money.v1 — exact money arithmetic on integer minor units.
 *
 * Contract:
 * - Money is `{ minor, currency }`: an integer count of ISO 4217 minor units (piastres, halalas, fils) and a
 *   three-letter code. `minor` is a `number` (a safe integer) or a `bigint`. No float ever enters a computation:
 *   every operation is carried out in BigInt, so intermediate products cannot lose precision.
 * - Number in, number out; bigint in, bigint out (any bigint operand makes the result a bigint). When number
 *   operands give a result outside the safe-integer range the operation throws `unsafe-result` and names the
 *   fix (pass bigint minor units); it never returns an inexact number.
 * - Two currencies never meet in one operation: `currency-mismatch`.
 * - Rounding happens only where a division makes it unavoidable, and its mode is always named:
 *   required in `multiplyByRatio`, an option with the documented default 'half-up' in the conveniences built on
 *   it (`percentOf`, `applyDiscount`, `splitTax`). `allocate` does not round at all: it distributes.
 * - Arithmetic needs no currency facts, so it accepts any well-formed code. Formatting, parsing and words need
 *   the currency table.
 */
import { normalizeDigits, stripBidiControls } from '../digits'
import { isCurrencyCodeShape, type CurrencyCodeInput } from './currency'
import { fail, show } from './errors'

export type Minor = number | bigint

export interface Money<M extends Minor = Minor> {
  /** Integer count of ISO 4217 minor units. */
  readonly minor: M
  /** ISO 4217 code, three capital letters. */
  readonly currency: string
}

/** number stays number; bigint stays bigint; an unknown kind stays unknown. */
export type MinorOf<M extends Minor> = M extends bigint ? bigint : number
/** The result kind of a two-operand operation: bigint as soon as one operand is a bigint. */
export type MinorOf2<A extends Minor, B extends Minor> = A extends bigint ? bigint : B extends bigint ? bigint : number

/**
 * - 'half-even': to the nearest unit; a tie goes to the even neighbour (banker's rounding).
 * - 'half-up':   to the nearest unit; a tie goes away from zero (commercial rounding: 0.5 → 1, −0.5 → −1).
 * - 'down':      toward zero (truncation).
 * - 'up':        away from zero.
 */
export type RoundingMode = 'half-even' | 'half-up' | 'down' | 'up'
export const ROUNDING_MODES: readonly RoundingMode[] = ['half-even', 'half-up', 'down', 'up']

/** An exact fraction: [numerator, denominator]. */
export type Ratio = readonly [numerator: Minor, denominator: Minor]
/** A rate: a percentage written as a number or a decimal string (14, '2.5', '١٤٫٥', '15%'), or an exact Ratio. */
export type Rate = number | string | Ratio

export interface RoundingOptions {
  /** Default 'half-up'. */
  rounding?: RoundingMode
}

// ------------------------------------------------------------------------------------------------ guards

function minorToBig(minor: unknown, where: string): bigint {
  if (typeof minor === 'bigint') return minor
  if (typeof minor === 'number' && Number.isSafeInteger(minor)) return BigInt(minor)
  return fail(
    'invalid-minor',
    {
      message: `${where}: minor must be an integer count of minor units (a safe integer or a bigint), got ${show(minor)}.`,
      fix: `Pass minor units, not a decimal amount: money(1050, 'EGP') is 10.50 EGP. To read typed text use parseMoney('10.50', 'EGP'); beyond 2^53 pass a bigint.`,
    },
    {
      message: `${where}: القيمة minor يجب أن تكون عددًا صحيحًا من الوحدات الصغرى (عدد صحيح آمن أو bigint)، والقيمة المستلمة ${show(minor)}.`,
      fix: `مرِّر الوحدات الصغرى لا المبلغ العشري: money(1050, 'EGP') تعني 10.50 جنيه. لقراءة نص مكتوب استخدم parseMoney('10.50', 'EGP')، وللقيم الأكبر من 2^53 مرِّر bigint.`,
    },
  )
}

function checkCurrency(currency: unknown, where: string): string {
  if (isCurrencyCodeShape(currency)) return currency
  return fail(
    'invalid-currency',
    {
      message: `${where}: currency must be a three-letter ISO 4217 code in capitals, got ${show(currency)}.`,
      fix: `Write the code like 'EGP' or 'SAR'.`,
    },
    {
      message: `${where}: العملة يجب أن تكون رمز ISO 4217 من ثلاثة أحرف لاتينية كبيرة، والقيمة المستلمة ${show(currency)}.`,
      fix: `اكتب الرمز هكذا: 'EGP' أو 'SAR'.`,
    },
  )
}

/** Validates a Money value and returns its minor units as a bigint. */
export function minorOf(m: Money, where = 'money'): bigint {
  if (m === null || typeof m !== 'object') {
    return fail(
      'invalid-money',
      { message: `${where}: expected a Money value { minor, currency }, got ${show(m)}.`, fix: `Build one with money(1050, 'EGP').` },
      { message: `${where}: المتوقع قيمة مالية { minor, currency }، والقيمة المستلمة ${show(m)}.`, fix: `أنشئها بـ money(1050, 'EGP').` },
    )
  }
  checkCurrency(m.currency, where)
  return minorToBig(m.minor, where)
}

function sameCurrency(a: Money, b: Money, where: string): void {
  if (a.currency !== b.currency) {
    fail(
      'currency-mismatch',
      {
        message: `${where}: cannot combine ${a.currency} with ${b.currency}.`,
        fix: `Convert one amount first with your own exchange rate, e.g. multiplyByRatio(amount, rateNumerator, rateDenominator, 'half-even'), then build it in the other currency.`,
      },
      {
        message: `${where}: لا يمكن الجمع بين ${a.currency} و${b.currency} في عملية واحدة.`,
        fix: `حوِّل أحد المبلغين أولًا بسعر الصرف الذي تعتمده، ثم أنشئه بالعملة الأخرى.`,
      },
    )
  }
}

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)

function build(value: bigint, asBigint: boolean, currency: string, where: string): Money {
  if (asBigint) return { minor: value, currency }
  if (value > MAX_SAFE || value < -MAX_SAFE) {
    return fail(
      'unsafe-result',
      {
        message: `${where}: the exact result ${value} ${currency} minor units does not fit a JavaScript number.`,
        fix: `Pass bigint minor units so the result is a bigint: money(BigInt(minor), '${currency}').`,
      },
      {
        message: `${where}: الناتج الدقيق ${value} من الوحدات الصغرى (${currency}) أكبر مما يحتمله النوع number.`,
        fix: `مرِّر الوحدات الصغرى من النوع bigint ليكون الناتج bigint: money(BigInt(minor), '${currency}').`,
      },
    )
  }
  return { minor: Number(value), currency }
}

const isBig = (m: Money): boolean => typeof m.minor === 'bigint'

function integer(value: unknown, what: string, where: string): bigint {
  if (typeof value === 'bigint') return value
  if (typeof value === 'number' && Number.isSafeInteger(value)) return BigInt(value)
  return fail(
    'invalid-ratio',
    {
      message: `${where}: ${what} must be an integer (a safe integer or a bigint), got ${show(value)}.`,
      fix: `Scale a fraction to integers: 1.5 / 2.5 is the ratio 15 / 25; 14% is 14 / 100. For a decimal percentage use percent('14.5').`,
    },
    {
      message: `${where}: ${what} يجب أن يكون عددًا صحيحًا (عدد صحيح آمن أو bigint)، والقيمة المستلمة ${show(value)}.`,
      fix: `حوِّل الكسر إلى أعداد صحيحة: النسبة 1.5 إلى 2.5 هي 15 إلى 25، و14% هي 14 / 100. وللنسبة المئوية العشرية استخدم percent('14.5').`,
    },
  )
}

function checkRounding(mode: unknown, where: string): RoundingMode {
  if (typeof mode === 'string' && (ROUNDING_MODES as readonly string[]).includes(mode)) return mode as RoundingMode
  return fail(
    'invalid-rounding',
    {
      message: `${where}: the rounding mode must be named, got ${show(mode)}.`,
      fix: `Pass one of 'half-even' (banker's), 'half-up' (commercial, ties away from zero), 'down' (toward zero), 'up' (away from zero).`,
    },
    {
      message: `${where}: يجب تحديد طريقة التقريب صراحةً، والقيمة المستلمة ${show(mode)}.`,
      fix: `اختر واحدة من: 'half-even' (تقريب المصارف)، 'half-up' (التقريب التجاري: النصف يبتعد عن الصفر)، 'down' (نحو الصفر)، 'up' (بعيدًا عن الصفر).`,
    },
  )
}

/** n / d rounded to an integer in the given mode. d must not be zero. */
function divide(n: bigint, d: bigint, mode: RoundingMode): bigint {
  if (d < 0n) {
    n = -n
    d = -d
  }
  const negative = n < 0n
  const magnitude = negative ? -n : n
  let quotient = magnitude / d
  const remainder = magnitude % d
  if (remainder !== 0n) {
    const twice = remainder * 2n
    const awayFromZero =
      mode === 'up' ? true : mode === 'down' ? false : twice > d ? true : twice < d ? false : mode === 'half-up' ? true : (quotient & 1n) === 1n
    if (awayFromZero) quotient += 1n
  }
  return negative ? -quotient : quotient
}

function gcd(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a
  if (b < 0n) b = -b
  while (b !== 0n) [a, b] = [b, a % b]
  return a
}

// ------------------------------------------------------------------------------------------- constructors

/** A Money value from integer minor units: money(1050, 'EGP') is 10.50 EGP. */
export function money<M extends Minor>(minor: M, currency: CurrencyCodeInput): Money<MinorOf<M>> {
  minorToBig(minor, 'money()')
  // −0 is a safe integer, but it is not the canonical zero: Object.is and deep equality tell the two apart.
  return { minor: Object.is(minor, -0) ? 0 : minor, currency: checkCurrency(currency, 'money()') } as unknown as Money<MinorOf<M>>
}

/**
 * A percentage as an exact, reduced ratio: percent(14) is [14n, 100n] reduced to [7n, 50n]; percent('2.5') is
 * [1n, 40n]. A number is read through its shortest decimal form (0.1 is one tenth, not the binary float next to
 * it). Arabic-Indic and Extended digits, «٫» as the decimal mark and a trailing % or ٪ are accepted.
 */
export function percent(value: number | string): readonly [numerator: bigint, denominator: bigint] {
  const bad = (): never =>
    fail(
      'invalid-rate',
      {
        message: `percent(): ${show(value)} is not a plain decimal percentage.`,
        fix: `Pass a number or a decimal string such as 14, '2.5' or '0.0001'; for anything else pass an exact ratio [numerator, denominator].`,
      },
      {
        message: `percent(): القيمة ${show(value)} ليست نسبة مئوية عشرية بسيطة.`,
        fix: `مرِّر عددًا أو نصًّا عشريًّا مثل 14 أو '2.5' أو '0.0001'، ولأي حالة أخرى مرِّر نسبة دقيقة [البسط، المقام].`,
      },
    )
  let text: string
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return bad()
    text = String(value)
  } else if (typeof value === 'string') {
    text = normalizeDigits(stripBidiControls(value).text.trim()).text.replace(/\u066b/g, '.').replace(/\s*[%\u066a]$/, '')
  } else {
    return bad()
  }
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(text)
  if (!match) return bad()
  const fraction = match[3] ?? ''
  let numerator = BigInt((match[2] ?? '0') + fraction)
  if (match[1] === '-') numerator = -numerator
  const denominator = 100n * 10n ** BigInt(fraction.length)
  const divisor = gcd(numerator, denominator) || 1n
  return [numerator / divisor, denominator / divisor]
}

/** A Rate as a pair of bigints with a positive denominator. */
function toRatio(rate: Rate, where: string): { numerator: bigint; denominator: bigint } {
  if (typeof rate === 'number' || typeof rate === 'string') {
    const [numerator, denominator] = percent(rate)
    return { numerator, denominator }
  }
  if (!Array.isArray(rate) || rate.length !== 2) {
    return fail(
      'invalid-rate',
      { message: `${where}: a rate is a percentage (14, '2.5') or an exact ratio [numerator, denominator], got ${show(rate)}.`, fix: `For 14% pass 14 or [14, 100].` },
      { message: `${where}: النسبة إما نسبة مئوية (14 أو '2.5') أو كسر دقيق [البسط، المقام]، والقيمة المستلمة ${show(rate)}.`, fix: `للنسبة 14% مرِّر 14 أو [14, 100].` },
    )
  }
  let numerator = integer(rate[0], 'the numerator', where)
  let denominator = integer(rate[1], 'the denominator', where)
  if (denominator === 0n) return zeroDenominator(where)
  if (denominator < 0n) {
    numerator = -numerator
    denominator = -denominator
  }
  return { numerator, denominator }
}

function zeroDenominator(where: string): never {
  return fail(
    'invalid-ratio',
    { message: `${where}: the denominator is zero.`, fix: `Pass a non-zero denominator, e.g. [14, 100] for 14%.` },
    { message: `${where}: المقام يساوي صفرًا.`, fix: `مرِّر مقامًا غير الصفر، مثل [14, 100] للنسبة 14%.` },
  )
}

// --------------------------------------------------------------------------------------------- arithmetic

export function add<A extends Minor, B extends Minor>(a: Money<A>, b: Money<B>): Money<MinorOf2<A, B>> {
  const x = minorOf(a, 'add()')
  const y = minorOf(b, 'add()')
  sameCurrency(a, b, 'add()')
  return build(x + y, isBig(a) || isBig(b), a.currency, 'add()') as Money<MinorOf2<A, B>>
}

export function subtract<A extends Minor, B extends Minor>(a: Money<A>, b: Money<B>): Money<MinorOf2<A, B>> {
  const x = minorOf(a, 'subtract()')
  const y = minorOf(b, 'subtract()')
  sameCurrency(a, b, 'subtract()')
  return build(x - y, isBig(a) || isBig(b), a.currency, 'subtract()') as Money<MinorOf2<A, B>>
}

/**
 * The total of a list. An empty list has no currency of its own, so name it: sum([], 'EGP') is zero EGP.
 * The result is a bigint as soon as one item is.
 */
export function sum<T extends Money>(items: readonly T[], currency?: CurrencyCodeInput): Money<MinorOf<T['minor']>> {
  const first = items[0]
  if (first === undefined) {
    if (currency === undefined) {
      return fail(
        'empty-sum',
        { message: `sum(): the list is empty and no currency was given, so the zero has no currency.`, fix: `Name the currency: sum(items, 'EGP').` },
        { message: `sum(): القائمة فارغة ولم تُحدَّد عملة، فلا يُعرف بأي عملة يكون الصفر.`, fix: `حدِّد العملة: sum(items, 'EGP').` },
      )
    }
    return { minor: 0, currency: checkCurrency(currency, 'sum()') } as unknown as Money<MinorOf<T['minor']>>
  }
  const expected: Money = { minor: 0, currency: currency === undefined ? first.currency : checkCurrency(currency, 'sum()') }
  let total = 0n
  let big = false
  for (const item of items) {
    total += minorOf(item, 'sum()')
    sameCurrency(expected, item, 'sum()')
    if (isBig(item)) big = true
  }
  return build(total, big, expected.currency, 'sum()') as Money<MinorOf<T['minor']>>
}

/**
 * amount × numerator / denominator, rounded to a whole minor unit in the mode you name. The product is exact
 * (BigInt); only the final division rounds. There is no default mode on purpose.
 */
export function multiplyByRatio<M extends Minor>(amount: Money<M>, numerator: Minor, denominator: Minor, rounding: RoundingMode): Money<MinorOf<M>> {
  const where = 'multiplyByRatio()'
  const value = minorOf(amount, where)
  const n = integer(numerator, 'the numerator', where)
  const d = integer(denominator, 'the denominator', where)
  if (d === 0n) return zeroDenominator(where)
  const mode = checkRounding(rounding, where)
  return build(divide(value * n, d, mode), isBig(amount), amount.currency, where) as Money<MinorOf<M>>
}

/**
 * Splits an amount by integer weights without losing or inventing a minor unit (largest-remainder method):
 * every part first gets the floor of its exact share, then the units left over go one each to the parts with the
 * largest remainders; equal remainders are served in list order. The parts always sum to the amount.
 * A negative amount is split as its magnitude and the parts are negated.
 */
export function allocate<M extends Minor>(amount: Money<M>, ratios: readonly Minor[]): Money<MinorOf<M>>[] {
  const where = 'allocate()'
  const value = minorOf(amount, where)
  // Array.from visits the holes of a sparse list too (map would skip them and leave a part without a value).
  const weights = Array.isArray(ratios) ? Array.from(ratios, (ratio) => integer(ratio, 'each ratio', where)) : []
  const totalWeight = weights.reduce((acc, weight) => acc + weight, 0n)
  if (weights.length === 0 || weights.some((weight) => weight < 0n) || totalWeight === 0n) {
    return fail(
      'invalid-ratio',
      {
        message: `${where}: ratios must be a non-empty list of non-negative integers with a positive total, got ${show(ratios)}.`,
        fix: `Pass weights such as [1, 1, 1] for three equal parts or [70, 30] for 70% / 30%.`,
      },
      {
        message: `${where}: النِّسب يجب أن تكون قائمة غير فارغة من أعداد صحيحة غير سالبة مجموعها أكبر من الصفر، والقيمة المستلمة ${show(ratios)}.`,
        fix: `مرِّر أوزانًا مثل [1, 1, 1] لثلاثة أجزاء متساوية أو [70, 30] لتقسيم 70% و30%.`,
      },
    )
  }
  const negative = value < 0n
  const magnitude = negative ? -value : value
  const shares = weights.map((weight) => (magnitude * weight) / totalWeight)
  const remainders = weights.map((weight) => (magnitude * weight) % totalWeight)
  let left = magnitude - shares.reduce((acc, share) => acc + share, 0n)
  const order = weights.map((_, index) => index).sort((i, j) => {
    const a = remainders[i] ?? 0n
    const b = remainders[j] ?? 0n
    return a === b ? i - j : a > b ? -1 : 1
  })
  for (const index of order) {
    if (left === 0n) break
    shares[index] = (shares[index] ?? 0n) + 1n
    left -= 1n
  }
  const big = isBig(amount)
  return shares.map((share) => build(negative ? -share : share, big, amount.currency, where)) as Money<MinorOf<M>>[]
}

/** rate of amount, rounded ('half-up' unless you name another mode): percentOf(money(10000, 'EGP'), 14) is 14.00 EGP. */
export function percentOf<M extends Minor>(amount: Money<M>, rate: Rate, options: RoundingOptions = {}): Money<MinorOf<M>> {
  const where = 'percentOf()'
  const value = minorOf(amount, where)
  const { numerator, denominator } = toRatio(rate, where)
  const mode = checkRounding(options.rounding ?? 'half-up', where)
  return build(divide(value * numerator, denominator, mode), isBig(amount), amount.currency, where) as Money<MinorOf<M>>
}

export interface DiscountResult<M extends Minor = Minor> {
  /** What was taken off. */
  discount: Money<M>
  /** What is left: amount − discount, exactly. */
  total: Money<M>
}

/**
 * Takes a discount off an amount and returns both lines of the invoice. The discount is a rate between 0% and
 * 100% (rounded 'half-up' unless you name another mode) or a fixed Money in the same currency. `total` is
 * computed by subtraction, so `discount + total` is always the original amount.
 */
export function applyDiscount<M extends Minor>(amount: Money<M>, discount: Rate | Money, options: RoundingOptions = {}): DiscountResult<MinorOf<M>> {
  const where = 'applyDiscount()'
  const value = minorOf(amount, where)
  let off: bigint
  let big = isBig(amount)
  if (discount !== null && typeof discount === 'object' && !Array.isArray(discount)) {
    const fixed = discount as Money
    off = minorOf(fixed, where)
    sameCurrency(amount, fixed, where)
    big = big || isBig(fixed)
  } else {
    const { numerator, denominator } = toRatio(discount as Rate, where)
    if (numerator < 0n || numerator > denominator) {
      return fail(
        'invalid-rate',
        { message: `${where}: a percentage discount must be between 0% and 100%, got ${show(discount)}.`, fix: `Pass the percentage itself (10 for 10%), or a fixed Money amount.` },
        { message: `${where}: نسبة الخصم يجب أن تكون بين 0% و100%، والقيمة المستلمة ${show(discount)}.`, fix: `مرِّر النسبة نفسها (10 تعني 10%) أو مبلغًا ثابتًا من النوع Money.` },
      )
    }
    off = divide(value * numerator, denominator, checkRounding(options.rounding ?? 'half-up', where))
  }
  return {
    discount: build(off, big, amount.currency, where),
    total: build(value - off, big, amount.currency, where),
  } as DiscountResult<MinorOf<M>>
}

export interface SplitTaxOptions extends RoundingOptions {
  /**
   * What the amount you pass is. 'net' (default): the price before tax; the tax is added.
   * 'gross': the price including tax; the tax is extracted.
   */
  amountIs?: 'net' | 'gross'
}

export interface TaxSplit<M extends Minor = Minor> {
  net: Money<M>
  tax: Money<M>
  /** net + tax, exactly. */
  gross: Money<M>
}

/**
 * Adds a tax to a net amount, or extracts it from a gross amount. The tax is the one rounded figure
 * ('half-up' unless you name another mode); the third figure is obtained by addition or subtraction, so
 * net + tax === gross always holds. The rate is a percentage (14, '2.5') or an exact ratio ([14, 100]) and must
 * not be negative. Which rate applies, and how an authority wants it rounded, is yours to decide: this is
 * arithmetic, not tax advice.
 */
export function splitTax<M extends Minor>(amount: Money<M>, rate: Rate, options: SplitTaxOptions = {}): TaxSplit<MinorOf<M>> {
  const where = 'splitTax()'
  const value = minorOf(amount, where)
  const { numerator, denominator } = toRatio(rate, where)
  if (numerator < 0n) {
    return fail(
      'invalid-rate',
      { message: `${where}: a tax rate must not be negative, got ${show(rate)}.`, fix: `Pass the rate as a percentage (14) or a ratio ([14, 100]).` },
      { message: `${where}: نسبة الضريبة لا تكون سالبة، والقيمة المستلمة ${show(rate)}.`, fix: `مرِّر النسبة مئويةً (14) أو كسرًا ([14, 100]).` },
    )
  }
  const amountIs = options.amountIs ?? 'net'
  if (amountIs !== 'net' && amountIs !== 'gross') {
    return fail(
      'invalid-option',
      { message: `${where}: amountIs must be 'net' or 'gross', got ${show(amountIs)}.`, fix: `Use 'net' to add the tax to a price, 'gross' to extract it from a tax-inclusive price.` },
      { message: `${where}: الخيار amountIs يجب أن يكون 'net' أو 'gross'، والقيمة المستلمة ${show(amountIs)}.`, fix: `استخدم 'net' لإضافة الضريبة إلى السعر و'gross' لاستخراجها من سعر شامل الضريبة.` },
    )
  }
  const mode = checkRounding(options.rounding ?? 'half-up', where)
  const big = isBig(amount)
  let net: bigint
  let tax: bigint
  if (amountIs === 'net') {
    net = value
    tax = divide(value * numerator, denominator, mode)
  } else {
    tax = divide(value * numerator, numerator + denominator, mode)
    net = value - tax
  }
  return {
    net: build(net, big, amount.currency, where),
    tax: build(tax, big, amount.currency, where),
    gross: build(net + tax, big, amount.currency, where),
  } as TaxSplit<MinorOf<M>>
}

// ---------------------------------------------------------------------------------------------- relations

/** −1 when a < b, 0 when equal, 1 when a > b. Same currency only. */
export function compare(a: Money, b: Money): -1 | 0 | 1 {
  const x = minorOf(a, 'compare()')
  const y = minorOf(b, 'compare()')
  sameCurrency(a, b, 'compare()')
  return x < y ? -1 : x > y ? 1 : 0
}

/** Same currency and same amount. Two currencies are simply not equal; this never throws for that. */
export function equals(a: Money, b: Money): boolean {
  return minorOf(a, 'equals()') === minorOf(b, 'equals()') && a.currency === b.currency
}

export function isZero(m: Money): boolean {
  return minorOf(m, 'isZero()') === 0n
}

export function isNegative(m: Money): boolean {
  return minorOf(m, 'isNegative()') < 0n
}

export function negate<M extends Minor>(m: Money<M>): Money<MinorOf<M>> {
  return build(-minorOf(m, 'negate()'), isBig(m), m.currency, 'negate()') as Money<MinorOf<M>>
}

export function abs<M extends Minor>(m: Money<M>): Money<MinorOf<M>> {
  const value = minorOf(m, 'abs()')
  return build(value < 0n ? -value : value, isBig(m), m.currency, 'abs()') as Money<MinorOf<M>>
}
