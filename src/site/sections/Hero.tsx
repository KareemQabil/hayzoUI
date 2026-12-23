import { useState } from 'react'
import { parseNumber, formatNumber, type NumberParseStep } from '@hayzo/arabic/number'
import { describeNumberError } from '@hayzo/arabic/number'
import { sanitizeNumericPaste } from '@hayzo/headless/numeric-input'
import { useSite, type Bi } from '../prefs'
import { Canonical, PlainField, Samples } from '../ui/kit'
import { T, Verbatim } from '../ui/text'
import { Headline } from '../headline/Headline'
import { DisplayRecord } from './DisplayRecord'
import { ThreeWays } from './ThreeWays'

const MESSY = '\u200fالإجمالي: ١٬٢٥٠٫٥٠ ر.س '

/** Reads a pasted amount the way a field does: take the number out of its label, then parse it exactly. */
export function readPasted(text: string) {
  const paste = sanitizeNumericPaste(text, 'number')
  const source = paste.rejected || paste.magnitudeWord ? text : paste.inserted
  // Pinned: in Egypt and Saudi Arabia the comma groups thousands. Without a pin a comma is reported as ambiguous.
  return { paste, result: parseNumber(source, { groupSeparator: ',' }) }
}

function cleaned(text: string): Bi[] {
  const { paste, result } = readPasted(text)
  const out: Bi[] = []
  if (paste.bidiControls) out.push({ ar: 'علامات اتجاه خفية', en: 'invisible direction marks' })
  if (paste.leading.trim() || paste.trailing.trim()) out.push({ ar: 'النص المحيط بالرقم', en: 'text around the number' })
  if (paste.trimmed) out.push({ ar: 'مسافات في الأطراف', en: 'outer spaces' })
  const steps: Partial<Record<NumberParseStep['kind'], Bi>> = {
    digits: { ar: 'أرقام غير لاتينية حُوّلت', en: 'non-Latin digits converted' },
    grouping: { ar: 'فواصل الآلاف', en: 'thousands separators' },
  }
  for (const step of result.steps) {
    const label = steps[step.kind]
    if (label) out.push(label)
  }
  if (result.steps.some((s) => s.kind === 'decimal' && s.detail === 'arabic')) out.push({ ar: 'الفاصلة العشرية العربية', en: 'the Arabic decimal mark' })
  return out
}

const TYPED = '١٬٢٥٠٫٥٠'

function HeroDemo({ text, setText }: { text: string; setText: (text: string) => void }) {
  const { prefs, t } = useSite()
  const { result } = readPasted(text)
  const notes = cleaned(text)
  const naive = String(parseFloat(text))
  return (
    <div className="hzs-heroDemo" data-ground="1">
      <PlainField label={{ ar: 'اكتب مبلغًا كما يكتبه الناس', en: 'Type an amount the way people do' }} value={text} onValue={setText} inputMode="decimal" dir="auto" className="hzs-big" />
      <Samples values={[TYPED, '1,250.50', { value: MESSY, show: { ar: 'نص ملصوق من محادثة', en: 'Text pasted from a chat' } }, '٥٠-']} onPick={setText} />
      <dl className="hzs-verdict" aria-live="polite">
        <div data-side="ours" data-ground="2">
          <dt><T text={{ ar: 'القيمة المخزّنة', en: 'Stored value' }} /></dt>
          <dd key={result.canonical} className="hzs-lands"><Canonical value={result.canonical} /></dd>
          <dd className="hzs-hint">
            {result.error ? <bdi>{describeNumberError(result.error, { language: prefs.language, numerals: prefs.numerals }).message}</bdi>
              : result.value ? <><T text={{ ar: 'تُعرض: ', en: 'Shown as: ' }} /><bdi dir="ltr" className="hzs-num">{formatNumber(result.value, { numerals: prefs.numerals })}</bdi></>
              : t({ ar: 'الفارغ يبقى فارغًا، وليس صفرًا.', en: 'Empty stays empty; it is not zero.' })}
          </dd>
        </div>
        <div data-side="naive">
          <dt><code dir="ltr">parseFloat</code></dt>
          <dd><code dir="ltr" className="hzs-canonical" data-wrong={naive !== result.canonical && Number(naive) !== Number(result.canonical ?? NaN) || undefined}>{naive}</code></dd>
          <dd className="hzs-hint"><T text={{ ar: 'النتيجة الفعلية لهذا النص نفسه.', en: 'The actual result for the same text.' }} /></dd>
        </div>
      </dl>
      <p className="hzs-cleaned">
        <span><T text={{ ar: 'ما نُظّف: ', en: 'Cleaned: ' }} /></span>
        {notes.length && !result.error ? notes.map(t).join(t({ ar: '، ', en: ', ' })) : t({ ar: 'لا شيء', en: 'nothing' })}
      </p>
      <details className="hzs-raw"><summary><T text={{ ar: 'النص كما وصل', en: 'The text as received' }} /></summary><Verbatim text={text} /></details>
    </div>
  )
}

/**
 * The hero is the mark at the size of the screen: a rectangle cut in the golden ratio, again and again, until a small
 * empty space is left. On arrival each block covers the rest and then gives way to the next one (`hzs-yield`).
 */
export function Hero() {
  const [text, setText] = useState(TYPED)
  const { result } = readPasted(text)
  return (
    <>
      <section className="hzs-hero" aria-labelledby="hzs-title">
        <div className="hzs-hero__big" data-ground="0">
          <h1 id="hzs-title">
            <span className="hzs-sr">hayzoUI — <T text={{ ar: 'لكلّ منتجٍ حيّزُه', en: 'A space of its own' }} /></span>
            <Headline />
          </h1>
        </div>
        <div className="hzs-hero__lede" data-ground="2"><p><T text={{ ar: 'بنية عربية للواجهات. محركات تقرأ الأرقام والمبالغ والهواتف والنص المختلط كما يكتبها الناس، ومكوّنات React فوقها. خذها كلها، أو خذ جزءًا واحدًا.', en: 'Arabic-native infrastructure for interfaces. Engines that read numbers, money, phones and mixed text the way people write them, with React components on top. Take all of it, or one piece.' }} /></p></div>
        <div className="hzs-hero__void">
          <a className="hzs-btn" data-kind="solid" href="#/site/blind-spots"><T text={{ ar: 'عرض المشكلات', en: 'See the problems' }} /></a>
          <a className="hzs-btn" href="#/site/engines"><T text={{ ar: 'عرض المحركات', en: 'See the engines' }} /></a>
        </div>
        <HeroDemo text={text} setText={setText} />
        <i className="hzs-yield" data-step="0" aria-hidden="true" /><i className="hzs-yield" data-step="1" aria-hidden="true" /><i className="hzs-yield" data-step="2" aria-hidden="true" />
      </section>
      <ThreeWays value={result.error ? null : result.value} canonical={result.canonical} />
      <div className="hzs-heroEnd">
        <DisplayRecord />
        <p className="hzs-maturity"><T text={{ ar: 'المرحلة: ألفا على الأكثر. ما بُني مُتحقَّق منه باختبارات الوحدات، لا بقارئ شاشة ولا على أجهزة. مصر والسعودية أولًا.', en: 'Stage: alpha at most. What exists is verified by unit tests, not with a screen reader or on devices. Egypt and Saudi Arabia first.' }} /></p>
      </div>
    </>
  )
}
