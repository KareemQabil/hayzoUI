/**
 * OtpField — atomic.otp-field@0.1.0. Contract: ./contract.ts. Behaviour: useOtpField; style: otp-field.css.
 *
 *   <OtpField label="رمز التحقق" onComplete={verify} />
 *
 * Root passthrough: `ref` → the first cell; `className`, `style`, `id`, `data-*` → the root; `autoFocus` → the first
 * cell; every other attribute (`aria-*`, `onFocus`, `onKeyDown`, …) → the group of cells, which is one control.
 */
import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { pickLabels } from '../../internal/locale'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/otp-field/otp-field.css'
import { FieldShell, splitRest } from '../phone-field/field-kit'
import { OTP_FIELD_LABELS, useOtpField, type OtpFieldLabels, type UseOtpFieldOptions } from './use-otp-field'

interface OtpFieldOwnProps extends Omit<UseOtpFieldOptions, 'locale' | 'numerals'> {
  label: ReactNode
  labels?: Partial<OtpFieldLabels>
  autoFocus?: boolean
  /** The first cell. */
  ref?: Ref<HTMLInputElement>
}

export type OtpFieldProps = OtpFieldOwnProps & RootDomProps<'div', OtpFieldOwnProps>

export function OtpField({ label, value, defaultValue, onValueChange, onComplete, length, type, paste, validateOn, name, labels, id, description, error, invalid, required, disabled, readOnly, autoFocus, ref, ...rest }: OtpFieldProps) {
  const { locale } = useExperience()
  const options: UseOtpFieldOptions = { value, defaultValue, onValueChange, onComplete, length, type, paste, validateOn, name, id, description, error, invalid, required, disabled, readOnly }
  const otp = useOtpField(options)
  const text = { ...pickLabels<OtpFieldLabels>(locale, OTP_FIELD_LABELS), ...labels }
  const { root, control } = splitRest(rest)
  return (
    <FieldShell name="otp-field" id={id} chrome={otp} label={label} requiredLabel={text.required} description={description} options={options} root={root}>
      <div {...otp.getGroupProps(control as HTMLAttributes<HTMLElement>)} data-slot="cells" style={{ '--_cells': otp.cells.length } as CSSProperties}>
        {otp.cells.map((cell) => (
          <input key={cell.index} {...otp.getInputProps(cell.index, cell.index === 0 ? { ref, autoFocus } : undefined)} data-slot="cell" data-filled={cell.filled ? '' : undefined} />
        ))}
      </div>
      <p {...otp.getRejectionProps()} data-slot="status">{otp.rejection}</p>
      {name ? <input {...otp.getHiddenInputProps()} /> : null}
    </FieldShell>
  )
}
