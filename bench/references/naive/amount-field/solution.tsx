export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function AmountField({ label, currency, value, onChange, error }: AmountFieldProps) {
  return (
    <div>
      <label htmlFor="amount">{label}</label>
      <input
        id="amount"
        type="number"
        value={value === null ? '' : value / 100}
        onChange={(e) => onChange(e.target.value === '' ? null : parseFloat(e.target.value) * 100)}
      />
      <span>{currency}</span>
      {error && <p style={{ color: 'red' }}>{error}</p>}
    </div>
  )
}
