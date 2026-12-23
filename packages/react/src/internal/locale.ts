/**
 * Locale helpers shared by every component, so language detection and the numerals mapping exist once.
 * Pure: they take the locale string or the experience context, never read a provider themselves.
 */
import type { DisplayNumerals } from '@hayzo/arabic'

/** True for any Arabic locale tag (`ar`, `ar-EG`, `AR_sa`). Language only — it says nothing about direction or numerals. */
export function isArabicLocale(locale: string): boolean {
  return /^ar(?:[-_]|$)/i.test(locale.trim())
}

/** The language a component's internal strings exist in. Anything that is not Arabic reads the English table. */
export type LabelLanguage = 'ar' | 'en'

export function labelLanguage(locale: string): LabelLanguage {
  return isArabicLocale(locale) ? 'ar' : 'en'
}

/** Picks the Arabic or English entry of a `{ ar, en }` label table for a locale. */
export function pickLabels<T>(locale: string, table: { readonly ar: T; readonly en: T }): T {
  return table[labelLanguage(locale)]
}

/**
 * The numerals a component displays digits in, from the experience context: `'arab'` (٠١٢٣) when the scope's
 * numbering system is `arab`, otherwise `'latn'`. `arabext` (۰۱۲۳) is accepted on input everywhere but is not a
 * display system of @hayzo/arabic yet, so it displays as `latn` — the same value the scope writes to `data-numerals`.
 */
export function displayNumerals(context: { numberingSystem: string }): DisplayNumerals {
  return context.numberingSystem === 'arab' ? 'arab' : 'latn'
}

/** The separator between a label and a status appended to it for assistive technology («حفظ، جارٍ التنفيذ»). */
export function listSeparator(locale: string): string {
  return isArabicLocale(locale) ? '، ' : ', '
}
