import { useState } from 'react'
import { Button, useExperience } from '@hayzo/react'
import { Skeleton } from '@hayzo/react/components/skeleton'

function SkeletonLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const [loading, setLoading] = useState(true)
  return (
    <>
      <div aria-busy={loading} style={{ display: 'flex', gap: 14, inlineSize: 'min(420px, 100%)' }}>
        {loading ? (
          <>
            <Skeleton shape="circle" />
            <Skeleton lines={3} label={t('جارٍ تحميل بيانات العميل', 'Loading the customer')} />
          </>
        ) : (
          <p style={{ margin: 0, lineHeight: 1.95 }}>{t('مؤسسة النور للتجارة، القاهرة. آخر فاتورة قبل يومين، والرصيد المستحق ١ ٢٥٠ جنيهًا.', 'Al Noor Trading, Cairo. Last invoice two days ago, EGP 1,250 due.')}</p>
        )}
      </div>
      <Skeleton shape="block" height={120} />
      <Skeleton width="40%" />
      <Button variant="outline" tone="neutral" onPress={() => setLoading(!loading)}>{loading ? t('إظهار المحتوى', 'Show the content') : t('إظهار التحميل', 'Show the loading state')}</Button>
    </>
  )
}
export const lab = { id: 'skeleton', title: { ar: 'هيكل التحميل', en: 'Skeleton' }, component: SkeletonLab }
