import { useId, useState } from 'react'
import { createListbox } from '@hayzo/headless/listbox'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, Segmented } from '../ui/kit'
import { CITIES, clock, keyOf, useEngine } from './use-engine'

export const code = `import { createListbox } from '@hayzo/headless/listbox'

const cities = createListbox({ items: ['القاهرة', 'الرياض', 'جدة'] })
cities.send({ type: 'key', key: 'ArrowDown' })`

export default function ListboxDemo() {
  const { t } = useSite()
  const id = useId()
  const [mode, setMode] = useState<'single' | 'multiple'>('single')
  const [box, refresh] = useEngine(() => createListbox({ items: CITIES, selectionMode: mode, disabledKeys: new Set(['الأقصر']), now: clock }), [mode])
  const send = (event: Parameters<typeof box.send>[0]) => {
    const { handled } = box.send(event)
    refresh()
    return handled
  }
  const active = box.state.activeKey
  return (
    <>
      <Segmented showLabel label={{ ar: 'الاختيار', en: 'Selection' }} value={mode} onChange={setMode} options={[{ value: 'single', label: t({ ar: 'مفرد', en: 'Single' }) }, { value: 'multiple', label: t({ ar: 'متعدد', en: 'Multiple' }) }]} />
      <ul role="listbox" tabIndex={0} lang="ar" dir="rtl" className="hzs-listbox" aria-label={t({ ar: 'المدن', en: 'Cities' })} aria-multiselectable={mode === 'multiple'} aria-activedescendant={active ? id + CITIES.indexOf(active) : undefined}
        onFocus={() => send({ type: 'focus' })} onBlur={() => send({ type: 'blur' })} onKeyDown={(e) => send({ type: 'key', ...keyOf(e), code: e.code }) && e.preventDefault()}>
        {box.rows.map((r) => <li key={r.key} id={id + r.index} role="option" aria-disabled={r.disabled || undefined} aria-selected={box.state.selectedKeys.has(r.key)} data-active={(box.state.focused && r.key === active) || undefined} onClick={(e) => send({ type: 'press', key: r.key, shift: e.shiftKey, ctrl: e.ctrlKey, meta: e.metaKey })}>{r.textValue}</li>)}
      </ul>
      <Facts live><Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={JSON.stringify(box.selectedKeys)} /></Fact></Facts>
    </>
  )
}
