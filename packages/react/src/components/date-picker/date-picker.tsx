/**
 * DatePicker — atomic.date-picker@0.1.0. Contract: ./contract.ts (DATE_PICKER_CONTRACT).
 * A DateField with a button that opens a Calendar. Both edit one Gregorian ISO value and share one display calendar.
 *
 * Root passthrough is DateField's: `className`, `style`, `id`, `data-*` and handlers reach its root, `aria-*` its
 * group, other attributes its parts; `ref` is the first part.
 */
import type { KeyboardEvent } from 'react'
import type { CalendarId } from '@hayzo/arabic/date'
import { pickLabels } from '../../internal/locale'
import { composeEventHandlers } from '../../internal/props'
import { useControllableState } from '../../platform/controllable'
import { useExperience } from '../../platform/experience'
import { Button } from '../button'
import { Calendar, type CalendarLabels } from '../calendar'
import { useDateEnvironment, type DateEnvironmentOptions } from '../calendar/date-environment'
import { DateField, type DateFieldIssue, type DateFieldLabels, type DateFieldProps, type DateFieldSource } from '../date-field'
import { CalendarPopup, opensCalendar, type CalendarPopupReason } from './calendar-popup'

export interface DatePickerLabels {
  open: string
  dialog: string
  today: string
  clear: string
}

export const DATE_PICKER_LABELS: { readonly ar: DatePickerLabels; readonly en: DatePickerLabels } = {
  ar: { open: 'فتح التقويم', dialog: 'اختيار تاريخ', today: 'تاريخ اليوم', clear: 'مسح' },
  en: { open: 'Open calendar', dialog: 'Choose a date', today: 'Today', clear: 'Clear' },
}

export interface DatePickerChangeDetails {
  source: DateFieldSource | 'calendar' | 'today' | 'clear'
  calendar: CalendarId
  issue: DateFieldIssue | null
}

export type DatePickerOpenReason = CalendarPopupReason | 'today' | 'clear'

type FromField = Omit<DateFieldProps, 'onValueChange' | 'labels' | 'suffix'>

export type DatePickerProps = FromField &
  Pick<DateEnvironmentOptions, 'firstDayOfWeek' | 'weekend'> & {
    /** Called with a Gregorian ISO date or `null`, whatever calendar it was typed or picked in. */
    onValueChange?: (value: string | null, details: DatePickerChangeDetails) => void
    open?: boolean
    defaultOpen?: boolean
    onOpenChange?: (open: boolean, details: { reason: DatePickerOpenReason }) => void
    /** Strings of the picker, its field and its calendar, in one table. */
    labels?: Partial<DatePickerLabels> & { field?: Partial<DateFieldLabels>; calendar?: Partial<CalendarLabels> }
  }

export function DatePicker({ value: valueProp, defaultValue = null, onValueChange, calendar: calendarProp, defaultCalendar, onCalendarChange, calendars, open: openProp, defaultOpen = false, onOpenChange, firstDayOfWeek, weekend, today, labels, label, min, max, isDateUnavailable, dualDisplay, required, disabled = false, readOnly = false, onKeyDown, ...rest }: DatePickerProps) {
  const { locale } = useExperience()
  const env = useDateEnvironment({ firstDayOfWeek, weekend, today })
  const text = { ...pickLabels(locale, DATE_PICKER_LABELS), ...labels }
  const [value, setValue] = useControllableState<string | null, DatePickerChangeDetails>(valueProp, defaultValue, onValueChange)
  const [calendar, setCalendar] = useControllableState<CalendarId>(calendarProp, defaultCalendar ?? env.calendar, onCalendarChange && ((next) => onCalendarChange(next)))
  const [open, setOpen] = useControllableState<boolean, { reason: DatePickerOpenReason }>(openProp, defaultOpen, onOpenChange)
  const shared = { calendar, onCalendarChange: (next: CalendarId) => setCalendar(next, undefined), calendars, min, max, isDateUnavailable, today }

  const pick = (next: string | null, source: 'today' | 'clear') => {
    if (next !== value) setValue(next, { source, calendar, issue: null })
    setOpen(false, { reason: source })
  }
  const todayIsOpen = !(min && env.today < min) && !(max && env.today > max) && !isDateUnavailable?.(env.today)

  return (
    <DateField
      {...rest}
      {...shared}
      label={label}
      value={value}
      onValueChange={setValue}
      dualDisplay={dualDisplay}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      labels={labels?.field}
      onKeyDown={composeEventHandlers(onKeyDown, (event: KeyboardEvent<HTMLInputElement>) => {
        if (!opensCalendar(event) || disabled || readOnly || open) return
        event.preventDefault()
        setOpen(true, { reason: 'keyboard' })
      })}
      suffix={
        <CalendarPopup
          open={open}
          onOpenChange={setOpen}
          openLabel={text.open}
          fieldLabel={label}
          dialogLabel={text.dialog}
          disabled={disabled || readOnly}
          footer={
            <>
              <Button size="sm" variant="ghost" disabled={!todayIsOpen} onPress={() => pick(env.today, 'today')}>{text.today}</Button>
              {required || value === null ? null : <Button size="sm" variant="ghost" tone="neutral" onPress={() => pick(null, 'clear')}>{text.clear}</Button>}
            </>
          }
        >
          <Calendar
            {...shared}
            label={typeof label === 'string' ? label : text.dialog}
            value={value}
            onValueChange={(next) => setValue(next, { source: 'calendar', calendar, issue: null })}
            onPick={() => setOpen(false, { reason: 'select' })}
            dualDisplay={dualDisplay}
            firstDayOfWeek={env.firstDayOfWeek}
            weekend={env.weekend}
            labels={labels?.calendar}
            autoFocusDay
          />
        </CalendarPopup>
      }
    />
  )
}
