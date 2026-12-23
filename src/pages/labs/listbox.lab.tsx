import { useExperience } from '@hayzo/react'
import { Listbox } from '@hayzo/react/components/listbox'

function ListboxLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  return (
    <div style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', alignItems: 'start' }}>
      <Listbox
        label={t('فرع التسليم', 'Pickup branch')}
        description={t('يصل الطلب خلال يومين.', 'The order arrives within two days.')}
        defaultValue="maadi"
        options={[
          { value: 'maadi', label: t('المعادي', 'Maadi'), description: t('شارع ٩، أمام مترو المعادي', 'Road 9, opposite Maadi metro'), group: t('القاهرة', 'Cairo') },
          { value: 'nasr', label: t('مدينة نصر', 'Nasr City'), description: t('City Stars، الدور الثاني', 'City Stars, second floor'), group: t('القاهرة', 'Cairo') },
          { value: 'smouha', label: t('سموحة', 'Smouha'), group: t('الإسكندرية', 'Alexandria') },
          { value: 'stanley', label: t('ستانلي (مغلق للتجديد)', 'Stanley (closed for renovation)'), group: t('الإسكندرية', 'Alexandria'), disabled: true },
        ]}
      />
      <Listbox
        multiple
        label={t('صلاحيات الموظف', 'Employee permissions')}
        defaultValue={['view', 'sell']}
        options={[
          { value: 'view', label: t('عرض التقارير', 'View reports'), disabled: true },
          { value: 'sell', label: t('تسجيل المبيعات', 'Record sales') },
          { value: 'refund', label: t('ردّ المبالغ إلى العملاء بعد موافقة مدير الفرع خلال أربعة عشر يومًا من تاريخ الشراء', 'Refund customers after the branch manager approves, within fourteen days of the purchase') },
          { value: 'export', label: t('تصدير الملفات إلى Excel أو Google Sheets', 'Export files to Excel or Google Sheets') },
        ]}
      />
      <Listbox
        required
        label={t('عميل', 'Customer')}
        style={{ maxBlockSize: 260 }}
        error={t('لا يمكن إصدار الفاتورة بلا عميل.', 'An invoice needs a customer.')}
        options={['أحمد Khaled', 'إبراهيم عبد الله', 'فاطمة الزهراء', 'مُصطفى محمود', 'Sara Mansour', 'عبد الرحمن', 'علي حسن', 'لمى يوسف', 'منى سالم', 'هدى فؤاد']}
      />
      <Listbox label={t('يوم الإجازة', 'Day off')} orientation="horizontal" defaultValue="fri" options={[{ value: 'fri', label: t('الجمعة', 'Fri') }, { value: 'sat', label: t('السبت', 'Sat') }, { value: 'sun', label: t('الأحد', 'Sun') }]} />
      <Listbox label={t('الخزينة', 'Till')} disabled defaultValue="1" options={[{ value: '1', label: t('الرئيسية', 'Main') }, { value: '2', label: t('الفرعية', 'Secondary') }]} />
      <Listbox label={t('الموردون', 'Suppliers')} loading options={[]} />
    </div>
  )
}

export const lab = { id: 'listbox', title: { ar: 'قائمة خيارات', en: 'Listbox' }, component: ListboxLab }
