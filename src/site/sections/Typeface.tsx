import { useState } from 'react'
import { useSite } from '../prefs'
import { repoFile } from '../routes'
import { PlainField, Segmented } from '../ui/kit'
import { T } from '../ui/text'

/** Made by `design/typeface/package.py`; both weights, for the desktop and for the web, with the licence. */
const FONT_ZIP = '/downloads/hayzo-display.zip'

export default function Typeface() {
  const { t } = useSite()
  const [text, setText] = useState<string | null>(null)
  const [weight, setWeight] = useState<'900' | '700'>('900')
  const shown = text ?? t({ ar: 'لكلّ منتجٍ حيّزُه ١٢٣', en: 'A space for every product 123' })
  return (
    <>
      <div className="hzs-type">
        <PlainField label={{ ar: 'اكتب كلمتك', en: 'Type your own words' }} value={shown} onValue={setText} dir="auto" />
        <Segmented label={{ ar: 'الوزن', en: 'Weight' }} showLabel value={weight} onChange={setWeight} options={[{ value: '900', label: <T text={{ ar: 'ثقيل', en: 'Black' }} /> }, { value: '700', label: <T text={{ ar: 'عريض', en: 'Bold' }} /> }]} />
      </div>
      <p className="hzs-type__show" dir="auto" data-verbatim="" style={{ fontWeight: weight }}>{shown}</p>
      <p className="hzs-links">
        <a className="hzs-btn" data-kind="solid" href={FONT_ZIP} download><T text={{ ar: 'تحميل الخط', en: 'Download the font' }} /></a>
        <a href={repoFile('design/typeface/README.md')}><T text={{ ar: 'دليل الخط وحدوده', en: 'The font’s guide and limits' }} /></a>
        <a href={repoFile('design/typeface/OFL.txt')}><T text={{ ar: 'الرخصة', en: 'Licence' }} /></a>
      </p>
    </>
  )
}
