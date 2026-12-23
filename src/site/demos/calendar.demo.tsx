import { useRef, useState, type KeyboardEvent } from 'react'
import { eraName, monthName, weekdayNames, weekInfo } from '@hayzo/arabic/date'
import { calendarKeyAction, calendarReducer, calendarView, createCalendarState, type CalendarAction, type CalendarConfig } from '@hayzo/headless/calendar'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, Segmented } from '../ui/kit'
import { T } from '../ui/text'
import { DateCell } from '../sections/DateCell'

export const code = `import { monthGrid } from '@hayzo/headless/calendar'

monthGrid({ date: '2026-12-23', calendar: 'islamic-umalqura' }).weeks
// each cell: { iso, day, inMonth, weekday }; iso is always Gregorian`

export default function CalendarDemo() {
  const { prefs, locale, dir, n, t } = useSite()
  const [region, setRegion] = useState<'EG' | 'SA'>('EG')
  const week = weekInfo(region)
  const config: CalendarConfig = { today: '2026-12-23', calendar: prefs.calendar, firstDayOfWeek: week.supported ? week.firstDay : 'sat', min: '2026-01-01', max: '2027-12-31' }
  const [state, setState] = useState(() => createCalendarState(config, { value: '2026-12-23' }))
  const view = calendarView(state, config)
  const names = weekdayNames(locale, 'short')
  const grid = useRef<HTMLTableElement>(null)
  const send = (action: CalendarAction) => {
    const next = calendarReducer(state, action, config)
    setState(next)
    return next
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const action = calendarKeyAction({ key: event.key, shift: event.shiftKey, ctrl: event.ctrlKey, meta: event.metaKey, alt: event.altKey }, { dir })
    if (!action) return
    event.preventDefault()
    const next = send(action)
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-iso="${next.focused}"]`)?.focus())
  }
  const title = `${monthName(view.month, prefs.calendar, locale)} ${n(view.year).replace(/[,\u202f]/g, '')} ${prefs.calendar === 'gregory' ? '' : eraName(prefs.calendar, locale)}`
  return (
    <>
      <Segmented showLabel label={{ ar: 'بداية الأسبوع بحسب', en: 'Week starts as in' }} value={region} onChange={setRegion} options={[{ value: 'EG', label: t({ ar: 'مصر', en: 'Egypt' }) }, { value: 'SA', label: t({ ar: 'السعودية', en: 'Saudi Arabia' }) }]} />
      <div className="hzs-cal">
        <div className="hzs-cal__head">
          <button type="button" className="hzs-chip" onClick={() => send({ type: 'page', months: -1 })}><T text={{ ar: 'السابق', en: 'Previous' }} /></button>
          <strong aria-live="polite">{title}</strong>
          <button type="button" className="hzs-chip" onClick={() => send({ type: 'page', months: 1 })}><T text={{ ar: 'التالي', en: 'Next' }} /></button>
        </div>
        <table role="grid" ref={grid} aria-label={title} onKeyDown={onKeyDown}>
          <thead><tr>{view.weekdays.map((d) => <th key={d} scope="col">{names[d]}</th>)}</tr></thead>
          <tbody>{view.weeks.map((cells) => (
            <tr key={cells[0]!.iso}>{cells.map((c) => (
              <td key={c.iso} role="gridcell" aria-selected={c.selected}>
                <button type="button" data-iso={c.iso} tabIndex={c.focused ? 0 : -1} data-out={!c.inMonth || undefined} data-selected={c.selected || undefined} disabled={!c.selectable} onClick={() => send({ type: 'select', date: c.iso })}>{n(c.day)}</button>
              </td>
            ))}</tr>
          ))}</tbody>
        </table>
      </div>
      <Facts live>
        <Fact label={{ ar: 'المخزّن', en: 'Stored' }} strong><Canonical value={state.value} /></Fact>
        {state.value ? <Fact label={{ ar: 'المعروض', en: 'Shown' }}><DateCell iso={state.value} /></Fact> : null}
      </Facts>
      <p className="hzs-hint"><T text={{ ar: 'زر التقويم في أعلى الصفحة يبدّل الشبكة بين الميلادي وأم القرى، ولا يغيّر القيمة.', en: 'The calendar switch at the top changes the grid between Gregorian and Umm al-Qura. The value does not change.' }} /></p>
    </>
  )
}
