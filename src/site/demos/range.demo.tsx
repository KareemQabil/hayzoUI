import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { createRange, type RangeAction } from '@hayzo/headless/range'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, Segmented } from '../ui/kit'
import { keyOf } from './use-engine'

export const code = `import { createRange } from '@hayzo/headless/range'

const range = createRange({ dir: 'rtl' })
range.valueAt(0.25) // 75: a quarter of the way from the LEFT edge`

export default function RangeDemo() {
  const { dir: page, n, t } = useSite()
  const [dir, setDir] = useState<'rtl' | 'ltr'>(page)
  const range = useMemo(() => createRange({ dir, max: 1000, step: 50, minDistance: 50 }), [dir])
  const [state, setState] = useState(() => range.initial([200, 650]))
  const track = useRef<HTMLDivElement>(null)
  const send = (action: RangeAction) => {
    const next = range.reduce(state, action)
    setState(next.state)
    for (const e of next.effects) if (e.type === 'focusThumb') track.current?.querySelectorAll<HTMLElement>('[role=slider]')[e.index]?.focus()
  }
  const at = (e: PointerEvent) => {
    const box = track.current!.getBoundingClientRect()
    return (e.clientX - box.left) / box.width
  }
  const fill = range.fill(state.values)
  const low = Math.min(fill.from, fill.to)
  return (
    <>
      <Segmented showLabel label={{ ar: 'الاتجاه', en: 'Direction' }} value={dir} onChange={setDir} options={[{ value: 'rtl', label: t({ ar: 'من اليمين', en: 'Right to left' }) }, { value: 'ltr', label: t({ ar: 'من اليسار', en: 'Left to right' }) }]} />
      {/* Positions come from the engine as fractions from the physical left edge, so `left` is right here. */}
      <div ref={track} className="hzs-track" onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); send({ type: 'pointerDown', position: at(e) }) }} onPointerMove={(e) => state.dragging && send({ type: 'pointerMove', position: at(e) })} onPointerUp={() => send({ type: 'pointerUp' })}>
        <i style={{ left: low * 100 + '%', width: Math.abs(fill.to - fill.from) * 100 + '%' }} />
        {range.thumbs(state.values).map((x) => <div key={x.index} role="slider" tabIndex={0} aria-label={t(x.index ? { ar: 'أعلى سعر', en: 'Highest price' } : { ar: 'أقل سعر', en: 'Lowest price' })} aria-valuemin={x.min} aria-valuemax={x.max} aria-valuenow={x.value} style={{ left: x.position * 100 + '%' }} onKeyDown={(e) => { if (range.keyIntent(keyOf(e))) { e.preventDefault(); send({ type: 'key', index: x.index, key: keyOf(e) }) } }} />)}
      </div>
      <Facts live>
        <Fact label={{ ar: 'المعروض', en: 'Shown' }}>{t({ ar: 'من ', en: 'from ' })}{n(state.values[0]!)}{t({ ar: ' إلى ', en: ' to ' })}{n(state.values[1]!)}</Fact>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={JSON.stringify(state.values)} /></Fact>
      </Facts>
    </>
  )
}
