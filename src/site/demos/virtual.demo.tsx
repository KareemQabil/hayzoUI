import { useMemo, useRef, useState } from 'react'
import { computeWindow, createSizeCache, scrollToIndex } from '@hayzo/headless/virtual'
import { useSite } from '../prefs'
import { Fact, Facts, Samples } from '../ui/kit'

export const code = `import { createSizeCache, computeWindow } from '@hayzo/headless/virtual'

const sizes = createSizeCache(100_000, 40)
const { start, end, offsetStart, totalSize } = computeWindow({ count: 100_000, viewport, scroll, overscan: 4, sizes })`

const COUNT = 100_000
const ROW = 40
const VIEWPORT = 280

export default function VirtualDemo() {
  const { n, t } = useSite()
  const [scroll, setScroll] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const sizes = useMemo(() => createSizeCache(COUNT, ROW), [])
  const w = computeWindow({ count: COUNT, viewport: VIEWPORT, scroll, overscan: 4, sizes })
  const jump = (value: string) => box.current?.scrollTo({ top: scrollToIndex({ index: Number(value) - 1, align: 'start', viewport: VIEWPORT, scroll, sizes }) })
  return (
    <>
      <Samples label={{ ar: 'الانتقال إلى صف', en: 'Jump to a row' }} values={['1', '500', '50000', '100000'].map((v) => ({ value: v, show: { ar: 'الصف ' + v, en: 'Row ' + v } }))} onPick={jump} />
      <div ref={box} className="hzs-virtual" style={{ blockSize: VIEWPORT }} tabIndex={0} role="region" aria-label={t({ ar: 'مئة ألف صف', en: 'One hundred thousand rows' })} onScroll={(e) => setScroll(e.currentTarget.scrollTop)}>
        <div style={{ blockSize: w.totalSize, position: 'relative' }}>
          <ol start={w.start + 1} style={{ insetBlockStart: w.offsetStart }}>
            {Array.from({ length: w.end - w.start }, (_, i) => w.start + i).map((i) => <li key={i} style={{ blockSize: ROW }}><span className="hzs-num">{n(i + 1)}</span><span>{t({ ar: 'حركة مخزنية', en: 'Stock movement' })}</span></li>)}
          </ol>
        </div>
      </div>
      <Facts>
        <Fact label={{ ar: 'كل الصفوف', en: 'All rows' }}>{n(COUNT)}</Fact>
        <Fact label={{ ar: 'المرسوم منها الآن', en: 'Drawn right now' }} strong>{n(w.end - w.start)}</Fact>
      </Facts>
    </>
  )
}
