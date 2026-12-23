import { useState } from 'react'
import { useSite } from '../prefs'
import { SECTIONS } from '../sections/registry'
import { Segmented } from './kit'
import { T } from './text'
import { Logo } from './Logo'

/** The page demonstrates its own claims from here: every control changes the display of the whole page, live. */
export function ControlBar() {
  const { prefs, setPrefs, systemStill, t } = useSite()
  const [open, setOpen] = useState(false)
  return (
    <header className="hzs-bar" data-open={open || undefined}>
      <a className="hzs-bar__home" href="#/" aria-label={t({ ar: 'hayzoUI — الصفحة الرئيسية', en: 'hayzoUI — home' })}><Logo form={prefs.language === 'ar' ? 'ar' : 'latin'} /></a>
      <nav className="hzs-bar__nav" aria-label={t({ ar: 'أقسام الصفحة', en: 'Page sections' })}>
        {SECTIONS.map((s) => (s.nav ? <a key={s.id} href={'#/site/' + s.id}><T text={s.nav} /></a> : null))}
      </nav>
      <button type="button" className="hzs-bar__toggle" aria-expanded={open} aria-controls="hzs-controls" onClick={() => setOpen(!open)}><T text={{ ar: 'العرض', en: 'Display' }} /></button>
      <div className="hzs-bar__controls" id="hzs-controls" role="group" aria-label={t({ ar: 'خيارات العرض', en: 'Display options' })}>
        <Segmented label={{ ar: 'اللغة', en: 'Language' }} value={prefs.language} onChange={(language) => setPrefs({ language })} options={[{ value: 'ar', label: <span lang="ar">ع</span>, name: { ar: 'العربية', en: 'Arabic' } }, { value: 'en', label: <span lang="en">En</span>, name: { ar: 'الإنجليزية', en: 'English' } }]} />
        <Segmented label={{ ar: 'الأرقام', en: 'Numerals' }} value={prefs.numerals} onChange={(numerals) => setPrefs({ numerals })} options={[{ value: 'arab', label: <span data-verbatim="">١٢٣</span>, name: { ar: 'أرقام عربية مشرقية', en: 'Arabic-Indic numerals' } }, { value: 'latn', label: <span data-verbatim="">123</span>, name: { ar: 'أرقام لاتينية', en: 'Latin numerals' } }]} />
        <Segmented label={{ ar: 'التقويم', en: 'Calendar' }} value={prefs.calendar} onChange={(calendar) => setPrefs({ calendar })} options={[{ value: 'gregory', label: t({ ar: 'ميلادي', en: 'Gregorian' }) }, { value: 'islamic-umalqura', label: t({ ar: 'أم القرى', en: 'Umm al-Qura' }) }]} />
        <Segmented label={{ ar: 'المظهر', en: 'Appearance' }} value={prefs.appearance} onChange={(appearance) => setPrefs({ appearance })} options={[{ value: 'light', label: t({ ar: 'فاتح', en: 'Light' }) }, { value: 'dark', label: t({ ar: 'داكن', en: 'Dark' }) }]} />
        <Segmented label={{ ar: 'الكثافة', en: 'Density' }} value={prefs.density} onChange={(density) => setPrefs({ density })} options={[{ value: 'comfortable', label: t({ ar: 'مريحة', en: 'Roomy' }) }, { value: 'compact', label: t({ ar: 'متراصّة', en: 'Compact' }) }]} />
        {/* Nothing to choose when the system already asks for stillness. */}
        {systemStill ? null : <button type="button" className="hzs-still" aria-pressed={prefs.motion === 'reduced'} aria-label={t({ ar: 'إيقاف الحركة', en: 'Stop the motion' })} title={t({ ar: 'إيقاف الحركة', en: 'Stop the motion' })} onClick={() => setPrefs({ motion: prefs.motion === 'full' ? 'reduced' : 'full' })} />}
      </div>
    </header>
  )
}
