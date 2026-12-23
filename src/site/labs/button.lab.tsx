import { Button } from '@hayzo/react'
import { useSite } from '../prefs'

function ButtonLab() {
  const { t } = useSite()
  return (
    <>
      <Button onPress={() => new Promise((done) => setTimeout(done, 1200))}>{t({ ar: 'تحصيل المبلغ', en: 'Collect payment' })}</Button>
      <Button tone="neutral" variant="outline">{t({ ar: 'حفظ كمسودة', en: 'Save as draft' })}</Button>
      <Button tone="danger" variant="ghost">{t({ ar: 'حذف', en: 'Delete' })}</Button>
      <Button disabled>{t({ ar: 'غير متاح', en: 'Unavailable' })}</Button>
    </>
  )
}
export const lab = { id: 'button', title: { ar: 'الزر', en: 'Button' }, component: ButtonLab }
