/**
 * QuantityField — atomic.quantity-field@0.1.0. Contract: ./contract.ts. A thin shell over useQuantityField.
 *
 *   <QuantityField label="الكمية" />
 *
 * Root passthrough: `ref` is the <input>; `id`, `className`, `style`, `hidden` and `data-*` go to the root; every
 * other attribute goes to the <input>.
 */
import type { NumericFieldLabels } from '../number-field/numeric-labels'
import { NumericShell, type NumericInputAttributes, type NumericShellProps } from '../number-field/numeric-shell'
import type { NumericScheduler } from '../number-field/use-numeric-core'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/components/quantity-field/quantity-field.css'
import { useQuantityField, type UseQuantityFieldOptions } from './use-quantity-field'

interface QuantityFieldOwnProps extends NumericShellProps, Pick<UseQuantityFieldOptions, 'value' | 'defaultValue' | 'onValueChange' | 'min' | 'max' | 'step'> {
  labels?: Partial<NumericFieldLabels>
  /** Timers for press-and-hold. For tests. */
  scheduler?: NumericScheduler
}
export type QuantityFieldProps = QuantityFieldOwnProps & NumericInputAttributes<QuantityFieldOwnProps>

export function QuantityField({ ref, label, description, size, clearable = false, value, defaultValue, onValueChange, min, max, step, scheduler, labels, id, name, required, disabled, readOnly, invalid, error, validateOn, showValidation, outOfRange, decimalSeparator, transliterate, onDraftChange, ...rest }: QuantityFieldProps) {
  useExperience()
  const field = useQuantityField({ inputRef: ref, description, value, defaultValue, onValueChange, min, max, step, scheduler, labels, id, name, required, disabled, readOnly, invalid, error, validateOn, showValidation, outOfRange, decimalSeparator, transliterate, onDraftChange })
  return <NumericShell name="quantity-field" {...{ field, label, description, size, required, disabled, readOnly, clearable, id, rest }} stepButtons />
}
