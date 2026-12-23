import { useState } from 'react'
import { formatDate, parseDateText, tryFormatDate } from '@hayzo/arabic/date'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, PlainField, Samples } from '../ui/kit'

export const code = `import { parseDateText, formatDate } from '@hayzo/arabic/date'

const read = parseDateText('٣/٤/٢٠٢٦', { locale: 'ar-EG' }) // value.iso === '2026-04-03'
formatDate('2026-04-03', { calendar: 'islamic-umalqura' })`

export default function DateDemo() {
  const { prefs, locale } = useSite()
  const [text, setText] = useState('٢٣/١٢/٢٠٢٦')
  const r = parseDateText(text, { locale: 'ar-EG' })
  const iso = r.ok ? r.value?.iso ?? null : null
  const show = (calendar: 'gregory' | 'islamic-umalqura') => {
    if (!iso) return null
    const shown = tryFormatDate(iso, { calendar, locale, numerals: prefs.numerals, style: 'full' })
    return shown.ok ? shown.value : <code dir="ltr">{shown.error.code}</code>
  }
  return (
    <>
      <PlainField label={{ ar: 'تاريخ كما يُكتب في مصر', en: 'A date as written in Egypt' }} value={text} onValue={setText} dir="ltr" />
      <Samples values={['٢٣/١٢/٢٠٢٦', '3/4/2026', '١/٩/١٤٤٨ هـ', '31/2/2026']} onPick={setText} />
      <Facts live>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={iso} /></Fact>
        {iso ? <Fact label={{ ar: 'بتقويم الصفحة', en: 'In the page’s calendar' }}>{formatDate(iso, { calendar: prefs.calendar, locale, numerals: prefs.numerals })}</Fact> : null}
        {iso ? <Fact label={{ ar: 'ميلادي', en: 'Gregorian' }}>{show('gregory')}</Fact> : null}
        {iso ? <Fact label={{ ar: 'هجري (أم القرى)', en: 'Hijri (Umm al-Qura)' }}>{show('islamic-umalqura')}</Fact> : null}
        {!r.ok ? <Fact label={{ ar: 'الحالة', en: 'Status' }}><code dir="ltr">{r.error.code}</code></Fact> : null}
      </Facts>
    </>
  )
}
