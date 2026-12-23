import { useState } from 'react'
import { prepareForDumbDisplay } from '@hayzo/arabic/shaping'
import { useSite } from '../prefs'
import { Fact, Facts, PlainField, Samples } from '../ui/kit'
import { codePoints } from '../ui/text'

export const code = `import { prepareForDumbDisplay } from '@hayzo/arabic/shaping'

printer.write(prepareForDumbDisplay('الإجمالي: 150', 'rtl'))
// for thermal printers and displays with no Arabic support`

/** A device that draws one character per cell, left to right, and knows nothing about Arabic. */
function Receipt({ text }: { text: string }) {
  return <span className="hzs-receipt" dir="ltr" data-verbatim="" lang="ar">{Array.from(text).map((ch, i) => <span key={i} dir="ltr">{ch === ' ' ? '\u00a0' : ch}</span>)}</span>
}

export default function ShapingDemo() {
  const { t } = useSite()
  const [text, setText] = useState('الإجمالي: 150')
  const out = prepareForDumbDisplay(text, 'rtl')
  return (
    <>
      <PlainField label={{ ar: 'سطر الإيصال', en: 'Receipt line' }} hint={{ ar: 'للأجهزة القديمة فقط. المتصفحات والهواتف تشكّل العربية بنفسها.', en: 'For legacy devices only. Browsers and phones shape Arabic themselves.' }} value={text} onValue={setText} dir="rtl" />
      <Samples values={['الإجمالي: 150', 'شكرًا لزيارتكم', 'لا يُستبدل بعد 14 يومًا']} onPick={setText} />
      <Facts live>
        <Fact label={{ ar: 'جهاز بلا دعم، دون المحرك', en: 'Dumb device, without the engine' }}><Receipt text={text} /></Fact>
        <Fact label={{ ar: 'الجهاز نفسه، مع المحرك', en: 'Same device, with the engine' }} strong><Receipt text={out} /></Fact>
        <Fact label={{ ar: 'أول المحارف المرسلة', en: 'First characters sent' }}><code dir="ltr" className="hzs-points" aria-label={t({ ar: 'نقاط الترميز', en: 'Code points' })}>{codePoints(Array.from(out).slice(0, 8).join(''))}</code></Fact>
      </Facts>
    </>
  )
}
