/**
 * @hayzo/arabic/quantity — quantities the way people say and type them, as exact values.
 *
 *   import { parseQuantity, toSpeech } from '@hayzo/arabic/quantity'
 *   parseQuantity('تلاتة كيلو ونص').quantity?.decimal   // '3.5', unit 'kg'
 *
 * See README.md. Evidence level: unit-verified only.
 */
export {
  convertValue,
  findQuantities,
  parseQuantity,
  type BilingualText,
  type ParseQuantityOptions,
  type Quantity,
  type QuantityApproximation,
  type QuantityErrorCode,
  type QuantityFinding,
  type QuantityMatch,
  type QuantityReading,
  type QuantityResult,
  type QuantityStatus,
} from './parse'
export { compareRational, rational, rationalToDecimal, type Rational } from './rational'
export { UNITS, type UnitDefinition, type UnitId, type UnitNoun } from './units'
export { toSpeech, type ToSpeechOptions } from './speech'
export type { AmbiguityReason } from './scan'
