import { useState } from 'react'
import { detectReorderedDigitGroups, getRuns, resolveLevels, visualOrder } from '@hayzo/arabic/bidi'
import { useSite } from '../prefs'
import { Badge, Fact, Facts, PlainField, Samples, Segmented } from '../ui/kit'
import { T, Verbatim } from '../ui/text'

export const code = `import { detectReorderedDigitGroups } from '@hayzo/arabic/bidi'

const [finding] = detectReorderedDigitGroups('هاتف ٠١٠ ١٢٣٤ ٥٦٧٨')
finding.fix // the same text, joined by U+00A0`

export default function BidiDemo() {
  const { prefs, t } = useSite()
  const [text, setText] = useState('هاتف ٠١٠ ١٢٣٤ ٥٦٧٨')
  const [base, setBase] = useState<'rtl' | 'ltr'>('rtl')
  const runs = getRuns(text, resolveLevels(text, base))
  const finding = detectReorderedDigitGroups(text, base)[0]
  const fixed = finding?.fix ? text.slice(0, finding.fix.start) + finding.fix.replacement + text.slice(finding.fix.end) : null
  return (
    <>
      <Segmented showLabel label={{ ar: 'اتجاه السطر', en: 'Line direction' }} value={base} onChange={setBase} options={[{ value: 'rtl', label: t({ ar: 'من اليمين', en: 'Right to left' }) }, { value: 'ltr', label: t({ ar: 'من اليسار', en: 'Left to right' }) }]} />
      {/* Broken on purpose: this demo shows what the browser does to unprotected text. */}
      <div data-probe-ignore="">
      <PlainField label={{ ar: 'النص المخزّن', en: 'Stored text' }} value={text} onValue={setText} dir={base} />
      <Samples values={['هاتف ٠١٠ ١٢٣٤ ٥٦٧٨', 'لغة C++', 'التاريخ 2026-12-23', 'الرصيد -5']} onPick={setText} />
      </div>
      <Facts live>
        <Fact label={{ ar: 'كما يرسمه المتصفح', en: 'As the browser draws it' }} strong><span dir={base} className="hzs-large hzs-line" data-verbatim="" data-probe-ignore="">{text}</span></Fact>
        <Fact label={{ ar: 'كما يحسبه المحرك، من اليسار', en: 'As the engine computes it, from the left' }}><span dir="ltr" className="hzs-cells" data-verbatim="" data-probe-ignore="" lang="ar">{Array.from(visualOrder(text, base)).map((ch, i) => <span key={i}>{ch === ' ' ? '\u00a0' : ch}</span>)}</span></Fact>
        <Fact label={{ ar: 'المقاطع', en: 'Runs' }}><span className="hzs-chunks" dir="ltr">{runs.map((r) => <span key={r.start}><Verbatim text={r.text} /> <small><code>{r.direction}</code></small></span>)}</span></Fact>
        {finding && fixed ? (
          <Fact label={{ ar: 'خلل مكتشَف', en: 'Defect found' }}>
            <Badge tone="bad"><T text={{ ar: 'مجموعات مقلوبة', en: 'Reversed groups' }} /></Badge> <bdi data-verbatim="" lang={prefs.language}>{finding.message[prefs.language]}</bdi>
            <span dir={base} className="hzs-large hzs-line hzs-fixed" data-verbatim="">{fixed}</span>
          </Fact>
        ) : null}
      </Facts>
    </>
  )
}
