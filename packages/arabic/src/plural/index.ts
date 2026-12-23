/**
 * arabic.plural.v1 — the six Arabic plural categories and the counted noun, on CLDR rules.
 * Pure: no DOM, no React, no locale data beyond the rules in ./rules.
 */
export { PluralError, type PluralErrorCode } from './errors'
export { PLURAL_CATEGORIES, type PluralCategory, type PluralType } from './rules'
export {
  ordinalCategory,
  pluralCategories,
  pluralCategory,
  selectOrdinal,
  selectPlural,
  type CardinalCategoriesOf,
  type OrdinalCategoriesOf,
  type OrdinalForms,
  type PluralForms,
} from './select'
export { counted, type CountedNoun, type CountedOptions } from './counted'
