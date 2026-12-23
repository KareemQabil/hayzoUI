import { useState } from 'react'
import { Button, Dialog, Drawer, Popover, Tooltip } from '@hayzo/react'
import { useSite } from '../prefs'

function OverlaysLab() {
  const { t } = useSite()
  const [open, setOpen] = useState<'dialog' | 'drawer' | null>(null)
  const close = () => setOpen(null)
  return (
    <>
      <Tooltip content={t({ ar: 'يحفظ دون إرسال إشعار.', en: 'Saves without sending a notice.' })}><Button tone="neutral" variant="outline">{t({ ar: 'تلميح', en: 'Tooltip' })}</Button></Tooltip>
      <Popover title={t({ ar: 'تفاصيل الرصيد', en: 'Balance details' })} trigger={<Button tone="neutral" variant="outline">{t({ ar: 'نافذة صغيرة', en: 'Popover' })}</Button>}>{t({ ar: 'يُحدَّث الرصيد بعد كل تحصيل.', en: 'The balance updates after every collection.' })}</Popover>
      <Button tone="neutral" variant="outline" onPress={() => setOpen('dialog')}>{t({ ar: 'حوار', en: 'Dialog' })}</Button>
      <Button tone="neutral" variant="outline" onPress={() => setOpen('drawer')}>{t({ ar: 'درج جانبي', en: 'Drawer' })}</Button>
      <Dialog open={open === 'dialog'} onOpenChange={(o) => !o && close()} title={t({ ar: 'حذف السجل نهائيًا؟', en: 'Delete this record?' })} description={t({ ar: 'لا يمكن التراجع بعد الحذف.', en: 'This cannot be undone.' })} size="sm" footer={<><Button tone="neutral" variant="outline" onPress={close}>{t({ ar: 'إلغاء', en: 'Cancel' })}</Button><Button tone="danger" onPress={close}>{t({ ar: 'حذف', en: 'Delete' })}</Button></>}>{null}</Dialog>
      <Drawer open={open === 'drawer'} onOpenChange={(o) => !o && close()} title={t({ ar: 'تصفية', en: 'Filters' })} description={t({ ar: 'يدخل الدرج من نهاية السطر في الاتجاهين.', en: 'The drawer enters from the end of the line in both directions.' })}>{null}</Drawer>
    </>
  )
}
export const lab = { id: 'overlays', title: { ar: 'الطبقات العائمة', en: 'Overlays' }, component: OverlaysLab }
