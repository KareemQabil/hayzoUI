import { useState } from 'react'
import { sanitizeForDisplay, scanText } from '@hayzo/arabic/security'
import { useSite } from '../prefs'
import { Badge, Fact, Facts, PlainField, Samples } from '../ui/kit'
import { T, Verbatim } from '../ui/text'

export const code = `import { scanText, sanitizeForDisplay } from '@hayzo/arabic/security'

const scan = scanText(fileName)
if (!scan.safe) show(sanitizeForDisplay(fileName, 'reveal'))`

export default function SecurityDemo() {
  const { prefs } = useSite()
  const [text, setText] = useState('invoice\u202efdp.exe')
  const scan = scanText(text)
  return (
    <>
      <PlainField label={{ ar: 'اسم ملف أو معرّف', en: 'A file name or identifier' }} value={text} onValue={setText} dir="ltr" />
      <Samples values={[{ value: 'invoice\u202efdp.exe', show: { ar: 'امتداد مخفي', en: 'Hidden extension' } }, { value: 'المبلغ ١٢3٤ ريال', show: { ar: 'أرقام مختلطة', en: 'Mixed digits' } }, { value: 'pay\u200cpal', show: { ar: 'محرف خفي', en: 'Invisible character' } }, { value: 'علی\u200cرضا', show: { ar: 'اسم فارسي سليم', en: 'A correct Persian name' } }]} onPick={setText} />
      <Facts live>
        <Fact label={{ ar: 'كما يظهر', en: 'As it appears' }}><bdi data-verbatim="">{text}</bdi></Fact>
        <Fact label={{ ar: 'ما فيه فعلًا', en: 'What it contains' }} strong><Verbatim text={text} dir="ltr" /></Fact>
        <Fact label={{ ar: 'للمعرّفات', en: 'For identifiers' }}><code dir="ltr">{sanitizeForDisplay(text, 'strip')}</code></Fact>
        <Fact label={{ ar: 'النتيجة', en: 'Finding' }}>{scan.safe ? <Badge tone="good"><T text={{ ar: 'لا ملاحظات', en: 'No findings' }} /></Badge> : scan.findings.map((f, i) => <span key={i} className="hzs-line"><Badge tone="bad"><bdi dir="ltr">{f.code}</bdi></Badge> <bdi data-verbatim="">{f.message[prefs.language]}</bdi></span>)}</Fact>
      </Facts>
    </>
  )
}
