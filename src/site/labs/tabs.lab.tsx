import { Separator } from '@hayzo/react/components/separator'
import { Tabs } from '@hayzo/react'
import { useSite } from '../prefs'

function TabsLab() {
  const { t } = useSite()
  return (
    <>
      <Tabs label={t({ ar: 'بيانات العميل', en: 'Customer' })} items={[
        { value: 'info', label: t({ ar: 'البيانات', en: 'Details' }), content: t({ ar: 'الأسهم تنقل بين الألسنة في اتجاه القراءة.', en: 'Arrow keys move between tabs in reading direction.' }) },
        { value: 'log', label: t({ ar: 'السجل', en: 'History' }), content: t({ ar: 'آخر عمليات التحصيل.', en: 'Latest collections.' }) },
        { value: 'notes', label: t({ ar: 'ملاحظات', en: 'Notes' }), content: '', disabled: true },
      ]} />
      <Separator label={t({ ar: 'أو', en: 'or' })} />
    </>
  )
}
export const lab = { id: 'tabs', title: { ar: 'الألسنة والفاصل', en: 'Tabs and separator' }, component: TabsLab }
