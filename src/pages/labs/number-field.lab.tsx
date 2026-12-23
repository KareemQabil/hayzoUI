import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { NumberField } from '@hayzo/react/components/number-field'
import { toCanonical, type Decimal } from '@hayzo/arabic/number'

function NumberFieldLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  const [weight, setWeight] = useState<Decimal | null>(null)
  return (
    <div style={{ display: 'grid', gap: 24, inlineSize: '100%', maxInlineSize: 420 }}>
      <NumberField label={t('الوزن بالكيلوجرام', 'Weight in kilograms')} value={weight} onValueChange={setWeight} description={<>{t('القيمة المخزّنة', 'Stored value')}: <code dir="ltr">{weight ? toCanonical(weight) : 'null'}</code></>} />
      <NumberField label={t('المساحة (م²)', 'Area (m²)')} defaultValue="1234567.891" clearable />
      <NumberField label={t('سعة الخزان', 'Tank capacity')} step="0.5" stepButtons defaultValue="12.5" min={0} max={20} minFractionDigits={1} description={t('السهمان لأعلى ولأسفل يغيّران نصف لتر', 'Up and down arrows change half a litre')} />
      <NumberField label={t('درجة الحرارة', 'Temperature')} allowNegative defaultValue={-8} maxFractionDigits={1} />
      <NumberField label={t('العمر', 'Age')} min={18} max={65} maxFractionDigits={0} defaultValue={12} showValidation required />
      <NumberField label={t('قراءة العداد كما وردت من شركة الكهرباء في آخر فاتورة مدفوعة بتاريخ أول الشهر الماضي', 'Meter reading as the electricity company sent it in the last paid bill, dated the first of last month')} error={t('هذه القراءة أقل من قراءة الشهر السابق، ويلزم التأكد من الرقم المكتوب على العداد قبل الإرسال.', 'This reading is lower than last month’s. Check the number on the meter before sending.')} defaultValue={48213} />
      <NumberField label={t('رصيد افتتاحي', 'Opening balance')} defaultValue={1500} readOnly />
      <NumberField label={t('غير متاح', 'Unavailable')} defaultValue={1500} step={1} stepButtons disabled />
    </div>
  )
}
export const lab = { id: 'number-field', title: { ar: 'حقل الرقم', en: 'Number field' }, component: NumberFieldLab }
