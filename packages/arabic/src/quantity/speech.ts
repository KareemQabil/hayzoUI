/**
 * Saying a quantity back for confirmation: «خمسة كيلو ونص».
 *
 * The text is checked before it is returned: if `parseQuantity` would not read exactly the same value and unit out
 * of it, the figure is written in digits instead. So 1000.5 is «1000.5», never the ambiguous «ألف ونص».
 */
import { toDisplayDigits, type DisplayNumerals } from '../digits'
import { numberInWords } from '../money/words'
import { parseQuantity, type Quantity } from './parse'
import { ratio, rationalToDecimal, toRational, toRatio, type Rational } from './rational'
import { findUnit, type UnitDefinition, type UnitNoun } from './units'

export interface ToSpeechOptions {
  /** `standard` (default): «خمسة كيلوغرامات ونصف». `egyptian`: «خمسة كيلو ونص». */
  dialect?: 'standard' | 'egyptian'
  /** Digits used when words would be unclear. Default `latn`. */
  numerals?: DisplayNumerals
  units?: readonly UnitDefinition[]
}

const EG_FULL = ['صفر', 'واحد', 'اتنين', 'تلاتة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'تمانية', 'تسعة', 'عشرة', 'حداشر', 'اتناشر', 'تلتاشر', 'أربعتاشر', 'خمستاشر', 'ستاشر', 'سبعتاشر', 'تمنتاشر', 'تسعتاشر']
const EG_SHORT = ['', '', '', 'تلات', 'أربع', 'خمس', 'ست', 'سبع', 'تمن', 'تسع', 'عشر']
const EG_TENS = ['', '', 'عشرين', 'تلاتين', 'أربعين', 'خمسين', 'ستين', 'سبعين', 'تمانين', 'تسعين']
const EG_HUNDREDS = ['', 'مية', 'ميتين', 'تلتمية', 'ربعمية', 'خمسمية', 'ستمية', 'سبعمية', 'تمنمية', 'تسعمية']
const EG_SCALES: Array<[bigint, string, string, string]> = [
  [10n ** 9n, 'مليار', 'مليارين', 'مليار'],
  [10n ** 6n, 'مليون', 'مليونين', 'مليون'],
  [1000n, 'ألف', 'ألفين', 'آلاف'],
]

function egyptianBelowThousand(n: number): string[] {
  const parts: string[] = []
  const rest = n % 100
  if (n >= 100) parts.push(EG_HUNDREDS[Math.floor(n / 100)] as string)
  if (rest > 0 && rest < 20) parts.push(EG_FULL[rest] as string)
  else if (rest >= 20) {
    if (rest % 10 > 0) parts.push(EG_FULL[rest % 10] as string)
    parts.push(EG_TENS[Math.floor(rest / 10)] as string)
  }
  return parts
}

function egyptian(n: bigint): string {
  if (n === 0n) return EG_FULL[0] as string
  const parts: string[] = []
  let rest = n
  for (const [scale, singular, dual, plural] of EG_SCALES) {
    const count = Number(rest / scale)
    rest %= scale
    if (count === 0) continue
    if (count === 1) parts.push(singular)
    else if (count === 2) parts.push(dual)
    else if (count <= 10) parts.push(`${scale === 1000n ? EG_SHORT[count] : EG_FULL[count]} ${plural}`)
    else parts.push(`${egyptianBelowThousand(count).join(' و')} ${singular}`)
  }
  parts.push(...egyptianBelowThousand(Number(rest)))
  return parts.join(' و')
}

const FRACTIONS: Readonly<Record<string, { standard: string; egyptian: string }>> = {
  '1/2': { standard: 'نصف', egyptian: 'نص' },
  '1/3': { standard: 'ثلث', egyptian: 'تلت' },
  '2/3': { standard: 'ثلثين', egyptian: 'تلتين' },
  '1/4': { standard: 'ربع', egyptian: 'ربع' },
  '3/4': { standard: 'ثلاثة أرباع', egyptian: 'تلات تربع' },
  '1/8': { standard: 'ثمن', egyptian: 'تمن' },
}

const MAX = 10n ** 12n

function countNoun(whole: bigint, noun: UnitNoun, dialect: 'standard' | 'egyptian'): string {
  if (whole === 1n) return noun.singular
  if (whole === 2n) return noun.dual
  const tail = whole % 100n
  if (dialect === 'egyptian') {
    if (whole <= 10n) return `${noun.gender === 'feminine' && noun.plural !== noun.singular ? EG_SHORT[Number(whole)] : noun.plural !== noun.singular ? EG_SHORT[Number(whole)] : EG_FULL[Number(whole)]} ${noun.plural}`
    return `${egyptian(whole)} ${tail >= 3n && tail <= 10n ? noun.plural : noun.singular}`
  }
  const words = numberInWords(whole, { gender: noun.gender, tanween: false, hundred: 'مئة' })
  if (tail >= 3n && tail <= 10n) return `${words} ${noun.plural}`
  return `${words} ${tail >= 11n ? noun.accusative : noun.singular}`
}

function words(value: Rational, unit: UnitDefinition | null, dialect: 'standard' | 'egyptian'): string | null {
  const { n, d } = toRatio(value)
  if (n < 0n || n / d >= MAX) return null
  const whole = n / d
  const rest = ratio(n % d, d)
  const fraction = rest.n === 0n ? null : (FRACTIONS[`${rest.n}/${rest.d}`]?.[dialect] ?? undefined)
  if (fraction === undefined) return null
  const noun = unit?.noun?.[dialect] ?? null
  if (unit && !noun) return null
  if (whole === 0n && fraction !== null) return noun ? `${fraction} ${noun.singular}` : fraction
  const number = dialect === 'egyptian' ? egyptian(whole) : numberInWords(whole, { tanween: false, hundred: 'مئة' })
  const head = noun ? (whole === 0n ? `${number} ${noun.singular}` : countNoun(whole, noun, dialect)) : number
  return fraction === null ? head : `${head} و${fraction}`
}

function figures(value: Rational, unit: UnitDefinition | null, dialect: 'standard' | 'egyptian', numerals: DisplayNumerals): string {
  const whole = rationalToDecimal(value)
  const { n, d } = toRatio(value)
  // «7/3» is written «2 1/3»: the parser reads a fraction only below one.
  const text = whole ?? (n > d ? `${n / d} ${n % d}/${d}` : `${n}/${d}`)
  const shown = toDisplayDigits(numerals === 'arab' ? text.replace('.', '٫') : text, numerals)
  return unit ? `${shown} ${unit.noun?.[dialect].singular ?? unit.forms[0] ?? unit.id}` : shown
}

/**
 * The quantity in words, for reading back to a person:
 *
 *   toSpeech(parseQuantity('٥٫٥ ك').quantity!)                            // 'خمسة كيلوغرامات ونصف'
 *   toSpeech(parseQuantity('٥٫٥ ك').quantity!, { dialect: 'egyptian' })   // 'خمسة كيلو ونص'
 */
export function toSpeech(quantity: Pick<Quantity, 'value' | 'unit'>, options: ToSpeechOptions = {}): string {
  const dialect = options.dialect ?? 'standard'
  const units = options.units ?? []
  const unit = quantity.unit === null ? null : findUnit(quantity.unit, units)
  if (quantity.unit !== null && unit === null) {
    throw new RangeError(`[hayzo/quantity] unknown unit "${quantity.unit}". Fix: pass its definition in { units }, or use one of the built-in ids.`)
  }
  const value = toRational(toRatio(quantity.value))
  const said = words(value, unit, dialect)
  if (said !== null) {
    const back = parseQuantity(said, { units }).quantity
    if (back && back.unit === (unit?.id ?? null) && back.value.num === value.num && back.value.den === value.den) return said
  }
  return figures(value, unit, dialect, options.numerals ?? 'latn')
}
