import { useState } from 'react'
import { Button, Dialog, useExperience } from '@hayzo/react'
import { ToastProvider, useToast, type ToastPlacement } from '@hayzo/react/components/toast'

const later = (ms: number, fail = false) => new Promise<number>((resolve, reject) => setTimeout(() => (fail ? reject(new Error('offline')) : resolve(1042)), ms))

function Buttons({ onPlacement }: { onPlacement: (placement: ToastPlacement) => void }) {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const failed = () => toast.danger(t('تعذّر حفظ الفاتورة', 'The invoice was not saved'), { key: 'save', description: t('انقطع الاتصال بالخادم. البيانات محفوظة على هذا الجهاز.', 'The server did not answer. Your data is kept on this device.'), action: { label: t('إعادة المحاولة', 'Try again'), onPress: () => later(1500) } })
  return (
    <>
      <Button variant="outline" tone="neutral" onPress={() => void toast(t('تمت المزامنة', 'Synced'))}>{t('معلومة', 'Information')}</Button>
      <Button variant="outline" tone="neutral" onPress={() => void toast.success(t('تم تحصيل ١ ٢٥٠ جنيهًا من Ahmed Khaled', 'Collected EGP 1,250 from أحمد خالد'))}>{t('نجاح', 'Success')}</Button>
      <Button variant="outline" tone="neutral" onPress={() => void toast.warning(t('الرصيد أقل من الحد', 'The balance is below the limit'), { description: t('سيُوقَف البيع الآجل لهذا العميل عند ٥ ٠٠٠ جنيه.', 'Credit sales stop for this customer at EGP 5,000.') })}>{t('تحذير', 'Warning')}</Button>
      <Button variant="outline" tone="danger" onPress={() => void failed()}>{t('خطأ (يتكرر)', 'Error (repeats)')}</Button>
      <Button variant="outline" tone="neutral" onPress={() => void toast(t('حُذف العميل «مؤسسة النور»', 'Deleted “Al Noor”'), { action: { label: t('تراجع', 'Undo'), onPress: () => void toast.success(t('عاد العميل', 'Restored')) } })}>{t('حذف مع تراجع', 'Delete with undo')}</Button>
      <Button variant="outline" tone="neutral" onPress={() => void toast.promise(later(2000), { loading: t('جارٍ إصدار الفاتورة', 'Issuing the invoice'), success: (n) => t(`صدرت الفاتورة رقم INV-${n}`, `Invoice INV-${n} is issued`) })}>{t('وعد ينجح', 'Promise that succeeds')}</Button>
      <Button variant="outline" tone="neutral" onPress={() => void toast.promise(later(2000, true), { loading: t('جارٍ الإرسال', 'Sending') })}>{t('وعد يفشل', 'Promise that fails')}</Button>
      <Button variant="ghost" tone="neutral" onPress={() => void onPlacement('block-end-end')}>{t('أسفل النهاية', 'Bottom end')}</Button>
      <Button variant="ghost" tone="neutral" onPress={() => void onPlacement('block-start')}>{t('أعلى الوسط', 'Top centre')}</Button>
      <Button variant="ghost" tone="neutral" onPress={() => void onPlacement('block-start-start')}>{t('أعلى البداية', 'Top start')}</Button>
      <Button variant="outline" tone="neutral" onPress={() => setOpen(true)}>{t('إشعار فوق حوار', 'Toast over a dialog')}</Button>
      <Dialog open={open} onOpenChange={setOpen} title={t('تعديل العميل', 'Edit customer')} footer={<Button onPress={() => void failed()}>{t('حفظ', 'Save')}</Button>}>
        {t('اضغط «حفظ»: يبقى الحوار مفتوحًا ويظل الإشعار قابلًا للاستعمال.', 'Press Save: the dialog stays open and the toast stays usable.')}
      </Dialog>
    </>
  )
}

function ToastLab() {
  const [placement, setPlacement] = useState<ToastPlacement>('block-end-end')
  return <ToastProvider placement={placement}><Buttons onPlacement={setPlacement} /></ToastProvider>
}
export const lab = { id: 'toast', title: { ar: 'الإشعارات العابرة', en: 'Toasts' }, component: ToastLab }
