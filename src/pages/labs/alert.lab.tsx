import { Button, useExperience } from '@hayzo/react'
import { Alert, InlineMessage } from '@hayzo/react/components/alert'

function AlertLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  return (
    <>
      <Alert variant="banner" title={t('صيانة مجدولة مساء الجمعة من ١٠ إلى ١٢', 'Scheduled maintenance on Friday from 10 to 12')} dismissible />
      <Alert title={t('تمت مزامنة ٤٢ فاتورة', '42 invoices synced')} description={t('آخر مزامنة قبل ٣ دقائق.', 'Last sync 3 minutes ago.')} />
      <Alert tone="success" title={t('تم الدفع', 'Paid')} description={t('أُرسل الإيصال إلى ahmed@example.com', 'The receipt was sent to أحمد خالد')} dismissible />
      <Alert tone="warning" title={t('الرصيد أقل من الحد المسموح', 'The balance is below the limit')}>{t('يُوقَف البيع الآجل لهذا العميل حتى يُسدَّد المبلغ المتأخر.', 'Credit sales are paused for this customer until the overdue amount is paid.')}</Alert>
      <Alert tone="danger" title={t('تعذّر إرسال الإقرار إلى مصلحة الضرائب', 'The return could not be sent to the tax authority')} description={t('رفض الخادم الملف VAT-2026-Q4.xml لأن رقم التسجيل غير مطابق. مُراجَعةُ الرَّقمِ في الإعدادات ثم إعادة الإرسال تكفي في أغلب الحالات، ولم يُحذف شيء من البيانات.', 'The server refused VAT-2026-Q4.xml because the registration number does not match. Checking the number in the settings and sending again is usually enough. Nothing was deleted.')} actions={<><Button size="sm">{t('إعادة الإرسال', 'Send again')}</Button><Button size="sm" variant="ghost" tone="neutral">{t('فتح الإعدادات', 'Open settings')}</Button></>} dismissible />
      <InlineMessage tone="danger" live="off">{t('كمية الصنف أكبر من المخزون المتاح', 'The quantity is more than what is in stock')}</InlineMessage>
      <InlineMessage tone="success" live="off">{t('الرقم الضريبي مطابق', 'The tax number matches')}</InlineMessage>
    </>
  )
}
export const lab = { id: 'alert', title: { ar: 'الرسائل', en: 'Alerts' }, component: AlertLab }
