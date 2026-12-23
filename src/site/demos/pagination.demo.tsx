import { useState } from 'react'
import { describePagination, pageChevron, paginate, paginationReducer, type PaginationAction } from '@hayzo/headless/pagination'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, Segmented } from '../ui/kit'

export const code = `import { paginate, describePagination } from '@hayzo/headless/pagination'

const model = paginate({ total: 95, page: 2 })
describePagination(model).range`

export default function PaginationDemo() {
  const { prefs, dir, n, t } = useSite()
  const [known, setKnown] = useState<'yes' | 'no'>('yes')
  const total = known === 'yes' ? 1240 : null
  const [state, setState] = useState({ page: 2, pageSize: 20 })
  const model = paginate({ ...state, total })
  const text = describePagination(model, { language: prefs.language, numerals: prefs.numerals })
  const send = (action: PaginationAction) => setState((s) => paginationReducer(s, action, { total }))
  const arrow = (move: 'prev' | 'next') => (pageChevron(move, dir) === 'left' ? '‹' : '›')
  return (
    <>
      <Segmented showLabel label={{ ar: 'عدد الصفوف', en: 'Row count' }} value={known} onChange={setKnown} options={[{ value: 'yes', label: t({ ar: 'معروف', en: 'Known' }) }, { value: 'no', label: t({ ar: 'غير معروف', en: 'Unknown' }) }]} />
      <nav className="hzs-pages" aria-label={text.navigation}>
        <button type="button" aria-label={text.previous} disabled={!model.canPrev} onClick={() => send({ type: 'prev' })}>{arrow('prev')}</button>
        {model.items.map((i) => i.type === 'page' ? <button key={i.page} type="button" aria-label={text.pageButton(i.page, i.current)} aria-current={i.current ? 'page' : undefined} onClick={() => send({ type: 'goTo', page: i.page })}>{n(i.page)}</button> : <span key={'e' + i.from}>…</span>)}
        <button type="button" aria-label={text.next} disabled={!model.canNext} onClick={() => send({ type: 'next' })}>{arrow('next')}</button>
      </nav>
      <Facts live>
        <Fact label={{ ar: 'المعروض', en: 'Shown' }}>{text.range}</Fact>
        <Fact label={{ ar: 'ما يُطلب من الخادم', en: 'What the server is asked' }} strong><Canonical value={`offset=${model.offset} limit=${model.pageSize}`} /></Fact>
      </Facts>
    </>
  )
}
