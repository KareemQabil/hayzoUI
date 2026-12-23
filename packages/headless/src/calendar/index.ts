/**
 * Headless core — calendar: month grid and date-picker state over canonical ISO dates.
 *
 *   import { monthGrid } from '@hayzo/headless/calendar'
 *   monthGrid({ year: 2026, month: 11 }).weeks   // rows of 7 cells: { iso, day, inMonth, weekday, … }
 *
 * Rules
 *   - The value is always an ISO `YYYY-MM-DD` string (or a pair of them). The calendar — Gregorian or
 *     Umm al-Qura — is a VIEW: it decides which days share a grid and what "next month" means, never the value.
 *   - Pure: no DOM, no timers, no clock. "Today" is injected. Direction is a parameter of the key map only.
 *   - Moves never land outside min/max or on an unavailable day; where they land instead is defined (see
 *     `calendarReducer`). A reducer call that changes nothing returns the same state object.
 *   - Keys go through `@hayzo/headless/keyboard` (`gridKeyAction`), so RTL mirroring and modifier policy are the
 *     repo's single logical key model, not a second copy.
 */
import {
  addDays,
  calendarRange,
  compareDates,
  DateError,
  dateIssue,
  daysBetween,
  daysInMonth,
  endOfWeek,
  fromCalendarDate,
  isIsoDate,
  startOfWeek,
  toCalendarDate,
  tryAddDays,
  tryAddMonths,
  weekday,
  weekdayOffset,
  weekdayOrder,
  type CalendarId,
  type DateResult,
  type IsoDate,
  type Weekday,
} from '@hayzo/arabic/date'
import { gridKeyAction, isActivationKey, type Dir, type KeyInput } from '../keyboard'

export type { CalendarId, Dir, IsoDate, KeyInput, Weekday }

// ───────────────────────────────────────────────────────────────────────── month grid

export interface CalendarCell {
  /** The canonical date of the cell. */
  iso: IsoDate
  /** Year, month and day of the cell in the grid's calendar. */
  year: number
  month: number
  day: number
  /** False for the leading and trailing days that belong to the neighbouring months. */
  inMonth: boolean
  weekday: Weekday
}

export interface MonthGrid {
  calendar: CalendarId
  year: number
  month: number
  firstDayOfWeek: Weekday
  /** The seven column headers, in column order (column 0 is inline-start). */
  weekdays: Weekday[]
  /** Rows of exactly seven cells; four to six rows, or always six with `fixedWeeks`. */
  weeks: CalendarCell[][]
  /** First and last day of the month itself. */
  first: IsoDate
  last: IsoDate
  /** Days in the month. */
  days: number
}

export interface MonthGridOptions {
  /** The month to lay out, in `calendar`. Give `year` and `month`, or `date`. */
  year?: number
  month?: number
  /** Lay out the month that holds this date (a canonical `YYYY-MM-DD` string). */
  date?: string
  /** Default `gregory`. */
  calendar?: CalendarId
  /**
   * Default `sat` (Egypt). Saudi Arabia starts on `sun`. Take it from `weekInfo(region).firstDay` in
   * `@hayzo/arabic/date`; it is a regional fact, not something to hard-code.
   */
  firstDayOfWeek?: Weekday
  /** Always six rows, so the grid height does not change from month to month. Default `false`. */
  fixedWeeks?: boolean
}

interface YearMonth {
  year: number
  month: number
}

interface ViewBounds {
  /** First and last month a grid can be built for. */
  firstMonth: YearMonth
  lastMonth: YearMonth
  /** First day of `firstMonth` and last day of `lastMonth`. */
  min: IsoDate
  max: IsoDate
}

const viewCache = new Map<CalendarId, ViewBounds>()

function must(r: DateResult<IsoDate>): IsoDate {
  if (!r.ok) throw new DateError(r.error)
  return r.value
}

/**
 * The months a calendar can show as a grid. One month is held back at each end of the calendar's range so that
 * every leading and trailing cell is still a date the calendar can express:
 *   gregory           0001-02 … 9999-11
 *   islamic-umalqura  Safar 1300 … Dhu al-Qiʻdah 1600   (1882-12-12 … 2174-10-26)
 */
export function calendarViewRange(calendar: CalendarId = 'gregory'): ViewBounds {
  const cached = viewCache.get(calendar)
  if (cached) return cached
  const range = calendarRange(calendar)
  const firstMonth = Object.freeze({ year: range.firstYear, month: 2 })
  const lastMonth = Object.freeze({ year: range.lastYear, month: 11 })
  // Frozen: this object is cached and handed to every caller, and the reducer clamps against it.
  const bounds: ViewBounds = Object.freeze({
    firstMonth,
    lastMonth,
    min: must(fromCalendarDate({ calendar, ...firstMonth, day: 1 })),
    max: must(fromCalendarDate({ calendar, ...lastMonth, day: daysInMonth(calendar, lastMonth.year, lastMonth.month) as number })),
  })
  viewCache.set(calendar, bounds)
  return bounds
}

function monthIndex(m: YearMonth): number {
  return m.year * 12 + (m.month - 1)
}

function monthOfIndex(index: number): YearMonth {
  const year = Math.floor(index / 12)
  return { year, month: index - year * 12 + 1 }
}

function clampMonth(m: YearMonth, view: ViewBounds): YearMonth {
  const i = monthIndex(m)
  if (i < monthIndex(view.firstMonth)) return view.firstMonth
  if (i > monthIndex(view.lastMonth)) return view.lastMonth
  return m
}

/**
 * The weeks of one month.
 *
 *   monthGrid({ year: 2026, month: 11 })                                   // November 2026, weeks start Saturday
 *   monthGrid({ date: '2026-02-18', calendar: 'islamic-umalqura' })        // Ramadan 1447
 *   monthGrid({ year: 1447, month: 9, calendar: 'islamic-umalqura', firstDayOfWeek: 'sun' })
 *
 * Column 0 is the first day of the week (inline-start: the right-hand column in RTL). Throws `DateError`:
 * `invalid-month`, or `out-of-range` for a month outside `calendarViewRange(calendar)`.
 */
export function monthGrid(options: MonthGridOptions): MonthGrid {
  const calendar = options.calendar ?? 'gregory'
  const firstDayOfWeek = options.firstDayOfWeek ?? 'sat'
  const view = calendarViewRange(calendar)
  let target: YearMonth
  if (options.date !== undefined) {
    const d = toCalendarDate(options.date, calendar)
    if (!d.ok) throw new DateError(d.error)
    target = { year: d.value.year, month: d.value.month }
  } else {
    const { year, month } = options
    if (year === undefined || month === undefined) {
      throw new DateError(dateIssue('invalid-argument', { name: 'monthGrid options', value: 'no month', expected: '{ year, month } or { date }' }))
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new DateError(dateIssue('invalid-month', { month: Number.isFinite(month) ? month : null }))
    target = { year, month }
  }
  const index = monthIndex(target)
  if (!Number.isInteger(target.year) || index < monthIndex(view.firstMonth) || index > monthIndex(view.lastMonth)) {
    throw new DateError(dateIssue('out-of-range', { calendar, min: view.min, max: view.max, year: Number.isFinite(target.year) ? target.year : null, month: target.month }))
  }

  const days = daysInMonth(calendar, target.year, target.month) as number
  const first = must(fromCalendarDate({ calendar, ...target, day: 1 }))
  const last = addDays(first, days - 1)
  const lead = weekdayOffset(weekday(first), firstDayOfWeek)
  const rows = options.fixedWeeks ? 6 : Math.ceil((lead + days) / 7)
  const prev = monthOfIndex(index - 1)
  const next = monthOfIndex(index + 1)
  const prevDays = daysInMonth(calendar, prev.year, prev.month) as number
  const weekdays = weekdayOrder(firstDayOfWeek)

  const weeks: CalendarCell[][] = []
  for (let r = 0; r < rows; r++) {
    const row: CalendarCell[] = []
    for (let c = 0; c < 7; c++) {
      const offset = r * 7 + c - lead // days from the 1st of the month
      const iso = addDays(first, offset)
      const wd = weekdays[c] as Weekday
      if (offset < 0) row.push({ iso, year: prev.year, month: prev.month, day: prevDays + offset + 1, inMonth: false, weekday: wd })
      else if (offset >= days) row.push({ iso, year: next.year, month: next.month, day: offset - days + 1, inMonth: false, weekday: wd })
      else row.push({ iso, year: target.year, month: target.month, day: offset + 1, inMonth: true, weekday: wd })
    }
    weeks.push(row)
  }
  return { calendar, year: target.year, month: target.month, firstDayOfWeek, weekdays, weeks, first, last, days }
}

// ───────────────────────────────────────────────────────────────────────── date-picker state

export type CalendarMode = 'single' | 'range'

export interface DateRange {
  start: IsoDate
  end: IsoDate
}

export interface CalendarConfig {
  /**
   * Today's date, injected (the engine never reads a clock). Like every date this module accepts, a plain
   * canonical `YYYY-MM-DD` string; it is validated, and state fields come back typed as `IsoDate`.
   */
  today: string
  /** Default `single`. */
  mode?: CalendarMode
  /** The calendar the grid is drawn in. Default `gregory`. May change between calls; the value is unaffected. */
  calendar?: CalendarId
  /** Default `sat`. See `MonthGridOptions.firstDayOfWeek`. */
  firstDayOfWeek?: Weekday
  /** Earliest and latest selectable date (inclusive). `null` or absent: open. */
  min?: string | null
  max?: string | null
  /** Days that cannot be focused or selected (holidays, booked days). Must be pure and cheap. */
  isDateUnavailable?: (iso: IsoDate) => boolean
  /** Whether a range may contain unavailable days. Default `false`: the range stops before the first one. */
  rangeSpansUnavailable?: boolean
  /** Weekend days, only reported back by `calendarCellState` (styling). Not a restriction. */
  weekend?: readonly Weekday[]
}

export interface CalendarState {
  /** The calendar `visible` is expressed in. */
  calendar: CalendarId
  /** The one date that holds focus (roving tabindex). Always inside bounds and inside the visible month. */
  focused: IsoDate
  /** The month on screen, in `calendar`. */
  visible: YearMonth
  /** Single mode: the selected date. */
  value: IsoDate | null
  /** Range mode: the committed range (start ≤ end). */
  range: DateRange | null
  /** Range mode: the first end picked while the second is pending. */
  anchor: IsoDate | null
  /** Range mode: the date under the pointer while a range is pending. */
  hovered: IsoDate | null
}

export type CalendarMove =
  | 'prevDay'
  | 'nextDay'
  | 'prevWeek'
  | 'nextWeek'
  | 'prevMonth'
  | 'nextMonth'
  | 'prevYear'
  | 'nextYear'
  | 'weekStart'
  | 'weekEnd'
  | 'monthStart'
  | 'monthEnd'

export type CalendarAction =
  /** Keyboard navigation. */
  | { type: 'move'; move: CalendarMove }
  /** Put focus on a date (pointer down on a cell). Ignored when the date is not selectable. */
  | { type: 'focus'; date: string }
  /** Select a date; the focused date when `date` is absent (Enter / Space / click). */
  | { type: 'select'; date?: string }
  /** Pointer over a date, or `null` when it leaves the grid. Only kept while a range is pending. */
  | { type: 'hover'; date: string | null }
  /** Previous / next buttons: move by whole months of the view calendar (±1, ±12, …). */
  | { type: 'page'; months: number }
  /** Jump to a month of the view calendar (month and year pickers). */
  | { type: 'show'; year: number; month: number }
  /** Controlled sync of the single value. */
  | { type: 'setValue'; value: string | null }
  /** Controlled sync of the range. Start and end are put in order. */
  | { type: 'setRange'; range: { start: string; end: string } | null }
  /** Drop a pending range (Escape); the committed range is untouched. */
  | { type: 'cancelRange' }
  /** Clear the value, the range and any pending range. */
  | { type: 'clear' }

/** Days a move will look past an unavailable target before giving up. */
export const UNAVAILABLE_SCAN_LIMIT = 400
/** Longest stretch walked when a range is checked for unavailable days. */
export const RANGE_SCAN_LIMIT = 36600

interface Resolved {
  today: IsoDate
  mode: CalendarMode
  calendar: CalendarId
  firstDayOfWeek: Weekday
  lower: IsoDate
  upper: IsoDate
  view: ViewBounds
  unavailable: (iso: IsoDate) => boolean
  spans: boolean
  weekend: readonly Weekday[]
}

const never = (): boolean => false

function checkIso(value: unknown, name: string): IsoDate {
  if (!isIsoDate(value)) throw new DateError(dateIssue('invalid-iso', { value: String(value), name }))
  return value
}

function resolve(config: CalendarConfig): Resolved {
  const calendar = config.calendar ?? 'gregory'
  const view = calendarViewRange(calendar)
  const today = checkIso(config.today, 'today')
  let lower = view.min
  let upper = view.max
  if (config.min !== null && config.min !== undefined) {
    const min = checkIso(config.min, 'min')
    if (compareDates(min, lower) > 0) lower = min
  }
  if (config.max !== null && config.max !== undefined) {
    const max = checkIso(config.max, 'max')
    if (compareDates(max, upper) < 0) upper = max
  }
  if (compareDates(lower, upper) > 0) {
    throw new DateError(dateIssue('invalid-argument', { name: 'min/max', value: `${lower} … ${upper}`, expected: 'min on or before max, both inside the calendar view range' }))
  }
  const mode = config.mode ?? 'single'
  if (mode !== 'single' && mode !== 'range') {
    throw new DateError(dateIssue('invalid-argument', { name: 'mode', value: String(mode), expected: 'single | range' }))
  }
  return {
    today,
    mode,
    calendar,
    firstDayOfWeek: config.firstDayOfWeek ?? 'sat',
    lower,
    upper,
    view,
    unavailable: config.isDateUnavailable ?? never,
    spans: config.rangeSpansUnavailable === true,
    weekend: config.weekend ?? [],
  }
}

function clamp(date: IsoDate, cfg: Resolved): IsoDate {
  if (date < cfg.lower) return cfg.lower
  if (date > cfg.upper) return cfg.upper
  return date
}

function inBounds(date: IsoDate, cfg: Resolved): boolean {
  return date >= cfg.lower && date <= cfg.upper
}

function selectable(date: IsoDate, cfg: Resolved): boolean {
  return inBounds(date, cfg) && !cfg.unavailable(date)
}

/**
 * The first available day at or after `from` walking in `step` (±1), without leaving the bounds, passing `stop`
 * (exclusive) or looking further than UNAVAILABLE_SCAN_LIMIT days. `null` when there is none.
 */
function scan(from: IsoDate, step: 1 | -1, cfg: Resolved, stop: IsoDate | null): IsoDate | null {
  let date = from
  for (let i = 0; i <= UNAVAILABLE_SCAN_LIMIT; i++) {
    if (!inBounds(date, cfg)) return null
    if (stop !== null && date === stop) return null
    if (!cfg.unavailable(date)) return date
    const next = tryAddDays(date, step)
    if (!next.ok) return null
    date = next.value
  }
  return null
}

function monthOf(date: IsoDate, calendar: CalendarId): YearMonth {
  const d = toCalendarDate(date, calendar)
  if (!d.ok) throw new DateError(d.error)
  return { year: d.value.year, month: d.value.month }
}

function withFocus(state: CalendarState, focused: IsoDate, cfg: Resolved, patch: Partial<CalendarState> = {}): CalendarState {
  const visible = monthOf(focused, cfg.calendar)
  const sameVisible = visible.year === state.visible.year && visible.month === state.visible.month
  const next: CalendarState = { ...state, ...patch, calendar: cfg.calendar, focused, visible: sameVisible ? state.visible : visible }
  return same(state, next) ? state : next
}

function sameRange(a: DateRange | null, b: DateRange | null): boolean {
  return a === b || (a !== null && b !== null && a.start === b.start && a.end === b.end)
}

function same(a: CalendarState, b: CalendarState): boolean {
  return (
    a.calendar === b.calendar &&
    a.focused === b.focused &&
    a.visible.year === b.visible.year &&
    a.visible.month === b.visible.month &&
    a.value === b.value &&
    sameRange(a.range, b.range) &&
    a.anchor === b.anchor &&
    a.hovered === b.hovered
  )
}

/** A focusable date as close as possible to `wanted`: itself, else the next available day, else the previous one. */
function settle(wanted: IsoDate, cfg: Resolved): IsoDate {
  const start = clamp(wanted, cfg)
  return scan(start, 1, cfg, null) ?? scan(start, -1, cfg, null) ?? start
}

function ordered(a: IsoDate, b: IsoDate): DateRange {
  return a <= b ? { start: a, end: b } : { start: b, end: a }
}

/**
 * Where a range that starts at `anchor` may end when the user points at `wanted`: `wanted` itself (clamped to
 * the bounds), or — unless ranges may span unavailable days — the last day before the first unavailable one on
 * the way there.
 */
function rangeEnd(anchor: IsoDate, wanted: IsoDate, cfg: Resolved): IsoDate {
  const target = clamp(wanted, cfg)
  if (cfg.spans || cfg.unavailable === never) return target
  const distance = daysBetween(anchor, target)
  const step = distance < 0 ? -1 : 1
  const steps = Math.min(Math.abs(distance), RANGE_SCAN_LIMIT)
  let end = anchor
  for (let i = 0; i < steps; i++) {
    const next = addDays(end, step)
    if (cfg.unavailable(next)) break
    end = next
  }
  return end
}

/**
 * The initial state of a calendar.
 *
 *   const config = { today: '2026-12-23' }
 *   const state = createCalendarState(config)                       // focus on today, December 2026 visible
 *   createCalendarState(config, { value: '2026-11-11' })            // focus on the value
 *   createCalendarState({ ...config, mode: 'range' }, { range: { start: '2026-11-01', end: '2026-11-07' } })
 *
 * Focus starts on `init.focused`, else the value (or range start), else today — moved to the nearest focusable
 * day when that one is outside min/max or unavailable (next available first, then previous).
 */
export function createCalendarState(
  config: CalendarConfig,
  init: { value?: string | null; range?: { start: string; end: string } | null; focused?: string } = {},
): CalendarState {
  const cfg = resolve(config)
  const value = init.value === undefined || init.value === null ? null : checkIso(init.value, 'value')
  const range = init.range === undefined || init.range === null ? null : ordered(checkIso(init.range.start, 'range.start'), checkIso(init.range.end, 'range.end'))
  const wanted = init.focused !== undefined ? checkIso(init.focused, 'focused') : cfg.mode === 'range' ? (range?.start ?? cfg.today) : (value ?? cfg.today)
  const focused = settle(wanted, cfg)
  return { calendar: cfg.calendar, focused, visible: monthOf(focused, cfg.calendar), value, range, anchor: null, hovered: null }
}

const DIRECTION: Record<CalendarMove, 1 | -1> = {
  prevDay: -1,
  prevWeek: -1,
  prevMonth: -1,
  prevYear: -1,
  weekStart: -1,
  monthStart: -1,
  nextDay: 1,
  nextWeek: 1,
  nextMonth: 1,
  nextYear: 1,
  weekEnd: 1,
  monthEnd: 1,
}

/** The edge moves stay inside their week or month: when the edge is unavailable they stop short, they do not pass it. */
const BOUNDED: Partial<Record<CalendarMove, true>> = { weekStart: true, weekEnd: true, monthStart: true, monthEnd: true }

/** Moves that ask for a month: an unavailable target is replaced inside that month before anywhere else. */
const MONTHLY: Partial<Record<CalendarMove, true>> = { prevMonth: true, nextMonth: true, prevYear: true, nextYear: true }

function shiftMonths(from: IsoDate, months: number, cfg: Resolved): IsoDate {
  const r = tryAddMonths(from, months, { calendar: cfg.calendar, endOfMonth: 'clamp' })
  if (r.ok) return r.value
  return months < 0 ? cfg.lower : cfg.upper
}

function rawTarget(from: IsoDate, move: CalendarMove, cfg: Resolved): IsoDate {
  const days = (n: number): IsoDate => {
    const r = tryAddDays(from, n)
    return r.ok ? r.value : n < 0 ? cfg.lower : cfg.upper
  }
  switch (move) {
    case 'prevDay':
      return days(-1)
    case 'nextDay':
      return days(1)
    case 'prevWeek':
      return days(-7)
    case 'nextWeek':
      return days(7)
    case 'prevMonth':
      return shiftMonths(from, -1, cfg)
    case 'nextMonth':
      return shiftMonths(from, 1, cfg)
    case 'prevYear':
      return shiftMonths(from, -12, cfg)
    case 'nextYear':
      return shiftMonths(from, 12, cfg)
    case 'weekStart':
      return startOfWeek(from, cfg.firstDayOfWeek)
    case 'weekEnd':
      return endOfWeek(from, cfg.firstDayOfWeek)
    case 'monthStart': {
      const m = monthOf(from, cfg.calendar)
      return must(fromCalendarDate({ calendar: cfg.calendar, ...m, day: 1 }))
    }
    case 'monthEnd': {
      const m = monthOf(from, cfg.calendar)
      return must(fromCalendarDate({ calendar: cfg.calendar, ...m, day: daysInMonth(cfg.calendar, m.year, m.month) as number }))
    }
  }
}

/**
 * The available day nearest to `target` inside the month of the view calendar that holds it: first in the
 * direction of travel, then back toward the start — without reaching the start itself. `null` when that month
 * has no such day.
 */
function withinTargetMonth(from: IsoDate, target: IsoDate, direction: 1 | -1, cfg: Resolved): IsoDate | null {
  const m = monthOf(target, cfg.calendar)
  const first = must(fromCalendarDate({ calendar: cfg.calendar, ...m, day: 1 }))
  const last = must(fromCalendarDate({ calendar: cfg.calendar, ...m, day: daysInMonth(cfg.calendar, m.year, m.month) as number }))
  const walk = (step: 1 | -1, lo: IsoDate, hi: IsoDate): IsoDate | null => {
    let date = target
    while (date >= lo && date <= hi && inBounds(date, cfg)) {
      if (!cfg.unavailable(date)) return date
      const next = tryAddDays(date, step)
      if (!next.ok) return null
      date = next.value
    }
    return null
  }
  const onward = walk(direction, first, last)
  if (onward !== null) return onward
  // Coming back: stay on the far side of the start (the target always is; see `land`).
  if (direction === 1) return walk(-1, from >= first ? addDays(from, 1) : first, last)
  return walk(1, first, from <= last ? addDays(from, -1) : last)
}

/**
 * Where a move from `from` lands:
 *   1. the arithmetic target (months and years are counted in the view calendar; a shorter month clamps the day),
 *   2. clamped into [min, max] and the calendar's view range,
 *   3. if that day is unavailable:
 *      - month-sized moves (`monthly`: month, year, page, show) first take the nearest available day inside the
 *        target month — onward, then back — so that asking for a month shows that month and Page Down from the
 *        31st does not skip February because the 28th is closed;
 *      - then, like day and week moves, they keep going in the direction of travel to the next available day,
 *        and if there is none, come back toward the start;
 *      - edge moves (week/month start and end) only come back toward the start,
 *   4. if nothing is available: stay where you are.
 */
function land(from: IsoDate, wanted: IsoDate, direction: 1 | -1, bounded: boolean, cfg: Resolved, monthly = false): IsoDate {
  const target = clamp(wanted, cfg)
  if (target === from) return from
  if (!cfg.unavailable(target)) return target
  if (monthly && (direction === 1 ? target > from : target < from)) {
    const inMonth = withinTargetMonth(from, target, direction, cfg)
    if (inMonth !== null) return inMonth
  }
  if (!bounded) {
    const onward = scan(target, direction, cfg, null)
    if (onward !== null) return onward
  }
  // Coming back toward the start only makes sense while the target is still on the far side of it.
  const back = direction === 1 ? target > from : target < from
  return (back ? scan(target, direction === 1 ? -1 : 1, cfg, from) : null) ?? from
}

/** State brought in line with the current config: view calendar switched, focus back inside the bounds. */
function reconcile(state: CalendarState, cfg: Resolved): CalendarState {
  if (state.calendar === cfg.calendar && inBounds(state.focused, cfg)) return state
  return withFocus(state, settle(state.focused, cfg), cfg)
}

/**
 * The date-picker reducer. Pure: `(state, action, config) → state`, and the same object back when nothing changed.
 *
 * Selection
 *   single  `select` sets `value` (ignored for a date outside min/max or unavailable).
 *   range   the first `select` sets `anchor`; the committed `range` stays as it was until the second `select`,
 *           which commits `{ start, end }` in order and clears `anchor` and `hovered`. While the anchor is
 *           pending, `calendarPreviewRange` gives the range to paint (anchor → hovered, else anchor → focused).
 *           Unless `rangeSpansUnavailable`, the end stops before the first unavailable day after the anchor.
 *
 * Focus always ends on a selectable date inside the visible month; see `land` in the source for the exact rule
 * when a move meets min/max or an unavailable day.
 */
export function calendarReducer(state: CalendarState, action: CalendarAction, config: CalendarConfig): CalendarState {
  const cfg = resolve(config)
  const s = reconcile(state, cfg)
  switch (action.type) {
    case 'move': {
      // Own keys only: an inherited name ('toString', 'constructor') is an unknown move like any other.
      if (!Object.prototype.hasOwnProperty.call(DIRECTION, action.move)) return s
      const direction = DIRECTION[action.move]
      return withFocus(s, land(s.focused, rawTarget(s.focused, action.move, cfg), direction, BOUNDED[action.move] === true, cfg, MONTHLY[action.move] === true), cfg)
    }
    case 'page': {
      const months = Math.trunc(action.months)
      if (!Number.isFinite(months) || months === 0) return s
      return withFocus(s, land(s.focused, shiftMonths(s.focused, months, cfg), months < 0 ? -1 : 1, false, cfg, true), cfg)
    }
    case 'show': {
      if (!Number.isInteger(action.year) || !Number.isInteger(action.month) || action.month < 1 || action.month > 12) return s
      const m = clampMonth({ year: action.year, month: action.month }, cfg.view)
      const current = toCalendarDate(s.focused, cfg.calendar)
      const day = Math.min(current.ok ? current.value.day : 1, daysInMonth(cfg.calendar, m.year, m.month) as number)
      const wanted = must(fromCalendarDate({ calendar: cfg.calendar, ...m, day }))
      if (wanted === s.focused) return s
      return withFocus(s, land(s.focused, wanted, wanted < s.focused ? -1 : 1, false, cfg, true), cfg)
    }
    case 'focus': {
      if (!isIsoDate(action.date) || !selectable(action.date, cfg)) return s
      return withFocus(s, action.date, cfg)
    }
    case 'select': {
      const date = action.date ?? s.focused
      if (!isIsoDate(date) || !selectable(date, cfg)) return s
      if (cfg.mode === 'single') return withFocus(s, date, cfg, { value: date })
      if (s.anchor === null) return withFocus(s, date, cfg, { anchor: date, hovered: null })
      const end = rangeEnd(s.anchor, date, cfg)
      return withFocus(s, end, cfg, { range: ordered(s.anchor, end), anchor: null, hovered: null })
    }
    case 'hover': {
      const hovered = cfg.mode === 'range' && s.anchor !== null && action.date !== null && isIsoDate(action.date) && inBounds(action.date, cfg) ? action.date : null
      return hovered === s.hovered ? s : { ...s, hovered }
    }
    case 'setValue': {
      const value = action.value === null ? null : checkIso(action.value, 'value')
      if (value === null) return s.value === null ? s : { ...s, value: null }
      return withFocus(s, settle(value, cfg), cfg, { value })
    }
    case 'setRange': {
      if (action.range === null) return s.range === null && s.anchor === null && s.hovered === null ? s : { ...s, range: null, anchor: null, hovered: null }
      const range = ordered(checkIso(action.range.start, 'range.start'), checkIso(action.range.end, 'range.end'))
      return withFocus(s, settle(range.start, cfg), cfg, { range: sameRange(s.range, range) ? s.range : range, anchor: null, hovered: null })
    }
    case 'cancelRange':
      return s.anchor === null && s.hovered === null ? s : { ...s, anchor: null, hovered: null }
    case 'clear':
      return s.value === null && s.range === null && s.anchor === null && s.hovered === null ? s : { ...s, value: null, range: null, anchor: null, hovered: null }
    default:
      return s
  }
}

/** The grid of the visible month: `monthGrid` for `state.visible` with the config's calendar and week start. */
export function calendarGrid(state: CalendarState, config: CalendarConfig, options: { fixedWeeks?: boolean } = {}): MonthGrid {
  const cfg = resolve(config)
  const s = reconcile(state, cfg)
  return monthGrid({ ...s.visible, calendar: cfg.calendar, firstDayOfWeek: cfg.firstDayOfWeek, fixedWeeks: options.fixedWeeks })
}

/**
 * The range to paint in range mode: the pending one while an anchor is set (anchor → hovered date, or the focused
 * date when the pointer is not over the grid), else the committed range. `pending` tells the two apart.
 */
export function calendarPreviewRange(state: CalendarState, config: CalendarConfig): (DateRange & { pending: boolean }) | null {
  const cfg = resolve(config)
  if (cfg.mode !== 'range') return null
  if (state.anchor !== null) return { ...ordered(state.anchor, rangeEnd(state.anchor, state.hovered ?? state.focused, cfg)), pending: true }
  return state.range === null ? null : { ...state.range, pending: false }
}

export interface CalendarCellState {
  /** Holds the roving focus (`tabIndex = 0`). */
  focused: boolean
  today: boolean
  /** The selected date (single) or either end of the painted range. */
  selected: boolean
  /** Inside the painted range, ends included. */
  inRange: boolean
  rangeStart: boolean
  rangeEnd: boolean
  /** The painted range is still pending (second end not picked yet). */
  pending: boolean
  /** Outside min/max or outside what the calendar can show. */
  disabled: boolean
  /** Inside the bounds but marked unavailable by `isDateUnavailable`. */
  unavailable: boolean
  /** Neither disabled nor unavailable. */
  selectable: boolean
  /** Falls on one of `config.weekend`. */
  weekend: boolean
}

type Painted = (DateRange & { pending: boolean }) | null

function cellState(state: CalendarState, cfg: Resolved, painted: Painted, date: IsoDate): CalendarCellState {
  const disabled = !inBounds(date, cfg)
  const unavailable = !disabled && cfg.unavailable(date)
  const inRange = painted !== null && date >= painted.start && date <= painted.end
  const rangeStart = painted !== null && date === painted.start
  const rangeEndsHere = painted !== null && date === painted.end
  return {
    focused: date === state.focused,
    today: date === cfg.today,
    selected: cfg.mode === 'single' ? date === state.value : rangeStart || rangeEndsHere,
    inRange,
    rangeStart,
    rangeEnd: rangeEndsHere,
    pending: inRange && painted !== null && painted.pending,
    disabled,
    unavailable,
    selectable: !disabled && !unavailable,
    weekend: cfg.weekend.includes(weekday(date)),
  }
}

/** Everything one cell needs to render its states and ARIA attributes. For a whole month use `calendarView`. */
export function calendarCellState(state: CalendarState, config: CalendarConfig, cell: string): CalendarCellState {
  // Reconciled first, like `calendarView`: after a calendar or bounds change the roving focus is where the
  // reducer would put it, so the two helpers always agree on which cell is focused.
  const cfg = resolve(config)
  const s = reconcile(state, cfg)
  return cellState(s, cfg, calendarPreviewRange(s, config), checkIso(cell, 'date'))
}

export interface CalendarView extends Omit<MonthGrid, 'weeks'> {
  /** The visible month, each cell with its date fields and its render state. */
  weeks: (CalendarCell & CalendarCellState)[][]
}

/**
 * The visible month ready to render: `calendarGrid` plus the state of every cell, computed in one pass.
 *
 *   const view = calendarView(state, config)
 *   view.weeks.map((week) => week.map((cell) => cell.day)) // plus cell.selected, cell.disabled, cell.focused …
 */
export function calendarView(state: CalendarState, config: CalendarConfig, options: { fixedWeeks?: boolean } = {}): CalendarView {
  const cfg = resolve(config)
  const s = reconcile(state, cfg)
  const grid = monthGrid({ ...s.visible, calendar: cfg.calendar, firstDayOfWeek: cfg.firstDayOfWeek, fixedWeeks: options.fixedWeeks })
  const painted = calendarPreviewRange(s, config)
  return { ...grid, weeks: grid.weeks.map((week) => week.map((cell) => ({ ...cell, ...cellState(s, cfg, painted, cell.iso) }))) }
}

// ───────────────────────────────────────────────────────────────────────── keyboard

/**
 * The action a key asks for in a calendar grid, or `null` when the key is not ours (leave the event alone).
 *
 *   ArrowLeft / ArrowRight   previous / next day in ltr; mirrored in rtl (ArrowLeft = next day)
 *   ArrowUp / ArrowDown      same weekday, previous / next week
 *   PageUp / PageDown        previous / next month of the view calendar;  with Shift: previous / next year
 *   Home / End               first / last day of the week
 *   Ctrl|Meta + Home / End   first / last day of the month
 *   Enter / Space            select the focused date
 *
 * The moves are read off `gridKeyAction` on a probe grid, so mirroring and modifier policy (Alt + anything,
 * Ctrl/Meta + arrow or Page key → not ours) are exactly the keyboard module's. Escape is not handled here: it
 * belongs to whatever contains the calendar, which may dispatch `{ type: 'cancelRange' }`.
 */
export function calendarKeyAction(key: KeyInput, options: { dir: Dir }): CalendarAction | null {
  // A 5 × 5 grid with the cursor in the middle and a page of two rows: every key lands on a different cell.
  const pos = gridKeyAction(key, { dir: options.dir, rows: 5, cols: 5, pos: { row: 2, col: 2 }, pageSize: 2 })
  if (pos === null) {
    if (isActivationKey(key) && !key.alt && !key.ctrl && !key.meta) return { type: 'select' }
    return null
  }
  const move = PROBE[`${pos.row},${pos.col}`]
  if (move === undefined) return null
  if (key.shift === true && move === 'prevMonth') return { type: 'move', move: 'prevYear' }
  if (key.shift === true && move === 'nextMonth') return { type: 'move', move: 'nextYear' }
  return { type: 'move', move }
}

const PROBE: Record<string, CalendarMove> = {
  '2,1': 'prevDay',
  '2,3': 'nextDay',
  '1,2': 'prevWeek',
  '3,2': 'nextWeek',
  '0,2': 'prevMonth',
  '4,2': 'nextMonth',
  '2,0': 'weekStart',
  '2,4': 'weekEnd',
  '0,0': 'monthStart',
  '4,4': 'monthEnd',
}
