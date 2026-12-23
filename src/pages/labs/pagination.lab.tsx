import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { Pagination } from '@hayzo/react/components/pagination'

function PaginationLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const [page, setPage] = useState(3)
  return (
    <div style={{ display: 'grid', gap: 28 }}>
      <Pagination total={1240} page={page} onPageChange={setPage} pageSizes={[10, 20, 50]} showJump />
      <Pagination total={95} aria-label={t('صفحات الطلبات', 'Order pages')} labels={{ range: ({ text }) => t(`${text} طلبًا`, `${text} orders`) }} />
      <Pagination compact defaultPage={2} total={95} size="sm" aria-label={t('صفحات مختصرة', 'Compact pages')} />
      <Pagination defaultPage={4} hasNext aria-label={t('إجمالي مجهول', 'Unknown total')} />
      <Pagination defaultPage={620} total={12400} totalIsEstimate size="lg" getPageHref={(n) => `#/site/components?page=${n}`} aria-label={t('إجمالي تقديري بروابط', 'Estimated total with links')} />
      <Pagination total={0} aria-label={t('بلا نتائج', 'No results')} />
      <Pagination disabled defaultPage={2} total={95} pageSizes={[20, 50]} aria-label={t('معطّل', 'Disabled')} />
    </div>
  )
}

export const lab = { id: 'pagination', title: { ar: 'ترقيم الصفحات', en: 'Pagination' }, component: PaginationLab }
