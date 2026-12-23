/**
 * PhoneField — atomic.phone-field@0.1.0. Contract: ./contract.ts. Behaviour: usePhoneField; style: phone-field.css.
 *
 *   <PhoneField label="رقم الهاتف" />
 *
 * Root passthrough: `ref` → the <input>; `className`, `style`, `id`, `data-*` → the root; every other attribute
 * (`autoFocus`, `pattern`, `aria-*`, `onFocus`, …) → the <input>.
 */
import type { ReactNode, Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { pickLabels } from '../../internal/locale'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/phone-field/phone-field.css'
import { FieldShell, splitRest } from '../../internal/field-kit'
import { PHONE_FIELD_LABELS, usePhoneField, type PhoneFieldLabels, type UsePhoneFieldOptions } from './use-phone-field'

interface PhoneFieldOwnProps extends Omit<UsePhoneFieldOptions, 'locale' | 'numerals'> {
  label: ReactNode
  ref?: Ref<HTMLInputElement>
}

export type PhoneFieldProps = PhoneFieldOwnProps & RootDomProps<'input', PhoneFieldOwnProps>

export function PhoneField({ label, value, defaultValue, onValueChange, onStatusChange, region, regions, types, validateOn, name, placeholder, labels, id, description, error, invalid, required, disabled, readOnly, ref, ...rest }: PhoneFieldProps) {
  const { locale } = useExperience()
  const options: UsePhoneFieldOptions = { value, defaultValue, onValueChange, onStatusChange, region, regions, types, validateOn, name, placeholder, labels, id, description, error, invalid, required, disabled, readOnly }
  const phone = usePhoneField(options)
  const text = { ...pickLabels<PhoneFieldLabels>(locale, PHONE_FIELD_LABELS), ...labels }
  const { root, control } = splitRest(rest)
  return (
    <FieldShell name="phone-field" id={id} chrome={phone} label={label} requiredLabel={text.required} description={description} notice={phone.notice} options={options} root={root} hooks={{ 'data-status': phone.details.status }}>
      <div data-slot="control">
        <input {...phone.getInputProps({ ...control, ref })} data-slot="input" />
        {phone.affix === null ? null : (
          <span {...phone.getAffixProps()} data-slot="affix">
            <VisuallyHidden>{text.region}: </VisuallyHidden>
            {phone.affix}
          </span>
        )}
      </div>
      {name ? <input {...phone.getHiddenInputProps()} form={control.form as string | undefined} /> : null}
    </FieldShell>
  )
}
