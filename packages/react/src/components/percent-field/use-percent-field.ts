/**
 * usePercentField — a percentage on any `<input>`, stored as an exact ratio.
 *
 *   const tax = usePercentField({ onValueChange: (ratio) => save(ratio) })   // «١٤٪» → 0.14
 *   <input {...tax.getInputProps()} />
 *
 * `value`, `min`, `max` and `step` are all ratios (0.14 is 14%), as `Decimal` values: 0.1 + 0.2 never happens.
 */
import { useMemo } from 'react'
import { decimal, shiftDecimal, toCanonical, toNumber, type Decimal, type DecimalInput, type LossyNumber } from '@hayzo/arabic/number'
import { useNumericEnvironment } from '../number-field/environment'
import { NUMERIC_LABELS, type NumericFieldLabels } from '../number-field/numeric-labels'
import { numberMessage, requiredMessage } from '../number-field/numeric-messages'
import { numericInputMode } from '../number-field/use-number-field'
import { useNumericCore, type NumericField, type NumericFieldDetails, type NumericFieldOptions } from '../number-field/use-numeric-core'

export interface PercentFieldLabels extends NumericFieldLabels {
  /** Said after the label to assistive technology. */
  percent: string
}

const LABELS: { readonly ar: PercentFieldLabels; readonly en: PercentFieldLabels } = {
  ar: { ...NUMERIC_LABELS.ar, percent: 'نسبة مئوية' },
  en: { ...NUMERIC_LABELS.en, percent: 'percent' },
}

export interface PercentFieldDetails extends NumericFieldDetails {
  /** The figure as written: 12.5 for «١٢٫٥٪». `canonical` holds the same figure as a string. */
  percent: Decimal | null
  /** The ratio as a JavaScript number, with `lossy: true` when digits were lost. */
  number: LossyNumber | null
}

export interface UsePercentFieldOptions extends NumericFieldOptions {
  /** The ratio: 0.125 is 12.5%. `null` is empty and is controlled. */
  value?: DecimalInput | null
  defaultValue?: DecimalInput | null
  onValueChange?: (value: Decimal | null, details: PercentFieldDetails) => void
  /** Inclusive bounds, as ratios. */
  min?: DecimalInput | null
  max?: DecimalInput | null
  /** As a ratio: 0.01 is one percentage point. Makes the field a spinbutton. */
  step?: DecimalInput
  /** Digits after the decimal separator of the figure the person sees. */
  maxFractionDigits?: number
  minFractionDigits?: number
  allowNegative?: boolean
  labels?: Partial<PercentFieldLabels>
}

export interface PercentFieldState extends NumericField {
  /** The ratio. */
  value: Decimal | null
  /** «٪» or "%", in the display numerals. */
  percentSign: string
  labels: PercentFieldLabels
}

const figure = (ratio: DecimalInput | null | undefined): string | null => (ratio === null || ratio === undefined ? null : toCanonical(shiftDecimal(ratio, 2)))

export function usePercentField(options: UsePercentFieldOptions = {}): PercentFieldState {
  const { value, defaultValue, onValueChange, min, max, step, maxFractionDigits, minFractionDigits, allowNegative, decimalSeparator, transliterate, labels: ownLabels, locale, numerals, direction, ...rest } = options
  const env = useNumericEnvironment({ locale, numerals, direction })
  const low = figure(min)
  const labels = { ...LABELS[env.language], ...ownLabels }
  const { canonical, display: _display, ...state } = useNumericCore({
    ...rest,
    env,
    labels,
    config: { kind: 'percent', numerals: env.numerals, transliterate, allowNegative, min: low, max: figure(max), step: figure(step) ?? undefined, maxFractionDigits, minFractionDigits, decimalSeparator },
    value: value === undefined ? undefined : figure(value),
    defaultValue: figure(defaultValue),
    onChange: (next, details) => {
      const ratio = next === null ? null : shiftDecimal(next, -2)
      onValueChange?.(ratio, { ...details, percent: next === null ? null : decimal(next), number: ratio && toNumber(ratio) })
    },
    steppable: step !== undefined,
    inputMode: numericInputMode(maxFractionDigits === 0, allowNegative, low),
    describeError: (error, display) => numberMessage(error, env, display),
    requiredMessage: requiredMessage(env),
  })
  // The form gets what the owner gets: the ratio, not the figure on the screen.
  const getHiddenInputProps: NumericField['getHiddenInputProps'] = () => {
    const hidden = state.getHiddenInputProps()
    return hidden && { ...hidden, value: canonical === null ? '' : toCanonical(shiftDecimal(canonical, -2)) }
  }
  return { ...state, getHiddenInputProps, labels, value: useMemo(() => (canonical === null ? null : shiftDecimal(canonical, -2)), [canonical]), percentSign: env.numerals === 'latn' ? '%' : '٪' }
}
