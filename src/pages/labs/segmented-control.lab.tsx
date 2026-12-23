import { useExperience } from '@hayzo/react'
import { SegmentedControl } from '@hayzo/react/components/segmented-control'

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d={d} /></svg>
)

function SegmentedControlLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const views = [
    { value: 'list', label: t('قائمة', 'List'), icon: <Icon d="M2.5 4h11M2.5 8h11M2.5 12h11" /> },
    { value: 'grid', label: t('شبكة', 'Grid'), icon: <Icon d="M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z" /> },
  ]
  return (
    <div style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', alignItems: 'start' }}>
      <SegmentedControl label={t('الفترة', 'Period')} options={ar ? ['يوم', 'أسبوع', 'شهر', 'سنة'] : ['Day', 'Week', 'Month', 'Year']} description={t('تتغيّر كل الأرقام في اللوحة.', 'Every figure on the board follows it.')} />
      <SegmentedControl label={t('طريقة العرض', 'View')} options={views} defaultValue="grid" />
      <SegmentedControl label={t('طريقة العرض', 'View')} hideLabel size="sm" options={views.map((view) => ({ ...view, iconOnly: true }))} />
      <SegmentedControl fullWidth size="lg" label={t('الدفع', 'Payment')} options={[{ value: 'cash', label: t('نقدًا', 'Cash') }, { value: 'card', label: t('بطاقة Visa', 'Visa card') }, { value: 'credit', label: t('آجل', 'Credit'), disabled: true }]} defaultValue="card" />
      <SegmentedControl required label={t('نوع العميل', 'Customer type')} defaultValue={null} options={[{ value: 'person', label: t('فرد', 'Person') }, { value: 'company', label: t('شركة', 'Company') }]} error={t('اختر نوع العميل قبل إصدار الفاتورة.', 'Choose a customer type before issuing the invoice.')} />
      <SegmentedControl disabled label={t('اللغة', 'Language')} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
      <div style={{ maxInlineSize: 230 }}>
        <SegmentedControl label={t('حالة الطلب', 'Order status')} options={ar ? ['الكل', 'قيد التجهيز', 'خرج للتوصيل', 'تم التسليم'] : ['All', 'Being prepared', 'Out for delivery', 'Delivered']} />
      </div>
    </div>
  )
}

export const lab = { id: 'segmented-control', title: { ar: 'تحكم مقسَّم', en: 'Segmented control' }, component: SegmentedControlLab }
