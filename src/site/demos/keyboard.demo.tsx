import { useRef, useState, type KeyboardEvent } from 'react'
import { gridKeyAction, keyInputFromEvent, type GridPos } from '@hayzo/headless/keyboard'
import { useSite } from '../prefs'
import { Fact, Facts, Segmented } from '../ui/kit'

export const code = `import { gridKeyAction, keyInputFromEvent } from '@hayzo/headless/keyboard'

const next = gridKeyAction(keyInputFromEvent(event), { dir: 'rtl', rows, cols, pos, pageSize })
if (next) focusCell(next) // null means "not ours"`

const ROWS = 3
const COLS = 5

export default function KeyboardDemo() {
  const { t, n, dir: pageDir } = useSite()
  const [dir, setDir] = useState<'rtl' | 'ltr'>(pageDir)
  const [pos, setPos] = useState<GridPos>({ row: 0, col: 0 })
  const [key, setKey] = useState<string | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const onKeyDown = (event: KeyboardEvent) => {
    const next = gridKeyAction(keyInputFromEvent(event), { dir, rows: ROWS, cols: COLS, pos, pageSize: ROWS })
    if (!next) return
    event.preventDefault()
    setKey(event.key)
    setPos(next)
    grid.current?.querySelector<HTMLElement>(`[data-cell="${next.row}-${next.col}"]`)?.focus()
  }
  return (
    <>
      <Segmented showLabel label={{ ar: 'اتجاه الشبكة', en: 'Grid direction' }} value={dir} onChange={setDir} options={[{ value: 'rtl', label: t({ ar: 'من اليمين', en: 'Right to left' }) }, { value: 'ltr', label: t({ ar: 'من اليسار', en: 'Left to right' }) }]} />
      <p className="hzs-hint">{t({ ar: 'التنقل بالأسهم وHome وEnd بعد الوقوف على أي خلية. العمود الأول هو بداية السطر في الاتجاهين.', en: 'Arrows, Home and End move from any focused cell. Column one is the start of the line in both directions.' })}</p>
      <div ref={grid} role="grid" aria-label={t({ ar: 'شبكة تجريبية', en: 'Sample grid' })} dir={dir} className="hzs-keygrid" onKeyDown={onKeyDown}>
        {Array.from({ length: ROWS }, (_, row) => (
          <div role="row" key={row}>
            {Array.from({ length: COLS }, (_, col) => {
              const on = pos.row === row && pos.col === col
              return <div role="gridcell" key={col} data-cell={`${row}-${col}`} tabIndex={on ? 0 : -1} aria-selected={on} onFocus={() => setPos({ row, col })}>{n(row * COLS + col + 1)}</div>
            })}
          </div>
        ))}
      </div>
      <Facts live>
        <Fact label={{ ar: 'المفتاح', en: 'Key' }}><code dir="ltr">{key ?? '—'}</code></Fact>
        <Fact label={{ ar: 'الموضع المنطقي', en: 'Logical position' }} strong><code dir="ltr">{`{ row: ${pos.row}, col: ${pos.col} }`}</code></Fact>
      </Facts>
    </>
  )
}
