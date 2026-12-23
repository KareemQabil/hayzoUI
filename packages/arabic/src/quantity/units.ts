/**
 * Units people order in. A conversion exists only where it is exact by definition: kilo and gram, litre and
 * millilitre, metre and centimetre, dozen and piece. A box, a bag or a carton has no known content, and units whose
 * size changes from one country to another (الأوقية، الرطل) are left out on purpose.
 */
import { foldWord } from './fold'
import type { Rational } from './rational'
import { mulRatio, ratio, toRational, toRatio } from './rational'

export type UnitId =
  | 'kg' | 'g' | 'ton' | 'l' | 'ml' | 'm' | 'cm' | 'dozen' | 'piece'
  | 'box' | 'carton' | 'bag' | 'pack' | 'bottle' | 'plate' | 'tray'

export interface UnitNoun {
  gender: 'masculine' | 'feminine'
  singular: string
  dual: string
  /** After 3 to 10. */
  plural: string
  /** After 11 to 99 («أحد عشر كيلوغرامًا»). */
  accusative: string
}

/** A unit the grammar can read. Pass your own through `ParseQuantityOptions.units`. */
export interface UnitDefinition {
  id: string
  /** Units of the same dimension convert into each other. */
  dimension: string
  /** How many of the dimension's smallest unit this one holds. A whole number, so that conversion is exact. */
  factor: number
  /** Written forms for one and for many, in any spelling; hamza, taa marbuta and tashkeel are folded for you. */
  forms: readonly string[]
  dual?: readonly string[]
  /** Forms used only after 3 to 10 («علب»). They settle «تلت علب» as three boxes. */
  plural?: readonly string[]
  /** Read only right after digits («٢ ك»): too short to be a unit on their own. */
  short?: readonly string[]
  noun?: { standard: UnitNoun; egyptian: UnitNoun }
}

const n = (gender: UnitNoun['gender'], singular: string, dual: string, plural: string, accusative: string = singular): UnitNoun => ({ gender, singular, dual, plural, accusative })
const same = (noun: UnitNoun, egyptian: UnitNoun = noun) => ({ standard: noun, egyptian })

export const UNITS: readonly UnitDefinition[] = [
  { id: 'kg', dimension: 'mass', factor: 1000, forms: ['كيلو', 'كيلوجرام', 'كيلوغرام', 'كيلوجراما', 'كيلوغراما', 'كيلوجرامات', 'كيلوغرامات', 'كجم', 'كج', 'كغ', 'كغم', 'kg', 'kgs', 'kilo', 'kilos'], dual: ['كيلوين', 'كيلوجرامين', 'كيلوغرامين', 'كيلوغرامان', 'كيلوجرامان'], short: ['ك', 'k'], noun: { standard: n('masculine', 'كيلوغرام', 'كيلوغرامان', 'كيلوغرامات', 'كيلوغرامًا'), egyptian: n('masculine', 'كيلو', 'كيلوين', 'كيلو') } },
  { id: 'g', dimension: 'mass', factor: 1, forms: ['جرام', 'غرام', 'جرامات', 'غرامات', 'جراما', 'غراما', 'gram', 'grams'], dual: ['جرامين', 'غرامين', 'غرامان', 'جرامان'], short: ['جم', 'غم', 'غ', 'g', 'gm', 'gr'], noun: { standard: n('masculine', 'غرام', 'غرامان', 'غرامات', 'غرامًا'), egyptian: n('masculine', 'جرام', 'جرامين', 'جرام') } },
  { id: 'ton', dimension: 'mass', factor: 1_000_000, forms: ['طن', 'اطنان', 'طنا', 'ton', 'tons'], dual: ['طنين', 'طنان'], noun: { standard: n('masculine', 'طن', 'طنان', 'أطنان', 'طنًا'), egyptian: n('masculine', 'طن', 'طنين', 'طن') } },
  { id: 'l', dimension: 'volume', factor: 1000, forms: ['لتر', 'لترات', 'لترا', 'ليتر', 'ليترات', 'liter', 'liters', 'litre', 'litres'], dual: ['لترين', 'لتران', 'ليترين'], short: ['l'], noun: { standard: n('masculine', 'لتر', 'لتران', 'لترات', 'لترًا'), egyptian: n('masculine', 'لتر', 'لترين', 'لتر') } },
  { id: 'ml', dimension: 'volume', factor: 1, forms: ['مل', 'ملي', 'مللي', 'ملل', 'مليلتر', 'مليلترا', 'مليلترات', 'ml'], dual: ['مليلتران', 'مليلترين'], noun: { standard: n('masculine', 'مليلتر', 'مليلتران', 'مليلترات', 'مليلترًا'), egyptian: n('masculine', 'مللي', 'مليلترين', 'مللي') } },
  { id: 'm', dimension: 'length', factor: 100, forms: ['متر', 'امتار', 'مترا', 'meter', 'meters', 'metre', 'metres'], dual: ['مترين', 'متران'], noun: { standard: n('masculine', 'متر', 'متران', 'أمتار', 'مترًا'), egyptian: n('masculine', 'متر', 'مترين', 'متر') } },
  { id: 'cm', dimension: 'length', factor: 1, forms: ['سم', 'سنتي', 'سنتيمتر', 'سنتيمترا', 'سنتيمترات', 'cm'], dual: ['سنتيمترين', 'سنتيمتران'], noun: { standard: n('masculine', 'سنتيمتر', 'سنتيمتران', 'سنتيمترات', 'سنتيمترًا'), egyptian: n('masculine', 'سنتي', 'سنتيمترين', 'سنتي') } },
  { id: 'dozen', dimension: 'count', factor: 12, forms: ['دسته', 'دستات', 'درزن', 'درازن', 'دزينه', 'دزينات', 'dozen', 'dozens'], dual: ['دستتين', 'درزنين', 'دزينتين', 'دزينتان'], short: ['دست'], noun: { standard: n('feminine', 'دزينة', 'دزينتان', 'دزينات'), egyptian: n('feminine', 'دستة', 'دستتين', 'دست') } },
  { id: 'piece', dimension: 'count', factor: 1, forms: ['حبه', 'قطعه', 'حته', 'pc', 'pcs', 'piece', 'pieces'], plural: ['حبات', 'قطع', 'حتت'], dual: ['حبتين', 'قطعتين', 'حتتين', 'حبتان', 'قطعتان'], noun: same(n('feminine', 'قطعة', 'قطعتان', 'قطع'), n('feminine', 'قطعة', 'قطعتين', 'قطع')) },
  { id: 'box', dimension: 'box', factor: 1, forms: ['علبه', 'بوكس', 'بوكسات', 'box', 'boxes'], plural: ['علب'], dual: ['علبتين', 'علبتان', 'بوكسين'], noun: same(n('feminine', 'علبة', 'علبتان', 'علب'), n('feminine', 'علبة', 'علبتين', 'علب')) },
  { id: 'carton', dimension: 'carton', factor: 1, forms: ['كرتونه', 'كرتون', 'كرتونات', 'carton', 'cartons'], plural: ['كراتين'], dual: ['كرتونتين', 'كرتونين', 'كرتونتان'], noun: same(n('feminine', 'كرتونة', 'كرتونتان', 'كراتين'), n('feminine', 'كرتونة', 'كرتونتين', 'كراتين')) },
  { id: 'bag', dimension: 'bag', factor: 1, forms: ['كيس', 'كيسا', 'bag', 'bags'], plural: ['اكياس', 'كياس'], dual: ['كيسين', 'كيسان'], noun: same(n('masculine', 'كيس', 'كيسان', 'أكياس', 'كيسًا'), n('masculine', 'كيس', 'كيسين', 'أكياس')) },
  { id: 'pack', dimension: 'pack', factor: 1, forms: ['باكت', 'باكيت', 'باكتات', 'بكت', 'عبوه', 'pack', 'packs'], plural: ['عبوات'], dual: ['باكتين', 'باكيتين', 'عبوتين', 'عبوتان'], noun: same(n('feminine', 'عبوة', 'عبوتان', 'عبوات'), n('feminine', 'عبوة', 'عبوتين', 'عبوات')) },
  { id: 'bottle', dimension: 'bottle', factor: 1, forms: ['ازازه', 'قزازه', 'زجاجه', 'قاروره', 'bottle', 'bottles'], plural: ['ازايز', 'قزايز', 'زجاجات', 'قوارير'], dual: ['ازازتين', 'قزازتين', 'زجاجتين', 'زجاجتان', 'قارورتين'], noun: same(n('feminine', 'زجاجة', 'زجاجتان', 'زجاجات'), n('feminine', 'إزازة', 'إزازتين', 'إزازات')) },
  { id: 'plate', dimension: 'plate', factor: 1, forms: ['طبق', 'طبقا', 'صحن', 'plate', 'plates'], plural: ['اطباق', 'صحون'], dual: ['طبقين', 'صحنين', 'طبقان'], noun: same(n('masculine', 'طبق', 'طبقان', 'أطباق', 'طبقًا'), n('masculine', 'طبق', 'طبقين', 'أطباق')) },
  { id: 'tray', dimension: 'tray', factor: 1, forms: ['صينية', 'tray', 'trays'], plural: ['صواني'], dual: ['صينيتين', 'صينيتان'], noun: same(n('feminine', 'صينية', 'صينيتان', 'صوانٍ', 'صينيةً'), n('feminine', 'صينية', 'صينيتين', 'صواني')) },
]

export interface UnitWord {
  unit: UnitDefinition
  form: 'any' | 'dual' | 'plural' | 'short'
}
export type UnitTable = ReadonlyMap<string, UnitWord>

export function buildUnitTable(units: readonly UnitDefinition[]): UnitTable {
  const table = new Map<string, UnitWord>()
  const put = (forms: readonly string[] | undefined, unit: UnitDefinition, form: UnitWord['form']): void => {
    for (const f of forms ?? []) {
      const key = foldWord(f)
      if (key !== '' && !table.has(key)) table.set(key, { unit, form })
    }
  }
  for (const unit of units) {
    if (!Number.isSafeInteger(unit.factor) || unit.factor < 1) {
      throw new RangeError(`[hayzo/quantity] unit "${unit.id}" has factor ${String(unit.factor)}. Fix: pass a whole number of the smallest unit of its dimension, so that conversion stays exact.`)
    }
    put(unit.forms, unit, 'any')
    put(unit.dual, unit, 'dual')
    put(unit.plural, unit, 'plural')
    put(unit.short, unit, 'short')
  }
  return table
}

let builtIn: UnitTable | null = null
export function unitTable(extra: readonly UnitDefinition[] | undefined): UnitTable {
  if (extra === undefined || extra.length === 0) return (builtIn ??= buildUnitTable(UNITS))
  return buildUnitTable([...extra, ...UNITS])
}

export const findUnit = (id: string, extra: readonly UnitDefinition[] = []): UnitDefinition | null => [...extra, ...UNITS].find((u) => u.id === id) ?? null

/**
 * Converts exactly, or returns null: `convertValue({ num: '3', den: '2' }, 'kg', 'g')` is 1500, and a carton has no
 * conversion to anything.
 */
export function convertValue(value: Rational, from: string, to: string, units: readonly UnitDefinition[] = []): Rational | null {
  const a = findUnit(from, units)
  const b = findUnit(to, units)
  if (!a || !b || a.dimension !== b.dimension) return null
  return toRational(mulRatio(toRatio(value), ratio(BigInt(a.factor), BigInt(b.factor))))
}
