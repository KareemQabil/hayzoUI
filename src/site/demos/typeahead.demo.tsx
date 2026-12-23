import { useMemo, useState, type KeyboardEvent } from 'react'
import { createTypeahead } from '@hayzo/headless/typeahead'
import { listKeyAction, keyInputFromEvent } from '@hayzo/headless/keyboard'
import { useSite } from '../prefs'
import { Fact, Facts, Samples } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { createTypeahead } from '@hayzo/headless/typeahead'

const typeahead = createTypeahead({ now: () => performance.now() })
const key = typeahead.search(event.key, keys, labelOf, activeKey)`

const CITIES = ['القاهرة', 'الإسكندرية', 'أسوان', 'إسنا', 'أسيوط', 'الأقصر', 'بورسعيد', 'جدة', 'الدمّام', 'الرياض', 'طنطا', 'مكة المكرمة']
const labelOf = (key: string) => key

export default function TypeaheadDemo() {
  const { t } = useSite()
  const [active, setActive] = useState(CITIES[0]!)
  const [typed, setTyped] = useState('')
  const engine = useMemo(() => createTypeahead({ now: () => performance.now() }), [])
  const onKeyDown = (event: KeyboardEvent) => {
    const move = listKeyAction(keyInputFromEvent(event), { orientation: 'vertical', dir: 'rtl' })
    const i = CITIES.indexOf(active)
    const next = move === 'next' ? CITIES[i + 1] : move === 'prev' ? CITIES[i - 1] : move === 'first' ? CITIES[0] : move === 'last' ? CITIES.at(-1) : undefined
    if (move) {
      event.preventDefault()
      if (next) setActive(next)
      return
    }
    // A key is text by its content, not its length: «لا» is one key and two characters.
    if (event.ctrlKey || event.metaKey || event.altKey || /^[A-Z][a-zA-Z0-9]+$/.test(event.key)) return
    event.preventDefault()
    setTyped(event.key)
    const hit = engine.search(event.key, CITIES, labelOf, active)
    if (hit) setActive(hit)
  }
  const play = (text: string) => {
    engine.reset()
    setTyped(text)
    const hit = engine.search(text, CITIES, labelOf, null)
    if (hit) setActive(hit)
  }
  return (
    <>
      <p className="hzs-hint"><T text={{ ar: 'بعد الوقوف على القائمة تكفي كتابة أول الاسم. `اس` تصل إلى أسوان ثم إسنا، بلا همزة.', en: 'Focus the list and type the start of a name. `اس` reaches أسوان, then إسنا, with no hamza typed.' }} /></p>
      <Samples label={{ ar: 'كتابة جاهزة', en: 'Type for me' }} values={['اسي', 'الا', 'ط', 'مكه', 'الدمام']} onPick={play} />
      <ul role="listbox" tabIndex={0} lang="ar" dir="rtl" className="hzs-listbox" aria-label={t({ ar: 'المدن', en: 'Cities' })} aria-activedescendant={'city-' + CITIES.indexOf(active)} onKeyDown={onKeyDown}>
        {CITIES.map((c, i) => <li key={c} id={'city-' + i} role="option" aria-selected={c === active} onClick={() => setActive(c)}>{c}</li>)}
      </ul>
      <Facts live>
        <Fact label={{ ar: 'آخر ما كُتب', en: 'Last typed' }}><bdi lang="ar">{typed || '—'}</bdi></Fact>
        <Fact label={{ ar: 'العنصر', en: 'Item' }} strong><bdi lang="ar">{active}</bdi></Fact>
      </Facts>
    </>
  )
}
