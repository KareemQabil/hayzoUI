import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { CurrencyField } from '@hayzo/react/components/currency-field'
import { money, type Money } from '@hayzo/arabic/money'

function CurrencyFieldLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  const [amount, setAmount] = useState<Money<number> | null>(null)
  return (
    <div style={{ display: 'grid', gap: 24, inlineSize: '100%', maxInlineSize: 420 }}>
      <CurrencyField label={t('المبلغ', 'Amount')} currency="EGP" value={amount} onValueChange={setAmount} description={<>{t('القيمة المخزّنة', 'Stored value')}: <code dir="ltr">{JSON.stringify(amount)}</code></>} />
      <CurrencyField label={t('إجمالي الفاتورة', 'Invoice total')} currency="SAR" defaultValue={money(123456750, 'SAR')} size="lg" />
      <CurrencyField label={t('سعر الوحدة بال USD', 'Unit price')} currency="USD" defaultValue={money(1999, 'USD')} />
      <CurrencyField label={t('رسوم بالدينار (ثلاث خانات)', 'Fee in dinars (three decimals)')} currency="KWD" defaultValue={money(1005, 'KWD')} currencyDisplay="code" />
      <CurrencyField label={t('التحصيل النقدي', 'Cash collected')} currency="EGP" min={10000} max={500000} defaultValue={money(5000, 'EGP')} showValidation required />
      <CurrencyField label={t('مبلغ التسوية', 'Adjustment')} currency="EGP" allowNegative defaultValue={money(-12550, 'EGP')} />
      <CurrencyField label={t('المدفوع مقدمًا', 'Paid in advance')} currency="EGP" defaultValue={money(75000, 'EGP')} disabled />
    </div>
  )
}
export const lab = { id: 'currency-field', title: { ar: 'حقل المبلغ', en: 'Currency field' }, component: CurrencyFieldLab }
