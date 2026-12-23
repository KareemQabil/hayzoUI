/**
 * PercentField — atomic.percent-field@0.1.0. Contract: ./contract.ts. A thin shell over usePercentField.
 *
 *   <PercentField label="نسبة الخصم" />
 *
 * Root passthrough: `ref` is the <input>; `id`, `className`, `style`, `hidden` and `data-*` go to the root; every
 * other attribute goes to the <input>.
 */
import { NumericShell, type NumericInputAttributes, type NumericShellProps } from '../number-field/numeric-shell'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/components/percent-field/percent-field.css'
import { usePercentField, type PercentFieldLabels, type UsePercentFieldOptions } from './use-percent-field'

interface PercentFieldOwnProps extends NumericShellProps, Pick<UsePercentFieldOptions, 'value' | 'defaultValue' | 'onValueChange' | 'min' | 'max' | 'step' | 'maxFractionDigits' | 'minFractionDigits' | 'allowNegative'> {
  labels?: Partial<PercentFieldLabels>
}
export type PercentFieldProps = PercentFieldOwnProps & NumericInputAttributes<PercentFieldOwnProps>

export function PercentField({ ref, label, description, size, clearable = false, value, defaultValue, onValueChange, min, max, step, maxFractionDigits, minFractionDigits, allowNegative, labels, id, name, required, disabled, readOnly, invalid, error, validateOn, showValidation, outOfRange, decimalSeparator, transliterate, onDraftChange, ...rest }: PercentFieldProps) {
  useExperience()
  const field = usePercentField({ inputRef: ref, description, value, defaultValue, onValueChange, min, max, step, maxFractionDigits, minFractionDigits, allowNegative, labels, id, name, required, disabled, readOnly, invalid, error, validateOn, showValidation, outOfRange, decimalSeparator, transliterate, onDraftChange })
  // The displayed value carries its own sign; the affix stands in for it while the field is empty or being edited.
  const written = /[%٪]/.test(field.text)
  return (
    <NumericShell
      name="percent-field"
      {...{ field, label, description, size, required, disabled, readOnly, clearable, id, rest }}
      stepButtons={false}
      hiddenLabel={field.labels.percent}
      affix={<span data-slot="percent-sign" aria-hidden="true" data-written={written ? '' : undefined}>{field.percentSign}</span>}
    />
  )
}
