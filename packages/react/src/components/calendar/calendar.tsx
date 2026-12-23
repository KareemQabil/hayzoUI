/**
 * Calendar and RangeCalendar — atomic.calendar@0.1.0. Contract: ./contract.ts (CALENDAR_CONTRACT).
 * One month grid over a canonical ISO value, drawn in the Gregorian or the Umm al-Qura calendar. Everything it does
 * comes from useCalendar; this file is markup. Style: calendar.css through component tokens.
 *
 * Root passthrough: `ref`, `className`, `style`, `id`, `data-*` and other DOM attributes reach the root.
 */
import { useId, type ReactNode, type Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/calendar/calendar.css'
import { useCalendar, type UseCalendarOptions, type UseCalendarRangeOptions, type UseCalendarSingleOptions } from './use-calendar'

interface CalendarOwnProps {
  /** What is being picked («تاريخ التسليم»). The accessible name of the calendar; it is not drawn. */
  label: string
  /** Mark the focused day with `data-autofocus`, so a dialog or popover that opens around it starts there. */
  autoFocusDay?: boolean
  ref?: Ref<HTMLDivElement>
}

/** `dir`, `lang` and the like come from the scope; the hook's own overrides are for use without one. */
type FromScope = 'mode' | 'locale' | 'direction' | 'numerals' | 'region'
type SingleOptions = Omit<UseCalendarSingleOptions, FromScope>
type RangeOptions = Omit<UseCalendarRangeOptions, FromScope>

export type CalendarProps = CalendarOwnProps & SingleOptions & RootDomProps<'div', CalendarOwnProps & SingleOptions>
export type RangeCalendarProps = CalendarOwnProps & RangeOptions & RootDomProps<'div', CalendarOwnProps & RangeOptions>

/** Pick one day. `value` is a Gregorian ISO date or `null`, whatever calendar is on display. */
export function Calendar(props: CalendarProps) {
  return <Month {...props} mode="single" />
}

/** Pick a first and a last day. `value` is `{ start, end }` or `null`; half a range is never emitted. */
export function RangeCalendar(props: RangeCalendarProps) {
  return <Month {...props} mode="range" />
}

type MonthProps = CalendarOwnProps & UseCalendarOptions & RootDomProps<'div', CalendarOwnProps & RangeOptions>

function Month(props: MonthProps) {
  const { direction } = useExperience()
  const hintId = `hz-${useId().replace(/:/g, '')}-hint`
  const {
    label, autoFocusDay = false, ref,
    mode, value, defaultValue, onValueChange, calendar, defaultCalendar, onCalendarChange, calendars, min, max, isDateUnavailable,
    rangeSpansUnavailable, dualDisplay, disabled, readOnly, labels, firstDayOfWeek, weekend, today, onPick,
    ...rest
  } = props as MonthProps & UseCalendarRangeOptions
  const cal = useCalendar({ mode, value, defaultValue, onValueChange, calendar, defaultCalendar, onCalendarChange, calendars, min, max, isDateUnavailable, rangeSpansUnavailable, dualDisplay, disabled, readOnly, labels, firstDayOfWeek, weekend, today, onPick } as UseCalendarOptions)

  return (
    <div
      {...rest}
      ref={ref}
      data-hz="calendar"
      data-mode={mode}
      data-dual={dualDisplay ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      data-readonly={readOnly ? '' : undefined}
      role="group"
      aria-label={label}
    >
      {cal.calendars.length > 1 ? (
        <div data-slot="switcher" role="group" aria-label={cal.labels.calendars}>
          {cal.calendars.map((id) => (
            <button key={id} data-slot="switch" {...cal.getCalendarProps(id)}>
              {id === 'gregory' ? cal.labels.gregorian : cal.labels.hijri}
            </button>
          ))}
        </div>
      ) : null}

      <div data-slot="navigation">
        <button data-slot="page" {...cal.getPreviousProps()}>
          <Chevron toward={direction === 'rtl' ? 'right' : 'left'} />
        </button>
        <span data-slot="heading">
          <Select {...cal.getMonthSelectProps()} choices={cal.months} />
          <Select {...cal.getYearSelectProps()} choices={cal.years} />
        </span>
        <button data-slot="page" {...cal.getNextProps()}>
          <Chevron toward={direction === 'rtl' ? 'left' : 'right'} />
        </button>
      </div>
      {cal.secondaryHeading === null ? null : <p data-slot="secondary-heading">{cal.secondaryHeading}</p>}
      {/* The month changed: said for people who cannot see the grid move. */}
      <VisuallyHidden role="status">{cal.heading}</VisuallyHidden>

      <div data-slot="weeks">
        <table data-slot="grid" {...cal.getGridProps()} aria-describedby={mode === 'range' ? hintId : undefined}>
          <thead>
            <tr>
              {cal.weekdays.map((day) => (
                <th key={day.id} data-slot="weekday" scope="col" data-weekend={day.weekend ? '' : undefined} aria-label={day.name}>
                  {day.narrow}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cal.weeks.map((week) => (
              <tr key={week[0]?.iso}>
                {week.map((day) => (
                  <td key={day.iso} data-slot="day" {...cal.getCellProps(day)} data-autofocus={autoFocusDay && day.focused && day.inMonth ? '' : undefined}>
                    {day.inMonth ? <span data-slot="day-number">{day.text}</span> : null}
                    {day.secondaryText === null ? null : <span data-slot="secondary-day">{day.secondaryText}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mode === 'range' ? <Note slot="hint" id={hintId}>{cal.pending ? cal.labels.pickEnd : cal.labels.pickStart}</Note> : null}
      {cal.valueOutOfRange ? <Note slot="notice">{cal.labels.outOfRange}</Note> : null}
    </div>
  )
}

function Note({ slot, id, children }: { slot: string; id?: string; children: ReactNode }) {
  return <p data-slot={slot} id={id} role="status">{children}</p>
}

type SelectProps = ReturnType<ReturnType<typeof useCalendar>['getMonthSelectProps']> & { choices: ReadonlyArray<{ value: number; label: string; disabled: boolean }> }

/** A native select: the platform's own list, keyboard and touch picker, with nothing to re-implement. */
function Select({ choices, ...props }: SelectProps) {
  return (
    <span data-slot="select">
      <select {...props}>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value} disabled={choice.disabled}>
            {choice.label}
          </option>
        ))}
      </select>
      <svg data-slot="select-icon" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
        <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

function Chevron({ toward }: { toward: 'left' | 'right' }) {
  return (
    <svg data-slot="page-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d={toward === 'left' ? 'M12 5 7 10l5 5' : 'M8 5l5 5-5 5'} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
