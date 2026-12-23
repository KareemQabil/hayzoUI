import { useMemo, useState } from 'react'
import { createCollection } from '@hayzo/headless/collection'
import { EMPTY_SELECTION, isSelected, selectedKeys, selectionReducer, type SelectionAction, type SelectionMode } from '@hayzo/headless/selection'
import { counted } from '@hayzo/arabic/plural'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, Segmented } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { selectionReducer } from '@hayzo/headless/selection'

const next = selectionReducer(state, { type: 'extendTo', key }, { mode: 'multiple', collection })
// a disabled row inside the range is skipped`

const INVOICES = [['inv-1', { ar: 'فاتورة أحمد', en: 'Ahmed’s invoice' }], ['inv-2', { ar: 'فاتورة منى', en: 'Mona’s invoice' }], ['inv-3', { ar: 'فاتورة مغلقة', en: 'Closed invoice' }, true], ['inv-4', { ar: 'فاتورة خالد', en: 'Khaled’s invoice' }], ['inv-5', { ar: 'فاتورة سارة', en: 'Sara’s invoice' }]] as const
const NOUN = { zero: 'لا فواتير محددة', one: 'فاتورة واحدة محددة', two: 'فاتورتان محددتان', few: 'فواتير محددة', many: 'فاتورة محددة', other: 'فاتورة محددة' }

export default function SelectionDemo() {
  const { prefs, t } = useSite()
  const [mode, setMode] = useState<SelectionMode>('multiple')
  const [state, setState] = useState(EMPTY_SELECTION)
  const collection = useMemo(() => createCollection(INVOICES.map(([key, label, disabled]) => ({ key, value: label, textValue: label.ar, disabled: disabled ?? false }))), [])
  const send = (action: SelectionAction) => setState((s) => selectionReducer(s, action, { mode, collection }))
  const keys = selectedKeys(state, INVOICES.map(([k]) => k))
  return (
    <>
      <Segmented showLabel label={{ ar: 'النمط', en: 'Mode' }} value={mode} onChange={(m) => { setMode(m); setState(EMPTY_SELECTION) }} options={[{ value: 'multiple', label: t({ ar: 'متعدد', en: 'Multiple' }) }, { value: 'single', label: t({ ar: 'مفرد', en: 'Single' }) }]} />
      <p className="hzs-hint"><T text={{ ar: 'مع `Shift` يُحدَّد المدى كله. الفاتورة المغلقة لا تُحدَّد بأي طريقة.', en: 'Hold `Shift` to select a range. The closed invoice cannot be selected by any route.' }} /></p>
      <div className="hzs-rows" role="group" aria-label={t({ ar: 'الفواتير', en: 'Invoices' })}>
        {INVOICES.map(([key, label, disabled]) => (
          <button key={key} type="button" aria-pressed={isSelected(state, key)} disabled={disabled} onClick={(e) => send(e.shiftKey ? { type: 'extendTo', key } : { type: 'toggle', key })}><span aria-hidden="true" className="hzs-tick" /><T text={label} /></button>
        ))}
      </div>
      <div className="hzs-samples">
        <button type="button" className="hzs-chip" disabled={mode === 'single'} onClick={() => send({ type: 'selectAll' })}>{t({ ar: 'تحديد الكل', en: 'Select all' })}</button>
        <button type="button" className="hzs-chip" onClick={() => send({ type: 'clear' })}>{t({ ar: 'مسح التحديد', en: 'Clear' })}</button>
      </div>
      <Facts live>
        <Fact label={{ ar: 'المعروض', en: 'Shown' }}>{prefs.language === 'ar' ? counted(keys.length, NOUN, { numerals: prefs.numerals }) : t({ ar: '', en: `${keys.length} selected` })}</Fact>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={JSON.stringify(keys)} /></Fact>
      </Facts>
    </>
  )
}
