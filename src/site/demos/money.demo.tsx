import { useState } from 'react'
import { amountInWords, formatMoney, parseMoney } from '@hayzo/arabic/money'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, PlainField, Samples, Segmented } from '../ui/kit'

export const code = `import { parseMoney, amountInWords } from '@hayzo/arabic/money'

const { money } = parseMoney('١٢٥٠٫٥٠', 'EGP') // { minor: 125050, currency: 'EGP' }
amountInWords(money)`

export default function MoneyDemo() {
  const { prefs, locale } = useSite()
  const [text, setText] = useState('١٢٥٠٫٥٠')
  const [currency, setCurrency] = useState<'EGP' | 'SAR' | 'KWD'>('EGP')
  const r = parseMoney(text, currency)
  return (
    <>
      <Segmented showLabel label={{ ar: 'العملة', en: 'Currency' }} value={currency} onChange={setCurrency} options={(['EGP', 'SAR', 'KWD'] as const).map((c) => ({ value: c, label: <bdi dir="ltr">{c}</bdi> }))} />
      <PlainField label={{ ar: 'المبلغ', en: 'Amount' }} value={text} onValue={setText} inputMode="decimal" dir="ltr" />
      <Samples values={['١٢٥٠٫٥٠', '3', '11', '100', '2000000', '0.05', '10.505']} onPick={setText} />
      <Facts live>
        <Fact label={{ ar: 'المخزّن (وحدات صغرى)', en: 'Stored (minor units)' }} strong><Canonical value={r.money ? `${r.money.minor} ${r.money.currency}` : null} /></Fact>
        {r.money ? <Fact label={{ ar: 'المعروض', en: 'Shown' }}>{formatMoney(r.money, { locale, numerals: prefs.numerals })}</Fact> : null}
        {r.money ? <Fact label={{ ar: 'بالحروف', en: 'In words' }}>{amountInWords(r.money, { locale: prefs.language, closing: true })}</Fact> : null}
        {r.error ? <Fact label={{ ar: 'الحالة', en: 'Status' }}><code dir="ltr">{r.error.code}</code></Fact> : null}
      </Facts>
    </>
  )
}
