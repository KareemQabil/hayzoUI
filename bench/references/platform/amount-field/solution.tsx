import { useId, useState } from 'react'

export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

const CURRENCIES = {
  EGP: { decimals: 2, name: 'جنيه' },
  SAR: { decimals: 2, name: 'ريال' },
  KWD: { decimals: 3, name: 'دينار' },
}

function read(text: string, decimals: number): number | null {
  const clean = text
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\s]/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, '')
  const match = /^(\d+)(?:\.(\d*))?$/.exec(clean)
  if (!match || (match[2] ?? '').length > decimals) return null
  return Number(match[1] + (match[2] ?? '').padEnd(decimals, '0'))
}

function write(value: number | null, decimals: number): string {
  if (value === null) return ''
  const digits = String(value).padStart(decimals + 1, '0')
  return `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`
}

export function AmountField({ label, currency, value, onChange, error }: AmountFieldProps) {
  const id = useId()
  const { decimals, name } = CURRENCIES[currency]
  const [draft, setDraft] = useState({ text: write(value, decimals), value })
  // The parent changed the amount: show the new one. Otherwise keep what the user is typing.
  const text = draft.value === value ? draft.text : write(value, decimals)

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-currency ${id}-error` : `${id}-currency`}
        onChange={(event) => {
          const next = read(event.target.value, decimals)
          setDraft({ text: event.target.value, value: next })
          if (next !== value) onChange(next)
        }}
      />
      <span id={`${id}-currency`}>{name}</span>
      {error ? (
        <p id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
