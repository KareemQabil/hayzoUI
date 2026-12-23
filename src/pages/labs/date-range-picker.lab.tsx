import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import type { CalendarDateRange } from '@hayzo/react/components/calendar'
import { DateRangePicker } from '@hayzo/react/components/date-range-picker'

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  const [leave, setLeave] = useState<CalendarDateRange | null>({ start: '2026-12-07', end: '2026-12-12' })
  return (
    <div style={{ display: 'grid', gap: 32, maxInlineSize: 560 }}>
      <div>
        <DateRangePicker
          label={ar ? 'فترة الإجازة' : 'Leave'}
          value={leave}
          onValueChange={setLeave}
          today="2026-12-23"
          calendars={['gregory', 'islamic-umalqura']}
          presets={[
            { label: ar ? 'ديسمبر' : 'December', value: { start: '2026-12-01', end: '2026-12-31' } },
            { label: ar ? 'الربع الأول ٢٠٢٧' : 'Q1 2027', value: { start: '2027-01-01', end: '2027-03-31' } },
          ]}
        />
        <code dir="ltr">{leave ? `${leave.start} / ${leave.end}` : 'null'}</code>
      </div>
      <DateRangePicker label={ar ? 'مدة العقد' : 'Contract term'} required dualDisplay defaultCalendar="islamic-umalqura" defaultValue={{ start: '2026-06-16', end: '2027-06-05' }} description={ar ? 'تُحسب المدة من يوم البداية إلى يوم النهاية، وكلاهما داخل فيها.' : 'Both the first and the last day are included.'} />
      <DateRangePicker label={ar ? 'مدة العرض' : 'Offer period'} defaultValue={{ start: '2026-11-01', end: '2026-11-07' }} error={ar ? 'العرض يتداخل مع عرض آخر.' : 'This period overlaps another offer.'} />
      <DateRangePicker label={ar ? 'السنة المالية' : 'Fiscal year'} defaultValue={{ start: '2026-01-01', end: '2026-12-31' }} disabled />
    </div>
  )
}

export const lab = { id: 'date-range-picker', title: { ar: 'منتقي المدة', en: 'Date range picker' }, component: Lab }
