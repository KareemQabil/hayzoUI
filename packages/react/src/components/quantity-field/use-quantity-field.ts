/**
 * useQuantityField — a whole count with plus and minus, on any `<input>`.
 *
 *   const count = useQuantityField({ min: 1, max: 10, onValueChange: (n) => save(n) })
 *   <button {...count.getDecrementButtonProps()}>−</button>
 *   <input {...count.getInputProps()} />
 *   <button {...count.getIncrementButtonProps()}>+</button>
 *
 * The value is an integer `number` (at most 15 digits, so it is always exact) or `null` when empty.
 */
import type { NumericFieldLabels } from '../number-field/numeric-labels'
import { NUMERIC_LABELS } from '../number-field/numeric-labels'
import { useNumericEnvironment } from '../number-field/environment'
import { numberMessage, requiredMessage } from '../number-field/numeric-messages'
import { numericInputMode } from '../number-field/use-number-field'
import { canonicalOf, useNumericCore, type NumericField, type NumericFieldDetails, type NumericFieldOptions } from '../number-field/use-numeric-core'

export interface UseQuantityFieldOptions extends NumericFieldOptions {
  /** `null` is empty and is controlled. */
  value?: number | null
  defaultValue?: number | null
  onValueChange?: (value: number | null, details: NumericFieldDetails) => void
  /** Default 0. Pass null for no lower bound (negative counts, a stock correction). */
  min?: number | null
  max?: number | null
  /** Whole and positive. Default 1. Page up/down move ten steps. */
  step?: number
  labels?: Partial<NumericFieldLabels>
}

export interface QuantityFieldState extends NumericField {
  value: number | null
}

const MAX_SAFE_DIGITS = 15

export function useQuantityField(options: UseQuantityFieldOptions = {}): QuantityFieldState {
  const { value, defaultValue = null, onValueChange, min = 0, max, step = 1, decimalSeparator, transliterate, labels, locale, numerals, direction, ...rest } = options
  const env = useNumericEnvironment({ locale, numerals, direction })
  const low = canonicalOf(min)
  const { canonical, display: _display, ...state } = useNumericCore({
    ...rest,
    env: { ...env, align: 'center' }, // between its two buttons
    labels: { ...NUMERIC_LABELS[env.language], ...labels },
    config: { kind: 'integer', numerals: env.numerals, transliterate, min: low, max: canonicalOf(max), step, maxIntegerDigits: MAX_SAFE_DIGITS, decimalSeparator },
    value: canonicalOf(value),
    defaultValue: canonicalOf(defaultValue),
    onChange: (next, details) => onValueChange?.(next === null ? null : Number(next), details),
    steppable: true,
    inputMode: numericInputMode(true, min === null ? true : undefined, low),
    describeError: (error, display) => numberMessage(error, env, display),
    requiredMessage: requiredMessage(env),
  })
  return { ...state, value: canonical === null ? null : Number(canonical) }
}
