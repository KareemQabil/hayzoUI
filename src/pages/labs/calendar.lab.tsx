import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { Calendar, RangeCalendar, type CalendarDateRange } from '@hayzo/react/components/calendar'

/** Fridays are closed, so the lab always shows unavailable days whatever month is open. */
const closedOnFriday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 5

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  const [day, setDay] = useState<string | null>('2026-12-16')
  const [stay, setStay] = useState<CalendarDateRange | null>({ start: '2026-12-07', end: '2026-12-12' })
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'start' }}>
      <figure style={{ margin: 0 }}>
        <Calendar label={ar ? 'تاريخ التسليم' : 'Delivery date'} value={day} onValueChange={setDay} today="2026-12-23" calendars={['gregory', 'islamic-umalqura']} />
        <figcaption><code dir="ltr">{day ?? 'null'}</code></figcaption>
      </figure>
      <Calendar label={ar ? 'موعد المراجعة' : 'Review date'} defaultCalendar="islamic-umalqura" defaultValue="2026-12-16" today="2026-12-23" dualDisplay />
      <figure style={{ margin: 0 }}>
        <RangeCalendar label={ar ? 'مدة الإقامة' : 'Stay'} value={stay} onValueChange={setStay} today="2026-12-23" />
        <figcaption><code dir="ltr">{stay ? `${stay.start} / ${stay.end}` : 'null'}</code></figcaption>
      </figure>
      <Calendar label={ar ? 'موعد العيادة' : 'Clinic appointment'} today="2026-12-23" min="2026-12-08" max="2027-01-20" isDateUnavailable={closedOnFriday} />
      <Calendar label={ar ? 'وثيقة قديمة' : 'Old document'} defaultCalendar="islamic-umalqura" defaultValue="1850-01-01" today="2026-12-23" />
      <Calendar label={ar ? 'مغلق' : 'Closed'} defaultValue="2026-12-16" today="2026-12-23" disabled />
    </div>
  )
}

export const lab = { id: 'calendar', title: { ar: 'التقويم', en: 'Calendar' }, component: Lab }
