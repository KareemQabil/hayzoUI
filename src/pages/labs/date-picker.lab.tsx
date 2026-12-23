import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { DatePicker } from '@hayzo/react/components/date-picker'

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  const [day, setDay] = useState<string | null>('2026-12-16')
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(17rem, 1fr))', gap: 24 }}>
      <div>
        <DatePicker label={ar ? 'تاريخ التسليم' : 'Delivery date'} value={day} onValueChange={setDay} calendars={['gregory', 'islamic-umalqura']} dualDisplay />
        <code dir="ltr">{day ?? 'null'}</code>
      </div>
      <DatePicker label={ar ? 'موعد الزيارة' : 'Visit'} description={ar ? 'من ٨ ديسمبر ٢٠٢٦ إلى ٢٠ يناير ٢٠٢٧.' : 'From December 8, 2026 to January 20, 2027.'} min="2026-12-08" max="2027-01-20" today="2026-12-23" required />
      <DatePicker label={ar ? 'تاريخ العقد (هجري)' : 'Contract date (Hijri)'} defaultCalendar="islamic-umalqura" defaultValue="2026-12-16" />
      <DatePicker label={ar ? 'موعد التركيب' : 'Installation'} defaultValue="2026-12-16" error={ar ? 'لا توجد سيارة متاحة في هذا اليوم.' : 'No van is free on this day.'} />
      <DatePicker label={ar ? 'تاريخ التسجيل' : 'Registered on'} defaultValue="2026-01-05" disabled />
    </div>
  )
}

export const lab = { id: 'date-picker', title: { ar: 'منتقي التاريخ', en: 'Date picker' }, component: Lab }
