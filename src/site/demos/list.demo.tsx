import { useState } from 'react'
import { formatList } from '@hayzo/arabic/list'
import { useSite } from '../prefs'
import { Fact, Facts, PlainField, Samples, Segmented } from '../ui/kit'

export const code = `import { formatList } from '@hayzo/arabic/list'

formatList(['React', 'Vue', 'C++'])
formatList(['نقدًا', 'بالبطاقة'], { type: 'disjunction' })`

export default function ListDemo() {
  const { t } = useSite()
  const [text, setText] = useState('React، Vue، C++')
  const [type, setType] = useState<'conjunction' | 'disjunction'>('conjunction')
  const items = text.split(/[،,]/).map((s) => s.trim()).filter(Boolean)
  return (
    <>
      <Segmented showLabel label={{ ar: 'الربط', en: 'Joined by' }} value={type} onChange={setType} options={[{ value: 'conjunction', label: t({ ar: 'و', en: 'and' }) }, { value: 'disjunction', label: t({ ar: 'أو', en: 'or' }) }]} />
      <PlainField label={{ ar: 'عناصر تفصلها فاصلة', en: 'Items separated by commas' }} value={text} onValue={setText} dir="auto" />
      <Samples values={['React، Vue، C++', 'أحمد، منى، سارة', 'iPhone 16 Pro، حافظة، شاحن 20W']} onPick={setText} />
      <Facts live>
        <Fact label={{ ar: 'في جملة عربية', en: 'In an Arabic sentence' }} strong><span lang="ar" dir="rtl" data-verbatim="">يدعم المشروع {formatList(items, { type })}.</span></Fact>
        <Fact label={{ ar: 'بالطريقة الشائعة', en: 'The common way' }}><span lang="ar" dir="rtl" data-verbatim="" className="hzs-naive" data-wrong={items.length > 1 || undefined}>يدعم المشروع {items.join(type === 'conjunction' ? ' و ' : ' أو ')}.</span></Fact>
        <Fact label={{ ar: 'بالإنجليزية', en: 'In English' }}><span lang="en" dir="ltr" data-verbatim="">{formatList(items, { type, locale: 'en' })}</span></Fact>
      </Facts>
    </>
  )
}
