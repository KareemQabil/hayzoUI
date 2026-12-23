/** The drawn lockups from design/brand, one file per form and ground. The words are shapes, not type. */
import arDay from '../../../design/brand/lockup-horizontal-ar-light.svg'
import arNight from '../../../design/brand/lockup-horizontal-ar-dark.svg'
import latinDay from '../../../design/brand/lockup-horizontal-latin-light.svg'
import latinNight from '../../../design/brand/lockup-horizontal-latin-dark.svg'
import bilingualDay from '../../../design/brand/lockup-horizontal-bilingual-light.svg'
import bilingualNight from '../../../design/brand/lockup-horizontal-bilingual-dark.svg'
import { useSite } from '../prefs'

const FILES = { ar: { light: arDay, dark: arNight }, latin: { light: latinDay, dark: latinNight }, bilingual: { light: bilingualDay, dark: bilingualNight } }

export function Logo({ form }: { form: keyof typeof FILES }) {
  const { prefs, t } = useSite()
  return <img className="hzs-logo" src={FILES[form][prefs.appearance]} alt={t({ ar: 'حيّز', en: 'hayzo' })} />
}
