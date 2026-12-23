import { useId } from 'react'
import { createCombobox } from '@hayzo/headless/combobox'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, Samples } from '../ui/kit'
import { T } from '../ui/text'
import { CITIES, keyOf, useEngine } from './use-engine'

export const code = `import { createCombobox } from '@hayzo/headless/combobox'

const city = createCombobox({ items: ['القاهرة', 'الإسكندرية', 'أسوان'] })
city.send({ type: 'input', text: 'اسك' }) // no hamza typed`

export default function ComboboxDemo() {
  const { t } = useSite()
  const id = useId()
  const [box, refresh] = useEngine(() => createCombobox({ items: CITIES }))
  const send = (event: Parameters<typeof box.send>[0]) => {
    const { handled } = box.send(event)
    refresh()
    return handled
  }
  const { rows } = box.view
  return (
    <>
      <div className="hzs-field">
        <label htmlFor={id}><T text={{ ar: 'المدينة', en: 'City' }} /></label>
        <input id={id} role="combobox" dir="auto" autoComplete="off" data-verbatim="" aria-expanded={box.open} aria-controls={id + 'l'} aria-activedescendant={box.state.activeKey ? id + box.state.activeKey : undefined} value={box.inputValue}
          onChange={(e) => send({ type: 'input', text: e.target.value, composing: (e.nativeEvent as InputEvent).isComposing })} onFocus={() => send({ type: 'focus' })} onBlur={() => send({ type: 'blur' })}
          onKeyDown={(e) => send({ type: 'key', ...keyOf(e), composing: e.nativeEvent.isComposing }) && e.preventDefault()} />
      </div>
      <Samples values={['اسك', 'مكه', 'الدمام', 'ر']} onPick={(text) => send({ type: 'input', text })} />
      <ul id={id + 'l'} role="listbox" lang="ar" dir="rtl" className="hzs-listbox" hidden={!box.open} aria-label={t({ ar: 'المدن', en: 'Cities' })}>
        {rows.map((r) => {
          const [from, to] = r.ranges[0] ?? [0, 0]
          return <li key={r.key} id={id + r.key} role="option" aria-selected={r.key === box.value?.key} data-active={r.key === box.state.activeKey || undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => send({ type: 'press', key: r.key })}>{r.textValue.slice(0, from)}<mark>{r.textValue.slice(from, to)}</mark>{r.textValue.slice(to)}</li>
        })}
        {rows.length ? null : <li role="option" aria-selected={false} aria-disabled="true">{t({ ar: 'لا نتائج', en: 'No results' })}</li>}
      </ul>
      <Facts live><Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={box.value?.key ?? null} /></Fact></Facts>
    </>
  )
}
