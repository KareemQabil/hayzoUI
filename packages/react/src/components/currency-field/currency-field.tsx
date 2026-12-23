/**
 * CurrencyField — atomic.currency-field@0.1.0. Contract: ./contract.ts. A thin shell over useCurrencyField.
 *
 *   <CurrencyField label="المبلغ" />
 *
 * Root passthrough: `ref` is the <input>; `id`, `className`, `style`, `hidden` and `data-*` go to the root; every
 * other attribute goes to the <input>.
 */
import { NumericShell, type NumericInputAttributes, type NumericShellProps } from '../number-field/numeric-shell'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/components/currency-field/currency-field.css'
import { useCurrencyField, type CurrencyFieldLabels, type UseCurrencyFieldOptions } from './use-currency-field'

interface CurrencyFieldOwnProps extends NumericShellProps, Pick<UseCurrencyFieldOptions, 'value' | 'defaultValue' | 'onValueChange' | 'currency' | 'min' | 'max' | 'allowNegative'> {
  /** What stands next to the amount. Default `symbol` («ج.م»). The name is always available to assistive technology. */
  currencyDisplay?: 'symbol' | 'code' | 'none'
  labels?: Partial<CurrencyFieldLabels>
}
export type CurrencyFieldProps = CurrencyFieldOwnProps & NumericInputAttributes<CurrencyFieldOwnProps>

export function CurrencyField({ ref, label, description, size, clearable = true, currencyDisplay = 'symbol', value, defaultValue, onValueChange, currency, min, max, allowNegative, labels, id, name, required, disabled, readOnly, invalid, error, validateOn, showValidation, outOfRange, decimalSeparator, transliterate, onDraftChange, ...rest }: CurrencyFieldProps) {
  useExperience()
  const field = useCurrencyField({ inputRef: ref, description, value, defaultValue, onValueChange, currency, min, max, allowNegative, labels, id, name, required, disabled, readOnly, invalid, error, validateOn, showValidation, outOfRange, decimalSeparator, transliterate, onDraftChange })
  const mark = <bdi>{currencyDisplay === 'code' ? field.currency.code : field.currencySymbol}</bdi>
  return (
    <NumericShell
      name="currency-field"
      {...{ field, label, description, size, required, disabled, readOnly, clearable, id, rest }}
      stepButtons={false}
      hiddenLabel={field.labels.currency(field.currencyName)}
      affix={currencyDisplay === 'none' ? null : <span data-slot="currency" aria-hidden="true">{mark}</span>}
      suggestionUnit={mark}
    />
  )
}
