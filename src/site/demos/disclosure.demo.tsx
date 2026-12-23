import { useState } from 'react'
import { disclosureItems, disclosureKeyTarget, toggleDisclosure } from '@hayzo/headless/disclosure'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, Segmented } from '../ui/kit'
import { T } from '../ui/text'
import { keyOf } from './use-engine'

export const code = `import { toggleDisclosure } from '@hayzo/headless/disclosure'

toggleDisclosure(['shipping'], 'returns') // ['returns']: one panel at a time`

const PANELS = {
  shipping: { q: { ar: 'الشحن', en: 'Shipping' }, a: { ar: 'يصل الطلب خلال ثلاثة أيام عمل.', en: 'Orders arrive within three working days.' } },
  returns: { q: { ar: 'الإرجاع', en: 'Returns' }, a: { ar: 'يُقبل الإرجاع مع الإيصال.', en: 'Returns are accepted with the receipt.' } },
  warranty: { q: { ar: 'الضمان', en: 'Warranty' }, a: { ar: 'يغطي الضمان عيوب التصنيع.', en: 'The warranty covers manufacturing faults.' } },
} as const
const KEYS = Object.keys(PANELS) as (keyof typeof PANELS)[]

export default function DisclosureDemo() {
  const { t } = useSite()
  const [many, setMany] = useState<'one' | 'many'>('one')
  const [open, setOpen] = useState<readonly string[]>(['shipping'])
  const options = { multiple: many === 'many' }
  return (
    <>
      <Segmented showLabel label={{ ar: 'المفتوح معًا', en: 'Open together' }} value={many} onChange={(v) => { setMany(v); setOpen([]) }} options={[{ value: 'one', label: t({ ar: 'واحد', en: 'One' }) }, { value: 'many', label: t({ ar: 'أكثر', en: 'Several' }) }]} />
      <div className="hzs-acc" onKeyDown={(e) => {
        const target = disclosureKeyTarget(keyOf(e), KEYS, (e.target as HTMLElement).dataset.key ?? null)
        if (!target) return
        e.preventDefault()
        e.currentTarget.querySelector<HTMLElement>(`[data-key="${target}"]`)?.focus()
      }}>
        {disclosureItems(open, KEYS, options).map((i) => {
          const panel = PANELS[i.key as keyof typeof PANELS]
          return <div key={i.key}><button type="button" data-key={i.key} aria-expanded={i.open} aria-controls={'panel-' + i.key} onClick={() => setOpen(toggleDisclosure(open, i.key, options))}><T text={panel.q} /><span aria-hidden="true">{i.open ? '−' : '+'}</span></button><p id={'panel-' + i.key} hidden={!i.open}><T text={panel.a} /></p></div>
        })}
      </div>
      <Facts live><Fact label={{ ar: 'المفتوح', en: 'Open' }} strong><Canonical value={JSON.stringify(open)} /></Fact></Facts>
    </>
  )
}
