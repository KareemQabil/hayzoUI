/** The drawn lockups from design/brand, one file per form and ground. The words are shapes, not type. */
import arDay from '../../../design/brand/lockup-horizontal-ar-light.svg'
import arNight from '../../../design/brand/lockup-horizontal-ar-dark.svg'
import latinDay from '../../../design/brand/lockup-horizontal-latin-light.svg'
import latinNight from '../../../design/brand/lockup-horizontal-latin-dark.svg'
import bilingualDay from '../../../design/brand/lockup-horizontal-bilingual-light.svg'
import bilingualNight from '../../../design/brand/lockup-horizontal-bilingual-dark.svg'
import { useSite } from '../prefs'

const FILES = { ar: { light: arDay, dark: arNight }, latin: { light: latinDay, dark: latinNight }, bilingual: { light: bilingualDay, dark: bilingualNight } }

/** `ground` names the ground the logo stands on when that is not the page itself. */
export function Logo({ form, ground }: { form: keyof typeof FILES; ground?: 'light' | 'dark' }) {
  const { prefs, t } = useSite()
  return <img className="hzs-logo" src={FILES[form][ground ?? prefs.appearance]} alt={t({ ar: 'حيّز', en: 'hayzo' })} />
}
