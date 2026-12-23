import { ExperienceScope } from '@hayzo/react'
import { CurrencyField } from '@hayzo/react/components/currency-field'

export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function AmountField({ label, currency, value, onChange, error }: AmountFieldProps) {
  return (
    <ExperienceScope>
      <CurrencyField
        label={label}
        currency={currency}
        value={value === null ? null : { minor: value, currency }}
        onValueChange={(money) => onChange(money === null ? null : money.minor)}
        error={error}
      />
    </ExperienceScope>
  )
}
