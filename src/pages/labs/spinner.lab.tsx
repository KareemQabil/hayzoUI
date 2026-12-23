import { useState } from 'react'
import { Button, useExperience } from '@hayzo/react'
import { Spinner } from '@hayzo/react/components/spinner'

function SpinnerLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const [round, setRound] = useState(0)
  return (
    <>
      <Spinner size="sm" />
      <Spinner />
      <Spinner size="lg" />
      <Spinner showLabel label={t('جارٍ حساب ضريبة القيمة المضافة', 'Calculating value-added tax')} />
      <Spinner showLabel label={t('جارٍ تصدير الملف Report.pdf', 'Exporting التقرير.pdf')} size="sm" />
      <Button variant="outline" tone="neutral" onPress={() => setRound(round + 1)}>{t('مؤشر يتأخر ثانية', 'Spinner after one second')}</Button>
      {round > 0 ? <Spinner key={round} delay={1000} showLabel /> : null}
    </>
  )
}
export const lab = { id: 'spinner', title: { ar: 'مؤشر الانتظار', en: 'Spinner' }, component: SpinnerLab }
