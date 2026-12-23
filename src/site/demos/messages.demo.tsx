import { useState } from 'react'
import { format } from '@hayzo/arabic/messages'
import { useSite } from '../prefs'
import { Fact, Facts, PlainField, Samples } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { format } from '@hayzo/arabic/messages'

format('too-short', { min: 11 })
format('too-short', { min: 11 }, { locale: 'en' })`

export default function MessagesDemo() {
  const { prefs, n } = useSite()
  const [min, setMin] = useState(3)
  const [region, setRegion] = useState('AE')
  const both = { ar: { locale: 'ar', numerals: prefs.numerals }, en: { locale: 'en', numerals: prefs.numerals } } as const
  return (
    <>
      <label className="hzs-field"><span><T text={{ ar: 'أقل طول مقبول', en: 'Minimum length' }} /> <output className="hzs-num">{n(min)}</output></span>
        <input type="range" min={1} max={20} value={min} onChange={(e) => setMin(Number(e.target.value))} />
      </label>
      <PlainField label={{ ar: 'رمز المنطقة', en: 'Region code' }} value={region} onValue={setRegion} dir="ltr" maxLength={12} />
      <Samples values={['AE', 'MA', 'المغرب']} onPick={setRegion} />
      <Facts live>
        <Fact label={{ ar: 'بالعربية', en: 'In Arabic' }}><span lang="ar" dir="rtl">{format('too-short', { min }, both.ar)}</span></Fact>
        <Fact label={{ ar: 'بالإنجليزية', en: 'In English' }}><span lang="en" dir="ltr">{format('too-short', { min }, both.en)}</span></Fact>
        <Fact label={{ ar: 'قيمة مُدرجة معزولة', en: 'An isolated inserted value' }}><span lang={prefs.language}>{format('unsupported-region', { region }, both[prefs.language])}</span></Fact>
      </Facts>
    </>
  )
}
