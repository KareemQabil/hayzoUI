import { useState } from 'react'
import { Button, useExperience } from '@hayzo/react'
import { formatNumber } from '@hayzo/arabic/number'
import { Progress } from '@hayzo/react/components/progress'

function ProgressLab() {
  const experience = useExperience()
  const ar = experience.locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const n = (value: number) => formatNumber(value, { numerals: experience.numberingSystem === 'arab' ? 'arab' : 'latn' })
  const [value, setValue] = useState(45)
  return (
    <>
      <Progress label={t('رفع الملفات', 'Uploading files')} value={value} />
      <Button size="sm" variant="outline" tone="neutral" onPress={() => setValue(value >= 100 ? 0 : value + 11)}>{t('تقدّم', 'Advance')}</Button>
      <Progress label={t('رفع كتالوج المنتجات catalog-2026.xlsx', 'Uploading the product catalogue الكتالوج')} value={3} max={5} size="sm" formatValue={({ value: done, max }) => t(`${n(done ?? 0)} من ${n(max)} ملفات`, `${n(done ?? 0)} of ${n(max)} files`)} description={t('يمكن متابعة العمل، فالرفع يستمر في الخلفية.', 'You can keep working. The upload goes on in the background.')} />
      <Progress label={t('جارٍ مطابقة كشف الحساب', 'Matching the bank statement')} size="lg" />
      <Progress label={t('إرسال الإقرار', 'Sending the return')} value={62} error={t('انقطع الاتصال. يستأنف الإرسال عند عودته.', 'The connection dropped. Sending resumes when it is back.')} />
      <Progress label={t('اكتمل الاستيراد', 'Import finished')} value={100} />
    </>
  )
}
export const lab = { id: 'progress', title: { ar: 'التقدّم', en: 'Progress' }, component: ProgressLab }
