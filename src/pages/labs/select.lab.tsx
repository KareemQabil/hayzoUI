import { useState } from 'react'
import { Button, useExperience } from '@hayzo/react'
import { Select } from '@hayzo/react/components/select'

function SelectLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const [sent, setSent] = useState<string | null>(null)
  const governorates = [
    { value: 'cai', label: t('القاهرة', 'Cairo'), group: t('مصر', 'Egypt') },
    { value: 'giz', label: t('الجيزة', 'Giza'), group: t('مصر', 'Egypt') },
    { value: 'alx', label: t('الإسكندرية', 'Alexandria'), group: t('مصر', 'Egypt') },
    { value: 'asw', label: t('أسوان (قريبًا)', 'Aswan (soon)'), group: t('مصر', 'Egypt'), disabled: true },
    { value: 'ruh', label: t('الرياض', 'Riyadh'), group: t('السعودية', 'Saudi Arabia') },
    { value: 'jed', label: t('جدة', 'Jeddah'), group: t('السعودية', 'Saudi Arabia') },
    { value: 'dmm', label: t('الدمام', 'Dammam'), group: t('السعودية', 'Saudi Arabia') },
  ]
  const accounts = [
    { value: 'cash', label: t('الخزينة الرئيسية', 'Main till'), description: t('الرصيد يُراجع يوميًّا', 'Counted every day') },
    { value: 'hsbc', label: t('حساب جارٍ في HSBC', 'HSBC current account'), description: 'EG38 0019 0005 0000 0000 2631 8000 2' },
    { value: 'long', label: 'International Business Settlement Account for Imported Goods' },
  ]
  return (
    <div style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', alignItems: 'start' }}>
      <Select label={t('المدينة', 'City')} options={governorates} description={t('تُحسب مصاريف الشحن حسب المدينة.', 'Shipping depends on the city.')} />
      <Select label={t('حساب الدفع', 'Payment account')} options={accounts} defaultValue="long" clearable />
      <Select label={t('الفروع', 'Branches')} multiple clearable options={governorates} defaultValue={['cai', 'giz', 'ruh']} />
      <Select label={t('سبب المرتجع', 'Return reason')} options={[t('مقاس غير مناسب', 'Wrong size'), t('عيب تصنيع', 'Defect'), t('وصل متأخرًا', 'Arrived late')]} error={t('سبب المرتجع مطلوب لإتمام العملية.', 'A reason is needed to finish the return.')} />
      <Select label={t('العملة', 'Currency')} disabled defaultValue="EGP" options={[{ value: 'EGP', label: t('جنيه مصري', 'Egyptian pound') }]} />
      <Select label={t('الفرع الحالي', 'Current branch')} readOnly defaultValue="cai" options={governorates} />
      <Select label={t('المندوب', 'Courier')} loading options={[]} />
      <form
        style={{ display: 'grid', gap: 12, justifyItems: 'start' }}
        onSubmit={(event) => {
          event.preventDefault()
          setSent([...new FormData(event.currentTarget).values()].join(' '))
        }}
      >
        <Select label={t('طريقة الاستلام', 'Delivery method')} name="method" required style={{ inlineSize: '100%' }} options={[{ value: 'home', label: t('توصيل للمنزل', 'Home delivery') }, { value: 'branch', label: t('استلام من الفرع', 'Branch pickup') }]} />
        <Button type="submit">{t('متابعة', 'Continue')}</Button>
        {sent !== null ? <output>{t('أُرسلت القيمة:', 'Submitted:')} <bdi dir="ltr">{sent}</bdi></output> : null}
      </form>
    </div>
  )
}

export const lab = { id: 'select', title: { ar: 'قائمة منسدلة', en: 'Select' }, component: SelectLab }
