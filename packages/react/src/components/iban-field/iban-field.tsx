/**
 * IbanField — atomic.iban-field@0.1.0. Contract: ./contract.ts. Behaviour: useIbanField; style: iban-field.css.
 *
 *   <IbanField label="رقم الآيبان" />
 *
 * Root passthrough: `ref` → the <input>; `className`, `style`, `id`, `data-*` → the root; every other attribute
 * (`autoFocus`, `aria-*`, `onFocus`, …) → the <input>.
 */
import type { ReactNode, Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { pickLabels } from '../../internal/locale'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/iban-field/iban-field.css'
import { FieldShell, splitRest } from '../../internal/field-kit'
import { IBAN_FIELD_LABELS, useIbanField, type IbanFieldLabels, type UseIbanFieldOptions } from './use-iban-field'

interface IbanFieldOwnProps extends Omit<UseIbanFieldOptions, 'locale' | 'numerals'> {
  label: ReactNode
  labels?: Partial<IbanFieldLabels>
  ref?: Ref<HTMLInputElement>
}

export type IbanFieldProps = IbanFieldOwnProps & RootDomProps<'input', IbanFieldOwnProps>

export function IbanField({ label, value, defaultValue, onValueChange, onStatusChange, validateOn, name, placeholder, labels, id, description, error, invalid, required, disabled, readOnly, ref, ...rest }: IbanFieldProps) {
  const { locale } = useExperience()
  const options: UseIbanFieldOptions = { value, defaultValue, onValueChange, onStatusChange, validateOn, name, placeholder, id, description, error, invalid, required, disabled, readOnly }
  const iban = useIbanField(options)
  const text = { ...pickLabels<IbanFieldLabels>(locale, IBAN_FIELD_LABELS), ...labels }
  const { root, control } = splitRest(rest)
  return (
    <FieldShell name="iban-field" id={id} chrome={iban} label={label} requiredLabel={text.required} description={description} notice={iban.notice} options={options} root={root} hooks={{ 'data-status': iban.details.status }}>
      <div data-slot="control">
        <input {...iban.getInputProps({ ...control, ref })} data-slot="input" />
      </div>
      {name ? <input {...iban.getHiddenInputProps()} form={control.form as string | undefined} /> : null}
    </FieldShell>
  )
}
