import { intlTag, languageOf } from '../list/locale'
import { PluralError, describeValue } from './errors'
import { CATEGORIES, PLURAL_CATEGORIES, RULES, type PluralCategory, type PluralType } from './rules'
import { readWritten, type WrittenNumber } from './written'

const intlCache = new Map<string, Intl.PluralRules | null>()

/** Intl.PluralRules for languages that are not built in; null when the runtime cannot serve the locale. */
function intlRules(locale: string, type: PluralType, fractionDigits: number): Intl.PluralRules | null {
  if (typeof Intl === 'undefined' || typeof Intl.PluralRules !== 'function') return null
  const tag = intlTag(locale)
  const key = `${tag}|${type}|${fractionDigits}`
  const cached = intlCache.get(key)
  if (cached !== undefined) return cached
  let rules: Intl.PluralRules | null = null
  try {
    if (Intl.PluralRules.supportedLocalesOf([tag]).length > 0) {
      // The fraction digits are pinned so Intl sees the number exactly as written (its default rounds to three).
      rules = new Intl.PluralRules(tag, { type, minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits })
    }
  } catch {
    rules = null
  }
  intlCache.set(key, rules)
  return rules
}

function unsupported(locale: unknown): PluralError {
  return new PluralError(
    'unsupported-locale',
    `No plural rules for locale ${describeValue(locale)}: it is not built in and this runtime's Intl.PluralRules does not support it.`,
    `Use 'ar' or 'en' (built in), or a locale your runtime's Intl.PluralRules supports.`,
    `لا توجد قواعد جمع للغة ${describeValue(locale)}: ليست ضمن اللغات المضمَّنة ولا تدعمها Intl.PluralRules في هذه البيئة. اللغتان المضمَّنتان: 'ar' و'en'.`,
  )
}

function categoryOf(written: WrittenNumber | null, locale: string, type: PluralType): PluralCategory {
  const language = languageOf(locale)
  if (language === 'ar' || language === 'en') return written === null ? 'other' : RULES[language][type](written)
  const fractionDigits = written === null ? 0 : Math.min(written.fraction.length, 20)
  const rules = language === null ? null : intlRules(locale, type, fractionDigits)
  if (!rules) throw unsupported(locale)
  if (written === null) return 'other'
  return rules.select(Number(`${written.integer}.${written.fraction || '0'}`)) as PluralCategory
}

/**
 * The CLDR plural category of a count: `pluralCategory(11)` → `'many'` (Arabic by default).
 *
 * - `ar` and `en` use the built-in CLDR rules, so the answer is the same in every browser, Node version and ICU
 *   build. Other languages use Intl.PluralRules when the runtime supports them; otherwise `unsupported-locale`.
 * - A number is taken exactly as `String(n)` prints it — never rounded. To get the category of what the reader
 *   sees, pass the string you display: `pluralCategory('1.0', 'en')` is `'other'` ("1.0 items").
 * - Strings may use Latin, Arabic-Indic or Extended Arabic-Indic digits and «.» or «٫».
 * - NaN and ±Infinity are `'other'`, as in Intl.PluralRules.
 */
export function pluralCategory(n: number | string, locale: string = 'ar'): PluralCategory {
  return categoryOf(readWritten(n), locale, 'cardinal')
}

/** The CLDR ordinal category (1st, 2nd, 3rd…). Arabic has a single ordinal category, `'other'`. */
export function ordinalCategory(n: number | string, locale: string = 'ar'): PluralCategory {
  return categoryOf(readWritten(n), locale, 'ordinal')
}

/** The categories a locale uses, in CLDR order: all six for `ar`, `['one', 'other']` for `en`. */
export function pluralCategories(locale: string = 'ar', type: PluralType = 'cardinal'): readonly PluralCategory[] {
  const language = languageOf(locale)
  if (language === 'ar' || language === 'en') return CATEGORIES[language][type]
  const rules = language === null ? null : intlRules(locale, type, 0)
  if (!rules) throw unsupported(locale)
  const used = new Set<string>(rules.resolvedOptions().pluralCategories)
  return PLURAL_CATEGORIES.filter((category) => used.has(category))
}

type Tagged<L extends string, Lang extends string> = Lowercase<L> extends Lang | `${Lang}-${string}` | `${Lang}_${string}` ? true : false

/** Cardinal categories a locale requires, as a type. A locale only known as `string` is checked at run time. */
export type CardinalCategoriesOf<L extends string> = L extends unknown
  ? string extends L
    ? 'other'
    : Tagged<L, 'ar'> extends true
      ? PluralCategory
      : Tagged<L, 'en'> extends true
        ? 'one' | 'other'
        : 'other'
  : never

/** Ordinal categories a locale requires, as a type. */
export type OrdinalCategoriesOf<L extends string> = L extends unknown
  ? string extends L
    ? 'other'
    : Tagged<L, 'en'> extends true
      ? 'one' | 'two' | 'few' | 'other'
      : 'other'
  : never

/**
 * One form per plural category the locale requires. For `'ar'` all six are required, for `'en'` `one` and `other`:
 * leaving one out is a compile-time error when the locale is a literal, and a `missing-plural-form` error at run time always.
 */
export type PluralForms<L extends string = 'ar', T = string> = { readonly [K in CardinalCategoriesOf<L>]: T } & {
  readonly [K in PluralCategory]?: T
}

/** One form per ordinal category the locale requires (`other` for `'ar'`; `one`, `two`, `few`, `other` for `'en'`). */
export type OrdinalForms<L extends string = 'ar', T = string> = { readonly [K in OrdinalCategoriesOf<L>]: T } & {
  readonly [K in PluralCategory]?: T
}

function pick<T>(n: number | string, forms: Partial<Record<PluralCategory, T>>, locale: string, type: PluralType): T {
  const written = readWritten(n)
  const required = pluralCategories(locale, type)
  const missing = required.filter((category) => forms === null || typeof forms !== 'object' || forms[category] === undefined)
  if (missing.length > 0) {
    const noun = type === 'cardinal' ? 'plural' : 'ordinal'
    throw new PluralError(
      'missing-plural-form',
      `Locale ${describeValue(locale)} needs ${required.length} ${noun} form${required.length === 1 ? '' : 's'} (${required.join(', ')}); missing: ${missing.join(', ')}.`,
      `Add ${missing.map((category) => `\`${category}\``).join(', ')} to the forms object.`,
      `اللغة ${describeValue(locale)} تتطلب الصيغ: ${required.join('، ')}. الصيغ الناقصة: ${missing.join('، ')}. تُضاف الصيغ الناقصة إلى كائن الصيغ.`,
      missing,
    )
  }
  return forms[categoryOf(written, locale, type)] as T
}

/**
 * Picks the form for a count: `selectPlural(11, { zero, one, two, few, many, other })` → the `many` form.
 * Every category the locale requires must be present — checked on every call, whichever form is selected, so a
 * missing form cannot hide until production data reaches it.
 */
export function selectPlural<T, const L extends string = 'ar'>(n: number | string, forms: PluralForms<L, T>, locale?: L): T {
  return pick<T>(n, forms as Partial<Record<PluralCategory, T>>, locale ?? 'ar', 'cardinal')
}

/** Picks the form for an ordinal: `selectOrdinal(2, { one: 'st', two: 'nd', few: 'rd', other: 'th' }, 'en')` → `'nd'`. */
export function selectOrdinal<T, const L extends string = 'ar'>(n: number | string, forms: OrdinalForms<L, T>, locale?: L): T {
  return pick<T>(n, forms as Partial<Record<PluralCategory, T>>, locale ?? 'ar', 'ordinal')
}
