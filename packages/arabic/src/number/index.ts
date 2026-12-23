/**
 * @hayzo/arabic/number — exact parse and format for plain numbers (integers, decimals, percent).
 * See README.md. Evidence level: unit-verified only.
 */
export {
  NumberUsageError,
  ROUNDING_MODES,
  addDecimal,
  compareDecimal,
  decimal,
  fromUnscaled,
  isDecimal,
  multiplyDecimal,
  negateDecimal,
  padDecimal,
  roundDecimal,
  shiftDecimal,
  stripTrailingZeros,
  subtractDecimal,
  toCanonical,
  toNumber,
  unscaledValue,
  type Decimal,
  type DecimalInput,
  type LossyNumber,
  type NumberUsageErrorCode,
  type RoundingMode,
} from './decimal'
export {
  DEFAULT_MAX_FRACTION_DIGITS,
  DEFAULT_MAX_INTEGER_DIGITS,
  parseNumber,
  type NumberError,
  type NumberErrorCode,
  type NumberParseResult,
  type NumberParseStep,
  type NumberParseStepKind,
  type NumberSuggestion,
  type ParseNumberOptions,
} from './parse'
export { NUMBER_NUMERALS, NUMBER_SYMBOLS, formatNumber, transliterateDigits, type FormatNumberOptions, type NumberNumerals, type NumberSymbols } from './format'
export { describeNumberError, type DescribeNumberErrorOptions, type NumberErrorText } from './messages'
