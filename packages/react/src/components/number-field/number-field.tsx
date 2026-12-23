/**
 * NumberField — atomic.number-field@0.1.0. Contract: ./contract.ts. A thin shell over useNumberField.
 *
 *   <NumberField label="الوزن" />
 *
 * Root passthrough: `ref` is the <input>; `id`, `className`, `style`, `hidden` and `data-*` go to the root; every
 * other attribute (`autoFocus`, `maxLength`, `aria-*`, handlers…) goes to the <input>.
 */
import type { NumericFieldLabels } from './numeric-labels'
import { NumericShell, type NumericInputAttributes, type NumericShellProps } from './numeric-shell'
import { useNumberField, type UseNumberFieldOptions } from './use-number-field'
import { useExperience } from '../../platform/experience'

interface NumberFieldOwnProps extends NumericShellProps, Pick<UseNumberFieldOptions, 'value' | 'defaultValue' | 'onValueChange' | 'min' | 'max' | 'step' | 'maxFractionDigits' | 'minFractionDigits' | 'maxIntegerDigits' | 'grouping' | 'allowNegative'> {
  /** Plus and minus buttons around the number. Needs `step` (default 1). For counts use QuantityField. */
  stepButtons?: boolean
  labels?: Partial<NumericFieldLabels>
}
export type NumberFieldProps = NumberFieldOwnProps & NumericInputAttributes<NumberFieldOwnProps>

export function NumberField({ ref, label, description, size, clearable = false, stepButtons = false, value, defaultValue, onValueChange, min, max, step, maxFractionDigits, minFractionDigits, maxIntegerDigits, grouping, allowNegative, labels, id, name, required, disabled, readOnly, invalid, error, validateOn, showValidation, outOfRange, decimalSeparator, transliterate, onDraftChange, ...rest }: NumberFieldProps) {
  useExperience() // a component needs its scope: outside one it would be unstyled
  const field = useNumberField({ inputRef: ref, description, value, defaultValue, onValueChange, min, max, step: step ?? (stepButtons ? 1 : undefined), maxFractionDigits, minFractionDigits, maxIntegerDigits, grouping, allowNegative, labels, id, name, required, disabled, readOnly, invalid, error, validateOn, showValidation, outOfRange, decimalSeparator, transliterate, onDraftChange })
  return <NumericShell name="number-field" {...{ field, label, description, size, required, disabled, readOnly, clearable, stepButtons, id, rest }} />
}
