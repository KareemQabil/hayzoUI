/**
 * useNumberField — an exact decimal number on any `<input>`.
 *
 *   const amount = useNumberField({ onValueChange: (value) => save(value) })
 *   <input {...amount.getInputProps()} />
 *
 * The value is a `Decimal` of @hayzo/arabic/number (sign, digits, scale): no float takes part in reading, stepping or
 * comparing it. Empty is `null`; zero is a value.
 */
import { useMemo } from 'react'
import { decimal, toNumber, type Decimal, type DecimalInput, type LossyNumber } from '@hayzo/arabic/number'
import type { NumericInputConfig } from '@hayzo/headless/numeric-input'
import { useNumericEnvironment } from './environment'
import { NUMERIC_LABELS, type NumericFieldLabels } from './numeric-labels'
import { numberMessage, requiredMessage } from './numeric-messages'
import { canonicalOf, useNumericCore, type NumericField, type NumericFieldDetails, type NumericFieldOptions } from './use-numeric-core'

export interface NumberFieldDetails extends NumericFieldDetails {
  /** The value as a JavaScript number, with `lossy: true` when digits were lost. Null when there is no value. */
  number: LossyNumber | null
}

export interface UseNumberFieldOptions extends NumericFieldOptions {
  /** `null` is empty and is controlled. A string must be a plain decimal ("1250.5"). */
  value?: DecimalInput | null
  defaultValue?: DecimalInput | null
  onValueChange?: (value: Decimal | null, details: NumberFieldDetails) => void
  min?: DecimalInput | null
  max?: DecimalInput | null
  /** Makes the field a spinbutton: arrow up/down add this much, page up/down ten times as much. */
  step?: DecimalInput
  /** 0 accepts whole numbers only. More digits than this is an error, never a rounding. */
  maxFractionDigits?: number
  /** Zeros added to the displayed value. */
  minFractionDigits?: number
  maxIntegerDigits?: number
  /** Group thousands in the displayed value. Default true. */
  grouping?: boolean
  /** Default true. Saying it (or a negative `min`) also asks phones for a keyboard that has a minus sign. */
  allowNegative?: boolean
  labels?: Partial<NumericFieldLabels>
}

export interface NumberFieldState extends NumericField {
  value: Decimal | null
}

/** Phone number pads have no minus sign (iOS), so a field that states it takes negatives asks for the full keyboard. */
export function numericInputMode(whole: boolean, allowNegative: boolean | undefined, min: string | null | undefined): 'numeric' | 'decimal' | 'text' {
  if (allowNegative === true || (allowNegative !== false && min?.startsWith('-'))) return 'text'
  return whole ? 'numeric' : 'decimal'
}

export function useNumberField(options: UseNumberFieldOptions = {}): NumberFieldState {
  const { value, defaultValue = null, onValueChange, min, max, step, maxFractionDigits, minFractionDigits, maxIntegerDigits, grouping, allowNegative, decimalSeparator, transliterate, labels, locale, numerals, direction, ...rest } = options
  const env = useNumericEnvironment({ locale, numerals, direction })
  const whole = maxFractionDigits === 0
  const low = canonicalOf(min)
  const config: NumericInputConfig = { kind: whole ? 'integer' : 'decimal', numerals: env.numerals, transliterate, allowNegative, min: low, max: canonicalOf(max), step: canonicalOf(step) ?? undefined, maxFractionDigits, minFractionDigits, maxIntegerDigits, grouping, decimalSeparator }
  const field = useNumericCore({
    ...rest,
    env,
    labels: { ...NUMERIC_LABELS[env.language], ...labels },
    config,
    value: canonicalOf(value),
    defaultValue: canonicalOf(defaultValue),
    onChange: (canonical, details) => onValueChange?.(canonical === null ? null : decimal(canonical), { ...details, number: canonical === null ? null : toNumber(canonical) }),
    steppable: step !== undefined,
    inputMode: numericInputMode(whole, allowNegative, low),
    describeError: (error, display) => numberMessage(error, env, display),
    requiredMessage: requiredMessage(env),
  })
  const { canonical, display: _display, ...state } = field
  return { ...state, value: useMemo(() => (canonical === null ? null : decimal(canonical)), [canonical]) }
}
