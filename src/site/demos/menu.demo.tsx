import { useEffect, useRef, useState } from 'react'
import { createMenu } from '@hayzo/headless/menu'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts } from '../ui/kit'
import { T } from '../ui/text'
import { clock, keyOf, useEngine } from './use-engine'

export const code = `import { createMenu } from '@hayzo/headless/menu'

const menu = createMenu({ dir: 'rtl', items: ['نسخ', 'لصق', { key: 'more', textValue: 'المزيد', children: ['طباعة'] }] })
menu.send({ type: 'key', key: 'ArrowLeft' }) // in RTL this opens the submenu`

export default function MenuDemo() {
  const { t, dir } = useSite()
  const [chosen, setChosen] = useState<string | null>(null)
  const surface = useRef<HTMLDivElement>(null)
  const [menu, refresh] = useEngine(() => createMenu({
    dir, now: clock,
    items: [
      { key: 'copy', textValue: t({ ar: 'نسخ', en: 'Copy' }) }, { key: 'paste', textValue: t({ ar: 'لصق', en: 'Paste' }), disabled: true },
      { key: 'grid', textValue: t({ ar: 'إظهار الشبكة', en: 'Show grid' }), kind: 'checkbox', checked: true },
      { key: 'more', textValue: t({ ar: 'المزيد', en: 'More' }), children: [{ key: 'print', textValue: t({ ar: 'طباعة', en: 'Print' }) }, { key: 'export', textValue: t({ ar: 'تصدير', en: 'Export' }) }] },
    ],
    onEffect: (effect) => effect.type === 'select' && setChosen(effect.key),
  }), [dir])
  useEffect(() => () => menu.dispose(), [menu])
  const send = (event: Parameters<typeof menu.send>[0]) => {
    const { handled } = menu.send(event)
    refresh()
    return handled
  }
  const toggle = () => {
    send({ type: 'toggle' })
    surface.current?.focus()
  }
  return (
    <>
      <button type="button" className="hzs-btn" style={{ justifySelf: 'start' }} aria-haspopup="menu" aria-expanded={menu.open} onClick={toggle}><T text={{ ar: 'إجراءات', en: 'Actions' }} /></button>
      <div ref={surface} tabIndex={-1} className="hzs-menus" onKeyDown={(e) => send({ type: 'key', ...keyOf(e) }) && e.preventDefault()}>
        {menu.levels.map((level) => (
          <div key={level.parent ?? 'root'} role="menu" aria-label={t(level.level ? { ar: 'قائمة فرعية', en: 'Submenu' } : { ar: 'إجراءات', en: 'Actions' })}>
            {level.rows.map((r) => <div key={r.key} role={r.kind === 'checkbox' ? 'menuitemcheckbox' : 'menuitem'} aria-checked={r.checked ?? undefined} aria-disabled={r.disabled || undefined} aria-haspopup={r.hasSubmenu ? 'menu' : undefined} aria-expanded={r.hasSubmenu ? r.expanded : undefined} data-active={r.active || undefined} onClick={() => send({ type: 'press', key: r.key })}><span>{r.textValue}</span><span aria-hidden="true">{r.checked ? '✓' : r.hasSubmenu ? (dir === 'rtl' ? '‹' : '›') : ''}</span></div>)}
          </div>
        ))}
        {menu.open ? null : <p className="hzs-hint"><T text={{ ar: 'بعد الفتح تكفي الأسهم. السهم الذي يفتح القائمة الفرعية يتبع اتجاه الصفحة.', en: 'Once open, arrow keys are enough. The arrow that opens the submenu follows the page direction.' }} /></p>}
      </div>
      <Facts live><Fact label={{ ar: 'آخر اختيار', en: 'Last choice' }} strong><Canonical value={chosen} /></Fact></Facts>
    </>
  )
}
