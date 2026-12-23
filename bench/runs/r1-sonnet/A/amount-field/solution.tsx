import * as React from 'react'

export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

type Currency = AmountFieldProps['currency']

const CURRENCIES: Record<Currency, { name: string; decimals: number; invalidMessage: string }> = {
  EGP: {
    name: 'جنيه مصري',
    decimals: 2,
    invalidMessage: 'أدخل مبلغًا صحيحًا، مثل 1250.50 (بمنزلتين عشريتين على الأكثر).',
  },
  SAR: {
    name: 'ريال سعودي',
    decimals: 2,
    invalidMessage: 'أدخل مبلغًا صحيحًا، مثل 1250.50 (بمنزلتين عشريتين على الأكثر).',
  },
  KWD: {
    name: 'دينار كويتي',
    decimals: 3,
    invalidMessage: 'أدخل مبلغًا صحيحًا، مثل 1250.500 (بثلاث منازل عشرية على الأكثر).',
  },
}

/**
 * Turns what the user typed into integer minor units, or null if it is not an
 * unambiguous, non-negative amount. Never rounds and never does float math.
 */
function parseAmount(text: string, currency: Currency): number | null {
  const { decimals } = CURRENCIES[currency]

  const normalized = text
    // Invisible direction marks often come along with text pasted in RTL pages.
    .replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    // Arabic-Indic (U+0660–0669) and Persian (U+06F0–06F9) digits.
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
    .replace(/\u066B/g, '.') // Arabic decimal separator

  // Either plain digits, or digits in groups of three with one consistent separator.
  const match = /^(\d*|[1-9]\d{0,2}(?:([,\u060C\u066C])\d{3})(?:\2\d{3})*)(?:\.(\d*))?$/.exec(
    normalized,
  )
  if (!match) return null

  const [, grouped = '', separator, fraction] = match
  if (grouped === '' && !fraction) return null
  if (fraction !== undefined && fraction.length > decimals) return null

  // With three decimal places, "1,500" could mean 1500 or 1.5. Don't guess with money.
  const isSingleComma = /^\d+[,\u060C]\d{3}$/.test(grouped)
  if (decimals === 3 && fraction === undefined && separator && isSingleComma) return null

  const whole = separator ? grouped.split(separator).join('') : grouped
  const minor = Number(whole + (fraction ?? '').padEnd(decimals, '0'))
  return Number.isSafeInteger(minor) ? minor : null
}

function formatAmount(value: number | null, currency: Currency): string {
  if (value === null || !Number.isSafeInteger(value) || value < 0) return ''
  const { decimals } = CURRENCIES[currency]
  const digits = String(value).padStart(decimals + 1, '0')
  return `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`
}

const visuallyRight: React.CSSProperties = { textAlign: 'right' }

export function AmountField({
  label,
  currency,
  value,
  onChange,
  error,
}: AmountFieldProps): React.ReactElement {
  const id = React.useId()
  const inputId = `${id}-input`
  const labelId = `${id}-label`
  const currencyId = `${id}-currency`
  const errorId = `${id}-error`

  // `text` is what the user sees; `value` and `currency` record what it was written for.
  const [draft, setDraft] = React.useState(() => ({
    text: formatAmount(value, currency),
    value,
    currency,
  }))
  const [blurred, setBlurred] = React.useState(false)

  // The parent owns the amount. When it differs from what the text stands for
  // (reset, clamp, rejected edit, currency switch), rewrite the text. Otherwise
  // leave the user's typing alone, so "12." is not turned into "12.00" mid-edit.
  let { text } = draft
  if (!Object.is(draft.value, value) || draft.currency !== currency) {
    if (draft.currency !== currency || parseAmount(text, currency) !== value) {
      text = formatAmount(value, currency)
    }
    setDraft({ text, value, currency })
  }

  const { name, invalidMessage } = CURRENCIES[currency]
  const isInvalidText = text.trim() !== '' && parseAmount(text, currency) === null
  // The parent only receives null for bad text, so it can't tell it apart from an
  // empty field. Explain it here, but not while the user is still typing.
  const message = isInvalidText && (blurred || error) ? invalidMessage : error

  return (
    <div>
      <label id={labelId} htmlFor={inputId}>
        {label}
      </label>{' '}
      <input
        id={inputId}
        // Not type="number": it drops Arabic digits and changes value on scroll.
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        dir="ltr"
        style={visuallyRight}
        value={text}
        // The currency is part of the field's name, so screen readers announce it.
        aria-labelledby={`${labelId} ${currencyId}`}
        aria-describedby={message ? errorId : undefined}
        aria-invalid={message ? true : undefined}
        onChange={(event) => {
          const nextText = event.target.value
          const nextValue = parseAmount(nextText, currency)
          setDraft({ text: nextText, value: nextValue, currency })
          setBlurred(false)
          if (nextValue !== value) onChange(nextValue)
        }}
        onBlur={() => setBlurred(true)}
      />{' '}
      <span id={currencyId}>{name}</span>
      {/* Always mounted: live regions added together with their text are often not announced. */}
      <div id={errorId} aria-live="polite">
        {message}
      </div>
    </div>
  )
}
