import { useRef, useState } from 'react'
import { useExperience } from '@hayzo/react'
import { CurrencyField } from '@hayzo/react/components/currency-field'
import { NumericKeypad, useNumericKeypad } from '@hayzo/react/components/numeric-keypad'
import { money } from '@hayzo/arabic/money'
import { toCanonical, type Decimal } from '@hayzo/arabic/number'

/** The hook on plain elements: no hayzo component, no recipe. */
function BareInput({ label }: { label: string }) {
  const keypad = useNumericKeypad({ maxFractionDigits: 0 })
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <label style={{ display: 'grid', gap: 4 }}>
        {label}
        <input dir="ltr" {...keypad.getInputProps()} style={{ font: 'inherit', padding: 8 }} />
      </label>
      <div {...keypad.getKeypadProps()} dir="ltr" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {keypad.keys.map((key) => (
          <button key={key.id} {...keypad.getKeyProps(key.id)} style={{ minInlineSize: 44, minBlockSize: 44, font: 'inherit' }}>
            {key.text || '⌫'}
          </button>
        ))}
      </div>
    </div>
  )
}

function NumericKeypadLab() {
  const { locale, defaultCurrency } = useExperience()
  const ar = locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  const currency = defaultCurrency ?? 'EGP'
  const amount = useRef<HTMLInputElement>(null)
  const [weight, setWeight] = useState<Decimal | null>(null)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 32, alignItems: 'start', inlineSize: '100%' }}>
      <div style={{ display: 'grid', gap: 12 }}>
        <CurrencyField ref={amount} label={t('المبلغ المدفوع نقدًا', 'Cash received')} currency={currency} />
        <NumericKeypad label={t('لوحة المبلغ المدفوع', 'Cash keypad')} target={amount} currency={currency} quickAmounts={[5000, 10000, 20000, 50000].map((minor) => money(minor, currency))} />
      </div>
      <NumericKeypad label={t('الخصم على الفاتورة', 'Invoice discount')} currency={currency} defaultValue="1250.5" layout="calculator" size="lg" />
      <NumericKeypad
        label={t(`الوزن بالكيلوجرام (المخزَّن: ${weight ? toCanonical(weight) : 'null'})`, `Weight in kilograms (stored: ${weight ? toCanonical(weight) : 'null'})`)}
        value={weight}
        onValueChange={setWeight}
        maxFractionDigits={3}
        max={50}
      />
      <NumericKeypad label={t('عدد القطع في الكرتونة الواحدة كما هو مطبوع على ملصق المورد خارج الصندوق', 'Pieces in one carton as printed on the supplier’s label outside the box')} maxFractionDigits={0} size="sm" />
      <NumericKeypad label={t('غير متاح', 'Unavailable')} defaultValue={350} disabled />
      <BareInput label={t('حقل عادي بلا مكوّن من حيز', 'A plain input, no hayzo component')} />
    </div>
  )
}

export const lab = { id: 'numeric-keypad', title: { ar: 'لوحة الأرقام', en: 'Numeric keypad' }, component: NumericKeypadLab }
