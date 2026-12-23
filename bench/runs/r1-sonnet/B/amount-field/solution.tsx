import * as React from 'react'
import { useId, useState } from 'react'

export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

type Currency = AmountFieldProps['currency']

const CURRENCIES: Record<Currency, { name: string; decimals: number }> = {
  EGP: { name: 'جنيه مصري', decimals: 2 },
  SAR: { name: 'ريال سعودي', decimals: 2 },
  KWD: { name: 'دينار كويتي', decimals: 3 },
}

/** علامات الاتجاه الخفية التي تصاحب النص الملصوق. */
const DIRECTION_MARKS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g

/** يحوّل ٠–٩ و ۰–۹ إلى 0–9، ويزيل علامات الاتجاه والمسافات الطرفية. */
function normalize(text: string): string {
  return text
    .replace(DIRECTION_MARKS, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .trim() // تشمل U+00A0 و U+202F
}

/**
 * يقبل النص كله أو يرفضه كله.
 * الفاصلة العشرية: "." أو "٫". فاصلة الآلاف: "٬" أو "," في مجموعات من ثلاثة أرقام.
 * الفاصلة "," وحدها قبل ثلاثة أرقام ("1,250") تحتمل مبلغين فتُرفض.
 */
function parseAmount(text: string, currency: Currency): number | null {
  let s = normalize(text)

  // "12,50": ليست فاصلة آلاف، فلا تحتمل إلا الكسر العشري.
  if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.')

  // "1,250" تحتمل 1250 و 1.250
  if (/^\d+,\d{3}$/.test(s)) return null

  const match = /^(\d*|[1-9]\d{0,2}(?:([,٬])\d{3})(?:\2\d{3})*)(?:[.٫](\d*))?$/.exec(s)
  if (!match) return null

  const whole = match[1].replace(/[,٬]/g, '')
  const fraction = match[3] ?? ''
  const { decimals } = CURRENCIES[currency]
  if (whole + fraction === '' || fraction.length > decimals) return null

  // نبني العدد الصحيح من الأرقام نفسها، دون ضرب كسر عشري.
  const minor = Number(whole + fraction.padEnd(decimals, '0'))
  return Number.isSafeInteger(minor) ? minor : null
}

function formatAmount(value: number | null, currency: Currency): string {
  if (value === null) return ''
  const { decimals } = CURRENCIES[currency]
  const digits = String(value).padStart(decimals + 1, '0')
  return `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`
}

function invalidMessage(currency: Currency): string {
  const places = currency === 'KWD' ? 'ثلاثة أرقام' : 'رقمين'
  return `اكتب مبلغًا صحيحًا، مع ${places} على الأكثر بعد العلامة العشرية، ودون فاصلة للآلاف.`
}

export function AmountField({
  label,
  currency,
  value,
  onChange,
  error,
}: AmountFieldProps): React.ReactElement {
  const id = useId()
  const currencyId = `${id}-currency`
  const errorId = `${id}-error`

  const [field, setField] = useState(() => ({
    draft: formatAmount(value, currency),
    value,
    currency,
  }))
  const [checked, setChecked] = useState(false)

  // إذا تغيّرت القيمة أو العملة من الأب نعرضها، وإلا نُبقي ما كتبه المستخدم كما هو.
  let { draft } = field
  if (field.value !== value || field.currency !== currency) {
    if (parseAmount(draft, currency) !== value) draft = formatAmount(value, currency)
    setField({ draft, value, currency })
  }

  const isInvalid = normalize(draft) !== '' && parseAmount(draft, currency) === null
  // رسالة الصيغة أدق من رسالة الأب (مثل "المبلغ مطلوب")، فتسبقها.
  const message = checked && isInvalid ? invalidMessage(currency) : error

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const next = event.target.value
    const parsed = parseAmount(next, currency)
    if (parsed !== null || normalize(next) === '') setChecked(false)
    setField({ draft: next, value: parsed, currency })
    onChange(parsed)
  }

  // عند مغادرة الخانة نوحّد كتابة المبلغ الصحيح، ونُبقي النص الخاطئ ليصلحه المستخدم.
  function handleBlur() {
    setChecked(true)
    if (!isInvalid) setField({ draft: formatAmount(value, currency), value, currency })
  }

  return (
    <div>
      <label htmlFor={id}>{label}</label>{' '}
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        dir="ltr"
        style={{ textAlign: 'right' }}
        value={draft}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          if (event.key === 'Enter') setChecked(true)
        }}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? `${currencyId} ${errorId}` : currencyId}
      />{' '}
      <span id={currencyId}>{CURRENCIES[currency].name}</span>
      {/* يبقى العنصر في الصفحة دائمًا كي يعلن قارئ الشاشة الرسالة حين تظهر. */}
      <div id={errorId} aria-live="polite">
        {message}
      </div>
    </div>
  )
}
