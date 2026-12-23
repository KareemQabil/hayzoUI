/**
 * useCalendar — everything a month grid needs, without a line of markup.
 *
 *   const cal = useCalendar({ defaultValue: '2026-12-23' })
 *   <table {...cal.getGridProps()}>… <td {...cal.getCellProps(cell)}>{cell.text}</td> …</table>
 *
 * Layout, moves, selection, ranges and limits come from @hayzo/headless/calendar; dates and names from
 * @hayzo/arabic/date. This file owns what those cannot: React state, DOM focus and ARIA.
 *
 * The value is a canonical Gregorian ISO date (or a pair). The calendar is a view: switching it changes the grid,
 * the names and what "next month" means, never the value and never `onValueChange`.
 */
import { useCallback, useLayoutEffect, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from 'react'
import { compareDates, daysInMonth, eraName, fromCalendarDate, isIsoDate, monthName, toCalendarDate, weekdayNames, type CalendarId, type IsoDate, type Weekday } from '@hayzo/arabic/date'
import { calendarCellState, calendarKeyAction, calendarReducer, calendarView, calendarViewRange, createCalendarState, type CalendarAction, type CalendarCell, type CalendarCellState, type CalendarConfig, type CalendarState } from '@hayzo/headless/calendar'
import { keyInputFromEvent } from '@hayzo/headless/keyboard'
import { listSeparator, pickLabels } from '../../internal/locale'
import { warnOnce } from '../../internal/warn-once'
import { useControllableState } from '../../platform/controllable'
import { dateDigits, monthHeading, otherCalendar, spokenDate, useDateEnvironment, type DateEnvironment, type DateEnvironmentOptions } from './date-environment'

/** A pair of canonical dates, both included. `null` stands for "no range"; half a range is never a value. */
export interface CalendarDateRange {
  start: string
  end: string
}

export interface CalendarLabels {
  previousMonth: string
  nextMonth: string
  month: string
  year: string
  /** Name of the group of buttons that switches calendars. */
  calendars: string
  gregorian: string
  hijri: string
  /** Said after the date of the current day. */
  today: string
  unavailable: string
  rangeStart: string
  rangeEnd: string
  /** Shown under a range calendar before the first and the second pick. */
  pickStart: string
  pickEnd: string
  /** Shown when the selected date has no counterpart in the calendar on display. */
  outOfRange: string
}

export const CALENDAR_LABELS: { readonly ar: CalendarLabels; readonly en: CalendarLabels } = {
  ar: {
    previousMonth: 'الشهر السابق',
    nextMonth: 'الشهر التالي',
    month: 'الشهر',
    year: 'السنة',
    calendars: 'نوع التقويم',
    gregorian: 'ميلادي',
    hijri: 'هجري',
    today: 'تاريخ اليوم',
    unavailable: 'غير متاح',
    rangeStart: 'بداية المدة',
    rangeEnd: 'نهاية المدة',
    pickStart: 'اختيار تاريخ البداية',
    pickEnd: 'اختيار تاريخ النهاية',
    outOfRange: 'التاريخ المختار خارج جدول تقويم أم القرى، ولا يظهر إلا بالتقويم الميلادي.',
  },
  en: {
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    month: 'Month',
    year: 'Year',
    calendars: 'Calendar type',
    gregorian: 'Gregorian',
    hijri: 'Hijri',
    today: 'today',
    unavailable: 'not available',
    rangeStart: 'start of range',
    rangeEnd: 'end of range',
    pickStart: 'Choose a start date',
    pickEnd: 'Choose an end date',
    outOfRange: 'The selected date is outside the Umm al-Qura table and can only be shown in the Gregorian calendar.',
  },
}

/** Options shared by the single and the range calendar. */
export interface CalendarViewOptions extends DateEnvironmentOptions {
  /** Controlled display calendar. Default: the scope's, else Gregorian. */
  calendar?: CalendarId
  /** Uncontrolled starting calendar. */
  defaultCalendar?: CalendarId
  onCalendarChange?: (calendar: CalendarId) => void
  /** Calendars the user may switch between. With two of them a switcher is shown. Default: only the current one. */
  calendars?: readonly CalendarId[]
  /** Earliest and latest selectable date, ISO, included. */
  min?: string | null
  max?: string | null
  /** Days that cannot be picked (holidays, booked days). Must be pure and cheap: it runs for every visible day. */
  isDateUnavailable?: (date: string) => boolean
  /** Also show the other calendar: its day number in every cell, and its months under the heading. */
  dualDisplay?: boolean
  disabled?: boolean
  /** The month can be changed, the value cannot. */
  readOnly?: boolean
  /** A day (or the second day of a range) was picked, also when the value stays the same. A popup closes on this. */
  onPick?: () => void
  labels?: Partial<CalendarLabels>
}

export interface UseCalendarSingleOptions extends CalendarViewOptions {
  mode?: 'single'
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null, details: { calendar: CalendarId }) => void
}

export interface UseCalendarRangeOptions extends CalendarViewOptions {
  mode: 'range'
  value?: CalendarDateRange | null
  defaultValue?: CalendarDateRange | null
  /** Called once per finished range, never with half of one. */
  onValueChange?: (value: CalendarDateRange | null, details: { calendar: CalendarId }) => void
  /** Let a range run over unavailable days. Default: it stops before the first one. */
  rangeSpansUnavailable?: boolean
}

export type UseCalendarOptions = UseCalendarSingleOptions | UseCalendarRangeOptions

/** One day, ready to render. */
export interface CalendarDay extends CalendarCell, CalendarCellState {
  /** The day number in the display calendar and digits. */
  text: string
  /** The day number in the other calendar; only with `dualDisplay`, `null` when that calendar has no data. */
  secondaryText: string | null
}

export interface CalendarChoice {
  value: number
  label: string
  disabled: boolean
}

type Stored = string | CalendarDateRange | null
type Details = { calendar: CalendarId }

/** How many years the year list reaches on each side of the visible one. */
const YEARS_BACK = 100
const YEARS_AHEAD = 30

const everyDay = () => true

/** A stored value as the engine takes it. Anything that is not a real ISO date is reported and shown as empty. */
function readValue(value: Stored, range: boolean): Stored {
  if (value === null) return null
  const ok = range ? typeof value === 'object' && isIsoDate(value.start) && isIsoDate(value.end) : isIsoDate(value)
  if (ok) return value
  warnOnce(`[hz] Calendar: ${JSON.stringify(value)} is not a ${range ? '{ start, end } pair of dates' : 'date'} in the form YYYY-MM-DD, so nothing is selected. Pass a real Gregorian date such as "2026-12-23", or null. | القيمة ليست تاريخًا بالصيغة YYYY-MM-DD، فلا شيء محدَّد.`)
  return null
}

const keyOf = (value: Stored): string => (value === null ? '' : typeof value === 'string' ? value : `${value.start}/${value.end}`)

/** Limits the engine can use, or none (`closed`) when they leave no day at all in this calendar. */
function readLimits(calendar: CalendarId, min: string | null | undefined, max: string | null | undefined): { min: IsoDate | null; max: IsoDate | null; closed: boolean } {
  const read = (limit: string | null | undefined, name: string): IsoDate | null => {
    if (limit === null || limit === undefined) return null
    if (isIsoDate(limit)) return limit
    warnOnce(`[hz] Calendar: ${name}=${JSON.stringify(limit)} is not a date in the form YYYY-MM-DD, so it is ignored. | الحد ${name} ليس تاريخًا بالصيغة YYYY-MM-DD، فلا يُطبَّق.`)
    return null
  }
  const view = calendarViewRange(calendar)
  const lower = read(min, 'min')
  const upper = read(max, 'max')
  const from = lower !== null && compareDates(lower, view.min) > 0 ? lower : view.min
  const to = upper !== null && compareDates(upper, view.max) < 0 ? upper : view.max
  if (compareDates(from, to) <= 0) return { min: lower, max: upper, closed: false }
  if (lower !== null && upper !== null && compareDates(lower, upper) > 0) warnOnce(`[hz] Calendar: min (${lower}) is after max (${upper}), so no day can be selected. Swap them. | الحد الأدنى بعد الحد الأقصى، فلا يمكن اختيار أي يوم.`)
  return { min: null, max: null, closed: true }
}

/** First and last day of a month, or `null` for a month the calendar cannot show. */
function monthSpan(calendar: CalendarId, year: number, month: number): { first: IsoDate; last: IsoDate } | null {
  const view = calendarViewRange(calendar)
  const length = daysInMonth(calendar, year, month)
  if (length === null) return null
  const first = fromCalendarDate({ calendar, year, month, day: 1 })
  const last = fromCalendarDate({ calendar, year, month, day: length })
  if (!first.ok || !last.ok || first.value < view.min || last.value > view.max) return null
  return { first: first.value, last: last.value }
}

export function useCalendar(options: UseCalendarOptions = {}) {
  const env = useDateEnvironment(options)
  const { disabled = false, readOnly = false, dualDisplay = false } = options
  const range = options.mode === 'range'
  const labels: CalendarLabels = { ...pickLabels(env.locale, CALENDAR_LABELS), ...options.labels }

  const [calendar, setCalendar] = useControllableState<CalendarId>(options.calendar, options.defaultCalendar ?? env.calendar, options.onCalendarChange && ((next) => options.onCalendarChange?.(next)))
  const calendars = options.calendars ?? [calendar]

  const emit = options.onValueChange as ((value: Stored, details: Details) => void) | undefined
  const [raw, setRaw] = useControllableState<Stored, Details>(options.value, options.defaultValue ?? null, emit)
  const value = readValue(raw, range)

  const limits = readLimits(calendar, options.min, options.max)
  const config: CalendarConfig = {
    today: env.today,
    mode: range ? 'range' : 'single',
    calendar,
    firstDayOfWeek: env.firstDayOfWeek,
    weekend: env.weekend,
    min: limits.min,
    max: limits.max,
    isDateUnavailable: limits.closed ? everyDay : options.isDateUnavailable,
    rangeSpansUnavailable: options.mode === 'range' && options.rangeSpansUnavailable === true,
  }

  // The engine state holds focus, the visible month and a pending range. The value in it always follows the
  // controllable value: `seen` is the last one it was brought in line with, so a parent that keeps its old value
  // after a change wins, and a value that did not change never moves the visible month.
  const seed = (): CalendarState => createCalendarState(config, range ? { range: value as CalendarDateRange | null } : { value: value as string | null })
  const [stored, setStored] = useState(seed)
  const [seen, setSeen] = useState(() => keyOf(value))
  let state = stored
  if (seen !== keyOf(value)) {
    state = calendarReducer(state, range ? { type: 'setRange', range: value as CalendarDateRange | null } : { type: 'setValue', value: value as string | null }, config)
    setSeen(keyOf(value))
    setStored(state)
  }

  const grid = useRef<HTMLElement | null>(null)
  const wantsFocus = useRef(false)
  const gridRef = useCallback((node: HTMLElement | null) => void (grid.current = node), [])
  useLayoutEffect(() => {
    if (!wantsFocus.current) return
    wantsFocus.current = false
    grid.current?.querySelector<HTMLElement>('[data-date][tabindex="0"]')?.focus()
  })

  const send = (action: CalendarAction): CalendarState => {
    const next = calendarReducer(state, action, config)
    const picked: Stored = range ? next.range : next.value
    setStored(next)
    if (keyOf(picked) !== keyOf(range ? state.range : state.value)) {
      setSeen(keyOf(picked))
      setRaw(picked, { calendar })
    }
    return next
  }
  const select = (date: string = state.focused): void => {
    if (disabled || readOnly || !calendarCellState(state, config, date).selectable) return
    if (send({ type: 'select', date }).anchor === null) options.onPick?.()
  }

  const view = calendarView(state, config)
  const other = otherCalendar(calendar)
  const weeks: CalendarDay[][] = view.weeks.map((week) =>
    week.map((cell) => {
      const secondary = dualDisplay && cell.inMonth ? toCalendarDate(cell.iso, other) : null
      return { ...cell, text: dateDigits(cell.day, env), secondaryText: secondary?.ok ? dateDigits(secondary.value.day, env) : null }
    }),
  )

  const names = { wide: weekdayNames(env.locale, 'wide'), short: weekdayNames(env.locale, 'short'), narrow: weekdayNames(env.locale, 'narrow') }
  const heading = monthHeading(view.year, view.month, calendar, env)
  const openMonth = (year: number, month: number): boolean => {
    const span = monthSpan(calendar, year, month)
    return span !== null && !limits.closed && !(limits.min !== null && span.last < limits.min) && !(limits.max !== null && span.first > limits.max)
  }
  const step = (months: 1 | -1) => {
    const index = view.year * 12 + view.month - 1 + months
    return openMonth(Math.floor(index / 12), (((index % 12) + 12) % 12) + 1)
  }

  const bounds = calendarViewRange(calendar)
  const yearOf = (iso: string): number | null => {
    const date = toCalendarDate(iso, calendar)
    return date.ok ? date.value.year : null
  }
  const firstYear = Math.max(bounds.firstMonth.year, view.year - YEARS_BACK, (limits.min && yearOf(limits.min)) ?? 0)
  const lastYear = Math.min(bounds.lastMonth.year, view.year + YEARS_AHEAD, (limits.max && yearOf(limits.max)) ?? Infinity)
  const years: CalendarChoice[] = []
  for (let year = Math.min(firstYear, view.year); year <= Math.max(lastYear, view.year); year++) {
    years.push({ value: year, label: calendar === 'gregory' ? dateDigits(year, env) : `${dateDigits(year, env)} ${eraName(calendar, env.locale)}`, disabled: false })
  }
  const months: CalendarChoice[] = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: monthName(i + 1, calendar, env.locale), disabled: i + 1 !== view.month && !openMonth(view.year, i + 1) }))

  // The first and the last month of the Umm al-Qura table have no grid (the days around them are outside it), so a
  // date there cannot be shown either.
  const isShown = (iso: string) => toCalendarDate(iso, calendar).ok && (calendar === 'gregory' || (iso >= bounds.min && iso <= bounds.max))
  const hidden = value !== null && (typeof value === 'string' ? !isShown(value) : !isShown(value.start) || !isShown(value.end))

  const separator = listSeparator(env.locale)
  const describeDay = (day: CalendarDay): string => {
    const said = [spokenDate(day.iso, calendar, env)]
    if (day.secondaryText !== null) said.push(spokenDate(day.iso, other, env))
    if (day.today) said.push(labels.today)
    if (range && day.rangeStart) said.push(labels.rangeStart)
    if (range && day.rangeEnd && !day.pending) said.push(labels.rangeEnd)
    if (day.unavailable) said.push(labels.unavailable)
    return said.join(separator)
  }

  return {
    /** Weeks of the visible month; every day carries its state and its text. */
    weeks,
    year: view.year,
    month: view.month,
    /** «رجب ١٤٤٨ هـ» */
    heading,
    /** The months of the other calendar that the visible month touches; `null` without `dualDisplay`. */
    secondaryHeading: dualDisplay ? secondaryHeading(view.first, view.last, other, env) : null,
    /** Column headers, first day of the week first. */
    weekdays: view.weekdays.map((id): { id: Weekday; name: string; short: string; narrow: string; weekend: boolean } => ({ id, name: names.wide[id], short: names.short[id], narrow: names.narrow[id], weekend: env.weekend.includes(id) })),
    months,
    years,
    calendar,
    calendars,
    labels,
    environment: env,
    /** Range mode: the first end is picked and the second is awaited. */
    pending: state.anchor !== null,
    /** The selected date cannot be shown in this calendar; say so (`labels.outOfRange`) instead of approximating. */
    valueOutOfRange: hidden,
    /** The day that Tab reaches. */
    focusedDate: state.focused,
    setCalendar: (next: CalendarId) => setCalendar(next, undefined),
    /** Forget a half-picked range. */
    cancelRange: () => void send({ type: 'cancelRange' }),
    select,

    getGridProps: () => ({
      ref: gridRef,
      role: 'grid' as const,
      'aria-label': heading,
      'aria-multiselectable': range ? (true as const) : undefined,
      'aria-readonly': readOnly ? (true as const) : undefined,
      'aria-disabled': disabled ? (true as const) : undefined,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (event.defaultPrevented || disabled) return
        if (event.key === 'Escape' && state.anchor !== null) {
          event.preventDefault() // the popup around the calendar stays open: Escape gives up the half-picked range first
          send({ type: 'cancelRange' })
          return
        }
        const action = calendarKeyAction(keyInputFromEvent(event), { dir: env.direction })
        if (action === null) return
        event.preventDefault()
        // The day under the focus, which is not the roving one after a click on a day that cannot be picked.
        if (action.type === 'select') select((event.target as HTMLElement).closest('[data-date]')?.getAttribute('data-date') ?? undefined)
        // A move that goes nowhere renders nothing, so it must not leave a focus request for some later render.
        else wantsFocus.current = send(action) !== state
      },
      onPointerLeave: () => {
        if (state.hovered !== null) send({ type: 'hover', date: null })
      },
      onFocus: (event: FocusEvent<HTMLElement>) => {
        const date = event.target.getAttribute('data-date')
        if (date !== null && date !== state.focused && !disabled) send({ type: 'focus', date })
      },
    }),

    getCellProps: (day: CalendarDay) => {
      if (!day.inMonth) return { role: 'gridcell' as const, 'data-outside': '' }
      const flag = (on: boolean) => (on ? '' : undefined)
      return {
        role: 'gridcell' as const,
        'data-date': day.iso,
        tabIndex: day.focused && !disabled ? 0 : -1,
        'aria-label': describeDay(day),
        'aria-selected': day.selected || (range && day.inRange) ? (true as const) : undefined,
        'aria-current': day.today ? ('date' as const) : undefined,
        'aria-disabled': day.selectable && !disabled ? undefined : (true as const),
        'data-selected': flag(day.selected),
        'data-in-range': flag(range && day.inRange),
        'data-range-start': flag(range && day.rangeStart),
        'data-range-end': flag(range && day.rangeEnd),
        'data-range-anchor': flag(day.pending),
        'data-today': flag(day.today),
        'data-weekend': flag(day.weekend),
        'data-disabled': flag(day.disabled),
        'data-unavailable': flag(day.unavailable),
        onClick: () => {
          if (day.selectable) select(day.iso)
        },
        onPointerEnter: () => {
          if (state.anchor !== null) send({ type: 'hover', date: day.iso })
        },
      }
    },

    getPreviousProps: () => pageProps(labels.previousMonth, step(-1), () => send({ type: 'page', months: -1 })),
    getNextProps: () => pageProps(labels.nextMonth, step(1), () => send({ type: 'page', months: 1 })),

    getMonthSelectProps: () => ({
      'aria-label': labels.month,
      value: view.month,
      disabled,
      onChange: (event: ChangeEvent<HTMLSelectElement>) => void send({ type: 'show', year: view.year, month: Number(event.target.value) }),
    }),
    getYearSelectProps: () => ({
      'aria-label': labels.year,
      value: view.year,
      disabled,
      onChange: (event: ChangeEvent<HTMLSelectElement>) => void send({ type: 'show', year: Number(event.target.value), month: view.month }),
    }),
    getCalendarProps: (id: CalendarId) => ({
      type: 'button' as const,
      'aria-pressed': id === calendar,
      disabled,
      onClick: () => setCalendar(id, undefined),
    }),
  }

  /** `aria-disabled`, not `disabled`: a button that switched itself off under the pointer would drop the focus. */
  function pageProps(label: string, enabled: boolean, onClick: () => void) {
    const on = enabled && !disabled
    return { type: 'button' as const, 'aria-label': label, 'aria-disabled': on ? undefined : (true as const), onClick: on ? onClick : undefined }
  }
}

function secondaryHeading(first: IsoDate, last: IsoDate, calendar: CalendarId, env: DateEnvironment): string | null {
  const ends = [toCalendarDate(first, calendar), toCalendarDate(last, calendar)].flatMap((d) => (d.ok ? [monthHeading(d.value.year, d.value.month, calendar, env)] : []))
  if (ends.length === 0) return null
  return [...new Set(ends)].join(' – ')
}

export type UseCalendarReturn = ReturnType<typeof useCalendar>
