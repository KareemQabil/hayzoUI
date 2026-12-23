import { Button, useExperience } from '@hayzo/react'
import { EmptyState } from '@hayzo/react/components/empty-state'

function EmptyStateLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  return (
    <>
      <EmptyState headingLevel={5} title={t('لا توجد فواتير بعد', 'No invoices yet')} description={t('ستظهر هنا أول فاتورة تُصدرها، مع حالتها وتاريخ استحقاقها.', 'The first invoice you issue appears here with its status and due date.')} action={<Button>{t('إنشاء فاتورة', 'Create an invoice')}</Button>} />
      <EmptyState reason="no-results" action={<Button variant="outline" tone="neutral">{t('إزالة عوامل التصفية', 'Clear the filters')}</Button>} />
      <EmptyState reason="no-results" title={t('لا عميل باسم «مؤسسة النور الحديثة للتجارة والتوريدات Al Noor Trading & Supplies»', 'No customer called “مؤسسة النور الحديثة للتجارة والتوريدات”')} description={t('قد يكون مسجلًا بالاسم المختصر.', 'It may be registered under a shorter name.')} />
    </>
  )
}
export const lab = { id: 'empty-state', title: { ar: 'الحالة الفارغة', en: 'Empty state' }, component: EmptyStateLab }
