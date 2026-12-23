import { useId, useState } from 'react'
import type * as React from 'react'

export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

// --- helpers (BEGIN) ---------------------------------------------------------

type Currency = AmountFieldProps['currency']

/** Number of decimal digits in the minor unit: piastre/halala = 1/100, fils = 1/1000. */
const MINOR_DIGITS: Record<Currency, number> = { EGP: 2, SAR: 2, KWD: 3 }

const CURRENCY_NAME: Record<Currency, string> = {
  EGP: 'جنيه مصري',
  SAR: 'ريال سعودي',
  KWD: 'دينار كويتي',
}

/**
 * Turns what the user typed into a plain ASCII string with "." as the decimal
 * separator. Accepts Arabic-Indic digits (٠-٩), the Arabic decimal separator (٫)
 * and spaces. A comma is accepted only as a thousands separator ("1,250.50");
 * anything else with a comma ("12,50") is rejected, so it can never be silently
 * read as 1250.
 */
function toPlainNumber(raw: string): string | null {
  let s = ''
  for (const ch of raw) {
    const code = ch.charCodeAt(0)
    if (code >= 0x0660 && code <= 0x0669) s += String(code - 0x0660)
    else if (ch === '\u066B') s += '.' // Arabic decimal separator
    else if (ch === '\u066C') s += ',' // Arabic thousands separator
    else if (ch === ' ' || ch === '\u00A0') continue
    else s += ch
  }
  if (s.includes(',')) {
    if (!/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) return null
    s = s.replace(/,/g, '')
  }
  return s
}

/** Parses user text into minor units. Returns null when empty, partial or invalid. */
function parseMinor(raw: string, currency: Currency): number | null {
  const plain = toPlainNumber(raw)
  if (plain === null) return null

  const match = /^(\d*)(?:\.(\d*))?$/.exec(plain)
  if (!match) return null

  const whole = match[1] ?? ''
  const fraction = match[2] ?? ''
  if (whole === '' && fraction === '') return null // "" or "."

  const digits = MINOR_DIGITS[currency]
  if (fraction.length > digits) return null // e.g. 1.005 EGP

  const minor = Number(whole + fraction.padEnd(digits, '0'))
  return Number.isSafeInteger(minor) ? minor : null
}

/** Formats minor units as the major-unit string shown in the input: 1250 -> "12.50". */
function formatMinor(minor: number, currency: Currency): string {
  const digits = MINOR_DIGITS[currency]
  const padded = String(minor).padStart(digits + 1, '0')
  return `${padded.slice(0, -digits)}.${padded.slice(-digits)}`
}

// --- helpers (END) -----------------------------------------------------------

export function AmountField({
  label,
  currency,
  value,
  onChange,
  error,
}: AmountFieldProps): React.ReactElement {
  const uid = useId()
  const inputId = `${uid}-input`
  const currencyId = `${uid}-currency`
  const errorId = `${uid}-error`

  // The text the user is editing. It is kept separately from `value` so that
  // partial input such as "12." is not reformatted while typing.
  const [text, setText] = useState(() =>
    value === null ? '' : formatMinor(value, currency),
  )

  // When the parent changes `value` or `currency` from outside (not from our
  // own onChange with the same meaning), replace the text. This runs during
  // render, which React supports for state derived from props.
  const [synced, setSynced] = useState({ value, currency })
  if (synced.value !== value || synced.currency !== currency) {
    setSynced({ value, currency })
    if (parseMinor(text, currency) !== value) {
      setText(value === null ? '' : formatMinor(value, currency))
    }
  }

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value
    setText(next)
    onChange(parseMinor(next, currency))
  }

  const handleBlur = () => {
    // Tidy the text on leave: "12" -> "12.00". Leave invalid text alone so the user can fix it.
    if (value !== null) setText(formatMinor(value, currency))
  }

  const describedBy = [currencyId, error ? errorId : null].filter(Boolean).join(' ')

  return (
    <div>
      <label htmlFor={inputId}>{label}</label>
      <div>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          dir="ltr"
          autoComplete="off"
          value={text}
          onChange={handleChange}
          onBlur={handleBlur}
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : undefined}
        />
        <span id={currencyId}>
          {CURRENCY_NAME[currency]} ({currency})
        </span>
      </div>
      {error ? (
        <p id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
