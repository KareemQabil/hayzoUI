import { useMemo, useRef, useState } from 'react'
import { createTree } from '@hayzo/headless/tree'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts } from '../ui/kit'
import { T } from '../ui/text'
import { clock, keyOf } from './use-engine'

export const code = `import { createTree } from '@hayzo/headless/tree'

const tree = createTree([{ key: 'docs', textValue: 'المستندات', children: [{ key: 'inv', textValue: 'الفواتير' }] }])
const { state } = tree.key(tree.initial, { key: 'ArrowDown' })`

const NODES = [
  { key: 'assets', textValue: 'الأصول', children: [{ key: 'cash', textValue: 'النقدية', children: [{ key: 'till', textValue: 'الخزينة' }, { key: 'bank', textValue: 'البنك' }] }, { key: 'stock', textValue: 'المخزون' }] },
  { key: 'income', textValue: 'الإيرادات', children: [{ key: 'sales', textValue: 'المبيعات' }] },
  { key: 'costs', textValue: 'المصروفات' },
]

export default function TreeDemo() {
  const { t } = useSite()
  const tree = useMemo(() => createTree(NODES, { dir: 'rtl', defaultExpanded: ['assets'], now: clock }), [])
  const [state, setState] = useState(tree.initial)
  const box = useRef<HTMLDivElement>(null)
  const focus = (key: string | null) => requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus())
  const rows = tree.rows(state)
  return (
    <>
      <p className="hzs-hint"><T text={{ ar: 'الشجرة عربية، فالسهم الأيسر يفتح الفرع والأيمن يغلقه.', en: 'The tree is Arabic, so the left arrow opens a branch and the right arrow closes it.' }} /></p>
      <div ref={box} role="tree" lang="ar" dir="rtl" className="hzs-treeview" aria-label={t({ ar: 'شجرة الحسابات', en: 'Chart of accounts' })} onKeyDown={(e) => {
        const next = tree.key(state, keyOf(e))
        if (!next.handled) return
        e.preventDefault()
        setState(next.state)
        focus(next.state.focused)
      }}>
        {rows.map((r) => (
          <div key={r.key} onFocus={() => setState((s) => (s.focused === r.key ? s : tree.reduce(s, { type: 'focus', key: r.key }).state))} role="treeitem" data-key={r.key} tabIndex={r.tabStop ? 0 : -1} aria-level={r.level} aria-posinset={r.posInSet} aria-setsize={r.setSize} aria-expanded={r.expanded ?? undefined} aria-selected={r.selected} style={{ ['--level' as string]: r.level - 1 }}
            onClick={() => {
              let next = tree.reduce(state, { type: 'selectOnly', key: r.key }).state
              if (r.branch) next = tree.reduce(next, { type: 'toggleExpanded', key: r.key }).state
              setState(next)
            }}><span aria-hidden="true">{r.branch ? (r.expanded ? '−' : '+') : ''}</span>{r.textValue}</div>
        ))}
      </div>
      <Facts live><Fact label={{ ar: 'المحدَّد', en: 'Selected' }} strong><Canonical value={rows.find((r) => r.selected)?.key ?? null} /></Fact></Facts>
    </>
  )
}
