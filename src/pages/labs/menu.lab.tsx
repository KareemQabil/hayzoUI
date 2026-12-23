import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { ContextMenu, DropdownMenu, type MenuItem } from '@hayzo/react/components/menu'

const Pen = () => <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"><path d="m3 13 .6-2.8L10.8 3 13 5.2l-7.2 7.2L3 13Z" /></svg>
const Bin = () => <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.5 9h6l.5-9" /></svg>

function MenuLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const [last, setLast] = useState<string | null>(null)
  const [sort, setSort] = useState('new')

  const invoice: MenuItem[] = [
    { key: 'edit', label: t('تعديل', 'Edit'), icon: <Pen />, shortcut: 'Ctrl+E' },
    { key: 'copy', label: t('نسخ الرابط', 'Copy link'), shortcut: 'Ctrl+Shift+C' },
    {
      key: 'export',
      label: t('تصدير', 'Export'),
      items: [
        { key: 'pdf', label: t('ملف PDF', 'PDF file') },
        { key: 'xlsx', label: t('جدول Excel', 'Excel sheet') },
        { key: 'send', label: t('إرسال إلى', 'Send to'), items: [t('البريد الإلكتروني', 'Email'), 'WhatsApp'] },
      ],
    },
    { key: 'archive', label: t('أرشفة', 'Archive'), disabled: true, description: t('حصّل المبلغ المتبقي أولًا', 'Collect the balance first') },
    { type: 'separator' },
    { key: 'delete', label: t('حذف الفاتورة', 'Delete invoice'), icon: <Bin />, tone: 'danger', shortcut: 'Del' },
  ]
  const view: MenuItem[] = [
    { type: 'radio-group', label: t('الترتيب', 'Sort by'), value: sort, onValueChange: setSort, items: [{ value: 'new', label: t('الأحدث أولًا', 'Newest first') }, { value: 'amount', label: t('المبلغ', 'Amount') }] },
    { type: 'separator' },
    {
      type: 'group',
      label: t('الأعمدة', 'Columns'),
      items: [
        { type: 'checkbox', key: 'tax', label: t('ضريبة القيمة المضافة', 'Value-added tax'), defaultChecked: true, closeOnSelect: false },
        { type: 'checkbox', key: 'code', label: t('رمز العميل SKU', 'Customer code رمز'), closeOnSelect: false },
      ],
    },
  ]
  return (
    <>
      <DropdownMenu label={t('إجراءات الفاتورة', 'Invoice actions')} items={invoice} onSelect={setLast} />
      <DropdownMenu label={t('طريقة العرض', 'View')} items={view} />
      <DropdownMenu
        label={t('نصوص طويلة', 'Long text')}
        items={[
          t('إعادة إرسال إشعار التحصيل إلى كل العملاء المتأخرين عن السداد هذا الشهر', 'Send the collection notice again to every customer who is late this month'),
          { label: t('مُراجَعةُ الحِسَابِ مع Ahmed Khaled قبل الإقفال', 'Review the account with أحمد خالد before closing'), description: t('يُرسَل طلب إلى المُحاسِب المسؤول، ثم يُقفَل الشهر بعد موافقته.', 'The accountant gets a request, and the month closes after approval.') },
        ]}
      />
      <DropdownMenu label={t('غير متاح', 'Unavailable')} items={invoice} disabled />
      <DropdownMenu label={t('قائمة فارغة', 'Empty menu')} items={[]} />
      <ContextMenu label={t('إجراءات الصف', 'Row actions')} items={invoice} onSelect={setLast} style={{ padding: 24, border: '1px dashed currentColor', borderRadius: 8, inlineSize: '100%', boxSizing: 'border-box' }}>
        {t('انقر بالزر الأيمن هنا، أو اضغط مطوّلًا، أو انتقل بمفتاح Tab ثم اضغط Shift+F10.', 'Right-click here, press and hold, or Tab here and press Shift+F10.')}
      </ContextMenu>
      <output>{last === null ? null : <>{t('اخترت: ', 'You chose: ')}<bdi>{last}</bdi></>}</output>
    </>
  )
}
export const lab = { id: 'menu', title: { ar: 'القوائم', en: 'Menus' }, component: MenuLab }
