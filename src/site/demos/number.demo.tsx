import { useState } from 'react'
import { describeNumberError, formatNumber, parseNumber } from '@hayzo/arabic/number'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, PlainField, Samples } from '../ui/kit'

export const code = `import { parseNumber } from '@hayzo/arabic/number'

const typed = parseNumber('١٬٢٥٠٫٥٠')
typed.canonical // '1250.50'`

export default function NumberDemo() {
  const { prefs, t } = useSite()
  const [text, setText] = useState('12,5')
  const r = parseNumber(text)
  const error = r.error && describeNumberError(r.error, { language: prefs.language, numerals: prefs.numerals })
  return (
    <>
      <PlainField label={{ ar: 'رقم', en: 'A number' }} value={text} onValue={setText} inputMode="decimal" dir="ltr" />
      <Samples values={['12,5', '١٬٢٣٤٫٥', '۱۲٫۵', '٥٠-', '12.5%', '1.234,56', '1e3']} onPick={setText} />
      <Facts live>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={r.canonical} /></Fact>
        <Fact label={{ ar: 'المعروض', en: 'Shown' }}><bdi dir="ltr" className="hzs-num">{r.value ? formatNumber(r.value, { numerals: prefs.numerals, percent: r.percent }) : '—'}</bdi></Fact>
        <Fact label={{ ar: 'الحالة', en: 'Status' }}><code dir="ltr">{r.error?.code ?? r.status}</code></Fact>
        {error ? <Fact label={{ ar: 'الرسالة', en: 'Message' }}><bdi>{error.message} {error.fix}</bdi></Fact> : null}
        {r.suggestions.length ? (
          <Fact label={{ ar: 'القراءات الممكنة', en: 'Possible readings' }}>
            <span className="hzs-samples">{r.suggestions.map((s) => <button key={s.canonical} type="button" className="hzs-chip" onClick={() => setText(s.canonical)} aria-label={t({ ar: 'اعتماد القراءة ', en: 'Use the reading ' }) + s.canonical}><bdi dir="ltr" data-verbatim="">{s.canonical}</bdi></button>)}</span>
          </Fact>
        ) : null}
      </Facts>
    </>
  )
}
