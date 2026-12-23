/**
 * @hayzo/arabic/money — exact money on integer minor units: arithmetic, display, reading typed text, and the
 * amount in words (التفقيط). See README.md.
 */
export {
  CURRENCY_CODES,
  CURRENCY_CORPUS_COMMIT,
  CURRENCY_TABLE,
  type ArabicCountForms,
  type CurrencyConfidence,
  type CurrencyRecord,
  type CurrencySubunit,
  type KnownCurrencyCode,
} from '../generated/currencies'
export { getCurrency, isKnownCurrency, plainArabicSymbol, requireCurrency, type CurrencyCodeInput } from './currency'
export { MoneyError, type MoneyErrorCode, type MoneyErrorText } from './errors'
export {
  ROUNDING_MODES,
  abs,
  add,
  allocate,
  applyDiscount,
  compare,
  equals,
  isNegative,
  isZero,
  money,
  multiplyByRatio,
  negate,
  percent,
  percentOf,
  splitTax,
  subtract,
  sum,
  type DiscountResult,
  type Minor,
  type Money,
  type Rate,
  type Ratio,
  type RoundingMode,
  type RoundingOptions,
  type SplitTaxOptions,
  type TaxSplit,
} from './money'
export { MONEY_LOCALES, formatMoney, toDecimalString, type FormatMoneyOptions, type MoneyLocale } from './format'
export { explainAmountError, parseMoney, type MoneyErrorExplanation, type MoneyParseResult, type MoneySuggestion, type ParseMoneyOptions } from './parse'
export {
  AMOUNT_WORD_NOUNS,
  MAX_WORDS_INTEGER,
  amountInWords,
  hasAmountWords,
  numberInWords,
  type AmountInWordsOptions,
  type ArabicCountedNoun,
  type CurrencyWordNouns,
  type EnglishCountedNoun,
  type NumberInWordsOptions,
  type WordsStyleOptions,
} from './words'
