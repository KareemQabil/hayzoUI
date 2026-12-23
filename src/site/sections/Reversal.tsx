/** Problem D11 at full size: the groups of one phone number, drawn in the order the library computes for the separator. */
import { useEffect, useState } from 'react'
import { reorderVisual, resolveLevels } from '@hayzo/arabic/bidi'
import { parsePhone } from '@hayzo/arabic/phone'
import { useSite } from '../prefs'
import { Canonical, Segmented } from '../ui/kit'
import { useSeen, useTrading } from '../ui/motion'
import { T } from '../ui/text'

const GROUPS = ['٠١٠', '١٢٣٤', '٥٦٧٨'] as const
const SEPARATORS = { space: ' ', nbsp: '\u00a0' } as const
type Separator = keyof typeof SEPARATORS

/** The groups from the left edge to the right edge, as a browser draws them in a line of direction `base`. */
export function drawnOrder(separator: string, base: 'rtl' | 'ltr'): string[] {
  const text = GROUPS.join(separator)
  const { logicalToVisual } = reorderVisual(text, resolveLevels(text, base))
  return [...GROUPS].sort((a, b) => logicalToVisual[text.indexOf(a)]! - logicalToVisual[text.indexOf(b)]!)
}

export function Reversal() {
  const { dir, motion, t } = useSite()
  const [separator, setSeparator] = useState<Separator>('space')
  const [touched, setTouched] = useState(false)
  const [stage, seen] = useSeen<HTMLDivElement>(0.8)
  const order = drawnOrder(SEPARATORS[separator], dir)
  const row = useTrading<HTMLDivElement>(order.join(), motion === 'full')
  // Shown broken first, then repaired once. After that it only moves when asked.
  useEffect(() => {
    if (!seen || touched || motion !== 'full') return
    const timer = setTimeout(() => setSeparator('nbsp'), 1100)
    return () => clearTimeout(timer)
  }, [seen, touched, motion])
  return (
    <div className="hzs-rev" ref={stage}>
      <div ref={row} className="hzs-rev__row" dir="ltr" role="img" aria-label={t({ ar: 'ما يظهر على الشاشة، من اليسار: ', en: 'What the screen shows, from the left: ' }) + order.join(' ')}>
        {order.map((g) => <span key={g} data-move={g} data-ground="2" data-verbatim="" style={{ flexGrow: g.length }}>{g}</span>)}
      </div>
      <div className="hzs-rev__foot">
        <Segmented showLabel label={{ ar: 'ما يفصل بين المجموعات', en: 'What separates the groups' }} value={separator} onChange={(v) => { setTouched(true); setSeparator(v) }} options={[{ value: 'space', label: t({ ar: 'مسافة عادية', en: 'Ordinary space' }) }, { value: 'nbsp', label: t({ ar: 'مسافة غير فاصلة', en: 'No-break space' }) }]} />
        <p aria-live="polite"><T text={separator === 'space'
          ? { ar: 'رقم الهاتف سليم في قاعدة البيانات، والشاشة تعكس مجموعاته. السبب مسافة عادية `U+0020`.', en: 'The phone number is fine in the database, and the screen reverses its groups. The cause is an ordinary space, `U+0020`.' }
          : { ar: 'المسافة `U+00A0` تُبقي كل مجموعة في مكانها. القيمة المخزّنة لم تتغيّر.', en: 'With `U+00A0` every group keeps its place. The stored value has not changed.' }} /></p>
        <p className="hzs-rev__stored"><T text={{ ar: 'المخزّن', en: 'Stored' }} /> <Canonical value={parsePhone(GROUPS.join(' '), { region: 'EG' }).e164} /></p>
      </div>
    </div>
  )
}
