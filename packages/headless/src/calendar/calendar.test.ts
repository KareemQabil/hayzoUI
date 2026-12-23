import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, test } from 'vitest'
import {
  addDays,
  daysBetween,
  daysInMonth,
  DateError,
  fromCalendarDate,
  fromJulianDay,
  isIsoDate,
  toCalendarDate,
  toJulianDay,
  weekday,
  weekInfo,
  type DateErrorCode,
} from '@hayzo/arabic/date'
import {
  calendarCellState,
  calendarGrid,
  calendarKeyAction,
  calendarPreviewRange,
  calendarReducer,
  calendarView,
  calendarViewRange,
  createCalendarState,
  monthGrid,
  type CalendarAction,
  type CalendarConfig,
  type CalendarId,
  type CalendarMove,
  type CalendarState,
  type Dir,
  type IsoDate,
  type KeyInput,
  type Weekday,
} from './index'

// ─────────────────────────────────────────────────────────────────────────── helpers

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const int = (rnd: () => number, min: number, max: number): number => min + Math.floor(rnd() * (max - min + 1))
const pick = <T>(rnd: () => number, list: readonly T[]): T => list[int(rnd, 0, list.length - 1)] as T

function thrownCode(fn: () => unknown): DateErrorCode | 'no-throw' | 'other-error' {
  try {
    fn()
  } catch (e) {
    return e instanceof DateError ? e.code : 'other-error'
  }
  return 'no-throw'
}

const k = (key: string, mods: Omit<KeyInput, 'key'> = {}): KeyInput => ({ key, ...mods })
const keyMove = (key: string, dir: Dir, mods: Omit<KeyInput, 'key'> = {}): string | null => {
  const a = calendarKeyAction(k(key, mods), { dir })
  return a === null ? null : a.type === 'move' ? a.move : a.type
}

/** Runs actions in order and returns the final state. */
function run(state: CalendarState, config: CalendarConfig, actions: (CalendarAction | CalendarMove)[]): CalendarState {
  let s = state
  for (const a of actions) s = calendarReducer(s, typeof a === 'string' ? { type: 'move', move: a } : a, config)
  return s
}
const move = (state: CalendarState, config: CalendarConfig, ...moves: CalendarMove[]): CalendarState => run(state, config, moves)

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value)
    for (const v of Object.values(value)) deepFreeze(v)
  }
  return value
}

const hijri = (year: number, month: number, day: number): IsoDate => {
  const r = fromCalendarDate({ calendar: 'islamic-umalqura', year, month, day })
  if (!r.ok) throw new Error(`no such Hijri date ${year}-${month}-${day}`)
  return r.value
}

const TODAY = '2026-12-23' // a Wednesday

// ─────────────────────────────────────────────────────────────────────────── README

describe('README', () => {
  test('CAL-01 the smallest usage from the README: one call gives the weeks of a month', () => {
    // import { monthGrid } from '@hayzo/headless/calendar'
    const grid = monthGrid({ year: 2026, month: 11 })
    expect(grid.weeks.length).toBe(5)
    expect(grid.weeks[0]?.[1]).toEqual({ iso: '2026-11-01', year: 2026, month: 11, day: 1, inMonth: true, weekday: 'sun' })
    expect(grid.weekdays).toEqual(['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'])
  })

  test('CAL-02 the date-picker tour from the README: create, press a key, select', () => {
    const config = { today: '2026-12-23' }
    let state = createCalendarState(config)
    expect(state.focused).toBe('2026-12-23')
    expect(calendarKeyAction({ key: 'ArrowLeft' }, { dir: 'rtl' })).toEqual({ type: 'move', move: 'nextDay' })
    state = calendarReducer(state, calendarKeyAction({ key: 'ArrowLeft' }, { dir: 'rtl' })!, config) // RTL: next day
    state = calendarReducer(state, { type: 'select' }, config)
    expect(state.value).toBe('2026-12-24')
    expect(calendarView(state, config).weeks.flat().filter((c) => c.selected).map((c) => c.iso)).toEqual(['2026-12-24'])
  })
})

// ─────────────────────────────────────────────────────────────────────────── month grid

describe('monthGrid', () => {
  test('CAL-03 November 2026 with a Saturday week start: exact first and last rows', () => {
    const g = monthGrid({ year: 2026, month: 11 })
    expect(g).toMatchObject({ calendar: 'gregory', year: 2026, month: 11, firstDayOfWeek: 'sat', first: '2026-11-01', last: '2026-11-30', days: 30 })
    expect(g.weeks[0]?.map((c) => c.iso)).toEqual(['2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'])
    expect(g.weeks[0]?.map((c) => c.inMonth)).toEqual([false, true, true, true, true, true, true])
    expect(g.weeks[0]?.[0]).toEqual({ iso: '2026-10-31', year: 2026, month: 10, day: 31, inMonth: false, weekday: 'sat' })
    expect(g.weeks[4]?.map((c) => c.iso)).toEqual(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
    expect(g.weeks[4]?.map((c) => c.day)).toEqual([28, 29, 30, 1, 2, 3, 4])
    expect(g.weeks[4]?.[3]).toEqual({ iso: '2026-12-01', year: 2026, month: 12, day: 1, inMonth: false, weekday: 'tue' })
  })

  test('CAL-04 the first day of the week changes the columns, not the dates of the month', () => {
    const sun = monthGrid({ year: 2026, month: 11, firstDayOfWeek: 'sun' })
    expect(sun.weekdays).toEqual(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'])
    expect(sun.weeks[0]?.[0]?.iso).toBe('2026-11-01') // 1 November 2026 is a Sunday: no leading days
    expect(sun.weeks.length).toBe(5)
    const mon = monthGrid({ year: 2026, month: 11, firstDayOfWeek: 'mon' })
    expect(mon.weekdays[0]).toBe('mon')
    expect(mon.weeks[0]?.map((c) => c.iso)).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'])
    expect(mon.weeks.length).toBe(6)
    // Egypt and Saudi Arabia from the corpus facts.
    const eg = weekInfo('EG')
    const sa = weekInfo('SA')
    if (!eg.supported || !sa.supported) throw new Error('EG and SA must be supported')
    expect(monthGrid({ year: 2026, month: 11, firstDayOfWeek: eg.firstDay }).weekdays[0]).toBe('sat')
    expect(monthGrid({ year: 2026, month: 11, firstDayOfWeek: sa.firstDay }).weekdays[0]).toBe('sun')
  })

  test('CAL-05 rows follow the month (4 to 6) unless fixedWeeks asks for six', () => {
    // February 2026 starts on a Sunday and has 28 days: exactly four Sunday-first rows.
    const feb = monthGrid({ year: 2026, month: 2, firstDayOfWeek: 'sun' })
    expect(feb.weeks.length).toBe(4)
    expect(feb.weeks.flat().every((c) => c.inMonth)).toBe(true)
    const fixed = monthGrid({ year: 2026, month: 2, firstDayOfWeek: 'sun', fixedWeeks: true })
    expect(fixed.weeks.length).toBe(6)
    expect(fixed.weeks[5]?.[6]?.iso).toBe('2026-03-14')
    expect(fixed.weeks.flat().filter((c) => c.inMonth).length).toBe(28)
    // August 2026 starts on a Saturday: with a Sunday week start it needs six rows.
    expect(monthGrid({ year: 2026, month: 8, firstDayOfWeek: 'sun' }).weeks.length).toBe(6)
    expect(monthGrid({ year: 2026, month: 8, firstDayOfWeek: 'sat' }).weeks.length).toBe(5)
  })

  test('CAL-06 a Hijri grid lays out the Hijri month over the same ISO dates: Ramadan 1447', () => {
    const g = monthGrid({ year: 1447, month: 9, calendar: 'islamic-umalqura' })
    expect(g).toMatchObject({ calendar: 'islamic-umalqura', year: 1447, month: 9, first: '2026-02-18', last: '2026-03-19', days: 30 })
    expect(g.weeks.length).toBe(5)
    // 1 Ramadan 1447 is a Wednesday: four leading days from Shaʻban (29 days long).
    expect(g.weeks[0]?.map((c) => [c.iso, c.month, c.day, c.inMonth])).toEqual([
      ['2026-02-14', 8, 26, false],
      ['2026-02-15', 8, 27, false],
      ['2026-02-16', 8, 28, false],
      ['2026-02-17', 8, 29, false],
      ['2026-02-18', 9, 1, true],
      ['2026-02-19', 9, 2, true],
      ['2026-02-20', 9, 3, true],
    ])
    const last = g.weeks[4] ?? []
    expect(last[5]).toEqual({ iso: '2026-03-19', year: 1447, month: 9, day: 30, inMonth: true, weekday: 'thu' })
    expect(last[6]).toEqual({ iso: '2026-03-20', year: 1447, month: 10, day: 1, inMonth: false, weekday: 'fri' })
    // The year boundary: Dhu al-Hijjah 1447 is followed by Muharram 1448.
    const end = monthGrid({ year: 1447, month: 12, calendar: 'islamic-umalqura', fixedWeeks: true })
    const next = end.weeks.flat().filter((c) => !c.inMonth && c.iso > end.last)
    expect(next[0]).toMatchObject({ iso: '2026-06-16', year: 1448, month: 1, day: 1 })
    const start = monthGrid({ year: 1448, month: 1, calendar: 'islamic-umalqura' })
    const prev = start.weeks.flat().filter((c) => !c.inMonth && c.iso < start.first)
    expect(prev[prev.length - 1]).toMatchObject({ iso: '2026-06-15', year: 1447, month: 12, day: 29 })
  })

  test('CAL-07 `date` picks the month that holds a date, in either calendar', () => {
    expect(monthGrid({ date: '2026-11-11' })).toEqual(monthGrid({ year: 2026, month: 11 }))
    expect(monthGrid({ date: '2026-02-18', calendar: 'islamic-umalqura' })).toEqual(monthGrid({ year: 1447, month: 9, calendar: 'islamic-umalqura' }))
    expect(monthGrid({ date: '2026-02-17', calendar: 'islamic-umalqura' }).month).toBe(8)
    // The same date sits in different grids depending on the view; the cell's iso is the same.
    const a = monthGrid({ date: '2026-11-11' }).weeks.flat().find((c) => c.iso === '2026-11-11')
    const b = monthGrid({ date: '2026-11-11', calendar: 'islamic-umalqura' }).weeks.flat().find((c) => c.iso === '2026-11-11')
    expect(a).toMatchObject({ year: 2026, month: 11, day: 11, weekday: 'wed' })
    expect(b).toMatchObject({ year: 1448, month: 6, day: 1, weekday: 'wed' })
  })

  test('CAL-08 months outside what the calendar can show, and bad arguments, are typed errors', () => {
    expect(calendarViewRange('gregory')).toEqual({ firstMonth: { year: 1, month: 2 }, lastMonth: { year: 9999, month: 11 }, min: '0001-02-01', max: '9999-11-30' })
    expect(calendarViewRange('islamic-umalqura')).toEqual({ firstMonth: { year: 1300, month: 2 }, lastMonth: { year: 1600, month: 11 }, min: '1882-12-12', max: '2174-10-26' })
    expect(thrownCode(() => monthGrid({ year: 2026, month: 13 }))).toBe('invalid-month')
    expect(thrownCode(() => monthGrid({ year: 2026, month: 0 }))).toBe('invalid-month')
    expect(thrownCode(() => monthGrid({ year: 2026 }))).toBe('invalid-argument')
    expect(thrownCode(() => monthGrid({}))).toBe('invalid-argument')
    expect(thrownCode(() => monthGrid({ year: 1, month: 1 }))).toBe('out-of-range')
    expect(thrownCode(() => monthGrid({ year: 9999, month: 12 }))).toBe('out-of-range')
    expect(thrownCode(() => monthGrid({ year: 0, month: 6 }))).toBe('out-of-range')
    expect(thrownCode(() => monthGrid({ year: 2026.5, month: 6 }))).toBe('out-of-range')
    expect(thrownCode(() => monthGrid({ year: 1300, month: 1, calendar: 'islamic-umalqura' }))).toBe('out-of-range')
    expect(thrownCode(() => monthGrid({ year: 1600, month: 12, calendar: 'islamic-umalqura' }))).toBe('out-of-range')
    expect(thrownCode(() => monthGrid({ year: 2026, month: 6, calendar: 'islamic-umalqura' }))).toBe('out-of-range')
    expect(thrownCode(() => monthGrid({ date: '1850-01-01', calendar: 'islamic-umalqura' }))).toBe('out-of-range')
    expect(thrownCode(() => monthGrid({ date: '2026-02-30' }))).toBe('invalid-iso')
    expect(thrownCode(() => monthGrid({ year: 2026, month: 6, calendar: 'coptic' as CalendarId }))).toBe('unsupported-calendar')
    // The edges themselves work, including six fixed rows.
    expect(monthGrid({ year: 1, month: 2, fixedWeeks: true }).weeks.length).toBe(6)
    // 9999-12-31 is a Friday, so 1 November 9999 is a Monday: two leading days, and the 42nd cell is Friday 10 December.
    expect(monthGrid({ year: 9999, month: 11, fixedWeeks: true }).weeks[5]?.[6]).toMatchObject({ iso: '9999-12-10', weekday: 'fri', inMonth: false })
    expect(monthGrid({ year: 1300, month: 2, calendar: 'islamic-umalqura', fixedWeeks: true }).weeks.length).toBe(6)
    expect(monthGrid({ year: 1600, month: 11, calendar: 'islamic-umalqura', fixedWeeks: true }).weeks.length).toBe(6)
  })

  test('CAL-09 property, seed 1447: 800 random months in both calendars satisfy the grid invariants against a naive model', () => {
    const rnd = mulberry32(1447)
    const days: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
    for (let i = 0; i < 800; i++) {
      const calendar: CalendarId = rnd() < 0.5 ? 'gregory' : 'islamic-umalqura'
      const year = calendar === 'gregory' ? int(rnd, 1600, 2400) : int(rnd, 1301, 1599)
      const month = int(rnd, 1, 12)
      const firstDayOfWeek = pick(rnd, days)
      const fixedWeeks = rnd() < 0.3
      const g = monthGrid({ year, month, calendar, firstDayOfWeek, fixedWeeks })
      const cells = g.weeks.flat()
      // Shape.
      expect(g.weeks.every((w) => w.length === 7)).toBe(true)
      expect(g.weeks.length).toBeGreaterThanOrEqual(fixedWeeks ? 6 : 4)
      expect(g.weeks.length).toBeLessThanOrEqual(6)
      expect(g.weekdays[0]).toBe(firstDayOfWeek)
      // Consecutive days, each in its weekday column, each with the fields of its own date in this calendar.
      for (const [index, cell] of cells.entries()) {
        if (index > 0) expect(daysBetween((cells[index - 1] as { iso: IsoDate }).iso, cell.iso)).toBe(1)
        expect(cell.weekday).toBe(g.weekdays[index % 7])
        expect(cell.weekday).toBe(weekday(cell.iso))
        const f = toCalendarDate(cell.iso, calendar)
        expect(f.ok && { year: f.value.year, month: f.value.month, day: f.value.day }).toEqual({ year: cell.year, month: cell.month, day: cell.day })
        expect(cell.inMonth).toBe(cell.year === year && cell.month === month)
      }
      // The month is complete, starts in the first row and ends in the last one (when rows are not fixed).
      const inMonth = cells.filter((c) => c.inMonth)
      expect(inMonth.length).toBe(daysInMonth(calendar, year, month))
      expect(inMonth.map((c) => c.day)).toEqual(Array.from({ length: g.days }, (_, d) => d + 1))
      expect(g.weeks[0]?.some((c) => c.inMonth && c.day === 1)).toBe(true)
      if (!fixedWeeks) expect(g.weeks[g.weeks.length - 1]?.some((c) => c.inMonth && c.day === g.days)).toBe(true)
      expect(g.first).toBe(inMonth[0]?.iso)
      expect(g.last).toBe(inMonth[inMonth.length - 1]?.iso)
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────── keyboard

describe('calendarKeyAction', () => {
  test('CAL-10 the key table in LTR', () => {
    expect(keyMove('ArrowRight', 'ltr')).toBe('nextDay')
    expect(keyMove('ArrowLeft', 'ltr')).toBe('prevDay')
    expect(keyMove('ArrowDown', 'ltr')).toBe('nextWeek')
    expect(keyMove('ArrowUp', 'ltr')).toBe('prevWeek')
    expect(keyMove('PageDown', 'ltr')).toBe('nextMonth')
    expect(keyMove('PageUp', 'ltr')).toBe('prevMonth')
    expect(keyMove('PageDown', 'ltr', { shift: true })).toBe('nextYear')
    expect(keyMove('PageUp', 'ltr', { shift: true })).toBe('prevYear')
    expect(keyMove('Home', 'ltr')).toBe('weekStart')
    expect(keyMove('End', 'ltr')).toBe('weekEnd')
    expect(keyMove('Home', 'ltr', { ctrl: true })).toBe('monthStart')
    expect(keyMove('End', 'ltr', { meta: true })).toBe('monthEnd')
    expect(keyMove('Enter', 'ltr')).toBe('select')
    expect(keyMove(' ', 'ltr')).toBe('select')
  })

  test('CAL-11 RTL mirrors ArrowLeft / ArrowRight and nothing else', () => {
    expect(keyMove('ArrowLeft', 'rtl')).toBe('nextDay')
    expect(keyMove('ArrowRight', 'rtl')).toBe('prevDay')
    const swap = (key: string) => (key === 'ArrowLeft' ? 'ArrowRight' : key === 'ArrowRight' ? 'ArrowLeft' : key)
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Enter', ' ', 'Escape', 'Tab', 'a', 'ض']
    const modifiers: Omit<KeyInput, 'key'>[] = [{}, { shift: true }, { ctrl: true }, { meta: true }, { alt: true }, { ctrl: true, shift: true }]
    for (const key of keys) {
      for (const mods of modifiers) {
        expect(keyMove(key, 'rtl', mods), `${key} ${JSON.stringify(mods)}`).toBe(keyMove(swap(key), 'ltr', mods))
        if (key !== 'ArrowLeft' && key !== 'ArrowRight') expect(keyMove(key, 'rtl', mods)).toBe(keyMove(key, 'ltr', mods))
      }
    }
  })

  test('CAL-12 modifiers and foreign keys: not ours means null, so the browser keeps its shortcuts', () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Enter', ' ']) {
        expect(keyMove(key, dir, { alt: true }), `Alt+${key}`).toBeNull()
      }
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Enter', ' ']) {
        expect(keyMove(key, dir, { ctrl: true }), `Ctrl+${key}`).toBeNull()
        expect(keyMove(key, dir, { meta: true }), `Meta+${key}`).toBeNull()
      }
      for (const key of ['Escape', 'Tab', 'a', 'A', 'ض', '1', '١', 'F2', 'Delete', 'Backspace', 'arrowleft', 'Left', '']) {
        expect(keyMove(key, dir), key).toBeNull()
      }
      // Shift does not change day, week or edge moves.
      expect(keyMove('ArrowDown', dir, { shift: true })).toBe('nextWeek')
      expect(keyMove('Home', dir, { shift: true })).toBe('weekStart')
      expect(keyMove('PageDown', dir, { shift: true, ctrl: true })).toBeNull()
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────── state: creation and moves

describe('calendar state', () => {
  test('CAL-13 a new calendar focuses the value, else today, and shows that month', () => {
    const config: CalendarConfig = { today: TODAY }
    expect(createCalendarState(config)).toEqual({
      calendar: 'gregory',
      focused: '2026-12-23',
      visible: { year: 2026, month: 12 },
      value: null,
      range: null,
      anchor: null,
      hovered: null,
    })
    expect(createCalendarState(config, { value: '2026-11-11' })).toMatchObject({ focused: '2026-11-11', visible: { year: 2026, month: 11 }, value: '2026-11-11' })
    expect(createCalendarState(config, { value: '2026-11-11', focused: '2027-01-05' })).toMatchObject({ focused: '2027-01-05', visible: { year: 2027, month: 1 }, value: '2026-11-11' })
    expect(createCalendarState({ today: TODAY, mode: 'range' }, { range: { start: '2026-11-20', end: '2026-11-02' } })).toMatchObject({
      focused: '2026-11-02',
      range: { start: '2026-11-02', end: '2026-11-20' }, // put in order
      value: null,
    })
    expect(createCalendarState({ today: TODAY, calendar: 'islamic-umalqura' })).toMatchObject({ calendar: 'islamic-umalqura', focused: TODAY, visible: { year: 1448, month: 7 } })
  })

  test('CAL-14 the initial focus is moved to a focusable day: inside min/max, next available first, then previous', () => {
    expect(createCalendarState({ today: TODAY, min: '2027-01-10' }).focused).toBe('2027-01-10')
    expect(createCalendarState({ today: TODAY, max: '2026-12-01' }).focused).toBe('2026-12-01')
    expect(createCalendarState({ today: TODAY, isDateUnavailable: (d) => d === TODAY }).focused).toBe('2026-12-24')
    expect(createCalendarState({ today: TODAY, max: TODAY, isDateUnavailable: (d) => d === TODAY }).focused).toBe('2026-12-22')
    // A value that is itself not focusable is kept as the value; only the focus moves.
    const s = createCalendarState({ today: TODAY, max: '2026-12-01' }, { value: '2026-12-20' })
    expect(s.value).toBe('2026-12-20')
    expect(s.focused).toBe('2026-12-01')
  })

  test('CAL-15 misconfiguration throws a DateError with a code: bad today, bad dates, min after max, unknown mode', () => {
    expect(thrownCode(() => createCalendarState({ today: 'today' }))).toBe('invalid-iso')
    expect(thrownCode(() => createCalendarState({ today: '2026-02-30' }))).toBe('invalid-iso')
    expect(thrownCode(() => createCalendarState({ today: TODAY, min: '2026/01/01' }))).toBe('invalid-iso')
    expect(thrownCode(() => createCalendarState({ today: TODAY, min: '2027-01-01', max: '2026-01-01' }))).toBe('invalid-argument')
    expect(thrownCode(() => createCalendarState({ today: TODAY, mode: 'multiple' as never }))).toBe('invalid-argument')
    expect(thrownCode(() => createCalendarState({ today: TODAY, calendar: 'persian' as never }))).toBe('unsupported-calendar')
    expect(thrownCode(() => createCalendarState({ today: TODAY }, { value: '11/11/2026' }))).toBe('invalid-iso')
    // Hijri view with a window entirely outside the table: nothing can be shown.
    expect(thrownCode(() => createCalendarState({ today: TODAY, calendar: 'islamic-umalqura', max: '1850-01-01' }))).toBe('invalid-argument')
  })

  test('CAL-16 day and week moves cross month and year boundaries and the visible month follows the focus', () => {
    const config: CalendarConfig = { today: TODAY }
    const s0 = createCalendarState(config)
    expect(move(s0, config, 'nextDay').focused).toBe('2026-12-24')
    expect(move(s0, config, 'prevDay').focused).toBe('2026-12-22')
    expect(move(s0, config, 'nextWeek').focused).toBe('2026-12-30')
    expect(move(s0, config, 'prevWeek').focused).toBe('2026-12-16')
    const jan = move(s0, config, 'nextWeek', 'nextWeek')
    expect(jan).toMatchObject({ focused: '2027-01-06', visible: { year: 2027, month: 1 } })
    const nov = move(s0, config, 'prevWeek', 'prevWeek', 'prevWeek', 'prevWeek')
    expect(nov).toMatchObject({ focused: '2026-11-25', visible: { year: 2026, month: 11 } })
    expect(move(createCalendarState(config, { focused: '2026-12-31' }), config, 'nextDay')).toMatchObject({ focused: '2027-01-01', visible: { year: 2027, month: 1 } })
    expect(move(createCalendarState(config, { focused: '2024-02-28' }), config, 'nextDay').focused).toBe('2024-02-29')
  })

  test('CAL-17 Home / End go to the first / last day of the week for the configured week start; Ctrl+Home / End to the month edges', () => {
    const sat: CalendarConfig = { today: TODAY } // week Sat 19 … Fri 25
    expect(move(createCalendarState(sat), sat, 'weekStart').focused).toBe('2026-12-19')
    expect(move(createCalendarState(sat), sat, 'weekEnd').focused).toBe('2026-12-25')
    const sun: CalendarConfig = { today: TODAY, firstDayOfWeek: 'sun' } // week Sun 20 … Sat 26
    expect(move(createCalendarState(sun), sun, 'weekStart').focused).toBe('2026-12-20')
    expect(move(createCalendarState(sun), sun, 'weekEnd').focused).toBe('2026-12-26')
    expect(move(createCalendarState(sat), sat, 'monthStart').focused).toBe('2026-12-01')
    expect(move(createCalendarState(sat), sat, 'monthEnd').focused).toBe('2026-12-31')
    // A week that straddles two months: the edge is in the neighbouring month and the view follows.
    const edge = move(createCalendarState(sat, { focused: '2026-12-02' }), sat, 'weekStart')
    expect(edge).toMatchObject({ focused: '2026-11-28', visible: { year: 2026, month: 11 } })
  })

  test('CAL-18 month and year moves keep the day and clamp it to a shorter month', () => {
    const config: CalendarConfig = { today: TODAY }
    const at = (d: string) => createCalendarState(config, { focused: d })
    expect(move(at('2026-12-23'), config, 'nextMonth')).toMatchObject({ focused: '2027-01-23', visible: { year: 2027, month: 1 } })
    expect(move(at('2026-12-23'), config, 'prevMonth').focused).toBe('2026-11-23')
    expect(move(at('2026-03-31'), config, 'prevMonth').focused).toBe('2026-02-28')
    expect(move(at('2026-01-31'), config, 'nextMonth').focused).toBe('2026-02-28')
    expect(move(at('2024-01-31'), config, 'nextMonth').focused).toBe('2024-02-29')
    expect(move(at('2026-12-23'), config, 'nextYear').focused).toBe('2027-12-23')
    expect(move(at('2026-12-23'), config, 'prevYear').focused).toBe('2025-12-23')
    expect(move(at('2024-02-29'), config, 'nextYear').focused).toBe('2025-02-28')
    expect(move(at('2024-02-29'), config, 'prevYear').focused).toBe('2023-02-28')
  })

  test('CAL-19 in the Hijri view, months and years are Hijri months and years over the same ISO value', () => {
    const config: CalendarConfig = { today: '2026-02-18', calendar: 'islamic-umalqura' } // 1 Ramadan 1447
    const s0 = createCalendarState(config)
    expect(s0).toMatchObject({ focused: '2026-02-18', visible: { year: 1447, month: 9 } })
    expect(move(s0, config, 'nextMonth')).toMatchObject({ focused: '2026-03-20', visible: { year: 1447, month: 10 } }) // 1 Shawwal
    expect(move(s0, config, 'prevMonth')).toMatchObject({ focused: '2026-01-20', visible: { year: 1447, month: 8 } }) // 1 Shaʻban
    expect(move(s0, config, 'nextYear')).toMatchObject({ focused: '2027-02-08', visible: { year: 1448, month: 9 } }) // 1 Ramadan 1448
    expect(move(s0, config, 'monthEnd').focused).toBe('2026-03-19') // 30 Ramadan
    expect(move(move(s0, config, 'monthEnd'), config, 'nextDay')).toMatchObject({ focused: '2026-03-20', visible: { year: 1447, month: 10 } })
    // 30 Muharram 1447 → Safar has 29 days.
    const muharram = createCalendarState(config, { focused: hijri(1447, 1, 30) })
    expect(move(muharram, config, 'nextMonth')).toMatchObject({ focused: hijri(1447, 2, 29), visible: { year: 1447, month: 2 } })
    // Across the Hijri year boundary by day and by month.
    const lastDay = createCalendarState(config, { focused: hijri(1447, 12, 29) })
    expect(move(lastDay, config, 'nextDay')).toMatchObject({ focused: '2026-06-16', visible: { year: 1448, month: 1 } })
    expect(move(lastDay, config, 'nextMonth')).toMatchObject({ focused: hijri(1448, 1, 29), visible: { year: 1448, month: 1 } })
    // The same key in the Gregorian view moves by a Gregorian month.
    const greg: CalendarConfig = { today: '2026-02-18' }
    expect(move(createCalendarState(greg), greg, 'nextMonth').focused).toBe('2026-03-18')
  })

  test('CAL-20 property, seed 5150: 600 random walks of day, week and edge moves and selections end on the same ISO dates in both views', () => {
    const rnd = mulberry32(5150)
    const moves: CalendarMove[] = ['prevDay', 'nextDay', 'prevWeek', 'nextWeek', 'weekStart', 'weekEnd']
    for (let i = 0; i < 600; i++) {
      const today = fromJulianDay(int(rnd, toJulianDay('1900-01-01'), toJulianDay('2150-12-31')))
      const firstDayOfWeek = pick(rnd, ['sat', 'sun', 'mon'] as const)
      const base = { today, firstDayOfWeek, isDateUnavailable: (d: IsoDate) => toJulianDay(d) % 6 === 0 }
      const greg: CalendarConfig = { ...base, calendar: 'gregory' }
      const hij: CalendarConfig = { ...base, calendar: 'islamic-umalqura' }
      let a = createCalendarState(greg)
      let b = createCalendarState(hij)
      for (let step = 0; step < 12; step++) {
        const action: CalendarAction = rnd() < 0.15 ? { type: 'select' } : { type: 'move', move: pick(rnd, moves) }
        a = calendarReducer(a, action, greg)
        b = calendarReducer(b, action, hij)
        expect(b.focused).toBe(a.focused)
        expect(b.value).toBe(a.value)
      }
      const view = toCalendarDate(b.focused, 'islamic-umalqura')
      expect(view.ok && { year: view.value.year, month: view.value.month }).toEqual(b.visible)
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────── bounds and unavailable days

describe('bounds and unavailable days', () => {
  test('CAL-21 moves are clamped into min/max; a move that cannot go anywhere returns the same state object', () => {
    const config: CalendarConfig = { today: TODAY, min: '2026-12-20', max: '2026-12-25' }
    const s0 = createCalendarState(config)
    const atMax = move(s0, config, 'nextWeek')
    expect(atMax.focused).toBe('2026-12-25')
    expect(move(atMax, config, 'nextWeek')).toBe(atMax)
    expect(move(atMax, config, 'nextDay')).toBe(atMax)
    expect(move(atMax, config, 'nextMonth')).toBe(atMax)
    expect(move(atMax, config, 'nextYear')).toBe(atMax)
    const atMin = move(s0, config, 'prevYear')
    expect(atMin.focused).toBe('2026-12-20')
    expect(move(atMin, config, 'prevDay')).toBe(atMin)
    expect(move(s0, config, 'weekStart').focused).toBe('2026-12-20') // Saturday the 19th is before min
    expect(move(s0, config, 'monthStart').focused).toBe('2026-12-20')
    expect(move(s0, config, 'monthEnd').focused).toBe('2026-12-25')
  })

  test('CAL-22 the calendar range is a bound too: the Hijri view stops at the edge of the Umm al-Qura table', () => {
    const view = calendarViewRange('islamic-umalqura')
    const config: CalendarConfig = { today: view.max, calendar: 'islamic-umalqura' }
    const s0 = createCalendarState(config)
    expect(s0).toMatchObject({ focused: '2174-10-26', visible: { year: 1600, month: 11 } })
    expect(move(s0, config, 'nextDay')).toBe(s0)
    expect(move(s0, config, 'nextMonth')).toBe(s0)
    expect(move(s0, config, 'nextYear')).toBe(s0)
    expect(move(s0, config, 'prevYear')).toMatchObject({ visible: { year: 1599, month: 11 } })
    const low: CalendarConfig = { today: '1700-01-01', calendar: 'islamic-umalqura' } // today is before the table
    expect(createCalendarState(low)).toMatchObject({ focused: '1882-12-12', visible: { year: 1300, month: 2 } })
    expect(move(createCalendarState(low), low, 'prevMonth').focused).toBe('1882-12-12')
    // Gregorian edges.
    const top: CalendarConfig = { today: '9999-12-31' }
    expect(createCalendarState(top).focused).toBe('9999-11-30')
    expect(move(createCalendarState(top), top, 'nextYear').focused).toBe('9999-11-30')
  })

  test('CAL-23 an unavailable target is skipped in the direction of travel', () => {
    const fridays = (d: IsoDate) => weekday(d) === 'fri'
    const config: CalendarConfig = { today: '2026-12-24', isDateUnavailable: fridays } // Thursday
    const s0 = createCalendarState(config)
    const sat = move(s0, config, 'nextDay')
    expect(sat.focused).toBe('2026-12-26') // Friday the 25th is skipped
    expect(move(sat, config, 'prevDay').focused).toBe('2026-12-24')
    // A whole stretch is skipped, forwards and backwards.
    const closed = (d: IsoDate) => d >= '2026-12-27' && d <= '2027-01-02'
    const c2: CalendarConfig = { today: '2026-12-23', isDateUnavailable: closed }
    expect(move(createCalendarState(c2), c2, 'nextWeek').focused).toBe('2027-01-03') // 30 December is closed
    expect(move(createCalendarState(c2, { focused: '2027-01-05' }), c2, 'prevWeek').focused).toBe('2026-12-26') // 29 December is closed
    // Month and year moves too.
    const c3: CalendarConfig = { today: '2026-12-23', isDateUnavailable: (d) => d === '2027-01-23' || d === '2027-12-23' }
    expect(move(createCalendarState(c3), c3, 'nextMonth').focused).toBe('2027-01-24')
    expect(move(createCalendarState(c3), c3, 'nextYear').focused).toBe('2027-12-24')
  })

  test('CAL-24 edge moves stop short of an unavailable edge instead of leaving the week or month', () => {
    const fridays = (d: IsoDate) => weekday(d) === 'fri'
    const config: CalendarConfig = { today: TODAY, isDateUnavailable: fridays } // week Sat 19 … Fri 25
    const s0 = createCalendarState(config)
    expect(move(s0, config, 'weekEnd').focused).toBe('2026-12-24') // Friday is unavailable → Thursday
    expect(move(s0, config, 'weekStart').focused).toBe('2026-12-19')
    const c2: CalendarConfig = { today: TODAY, isDateUnavailable: (d) => d === '2026-12-01' || d === '2026-12-31' || d === '2026-12-30' }
    expect(move(createCalendarState(c2), c2, 'monthStart').focused).toBe('2026-12-02')
    expect(move(createCalendarState(c2), c2, 'monthEnd').focused).toBe('2026-12-29')
  })

  test('CAL-25 when nothing is available ahead the focus comes back toward the start, or stays — never lands on an unavailable day', () => {
    // Everything after today is closed.
    const config: CalendarConfig = { today: TODAY, isDateUnavailable: (d) => d > TODAY }
    const s0 = createCalendarState(config)
    for (const m of ['nextDay', 'nextWeek', 'nextMonth', 'nextYear', 'weekEnd', 'monthEnd'] as const) expect(move(s0, config, m), m).toBe(s0)
    expect(move(s0, config, 'prevDay').focused).toBe('2026-12-22')
    // The target and everything beyond is closed, but days between the start and the target are open.
    const c2: CalendarConfig = { today: TODAY, isDateUnavailable: (d) => d >= '2026-12-28' }
    expect(move(createCalendarState(c2), c2, 'nextWeek').focused).toBe('2026-12-27')
    expect(move(createCalendarState(c2), c2, 'nextMonth').focused).toBe('2026-12-27')
    // With a max: the target is clamped first, then skipped backwards.
    const c3: CalendarConfig = { today: TODAY, max: '2026-12-29', isDateUnavailable: (d) => d === '2026-12-29' }
    expect(move(createCalendarState(c3), c3, 'nextWeek').focused).toBe('2026-12-28')
  })

  test('CAL-26 pointer focus and selection ignore dates that are out of bounds, unavailable or not dates', () => {
    const config: CalendarConfig = { today: TODAY, min: '2026-12-10', isDateUnavailable: (d) => d === '2026-12-25' }
    const s0 = createCalendarState(config)
    expect(calendarReducer(s0, { type: 'focus', date: '2026-12-25' }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'focus', date: '2026-12-05' }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'focus', date: 'tomorrow' }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'select', date: '2026-12-25' }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'select', date: '2026-12-05' }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'select', date: '2026-02-30' }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'focus', date: '2026-12-26' }, config).focused).toBe('2026-12-26')
    expect(calendarReducer(s0, { type: 'focus', date: TODAY }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'nope' } as unknown as CalendarAction, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'move', move: 'sideways' } as unknown as CalendarAction, config)).toBe(s0)
  })
})

// ─────────────────────────────────────────────────────────────────────────── selection

describe('selection', () => {
  test('CAL-27 single selection sets the value, moves the focus and the view, and selecting the same date again changes nothing', () => {
    const config: CalendarConfig = { today: TODAY }
    const s0 = createCalendarState(config)
    const s1 = calendarReducer(s0, { type: 'select' }, config)
    expect(s1).toMatchObject({ value: TODAY, focused: TODAY })
    expect(calendarReducer(s1, { type: 'select' }, config)).toBe(s1)
    const s2 = calendarReducer(s1, { type: 'select', date: '2027-01-05' }, config)
    expect(s2).toMatchObject({ value: '2027-01-05', focused: '2027-01-05', visible: { year: 2027, month: 1 }, range: null, anchor: null })
    expect(isIsoDate(s2.value)).toBe(true)
    // In the Hijri view the selected value is still the ISO date.
    const hij: CalendarConfig = { today: '2026-02-18', calendar: 'islamic-umalqura' }
    expect(calendarReducer(createCalendarState(hij), { type: 'select' }, hij).value).toBe('2026-02-18')
  })

  test('CAL-28 range selection: anchor, preview by hover or by focus, commit in order', () => {
    const config: CalendarConfig = { today: '2026-11-10', mode: 'range' }
    let s = createCalendarState(config)
    expect(calendarPreviewRange(s, config)).toBeNull()
    s = calendarReducer(s, { type: 'select' }, config)
    expect(s).toMatchObject({ anchor: '2026-11-10', range: null, value: null })
    expect(calendarPreviewRange(s, config)).toEqual({ start: '2026-11-10', end: '2026-11-10', pending: true })
    s = calendarReducer(s, { type: 'hover', date: '2026-11-14' }, config)
    expect(s.hovered).toBe('2026-11-14')
    expect(calendarPreviewRange(s, config)).toEqual({ start: '2026-11-10', end: '2026-11-14', pending: true })
    s = calendarReducer(s, { type: 'hover', date: '2026-11-06' }, config) // before the anchor
    expect(calendarPreviewRange(s, config)).toEqual({ start: '2026-11-06', end: '2026-11-10', pending: true })
    s = calendarReducer(s, { type: 'hover', date: null }, config)
    s = move(s, config, 'nextDay', 'nextDay')
    expect(calendarPreviewRange(s, config)).toEqual({ start: '2026-11-10', end: '2026-11-12', pending: true }) // follows the keyboard focus
    s = calendarReducer(s, { type: 'select' }, config)
    expect(s).toMatchObject({ range: { start: '2026-11-10', end: '2026-11-12' }, anchor: null, hovered: null, value: null })
    expect(calendarPreviewRange(s, config)).toEqual({ start: '2026-11-10', end: '2026-11-12', pending: false })
    // Picking the end first: the range is still start ≤ end.
    let r = createCalendarState(config)
    r = run(r, config, [{ type: 'select', date: '2026-11-20' }, { type: 'select', date: '2026-11-03' }])
    expect(r.range).toEqual({ start: '2026-11-03', end: '2026-11-20' })
    // A one-day range.
    let one = createCalendarState(config)
    one = run(one, config, [{ type: 'select' }, { type: 'select' }])
    expect(one.range).toEqual({ start: '2026-11-10', end: '2026-11-10' })
  })

  test('CAL-29 range selection across months and across a year boundary with the keyboard', () => {
    const config: CalendarConfig = { today: '2026-11-28', mode: 'range' }
    let s = createCalendarState(config)
    s = calendarReducer(s, { type: 'select' }, config)
    s = move(s, config, 'nextWeek', 'nextWeek')
    expect(s).toMatchObject({ focused: '2026-12-12', visible: { year: 2026, month: 12 }, anchor: '2026-11-28' })
    // The pending range is painted in the December grid although it starts in November.
    const december = calendarView(s, config)
    expect(december).toMatchObject({ year: 2026, month: 12 })
    // 1 December 2026 is a Tuesday: the Saturday-first grid opens with 28, 29 and 30 November.
    expect(december.weeks.flat().filter((c) => c.inRange).map((c) => c.iso)).toEqual(Array.from({ length: 15 }, (_, i) => addDays('2026-11-28', i)))
    expect(december.weeks.flat().filter((c) => c.inRange).every((c) => c.pending)).toBe(true)
    s = calendarReducer(s, { type: 'select' }, config)
    expect(s.range).toEqual({ start: '2026-11-28', end: '2026-12-12' })
    // Across the year: PageDown twice from 28 November, then commit.
    let y = createCalendarState(config)
    y = run(y, config, [{ type: 'select' }, 'nextMonth', 'nextMonth', { type: 'select' }])
    expect(y).toMatchObject({ range: { start: '2026-11-28', end: '2027-01-28' }, visible: { year: 2027, month: 1 } })
    expect(daysBetween(y.range!.start, y.range!.end)).toBe(61)
    // The same range picked in the Hijri view is the same ISO range, over a Hijri year boundary.
    const hij: CalendarConfig = { today: hijri(1447, 12, 20), mode: 'range', calendar: 'islamic-umalqura' }
    let h = createCalendarState(hij)
    h = run(h, hij, [{ type: 'select' }, 'nextMonth', { type: 'select' }])
    expect(h).toMatchObject({ range: { start: hijri(1447, 12, 20), end: hijri(1448, 1, 20) }, visible: { year: 1448, month: 1 } })
  })

  test('CAL-30 a range stops before the first unavailable day unless ranges may span them', () => {
    const closed = (d: IsoDate) => d === '2026-12-05'
    const config: CalendarConfig = { today: '2026-11-28', mode: 'range', isDateUnavailable: closed }
    let s = createCalendarState(config)
    s = run(s, config, [{ type: 'select' }, { type: 'hover', date: '2026-12-12' }])
    expect(calendarPreviewRange(s, config)).toEqual({ start: '2026-11-28', end: '2026-12-04', pending: true })
    s = calendarReducer(s, { type: 'select', date: '2026-12-12' }, config)
    expect(s).toMatchObject({ range: { start: '2026-11-28', end: '2026-12-04' }, focused: '2026-12-04', anchor: null })
    // Backwards: anchor after the closed day, end before it.
    let b = createCalendarState(config)
    b = run(b, config, [{ type: 'select', date: '2026-12-12' }, { type: 'select', date: '2026-11-28' }])
    expect(b.range).toEqual({ start: '2026-12-06', end: '2026-12-12' })
    // Opt in to spanning.
    const spans: CalendarConfig = { ...config, rangeSpansUnavailable: true }
    let t = createCalendarState(spans)
    t = run(t, spans, [{ type: 'select' }, { type: 'select', date: '2026-12-12' }])
    expect(t.range).toEqual({ start: '2026-11-28', end: '2026-12-12' })
    // No committed range ever contains an unavailable day by default.
    for (let d = s.range!.start; d <= s.range!.end; d = addDays(d, 1)) expect(closed(d)).toBe(false)
  })

  test('CAL-31 hover is only kept while a range is pending; cancelRange and clear reset exactly what they say', () => {
    const single: CalendarConfig = { today: TODAY }
    const s0 = createCalendarState(single)
    expect(calendarReducer(s0, { type: 'hover', date: '2026-12-25' }, single)).toBe(s0)
    expect(calendarPreviewRange(s0, single)).toBeNull()
    const config: CalendarConfig = { today: TODAY, mode: 'range', min: '2026-12-01' }
    const r0 = createCalendarState(config, { range: { start: '2026-12-02', end: '2026-12-04' } })
    expect(calendarReducer(r0, { type: 'hover', date: '2026-12-25' }, config)).toBe(r0) // no anchor yet
    expect(calendarReducer(r0, { type: 'cancelRange' }, config)).toBe(r0)
    let r = calendarReducer(r0, { type: 'select', date: '2026-12-10' }, config)
    expect(r).toMatchObject({ anchor: '2026-12-10', range: { start: '2026-12-02', end: '2026-12-04' } }) // committed range kept while pending
    r = calendarReducer(r, { type: 'hover', date: '2026-11-20' }, config) // outside min: not kept
    expect(r.hovered).toBeNull()
    r = calendarReducer(r, { type: 'hover', date: 'x' }, config)
    expect(r.hovered).toBeNull()
    r = calendarReducer(r, { type: 'hover', date: '2026-12-15' }, config)
    expect(r.hovered).toBe('2026-12-15')
    const cancelled = calendarReducer(r, { type: 'cancelRange' }, config)
    expect(cancelled).toMatchObject({ anchor: null, hovered: null, range: { start: '2026-12-02', end: '2026-12-04' } })
    const cleared = calendarReducer(r, { type: 'clear' }, config)
    expect(cleared).toMatchObject({ anchor: null, hovered: null, range: null, value: null })
    expect(calendarReducer(cleared, { type: 'clear' }, config)).toBe(cleared)
  })

  test('CAL-32 controlled sync: setValue and setRange move the focus to the value and return the same object when nothing changes', () => {
    const config: CalendarConfig = { today: TODAY }
    const s0 = createCalendarState(config)
    const s1 = calendarReducer(s0, { type: 'setValue', value: '2026-03-05' }, config)
    expect(s1).toMatchObject({ value: '2026-03-05', focused: '2026-03-05', visible: { year: 2026, month: 3 } })
    expect(calendarReducer(s1, { type: 'setValue', value: '2026-03-05' }, config)).toBe(s1)
    const s2 = calendarReducer(s1, { type: 'setValue', value: null }, config)
    expect(s2).toMatchObject({ value: null, focused: '2026-03-05' })
    expect(calendarReducer(s2, { type: 'setValue', value: null }, config)).toBe(s2)
    expect(thrownCode(() => calendarReducer(s0, { type: 'setValue', value: '5/3/2026' }, config))).toBe('invalid-iso')
    const rc: CalendarConfig = { today: TODAY, mode: 'range' }
    const r0 = createCalendarState(rc)
    const r1 = calendarReducer(r0, { type: 'setRange', range: { start: '2026-05-09', end: '2026-05-02' } }, rc)
    expect(r1).toMatchObject({ range: { start: '2026-05-02', end: '2026-05-09' }, focused: '2026-05-02', visible: { year: 2026, month: 5 } })
    expect(calendarReducer(r1, { type: 'setRange', range: { start: '2026-05-02', end: '2026-05-09' } }, rc)).toBe(r1)
    expect(calendarReducer(r1, { type: 'setRange', range: null }, rc)).toMatchObject({ range: null })
    expect(calendarReducer(r0, { type: 'setRange', range: null }, rc)).toBe(r0)
  })
})

// ─────────────────────────────────────────────────────────────────────────── paging, views and cells

describe('paging and views', () => {
  test('CAL-33 page moves by whole months of the view calendar; show jumps to a month keeping the day', () => {
    const config: CalendarConfig = { today: TODAY }
    const s0 = createCalendarState(config)
    expect(calendarReducer(s0, { type: 'page', months: 1 }, config)).toMatchObject({ focused: '2027-01-23', visible: { year: 2027, month: 1 } })
    expect(calendarReducer(s0, { type: 'page', months: -1 }, config)).toMatchObject({ focused: '2026-11-23', visible: { year: 2026, month: 11 } })
    expect(calendarReducer(s0, { type: 'page', months: 12 }, config).focused).toBe('2027-12-23')
    expect(calendarReducer(s0, { type: 'page', months: 0 }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'page', months: Number.NaN }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'show', year: 2024, month: 2 }, config)).toMatchObject({ focused: '2024-02-23', visible: { year: 2024, month: 2 } })
    const end = createCalendarState(config, { focused: '2026-12-31' })
    expect(calendarReducer(end, { type: 'show', year: 2024, month: 2 }, config).focused).toBe('2024-02-29')
    expect(calendarReducer(s0, { type: 'show', year: 2026, month: 12 }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'show', year: 2026, month: 13 }, config)).toBe(s0)
    expect(calendarReducer(s0, { type: 'show', year: 99999, month: 1 }, config).visible).toEqual({ year: 9999, month: 11 })
    // Hijri view: show takes Hijri year and month.
    const hij: CalendarConfig = { today: '2026-02-18', calendar: 'islamic-umalqura' }
    expect(calendarReducer(createCalendarState(hij), { type: 'show', year: 1448, month: 1 }, hij)).toMatchObject({ focused: '2026-06-16', visible: { year: 1448, month: 1 } })
    expect(calendarReducer(createCalendarState(hij), { type: 'page', months: 1 }, hij).visible).toEqual({ year: 1447, month: 10 })
    // Bounds apply to paging.
    const bounded: CalendarConfig = { today: TODAY, max: '2027-01-10' }
    expect(calendarReducer(createCalendarState(bounded), { type: 'page', months: 1 }, bounded).focused).toBe('2027-01-10')
    expect(calendarReducer(createCalendarState(bounded), { type: 'page', months: 6 }, bounded).focused).toBe('2027-01-10')
  })

  test('CAL-34 switching the view calendar keeps the value and the focus, and recomputes the visible month', () => {
    const greg: CalendarConfig = { today: '2026-02-18' }
    const hij: CalendarConfig = { ...greg, calendar: 'islamic-umalqura' }
    const g = calendarReducer(createCalendarState(greg), { type: 'select' }, greg)
    expect(g).toMatchObject({ calendar: 'gregory', visible: { year: 2026, month: 2 }, value: '2026-02-18' })
    expect(calendarGrid(g, hij)).toMatchObject({ calendar: 'islamic-umalqura', year: 1447, month: 9 })
    const h = calendarReducer(g, { type: 'cancelRange' }, hij) // any action under the new config
    expect(h).toMatchObject({ calendar: 'islamic-umalqura', visible: { year: 1447, month: 9 }, value: '2026-02-18', focused: '2026-02-18' })
    const back = calendarReducer(h, { type: 'cancelRange' }, greg)
    expect(back).toMatchObject({ calendar: 'gregory', visible: { year: 2026, month: 2 }, value: '2026-02-18' })
    // A focus the Hijri table cannot show is brought inside it; the value is not touched.
    const old: CalendarConfig = { today: '1850-05-05' }
    const o = calendarReducer(createCalendarState(old), { type: 'select' }, old)
    const oh = calendarReducer(o, { type: 'cancelRange' }, { ...old, calendar: 'islamic-umalqura' })
    expect(oh).toMatchObject({ value: '1850-05-05', focused: '1882-12-12', visible: { year: 1300, month: 2 } })
    expect(calendarView(o, { ...old, calendar: 'islamic-umalqura' })).toMatchObject({ year: 1300, month: 2 })
  })

  test('CAL-35 calendarGrid and calendarView show the visible month with the config’s calendar and week start', () => {
    const config: CalendarConfig = { today: TODAY, firstDayOfWeek: 'sun' }
    const s = createCalendarState(config)
    expect(calendarGrid(s, config)).toEqual(monthGrid({ year: 2026, month: 12, firstDayOfWeek: 'sun' }))
    expect(calendarGrid(s, config, { fixedWeeks: true }).weeks.length).toBe(6)
    const view = calendarView(s, config)
    expect(view.weeks.map((w) => w.map((c) => c.iso))).toEqual(calendarGrid(s, config).weeks.map((w) => w.map((c) => c.iso)))
    expect(view.weeks.flat().filter((c) => c.focused).map((c) => c.iso)).toEqual([TODAY])
    expect(view.weeks.flat().filter((c) => c.today).map((c) => c.iso)).toEqual([TODAY])
    for (const cell of view.weeks.flat()) expect({ ...cell }).toMatchObject(calendarCellState(s, config, cell.iso))
  })

  test('CAL-36 cell state: focused, today, selected, disabled, unavailable, weekend and the range flags', () => {
    const config: CalendarConfig = { today: TODAY, min: '2026-12-10', max: '2026-12-28', isDateUnavailable: (d) => d === '2026-12-24', weekend: ['fri', 'sat'] }
    const s = calendarReducer(createCalendarState(config), { type: 'select', date: '2026-12-22' }, config)
    const cell = (d: string) => calendarCellState(s, config, d)
    expect(cell('2026-12-22')).toEqual({
      focused: true,
      today: false,
      selected: true,
      inRange: false,
      rangeStart: false,
      rangeEnd: false,
      pending: false,
      disabled: false,
      unavailable: false,
      selectable: true,
      weekend: false,
    })
    expect(cell(TODAY)).toMatchObject({ today: true, focused: false, selected: false })
    expect(cell('2026-12-24')).toMatchObject({ unavailable: true, disabled: false, selectable: false })
    expect(cell('2026-12-09')).toMatchObject({ disabled: true, unavailable: false, selectable: false })
    expect(cell('2026-12-29')).toMatchObject({ disabled: true, selectable: false })
    expect(cell('2026-12-25')).toMatchObject({ weekend: true }) // Friday
    expect(cell('2026-12-26')).toMatchObject({ weekend: true }) // Saturday
    expect(cell('2026-12-27')).toMatchObject({ weekend: false })
    expect(thrownCode(() => cell('26/12/2026'))).toBe('invalid-iso')
    // Range flags, pending and committed.
    const rc: CalendarConfig = { today: TODAY, mode: 'range' }
    let r = run(createCalendarState(rc), rc, [{ type: 'select', date: '2026-12-10' }, { type: 'hover', date: '2026-12-12' }])
    expect(calendarCellState(r, rc, '2026-12-10')).toMatchObject({ rangeStart: true, rangeEnd: false, inRange: true, selected: true, pending: true })
    expect(calendarCellState(r, rc, '2026-12-11')).toMatchObject({ rangeStart: false, rangeEnd: false, inRange: true, selected: false, pending: true })
    expect(calendarCellState(r, rc, '2026-12-12')).toMatchObject({ rangeEnd: true, inRange: true, selected: true, pending: true })
    expect(calendarCellState(r, rc, '2026-12-13')).toMatchObject({ inRange: false, pending: false, selected: false })
    r = calendarReducer(r, { type: 'select', date: '2026-12-12' }, rc)
    expect(calendarCellState(r, rc, '2026-12-11')).toMatchObject({ inRange: true, pending: false })
  })
})

// ─────────────────────────────────────────────────────────────────────────── properties, purity, budget

describe('properties', () => {
  test('CAL-37 property, seed 8086: 400 random sessions × 25 actions keep every invariant and never mutate their input', () => {
    const rnd = mulberry32(8086)
    const moves: CalendarMove[] = ['prevDay', 'nextDay', 'prevWeek', 'nextWeek', 'prevMonth', 'nextMonth', 'prevYear', 'nextYear', 'weekStart', 'weekEnd', 'monthStart', 'monthEnd']
    const lo = toJulianDay('1950-01-01')
    const hi = toJulianDay('2100-12-31')
    let actions = 0
    for (let i = 0; i < 400; i++) {
      const calendar: CalendarId = rnd() < 0.5 ? 'gregory' : 'islamic-umalqura'
      const mode = rnd() < 0.5 ? 'single' : 'range'
      const today = fromJulianDay(int(rnd, lo, hi))
      const min = rnd() < 0.5 ? addDays(today, -int(rnd, 0, 200)) : null
      const max = rnd() < 0.5 ? addDays(today, int(rnd, 0, 200)) : null
      const modulus = int(rnd, 2, 9)
      const unavailable = rnd() < 0.6 ? (d: IsoDate) => toJulianDay(d) % modulus === 0 : undefined
      const config: CalendarConfig = deepFreeze({ today, calendar, mode, min, max, isDateUnavailable: unavailable, firstDayOfWeek: pick(rnd, ['sat', 'sun', 'mon'] as const) })
      let s = deepFreeze(createCalendarState(config))
      const view = calendarViewRange(calendar)
      const lower = min !== null && min > view.min ? min : view.min
      const upper = max !== null && max < view.max ? max : view.max
      for (let step = 0; step < 25; step++) {
        const roll = rnd()
        const near = (): IsoDate => addDays(s.focused, int(rnd, -45, 45))
        const action: CalendarAction =
          roll < 0.6
            ? { type: 'move', move: pick(rnd, moves) }
            : roll < 0.72
              ? { type: 'select' }
              : roll < 0.8
                ? { type: 'select', date: near() }
                : roll < 0.87
                  ? { type: 'hover', date: rnd() < 0.2 ? null : near() }
                  : roll < 0.92
                    ? { type: 'page', months: int(rnd, -14, 14) }
                    : roll < 0.95
                      ? { type: 'focus', date: near() }
                      : roll < 0.97
                        ? { type: 'cancelRange' }
                        : { type: 'clear' }
        const before = JSON.stringify(s)
        const next = deepFreeze(calendarReducer(s, action, config))
        expect(JSON.stringify(s)).toBe(before) // input untouched (and frozen: a write would have thrown)
        if (JSON.stringify(next) === before) expect(next).toBe(s) // no change → same object
        s = next
        actions++
        // Focus: a real date, inside the bounds, available, and inside the visible month.
        expect(isIsoDate(s.focused)).toBe(true)
        expect(s.focused >= lower && s.focused <= upper).toBe(true)
        if (unavailable) expect(unavailable(s.focused), `${s.focused} after ${JSON.stringify(action)}`).toBe(false)
        const f = toCalendarDate(s.focused, calendar)
        expect(f.ok && { year: f.value.year, month: f.value.month }).toEqual(s.visible)
        expect(s.calendar).toBe(calendar)
        // Selection: only selectable dates, ranges ordered and free of unavailable days, modes do not leak.
        if (mode === 'single') {
          expect(s.range).toBeNull()
          expect(s.anchor).toBeNull()
          expect(s.hovered).toBeNull()
          if (s.value !== null) expect(s.value >= lower && s.value <= upper && !(unavailable?.(s.value) ?? false)).toBe(true)
        } else {
          expect(s.value).toBeNull()
          if (s.hovered !== null) expect(s.anchor).not.toBeNull()
          if (s.range !== null) {
            expect(s.range.start <= s.range.end).toBe(true)
            expect(s.range.start >= lower && s.range.end <= upper).toBe(true)
            if (unavailable) for (let d = s.range.start; d <= s.range.end; d = addDays(d, 1)) expect(unavailable(d)).toBe(false)
          }
          const painted = calendarPreviewRange(s, config)
          if (s.anchor !== null) expect(painted?.pending).toBe(true)
          if (painted !== null) expect(painted.start <= painted.end).toBe(true)
        }
        // The grid of the visible month always exists and contains the focus exactly once.
        const cells = calendarView(s, config).weeks.flat()
        expect(cells.filter((c) => c.focused).length).toBe(1)
        expect(cells.find((c) => c.focused)?.inMonth).toBe(true)
      }
    }
    expect(actions).toBe(10000)
  })

  test('CAL-38 property, seed 404: without unavailable days, 1500 single moves equal a naive UTC-Date model clamped to min/max', () => {
    const rnd = mulberry32(404)
    const fromUtc = (d: Date): IsoDate => d.toISOString().slice(0, 10) as IsoDate
    const utc = (iso: string): Date => new Date(`${iso}T00:00:00Z`)
    const shiftMonths = (iso: string, n: number): IsoDate => {
      const d = utc(iso)
      const day = d.getUTCDate()
      const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))
      const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
      first.setUTCDate(Math.min(day, length))
      return fromUtc(first)
    }
    const shiftDays = (iso: string, n: number): IsoDate => fromUtc(new Date(utc(iso).getTime() + n * 86400000))
    const order: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
    for (let i = 0; i < 1500; i++) {
      const today = fromJulianDay(int(rnd, toJulianDay('1800-01-01'), toJulianDay('2300-12-31')))
      const firstDayOfWeek = pick(rnd, order)
      const min = rnd() < 0.4 ? shiftDays(today, -int(rnd, 0, 60)) : null
      const max = rnd() < 0.4 ? shiftDays(today, int(rnd, 0, 60)) : null
      const config: CalendarConfig = { today, firstDayOfWeek, min, max }
      const offset = (utc(today).getUTCDay() - order.indexOf(firstDayOfWeek) + 7) % 7
      const d = utc(today)
      const monthLength = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
      const model: Record<CalendarMove, IsoDate> = {
        prevDay: shiftDays(today, -1),
        nextDay: shiftDays(today, 1),
        prevWeek: shiftDays(today, -7),
        nextWeek: shiftDays(today, 7),
        prevMonth: shiftMonths(today, -1),
        nextMonth: shiftMonths(today, 1),
        prevYear: shiftMonths(today, -12),
        nextYear: shiftMonths(today, 12),
        weekStart: shiftDays(today, -offset),
        weekEnd: shiftDays(today, 6 - offset),
        monthStart: shiftDays(today, 1 - d.getUTCDate()),
        monthEnd: shiftDays(today, monthLength - d.getUTCDate()),
      }
      const m = pick(rnd, Object.keys(model) as CalendarMove[])
      let expected = model[m]
      if (min !== null && expected < min) expected = min
      if (max !== null && expected > max) expected = max
      expect(move(createCalendarState(config), config, m).focused, `${m} from ${today}`).toBe(expected)
    }
  })

  test('CAL-39 the module is pure: no clock, no DOM, no timers, and only the two allowed imports', () => {
    const code = fs
      .readFileSync(path.join(import.meta.dirname, 'index.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    expect(code).not.toMatch(/\bIntl\b|Date\.now|new Date\(|\bwindow\b|\bdocument\b|setTimeout|setInterval|\bfetch\(|\brequire\(|KeyboardEvent/)
    expect([...code.matchAll(/from '([^']+)'/g)].map((m) => m[1]).sort()).toEqual(['../keyboard', '@hayzo/arabic/date'])
  })

  test('CAL-40 budget: 20,000 reducer moves and 3,000 rendered views well under 5 s', () => {
    const config: CalendarConfig = { today: TODAY, mode: 'range', isDateUnavailable: (d) => d.endsWith('-13') }
    const moves: CalendarMove[] = ['nextDay', 'nextWeek', 'nextMonth', 'prevDay', 'weekEnd', 'prevWeek', 'monthStart', 'prevMonth']
    const t0 = performance.now()
    let s = createCalendarState(config)
    s = calendarReducer(s, { type: 'select' }, config)
    for (let i = 0; i < 20000; i++) s = calendarReducer(s, { type: 'move', move: moves[i % moves.length] as CalendarMove }, config)
    let cells = 0
    for (let i = 0; i < 3000; i++) cells += calendarView(s, config).weeks.length
    const elapsed = performance.now() - t0
    expect(cells).toBeGreaterThan(0)
    expect(elapsed).toBeLessThan(5000)
  })
})

// ─────────────────────────────────────────────────────────────────────────── review: adversarial cases

describe('adversarial review', () => {
  const ALL_MOVES: CalendarMove[] = ['prevDay', 'nextDay', 'prevWeek', 'nextWeek', 'prevMonth', 'nextMonth', 'prevYear', 'nextYear', 'weekStart', 'weekEnd', 'monthStart', 'monthEnd']

  test('CAL-41 calendarViewRange hands out a frozen answer: a caller cannot move the edges every later grid and reducer call clamps against', () => {
    for (const calendar of ['gregory', 'islamic-umalqura'] as const) {
      const view = calendarViewRange(calendar)
      expect(Object.isFrozen(view) && Object.isFrozen(view.firstMonth) && Object.isFrozen(view.lastMonth), calendar).toBe(true)
      for (const write of [
        () => ((view.firstMonth as { year: number }).year = 5000),
        () => ((view.lastMonth as { month: number }).month = 1),
        () => ((view as { min: string }).min = '2026-01-01'),
      ]) {
        try {
          write()
        } catch {
          // a frozen object throws in strict mode; either way nothing may change
        }
      }
    }
    expect(calendarViewRange('gregory')).toEqual({ firstMonth: { year: 1, month: 2 }, lastMonth: { year: 9999, month: 11 }, min: '0001-02-01', max: '9999-11-30' })
    expect(calendarViewRange('islamic-umalqura')).toEqual({ firstMonth: { year: 1300, month: 2 }, lastMonth: { year: 1600, month: 11 }, min: '1882-12-12', max: '2174-10-26' })
    const config: CalendarConfig = { today: TODAY }
    const s = createCalendarState(config)
    expect(calendarReducer(s, { type: 'show', year: -5, month: 1 }, config).focused).toBe('0001-02-23')
    expect(calendarReducer(s, { type: 'show', year: 1e9, month: 12 }, config).focused).toBe('9999-11-23')
  })

  test('CAL-42 an unknown move or action — including names every object inherits — changes nothing and returns the same state object', () => {
    for (const config of [{ today: TODAY }, { today: TODAY, calendar: 'islamic-umalqura', mode: 'range' }] as CalendarConfig[]) {
      const s = createCalendarState(config)
      for (const name of ['toString', 'constructor', '__proto__', 'hasOwnProperty', 'valueOf', '', 'nextDecade', 'NEXTDAY', 'next-day']) {
        expect(calendarReducer(s, { type: 'move', move: name as never }, config), name).toBe(s)
        expect(calendarReducer(s, { type: name as never }, config), name).toBe(s)
        expect(calendarKeyAction({ key: name }, { dir: 'rtl' }), name).toBeNull()
      }
      for (const move of [null, undefined, 1, {}, []]) expect(calendarReducer(s, { type: 'move', move: move as never }, config)).toBe(s)
      // Dates that are not dates: pointer actions ignore them, the controlled sync refuses them with a code.
      for (const date of ['', ' ', '٢٠٢٦-١٢-٢٤', '2026-02-30', '2026-12-24 ', '2026-12-24\u200f', 'x'.repeat(100000), null, undefined, 20261224, {}]) {
        expect(calendarReducer(s, { type: 'focus', date: date as never }, config)).toBe(s)
        // An absent date means "the focused date" for select, so only real non-dates are tried there.
        if (date !== undefined && date !== null) expect(calendarReducer(s, { type: 'select', date: date as never }, config)).toBe(s)
        expect(calendarReducer(s, { type: 'hover', date: date as never }, config)).toBe(s)
        if (date !== null) expect(thrownCode(() => calendarReducer(s, { type: 'setValue', value: date as never }, config))).toBe('invalid-iso')
        expect(thrownCode(() => calendarReducer(s, { type: 'setRange', range: { start: date as never, end: TODAY } }, config))).toBe('invalid-iso')
        if (date !== undefined) expect(thrownCode(() => createCalendarState({ ...config, today: date as never }))).toBe('invalid-iso')
      }
    }
  })

  test('CAL-43 after the config changes under a state (view calendar, bounds), calendarCellState and calendarView agree cell by cell and exactly one selectable cell holds the roving focus', () => {
    const stale = deepFreeze(createCalendarState({ today: TODAY }, { value: '1700-05-05' }))
    expect(stale.focused).toBe('1700-05-05')
    const configs: CalendarConfig[] = [
      { today: TODAY, calendar: 'islamic-umalqura' }, // 1700 is before the Umm al-Qura table
      { today: TODAY, min: '2026-01-10', max: '2026-01-20' },
      { today: TODAY, calendar: 'islamic-umalqura', min: '2030-01-01', firstDayOfWeek: 'sun' },
      { today: TODAY, mode: 'range', max: '1650-01-01', isDateUnavailable: (d) => d.endsWith('-01') },
    ]
    for (const config of configs) {
      const view = calendarView(stale, config)
      const cells = view.weeks.flat()
      const focused = cells.filter((c) => c.focused)
      expect(focused.length).toBe(1)
      expect(focused[0]).toMatchObject({ selectable: true, disabled: false, unavailable: false, inMonth: true })
      for (const cell of cells) {
        const { iso, year: _y, month: _m, day: _d, inMonth: _i, weekday: _w, ...stateOnly } = cell
        expect(calendarCellState(stale, config, iso), iso).toEqual(stateOnly)
      }
      // The stale focus is not reported as focused, and the next reducer call starts from the cell the view shows.
      expect(calendarCellState(stale, config, '1700-05-05').focused).toBe(false)
      expect(calendarReducer(stale, { type: 'hover', date: null }, config).focused).toBe((focused[0] as { iso: IsoDate }).iso)
      expect(calendarGrid(stale, config).first).toBe(view.first)
    }
  })

  test('CAL-44 property, seed 1300: 600 random key walks — an RTL walk equals the LTR walk with ArrowLeft and ArrowRight swapped, in both views, with and without bounds and unavailable days', () => {
    const rnd = mulberry32(1300)
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Enter', ' ']
    const mirror = (key: string): string => (key === 'ArrowLeft' ? 'ArrowRight' : key === 'ArrowRight' ? 'ArrowLeft' : key)
    const press = (state: CalendarState, config: CalendarConfig, key: KeyInput, dir: Dir): CalendarState => {
      const action = calendarKeyAction(key, { dir })
      return action === null ? state : calendarReducer(state, action, config)
    }
    let moved = 0
    for (let i = 0; i < 600; i++) {
      const today = fromJulianDay(int(rnd, toJulianDay('1900-01-01'), toJulianDay('2150-12-31')))
      const bounded = rnd() < 0.4
      const blocked = pick(rnd, ['fri', 'sat', 'tue'] as const)
      const config: CalendarConfig = {
        today,
        calendar: pick(rnd, ['gregory', 'islamic-umalqura'] as const),
        mode: pick(rnd, ['single', 'range'] as const),
        firstDayOfWeek: pick(rnd, ['sat', 'sun', 'mon'] as const),
        min: bounded ? addDays(today, -int(rnd, 0, 40)) : null,
        max: bounded ? addDays(today, int(rnd, 0, 40)) : null,
        isDateUnavailable: rnd() < 0.4 ? (d) => weekday(d) === blocked : undefined,
      }
      let rtl = createCalendarState(config)
      let ltr = rtl
      for (let step = 0; step < 12; step++) {
        const key = pick(rnd, keys)
        const mods = { shift: rnd() < 0.2, ctrl: rnd() < 0.1 }
        const before = rtl
        rtl = press(rtl, config, { key, ...mods }, 'rtl')
        ltr = press(ltr, config, { key: mirror(key), ...mods }, 'ltr')
        expect(rtl, `walk ${i} step ${step} ${key}`).toEqual(ltr)
        if (rtl !== before) moved++
      }
      // In RTL, ArrowLeft goes forward in time and ArrowRight back; vertical keys do not care about direction.
      const start = createCalendarState(config)
      expect(press(start, config, { key: 'ArrowLeft' }, 'rtl').focused >= start.focused).toBe(true)
      expect(press(start, config, { key: 'ArrowRight' }, 'rtl').focused <= start.focused).toBe(true)
      for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']) {
        expect(press(start, config, { key }, 'rtl')).toEqual(press(start, config, { key }, 'ltr'))
      }
    }
    expect(moved).toBeGreaterThan(3000)
  })

  test('CAL-45 boundary dates and absurd amounts: the edges of each view, a one-day window, and page / show with huge or non-finite numbers', () => {
    for (const calendar of ['gregory', 'islamic-umalqura'] as const) {
      const view = calendarViewRange(calendar)
      const config: CalendarConfig = { today: TODAY, calendar }
      const atMin = createCalendarState(config, { focused: view.min })
      const atMax = createCalendarState(config, { focused: view.max })
      for (const m of ['prevDay', 'prevWeek', 'prevMonth', 'prevYear', 'monthStart'] as const) expect(move(atMin, config, m), `${calendar} ${m}`).toBe(atMin)
      for (const m of ['nextDay', 'nextWeek', 'nextMonth', 'nextYear', 'monthEnd'] as const) expect(move(atMax, config, m), `${calendar} ${m}`).toBe(atMax)
      expect(move(atMin, config, 'nextDay').focused).toBe(addDays(view.min, 1))
      expect(move(atMax, config, 'prevDay').focused).toBe(addDays(view.max, -1))
      // Every cell of both edge grids is a real date the calendar can express, with six rows too.
      for (const edge of [view.firstMonth, view.lastMonth]) {
        const grid = monthGrid({ ...edge, calendar, fixedWeeks: true })
        expect(grid.weeks.length).toBe(6)
        for (const cell of grid.weeks.flat()) {
          expect(isIsoDate(cell.iso)).toBe(true)
          expect(toCalendarDate(cell.iso, calendar)).toEqual({ ok: true, value: { calendar, year: cell.year, month: cell.month, day: cell.day } })
        }
        expect(grid.weeks.flat().filter((c) => c.inMonth).length).toBe(grid.days)
      }
      // One month further out there is no grid.
      expect(thrownCode(() => monthGrid({ year: view.firstMonth.year, month: 1, calendar }))).toBe('out-of-range')
      expect(thrownCode(() => monthGrid({ year: view.lastMonth.year, month: 12, calendar }))).toBe('out-of-range')

      const s = createCalendarState(config)
      for (const months of [1e9, Number.MAX_SAFE_INTEGER, 1e300]) {
        expect(calendarReducer(s, { type: 'page', months }, config).focused, String(months)).toBe(view.max)
        expect(calendarReducer(s, { type: 'page', months: -months }, config).focused, String(months)).toBe(view.min)
      }
      for (const months of [0, -0, 0.4, -0.9, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        expect(calendarReducer(s, { type: 'page', months }, config), String(months)).toBe(s)
      }
      for (const [year, month] of [
        [2026.5, 1],
        [2026, 1.5],
        [2026, 0],
        [2026, 13],
        [Number.NaN, 1],
        [Number.POSITIVE_INFINITY, 1],
        ['2026' as never, 1],
      ] as [number, number][]) {
        expect(calendarReducer(s, { type: 'show', year, month }, config), `${year}-${month}`).toBe(s)
      }
      expect(monthOfState(calendarReducer(s, { type: 'show', year: -1e9, month: 6 }, config))).toEqual(view.firstMonth)
      expect(monthOfState(calendarReducer(s, { type: 'show', year: 1e9, month: 6 }, config))).toEqual(view.lastMonth)
    }

    // A window of one day: nothing moves, and the day can still be picked in both modes.
    for (const calendar of ['gregory', 'islamic-umalqura'] as const) {
      const single: CalendarConfig = { today: '2020-01-01', calendar, min: TODAY, max: TODAY }
      const only = createCalendarState(single)
      expect(only.focused).toBe(TODAY)
      for (const m of ALL_MOVES) expect(move(only, single, m), m).toBe(only)
      expect(calendarReducer(only, { type: 'page', months: 3 }, single)).toBe(only)
      expect(calendarReducer(only, { type: 'select' }, single).value).toBe(TODAY)
      const range: CalendarConfig = { ...single, mode: 'range' }
      expect(run(createCalendarState(range), range, [{ type: 'select' }, 'nextMonth', { type: 'select' }]).range).toEqual({ start: TODAY, end: TODAY })
      const view = calendarView(only, single).weeks.flat()
      expect(view.filter((c) => c.selectable).map((c) => c.iso)).toEqual([TODAY])
      expect(view.filter((c) => c.focused).map((c) => c.iso)).toEqual([TODAY])
    }
    // min and max in the wrong order, or a window the view cannot reach, are refused with a code.
    expect(thrownCode(() => createCalendarState({ today: TODAY, min: '2026-12-24', max: TODAY }))).toBe('invalid-argument')
    expect(thrownCode(() => createCalendarState({ today: TODAY, calendar: 'islamic-umalqura', max: '1800-01-01' }))).toBe('invalid-argument')
    expect(thrownCode(() => createCalendarState({ today: TODAY, calendar: 'islamic-umalqura', min: '2200-01-01' }))).toBe('invalid-argument')
  })

  test('CAL-46 repeated and idempotent actions, seed 77: sending any non-move action a second time returns the very same state object (600 states)', () => {
    const rnd = mulberry32(77)
    for (let i = 0; i < 600; i++) {
      const today = fromJulianDay(int(rnd, toJulianDay('1950-01-01'), toJulianDay('2100-12-31')))
      const blocked = pick(rnd, ['fri', 'mon'] as const)
      const config: CalendarConfig = deepFreeze({
        today,
        calendar: pick(rnd, ['gregory', 'islamic-umalqura'] as const),
        mode: pick(rnd, ['single', 'range'] as const),
        min: rnd() < 0.3 ? addDays(today, -int(rnd, 0, 60)) : null,
        max: rnd() < 0.3 ? addDays(today, int(rnd, 0, 60)) : null,
      })
      const withCallback: CalendarConfig = rnd() < 0.5 ? { ...config, isDateUnavailable: (d) => weekday(d) === blocked } : config
      const near = (): IsoDate => addDays(today, int(rnd, -80, 80))
      let s = createCalendarState(withCallback)
      for (let step = 0; step < int(rnd, 0, 6); step++) s = calendarReducer(s, { type: 'move', move: pick(rnd, ALL_MOVES) }, withCallback)
      const a = near()
      const b = near()
      const actions: CalendarAction[] = [
        { type: 'focus', date: a },
        { type: 'hover', date: a },
        { type: 'hover', date: null },
        { type: 'setValue', value: a },
        { type: 'setValue', value: null },
        { type: 'setRange', range: { start: a, end: b } },
        { type: 'setRange', range: null },
        { type: 'show', year: s.visible.year, month: int(rnd, 1, 12) },
        { type: 'cancelRange' },
        { type: 'clear' },
      ]
      if (withCallback.mode !== 'range') actions.push({ type: 'select', date: a }, { type: 'select' })
      const action = pick(rnd, actions)
      const once = calendarReducer(deepFreeze(s), action, withCallback)
      const twice = calendarReducer(deepFreeze(once), action, withCallback)
      expect(twice, `${JSON.stringify(action)} on ${JSON.stringify(s)}`).toBe(once)
      // Whatever happened, the focus is a real date inside the window and inside the month on screen.
      expect(isIsoDate(once.focused)).toBe(true)
      const lower = withCallback.min ?? calendarViewRange(once.calendar).min
      const upper = withCallback.max ?? calendarViewRange(once.calendar).max
      expect(once.focused >= lower && once.focused <= upper).toBe(true)
      expect(monthOfState(once)).toEqual(monthOfDate(once.focused, once.calendar))
    }
  })
})

describe('adversarial review: month-sized moves and unavailable days', () => {
  const weekendClosed = (d: IsoDate): boolean => weekday(d) === 'fri' || weekday(d) === 'sat'

  test('CAL-47 a month, year, page or show move whose target day is unavailable stays inside the requested month instead of skipping it', () => {
    const config: CalendarConfig = { today: TODAY, isDateUnavailable: weekendClosed }
    const from = (date: string): CalendarState => createCalendarState(config, { focused: date })
    // Page Down from Thursday 29 January: 28 February 2026 is a Saturday. February is shown, not March.
    expect(weekday('2026-02-28')).toBe('sat')
    expect(move(from('2026-01-29'), config, 'nextMonth')).toMatchObject({ focused: '2026-02-26', visible: { year: 2026, month: 2 } })
    // Page Up from Monday 1 June: 1 May 2026 is a Friday. May is shown, not April.
    expect(weekday('2026-05-01')).toBe('fri')
    expect(move(from('2026-06-01'), config, 'prevMonth')).toMatchObject({ focused: '2026-05-03', visible: { year: 2026, month: 5 } })
    expect(calendarReducer(from('2026-06-01'), { type: 'page', months: -1 }, config)).toMatchObject({ focused: '2026-05-03', visible: { year: 2026, month: 5 } })
    expect(calendarReducer(from('2026-06-01'), { type: 'show', year: 2026, month: 5 }, config)).toMatchObject({ focused: '2026-05-03', visible: { year: 2026, month: 5 } })
    expect(calendarReducer(from('2026-01-29'), { type: 'show', year: 2026, month: 2 }, config)).toMatchObject({ focused: '2026-02-26', visible: { year: 2026, month: 2 } })
    // A year from 29 February 2024: 28 February 2025 is a Friday.
    expect(move(from('2024-02-29'), config, 'nextYear')).toMatchObject({ focused: '2025-02-27', visible: { year: 2025, month: 2 } })
    // An unavailable target in the middle of the month still goes onward, as before.
    expect(move(from('2026-05-10'), config, 'nextMonth').focused).toBe('2026-06-10')
    expect(move(from('2026-05-12'), config, 'nextMonth').focused).toBe('2026-06-14') // 12 June is a Friday
    expect(move(from('2026-07-12'), config, 'prevMonth').focused).toBe('2026-06-11') // backwards: Thursday

    // Only when the whole month is closed does the move pass it, in the direction of travel.
    const mayClosed: CalendarConfig = { today: TODAY, isDateUnavailable: (d) => d.startsWith('2026-05') }
    expect(move(createCalendarState(mayClosed, { focused: '2026-06-15' }), mayClosed, 'prevMonth').focused).toBe('2026-04-30')
    expect(move(createCalendarState(mayClosed, { focused: '2026-04-15' }), mayClosed, 'nextMonth').focused).toBe('2026-06-01')
    expect(calendarReducer(createCalendarState(mayClosed, { focused: '2026-04-15' }), { type: 'show', year: 2026, month: 5 }, mayClosed).focused).toBe('2026-06-01')

    // The Hijri view counts Hijri months: Muharram 1447 has 30 days, Safar 29.
    const safar1 = hijri(1447, 2, 1)
    const safar29 = hijri(1447, 2, 29)
    const hij: CalendarConfig = { today: TODAY, calendar: 'islamic-umalqura', isDateUnavailable: (d) => d === safar1 || d === safar29 }
    expect(move(createCalendarState(hij, { focused: hijri(1447, 3, 1) }), hij, 'prevMonth')).toMatchObject({ focused: hijri(1447, 2, 2), visible: { year: 1447, month: 2 } })
    expect(move(createCalendarState(hij, { focused: hijri(1447, 1, 30) }), hij, 'nextMonth')).toMatchObject({ focused: hijri(1447, 2, 28), visible: { year: 1447, month: 2 } })

    // With a bound inside the month, the move never ends on the far side of where it started.
    const bounded: CalendarConfig = { today: TODAY, min: '2026-03-10', isDateUnavailable: (d) => d === '2026-03-10' }
    expect(move(createCalendarState(bounded, { focused: '2026-03-20' }), bounded, 'prevMonth').focused).toBe('2026-03-11')
    const walled: CalendarConfig = { today: TODAY, min: '2026-03-10', isDateUnavailable: (d) => d >= '2026-03-10' && d <= '2026-03-19' }
    const stuck = createCalendarState(walled, { focused: '2026-03-20' })
    expect(move(stuck, walled, 'prevMonth')).toBe(stuck)
    expect(calendarReducer(stuck, { type: 'page', months: -1 }, walled)).toBe(stuck)
  })

  test('CAL-49 when the focused day itself has become unavailable under the state, a forward move with nothing open ahead stays put — it never ends behind where it started, nor a backward move ahead', () => {
    const open: CalendarConfig = { today: TODAY }
    const state = createCalendarState(open, { focused: '2026-03-20' })
    // Availability changes between calls: 20–28 March close, the 15th stays open, and the window ends on the 28th.
    const forward: CalendarConfig = { today: TODAY, max: '2026-03-28', isDateUnavailable: (d) => d >= '2026-03-16' && d <= '2026-03-28' }
    for (const m of ['nextDay', 'nextWeek', 'nextMonth', 'nextYear', 'weekEnd', 'monthEnd'] as const) expect(move(state, forward, m), m).toBe(state)
    expect(calendarReducer(state, { type: 'page', months: 1 }, forward)).toBe(state)
    expect(calendarReducer(state, { type: 'show', year: 2026, month: 4 }, forward)).toBe(state)
    expect(move(state, forward, 'prevDay').focused).toBe('2026-03-15')
    // The mirror image: the window starts on the 12th, 12–24 March close, the 25th stays open.
    const backward: CalendarConfig = { today: TODAY, min: '2026-03-12', isDateUnavailable: (d) => d >= '2026-03-12' && d <= '2026-03-24' }
    for (const m of ['prevDay', 'prevWeek', 'prevMonth', 'prevYear', 'weekStart', 'monthStart'] as const) expect(move(state, backward, m), m).toBe(state)
    expect(calendarReducer(state, { type: 'page', months: -1 }, backward)).toBe(state)
    expect(calendarReducer(state, { type: 'show', year: 2026, month: 2 }, backward)).toBe(state)
    expect(move(state, backward, 'nextWeek').focused).toBe('2026-03-27')
    // And the ordinary case on the max side: the bound day is closed, the day before it is not.
    const capped: CalendarConfig = { today: TODAY, max: '2026-03-28', isDateUnavailable: (d) => d === '2026-03-28' }
    expect(move(state, capped, 'nextMonth').focused).toBe('2026-03-27')
    expect(calendarReducer(state, { type: 'page', months: 3 }, capped).focused).toBe('2026-03-27')
  })

  test('CAL-48 property, seed 2026: with one or two weekdays closed, 800 page, show and Page-key moves in both views always show the month that was asked for, on an available day', () => {
    const rnd = mulberry32(2026)
    const days: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
    for (let i = 0; i < 800; i++) {
      const calendar = pick(rnd, ['gregory', 'islamic-umalqura'] as const)
      const closed = [pick(rnd, days), pick(rnd, days)]
      const config: CalendarConfig = { today: TODAY, calendar, isDateUnavailable: (d) => closed.includes(weekday(d)) }
      const state = createCalendarState(config, { focused: fromJulianDay(int(rnd, toJulianDay('1950-01-01'), toJulianDay('2100-12-31'))) })
      const here = monthOfState(state)
      const kind = int(rnd, 0, 2)
      let months: number
      let next: CalendarState
      if (kind === 0) {
        months = int(rnd, -14, 14)
        next = calendarReducer(state, { type: 'page', months }, config)
      } else if (kind === 1) {
        months = int(rnd, -30, 30)
        const index = here.year * 12 + (here.month - 1) + months
        next = calendarReducer(state, { type: 'show', year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 }, config)
      } else {
        const key = pick(rnd, ['PageUp', 'PageDown'])
        const shift = rnd() < 0.5
        months = (key === 'PageUp' ? -1 : 1) * (shift ? 12 : 1)
        next = calendarReducer(state, calendarKeyAction({ key, shift }, { dir: pick(rnd, ['ltr', 'rtl'] as const) }) as CalendarAction, config)
      }
      const index = here.year * 12 + (here.month - 1) + months
      expect(monthOfState(next), `${calendar} ${state.focused} ${kind} ${months}`).toEqual({ year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 })
      expect(closed.includes(weekday(next.focused))).toBe(false)
      expect(monthOfDate(next.focused, calendar)).toEqual(monthOfState(next))
    }
  })
})

function monthOfState(state: CalendarState): { year: number; month: number } {
  return { year: state.visible.year, month: state.visible.month }
}

function monthOfDate(date: IsoDate, calendar: CalendarId): { year: number; month: number } {
  const d = toCalendarDate(date, calendar)
  if (!d.ok) throw new Error(`${date} is outside ${calendar}`)
  return { year: d.value.year, month: d.value.month }
}
