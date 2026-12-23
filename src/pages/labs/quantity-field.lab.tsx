import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { QuantityField } from '@hayzo/react/components/quantity-field'

function QuantityFieldLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  const [count, setCount] = useState<number | null>(1)
  return (
    <div style={{ display: 'grid', gap: 24, inlineSize: '100%', maxInlineSize: 420 }}>
      <QuantityField label={t('الكمية', 'Quantity')} min={1} max={12} value={count} onValueChange={setCount} description={<>{t('القيمة المخزّنة', 'Stored value')}: <code dir="ltr">{JSON.stringify(count)}</code></>} />
      <QuantityField label={t('عدد الكراتين', 'Cartons')} step={6} defaultValue={1200} size="lg" />
      <QuantityField label={t('تسوية المخزون', 'Stock correction')} min={null} defaultValue={-3} size="sm" />
      <QuantityField label={t('عدد الضيوف', 'Guests')} max={8} defaultValue={8} description={t('ثمانية ضيوف على الأكثر', 'Eight guests at most')} />
      <QuantityField label={t('المطلوب', 'Ordered')} max={5} defaultValue={9} showValidation required />
      <QuantityField label={t('نفد المخزون', 'Out of stock')} defaultValue={0} disabled />
    </div>
  )
}
export const lab = { id: 'quantity-field', title: { ar: 'حقل الكمية', en: 'Quantity field' }, component: QuantityFieldLab }
