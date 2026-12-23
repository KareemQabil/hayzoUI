import { useState } from 'react'
import { controlClipping, safeLineHeight } from '@hayzo/styles/typography'
import { useSite } from '../prefs'
import { Badge, Canonical, Fact, Facts, Segmented } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { safeLineHeight } from '@hayzo/styles/typography'

safeLineHeight('IBM Plex Sans Arabic')
safeLineHeight('IBM Plex Sans Arabic', { tashkeel: true })`

/** Measured fonts that this page already loads, so the picture is the real font. */
const FONTS = ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro'] as const
const SIZE = 32

export default function TypographyDemo() {
  const { n, t } = useSite()
  const [font, setFont] = useState<(typeof FONTS)[number]>('Noto Naskh Arabic')
  const [marks, setMarks] = useState<'yes' | 'no'>('yes')
  const [height, setHeight] = useState(1.2)
  const tashkeel = marks === 'yes'
  const safe = safeLineHeight(font, { tashkeel })
  const { verdict } = controlClipping(font, { heightPx: height * SIZE, fontSizePx: SIZE, tashkeel })
  const line = (lineHeight: number) => <span lang="ar" dir="rtl" className="hzs-clip" style={{ fontFamily: `'${font}'`, fontSize: SIZE, lineHeight, inlineSize: 'fit-content' }}>{tashkeel ? 'مُؤَسَّسَةٌ تُقَدِّرُ الْقِيمَةَ' : 'مؤسسة تقدّر القيمة'}</span>
  return (
    <>
      <Segmented showLabel label={{ ar: 'الخط', en: 'Font' }} value={font} onChange={setFont} options={FONTS.map((f) => ({ value: f, label: <bdi>{f}</bdi> }))} />
      <Segmented showLabel label={{ ar: 'التشكيل', en: 'Tashkeel' }} value={marks} onChange={setMarks} options={[{ value: 'yes', label: t({ ar: 'كامل', en: 'Full' }) }, { value: 'no', label: t({ ar: 'بلا', en: 'None' }) }]} />
      <label className="hzs-field"><span><T text={{ ar: 'ارتفاع السطر', en: 'Line height' }} /> <output className="hzs-num">{n(height)}</output></span><input type="range" min={1} max={2.6} step={0.05} value={height} onChange={(e) => setHeight(Number(e.target.value))} /></label>
      <Facts live>
        <Fact label={{ ar: 'بالارتفاع المختار', en: 'At the chosen height' }}>{line(height)} <Badge tone={verdict === 'fits' ? 'good' : verdict === 'tight' ? 'warn' : 'bad'}><T text={{ fits: { ar: 'يتسع', en: 'Fits' }, tight: { ar: 'على الحد', en: 'Borderline' }, clips: { ar: 'يُقصّ', en: 'Clips' } }[verdict]} /></Badge></Fact>
        <Fact label={{ ar: 'بالارتفاع الآمن', en: 'At the safe height' }}>{line(safe)}</Fact>
        <Fact label={{ ar: 'المحسوب من قياسات الخط', en: 'From the font’s metrics' }} strong><Canonical value={String(safe)} /></Fact>
      </Facts>
    </>
  )
}
