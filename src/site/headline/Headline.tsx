/** The hero line as drawn outlines: no font to wait for, and the dots and vowels are pieces of their own. */
import { useSite } from '../prefs'
import { OUTLINES } from './outlines'

export function Headline() {
  const { prefs } = useSite()
  const { height, body, marks } = OUTLINES[prefs.language]
  return (
    <svg className="hzs-headline" viewBox={`0 0 1000 ${height}`} aria-hidden="true" focusable="false">
      {body.map((d, i) => <path key={i} d={d} />)}
      {marks.flat().map((d, i) => <path key={i} d={d} data-mark="" style={{ '--i': i } as React.CSSProperties} />)}
    </svg>
  )
}
