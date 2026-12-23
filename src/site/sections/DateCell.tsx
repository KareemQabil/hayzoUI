import { lazy, Suspense } from 'react'
import { useSite } from '../prefs'
import { DemoBoundary } from '../ui/kit'

// The Umm al-Qura table is not needed for the first paint: the stored date stands in until it arrives.
const Shown = lazy(async () => {
  const { formatDate } = await import('@hayzo/arabic/date')
  return {
    default: function Shown({ iso }: { iso: string }) {
      const { prefs, locale } = useSite()
      return <>{formatDate(iso, { calendar: prefs.calendar, numerals: prefs.numerals, locale })}</>
    },
  }
})

export function DateCell({ iso }: { iso: string }) {
  const stored = <code dir="ltr" className="hzs-num">{iso}</code>
  return (
    <DemoBoundary name="@hayzo/arabic/date">
      <Suspense fallback={stored}><Shown iso={iso} /></Suspense>
    </DemoBoundary>
  )
}
