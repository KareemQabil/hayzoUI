import { useState } from 'react'
import { numericSpaces } from '@hayzo/arabic'
import { formatPhone, parsePhone, phoneTypeName } from '@hayzo/arabic/phone'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, PlainField, Samples, Segmented } from '../ui/kit'

export const code = `import { parsePhone, formatPhone } from '@hayzo/arabic/phone'

const phone = parsePhone('٠١٠١٢٣٤٥٦٧٨', { region: 'EG' })
phone.e164 // '+201012345678'`

export default function PhoneDemo() {
  const { prefs } = useSite()
  const [text, setText] = useState(numericSpaces('٠١٠ ١٢٣٤ ٥٦٧٨'))
  const [region, setRegion] = useState<'EG' | 'SA'>('EG')
  const r = parsePhone(text, { region })
  return (
    <>
      <Segmented showLabel label={{ ar: 'المنطقة', en: 'Region' }} value={region} onChange={setRegion} options={[{ value: 'EG', label: <T2 ar="مصر" en="Egypt" /> }, { value: 'SA', label: <T2 ar="السعودية" en="Saudi Arabia" /> }]} />
      <PlainField label={{ ar: 'رقم الهاتف', en: 'Phone number' }} hint={{ ar: 'المسافة المكتوبة تصبح `U+00A0`، فلا تنقلب المجموعات أثناء الكتابة.', en: 'A typed space becomes `U+00A0`, so the groups do not reverse while typing.' }} value={text} onValue={(v) => setText(numericSpaces(v))} type="tel" dir="ltr" />
      <Samples values={['٠١٠ ١٢٣٤ ٥٦٧٨', '+966 51 234 5678', '0101234', '+971 50 123 4567', '+20 010 1234 5678'].map((s) => numericSpaces(s))} onPick={setText} />
      <Facts live>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={r.e164} /></Fact>
        <Fact label={{ ar: 'الحالة', en: 'Status' }}><code dir="ltr">{r.error?.code ?? r.status}</code></Fact>
        {r.e164 ? <Fact label={{ ar: 'المعروض', en: 'Shown' }}><bdi dir="ltr" className="hzs-num">{formatPhone(r.e164, { numerals: prefs.numerals })}</bdi></Fact> : null}
        {r.type ? <Fact label={{ ar: 'النوع', en: 'Type' }}>{phoneTypeName(r.type, r.region === 'SA' ? 'SA' : 'EG')[prefs.language]}</Fact> : null}
        {r.error ? <Fact label={{ ar: 'الرسالة', en: 'Message' }}><bdi>{r.error.message[prefs.language]} {r.error.fix[prefs.language]}</bdi></Fact> : null}
      </Facts>
    </>
  )
}
function T2(text: { ar: string; en: string }) {
  return <>{useSite().t(text)}</>
}
