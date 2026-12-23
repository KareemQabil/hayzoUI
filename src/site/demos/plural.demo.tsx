import { useState } from 'react'
import { counted, pluralCategory, type CountedNoun } from '@hayzo/arabic/plural'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, Segmented } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { counted } from '@hayzo/arabic/plural'

const order = { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }
counted(11, order) // 11 طلبًا`

const NOUNS: Record<'order' | 'invoice' | 'day', CountedNoun> = {
  order: { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' },
  invoice: { one: 'فاتورة واحدة', two: 'فاتورتان', few: 'فواتير', many: 'فاتورة', other: 'فاتورة' },
  day: { one: 'يوم واحد', two: 'يومان', few: 'أيام', many: 'يومًا', other: 'يوم' },
}

export default function PluralDemo() {
  const { prefs, n, t } = useSite()
  const [count, setCount] = useState(11)
  const [noun, setNoun] = useState<keyof typeof NOUNS>('order')
  const bare = NOUNS[noun].other
  return (
    <>
      <Segmented showLabel label={{ ar: 'الاسم', en: 'Noun' }} value={noun} onChange={setNoun} options={[{ value: 'order', label: t({ ar: 'طلب', en: 'Order' }) }, { value: 'invoice', label: t({ ar: 'فاتورة', en: 'Invoice' }) }, { value: 'day', label: t({ ar: 'يوم', en: 'Day' }) }]} />
      <label className="hzs-field"><span><T text={{ ar: 'العدد', en: 'Count' }} /> <output className="hzs-num">{n(count)}</output></span>
        <input type="range" min={0} max={120} value={count} onChange={(e) => setCount(Number(e.target.value))} />
      </label>
      <Facts live>
        <Fact label={{ ar: 'الصيغة الصحيحة', en: 'Correct phrase' }} strong><span lang="ar" className="hzs-large">{counted(count, NOUNS[noun], { numerals: prefs.numerals })}</span></Fact>
        <Fact label={{ ar: 'لصق العدد بالاسم', en: 'Number glued to noun' }}><span lang="ar" dir="rtl" className="hzs-naive" data-wrong={counted(count, NOUNS[noun], { isolate: false }) !== `${count} ${bare}` || undefined}>{n(count)} {bare}</span></Fact>
        <Fact label={{ ar: 'فئة CLDR', en: 'CLDR category' }}><code dir="ltr">{pluralCategory(count)}</code></Fact>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }}><Canonical value={String(count)} /></Fact>
      </Facts>
    </>
  )
}
