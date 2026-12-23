import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { PercentField } from '@hayzo/react/components/percent-field'
import { toCanonical, type Decimal } from '@hayzo/arabic/number'

function PercentFieldLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  const [discount, setDiscount] = useState<Decimal | null>(null)
  return (
    <div style={{ display: 'grid', gap: 24, inlineSize: '100%', maxInlineSize: 420 }}>
      <PercentField label={t('نسبة الخصم', 'Discount')} min={0} max={1} value={discount} onValueChange={setDiscount} description={<>{t('النسبة المخزّنة', 'Stored ratio')}: <code dir="ltr">{discount ? toCanonical(discount) : 'null'}</code></>} />
      <PercentField label={t('ضريبة القيمة المضافة', 'VAT')} defaultValue="0.14" step="0.01" />
      <PercentField label={t('نسبة النمو', 'Growth')} allowNegative defaultValue="-0.0325" />
      <PercentField label={t('عمولة المندوب', 'Agent commission')} min={0} max="0.2" defaultValue="0.35" showValidation />
      <PercentField label={t('نسبة ثابتة', 'Fixed rate')} defaultValue="0.05" disabled />
    </div>
  )
}
export const lab = { id: 'percent-field', title: { ar: 'حقل النسبة', en: 'Percent field' }, component: PercentFieldLab }
