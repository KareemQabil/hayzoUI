// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/calendar'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, type ScopeSelection } from '../../testing'
import { ExperienceScope } from '../../platform/experience'
import { Calendar, CALENDAR_CONTRACT, RangeCalendar, useCalendar, type CalendarDateRange, type CalendarProps, type UseCalendarOptions } from './index'

afterEach(cleanup)

const TODAY = '2026-12-23'
const recipe = readStyles('@hayzo/styles/components/calendar/calendar.css')
const grid = () => screen.getByRole('grid')
const cell = (date: string) => grid().querySelector<HTMLElement>(`[data-date="${date}"]`)!
const days = () => [...grid().querySelectorAll('[data-slot="day-number"]')].map((el) => el.textContent)
const press = (key: string, more: object = {}) => act(() => void fireEvent.keyDown(document.activeElement!, { key, ...more }))
const focused = () => document.activeElement?.getAttribute('data-date')
const english: ScopeSelection = { language: 'en' }

describe('Calendar — value and calendars', () => {
  test('CL-01 README snippet: a label is enough; Arabic month, digits, Saturday first (Egypt), today focusable, and picking a day gives ISO', () => {
    const onValueChange = vi.fn()
    inScope(<Calendar label="تاريخ التسليم" today={TODAY} onValueChange={onValueChange} />)
    expect(screen.getByRole('group', { name: 'تاريخ التسليم' })).toBeTruthy()
    expect(grid().getAttribute('aria-label')).toBe('ديسمبر ٢٠٢٦')
    expect(within(grid()).getAllByRole('columnheader').map((th) => th.getAttribute('aria-label'))).toEqual(['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'])
    expect(days()).toHaveLength(31)
    expect(days()[0]).toBe('١')
    const today = screen.getByRole('gridcell', { name: 'الأربعاء، ٢٣ ديسمبر ٢٠٢٦، تاريخ اليوم' })
    expect([today.getAttribute('aria-current'), today.tabIndex, grid().querySelectorAll('[tabindex="0"]').length]).toEqual(['date', 0, 1])
    fireEvent.click(cell('2026-12-16'))
    expect(onValueChange.mock.calls).toEqual([['2026-12-16', { calendar: 'gregory' }]])
    expect(screen.getByRole('gridcell', { selected: true }).getAttribute('data-date')).toBe('2026-12-16')
  })

  test('CL-02 the week starts and ends by region: Sunday in Saudi Arabia; an unsupported region gets the ISO week and no weekend', () => {
    const first = () => within(grid()).getAllByRole('columnheader')[0]!.getAttribute('aria-label')
    const weekend = () => within(grid()).getAllByRole('columnheader').filter((th) => th.hasAttribute('data-weekend')).map((th) => th.getAttribute('aria-label'))
    inScope(<Calendar label="x" today={TODAY} />, { locale: 'ar-SA' })
    expect([first(), weekend()]).toEqual(['الأحد', ['الجمعة', 'السبت']])
    cleanup()
    inScope(<Calendar label="x" today={TODAY} />, { language: 'en', region: 'EG' })
    expect([first(), weekend()]).toEqual(['Saturday', ['Saturday', 'Friday']])
    cleanup()
    inScope(<Calendar label="x" today={TODAY} />, english)
    expect([first(), weekend()]).toEqual(['Monday', []])
    cleanup()
    inScope(<Calendar label="x" today={TODAY} firstDayOfWeek="sun" weekend={['sat', 'sun']} />, english)
    expect([first(), weekend()]).toEqual(['Sunday', ['Sunday', 'Saturday']])
  })

  test('CL-03 the Hijri grid is a Hijri month: every day of three years agrees with ICU Umm al-Qura, and no month has a 31st', () => {
    const icu = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' })
    inScope(<Calendar label="x" today={TODAY} calendar="islamic-umalqura" defaultValue="2024-08-01" />, { language: 'ar', numerals: 'latn' })
    let checked = 0
    for (let month = 0; month < 36; month++) {
      const cells = [...grid().querySelectorAll<HTMLElement>('[data-date]')]
      expect([29, 30]).toContain(cells.length)
      cells.forEach((el, i) => {
        const day = icu.formatToParts(new Date(`${el.dataset.date}T00:00:00Z`)).find((p) => p.type === 'day')!.value
        expect([el.querySelector('[data-slot="day-number"]')!.textContent, i + 1], el.dataset.date).toEqual([day, Number(day)])
        checked++
      })
      fireEvent.click(screen.getByRole('button', { name: 'الشهر التالي' }))
    }
    expect(checked).toBeGreaterThan(1060)
  })

  test('CL-04 the dates a competing library gets wrong: 1 Shawwal 1446 is 2025-03-30 and 1 Muharram 1447 is 2025-06-26', () => {
    inScope(<Calendar label="x" today={TODAY} calendar="islamic-umalqura" defaultValue="2025-03-30" />)
    expect(grid().getAttribute('aria-label')).toBe('شوال ١٤٤٦ هـ')
    expect(cell('2025-03-30').getAttribute('aria-label')).toBe('الأحد، ١ شوال ١٤٤٦ هـ')
    cleanup()
    inScope(<Calendar label="x" today={TODAY} calendar="islamic-umalqura" defaultValue="2025-06-26" />)
    expect([grid().getAttribute('aria-label'), days()[0], cell('2025-06-26').getAttribute('aria-label')]).toEqual(['محرم ١٤٤٧ هـ', '١', 'الخميس، ١ محرم ١٤٤٧ هـ'])
  })

  test('CL-05 switching the calendar changes the view and never the value; the switcher exists only when two calendars are allowed', () => {
    const onValueChange = vi.fn()
    const onCalendarChange = vi.fn()
    inScope(<Calendar label="x" today={TODAY} defaultValue="2026-12-16" calendars={['gregory', 'islamic-umalqura']} onValueChange={onValueChange} onCalendarChange={onCalendarChange} />)
    const switcher = screen.getByRole('group', { name: 'نوع التقويم' })
    expect(within(switcher).getByRole('button', { pressed: true }).textContent).toBe('ميلادي')
    fireEvent.click(within(switcher).getByRole('button', { name: 'هجري' }))
    expect([grid().getAttribute('aria-label'), screen.getByRole('gridcell', { selected: true }).textContent]).toEqual(['رجب ١٤٤٨ هـ', '٧'])
    expect([onValueChange.mock.calls.length, onCalendarChange.mock.calls]).toEqual([0, [['islamic-umalqura']]])
    cleanup()
    inScope(<Calendar label="x" today={TODAY} />)
    expect(screen.queryByRole('group', { name: 'نوع التقويم' })).toBeNull()
  })

  test('CL-06 the scope decides the default calendar and digits', () => {
    inScope(<Calendar label="Due" today={TODAY} />, { language: 'en', calendar: 'islamic-umalqura' })
    expect(grid().getAttribute('aria-label')).toBe('Rajab 1448 AH')
    expect(days()[0]).toBe('1')
  })

  test('CL-07 a selected date outside the Umm al-Qura table is reported and nothing is marked as selected; in Gregorian it shows', () => {
    inScope(<Calendar label="x" today={TODAY} defaultValue="1850-01-01" calendars={['gregory', 'islamic-umalqura']} defaultCalendar="islamic-umalqura" />)
    expect(screen.getByText(/خارج جدول تقويم أم القرى/).getAttribute('role')).toBe('status')
    expect(screen.queryByRole('gridcell', { selected: true })).toBeNull()
    expect(screen.getByRole('button', { name: 'الشهر السابق' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'ميلادي' }))
    expect(screen.queryByText(/خارج جدول تقويم أم القرى/)).toBeNull()
  })

  test('CL-08 dual display: the other day number in every cell, both dates in its name, and the months it touches', () => {
    inScope(<Calendar label="x" today={TODAY} defaultValue="2026-12-16" dualDisplay />)
    const day = cell('2026-12-16')
    expect([...day.children].map((el) => el.textContent)).toEqual(['١٦', '٧'])
    expect(day.getAttribute('aria-label')).toBe('الأربعاء، ١٦ ديسمبر ٢٠٢٦، الأربعاء، ٧ رجب ١٤٤٨ هـ')
    expect(screen.getByText('جمادى الآخرة ١٤٤٨ هـ – رجب ١٤٤٨ هـ')).toBeTruthy()
  })
})

describe('Calendar — keyboard and navigation', () => {
  test('CL-09 horizontal arrows are logical: ArrowLeft is the next day in RTL and the previous one in LTR; focus follows', () => {
    inScope(<Calendar label="x" today={TODAY} />)
    act(() => cell(TODAY).focus())
    press('ArrowLeft')
    expect(focused()).toBe('2026-12-24')
    press('ArrowRight')
    press('ArrowRight')
    expect(focused()).toBe('2026-12-22')
    press('ArrowDown')
    expect(focused()).toBe('2026-12-29')
    cleanup()
    inScope(<Calendar label="x" today={TODAY} />, english)
    act(() => cell(TODAY).focus())
    press('ArrowLeft')
    expect(focused()).toBe('2026-12-22')
    expect(document.activeElement?.getAttribute('tabindex')).toBe('0')
  })

  test('CL-10 Home, End, Page keys and their modifiers move by week, month and year of the display calendar', () => {
    inScope(<Calendar label="x" today={TODAY} calendar="islamic-umalqura" defaultValue="2026-12-16" />)
    act(() => cell('2026-12-16').focus())
    press('Home')
    expect(focused()).toBe('2026-12-12') // Saturday
    press('End')
    expect(focused()).toBe('2026-12-18') // Friday
    press('PageDown')
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/٩ شعبان ١٤٤٨ هـ/)
    press('PageUp', { shiftKey: true })
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/٩ شعبان ١٤٤٧ هـ/)
    press('Home', { ctrlKey: true })
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/ ١ شعبان ١٤٤٧ هـ/)
  })

  test('CL-11 Enter and Space pick the focused day; a key that is not ours is left alone', () => {
    const onValueChange = vi.fn()
    inScope(<Calendar label="x" today={TODAY} onValueChange={onValueChange} />)
    act(() => cell(TODAY).focus())
    press('Enter')
    press('ArrowDown')
    press(' ')
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([TODAY, '2026-12-30'])
    expect(fireEvent.keyDown(document.activeElement!, { key: 'a' })).toBe(true)
    expect(fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft', altKey: true })).toBe(true)
    expect(fireEvent.keyDown(document.activeElement!, { key: 'Escape' })).toBe(true)
  })

  test('CL-12 «previous» goes back in time in RTL and in LTR, and the month change is announced', () => {
    inScope(<Calendar label="x" today={TODAY} />)
    fireEvent.click(screen.getByRole('button', { name: 'الشهر السابق' }))
    expect([grid().getAttribute('aria-label'), screen.getByRole('status').textContent]).toEqual(['نوفمبر ٢٠٢٦', 'نوفمبر ٢٠٢٦'])
    cleanup()
    inScope(<Calendar label="x" today={TODAY} />, english)
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(grid().getAttribute('aria-label')).toBe('November 2026')
  })

  test('CL-13 the month and year lists jump anywhere in the display calendar', () => {
    inScope(<Calendar label="x" today={TODAY} calendar="islamic-umalqura" />)
    const month = screen.getByRole('combobox', { name: 'الشهر' }) as HTMLSelectElement
    expect([...month.options].map((o) => o.text).slice(0, 3)).toEqual(['محرم', 'صفر', 'ربيع الأول'])
    fireEvent.change(month, { target: { value: '9' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'السنة' }), { target: { value: '1400' } })
    expect(grid().getAttribute('aria-label')).toBe('رمضان ١٤٠٠ هـ')
  })
})

describe('Calendar — limits and states', () => {
  test('CL-14 days outside min/max and unavailable days cannot be picked, are marked, and are skipped by the arrows', () => {
    const onValueChange = vi.fn()
    inScope(<Calendar label="x" today={TODAY} min="2026-12-08" max="2027-01-20" isDateUnavailable={(d) => d === '2026-12-24'} onValueChange={onValueChange} />)
    for (const date of ['2026-12-07', '2026-12-24']) {
      expect(cell(date).getAttribute('aria-disabled')).toBe('true')
      fireEvent.click(cell(date))
    }
    expect(cell('2026-12-24').getAttribute('aria-label')).toMatch(/غير متاح$/)
    expect(onValueChange).not.toHaveBeenCalled()
    act(() => cell(TODAY).focus())
    press('ArrowLeft')
    expect(focused()).toBe('2026-12-25')
    const previous = screen.getByRole('button', { name: 'الشهر السابق' })
    fireEvent.click(previous)
    expect([previous.getAttribute('aria-disabled'), (previous as HTMLButtonElement).disabled, grid().getAttribute('aria-label')]).toEqual(['true', false, 'ديسمبر ٢٠٢٦'])
    const january = [...(screen.getByRole('combobox', { name: 'الشهر' }) as HTMLSelectElement).options].filter((o) => !o.disabled).map((o) => o.text)
    expect(january).toEqual(['ديسمبر'])
  })

  test('CL-15 limits that leave no day, a bad limit and a bad value are reported with the fix and never crash the page', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    inScope(<Calendar label="x" today={TODAY} min="2027-01-01" max="2026-01-01" />)
    expect(screen.getAllByRole('gridcell').filter((c) => c.hasAttribute('data-date')).every((c) => c.getAttribute('aria-disabled') === 'true')).toBe(true)
    cleanup()
    inScope(<Calendar label="x" today={TODAY} value="2026-12-16T00:00:00Z" min="soon" />)
    expect(screen.queryByRole('gridcell', { selected: true })).toBeNull()
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([expect.stringContaining('Swap them'), expect.stringContaining('YYYY-MM-DD'), expect.stringContaining('min="soon"')])
    warn.mockRestore()
  })

  test('CL-16 controlled: the prop wins over a pick the app refuses, null is a controlled value, and a prop change never emits', () => {
    const onValueChange = vi.fn()
    const selected = () => screen.queryByRole('gridcell', { selected: true })?.getAttribute('data-date') ?? null
    const ui = (value: string | null) => <Calendar label="x" today={TODAY} value={value} onValueChange={onValueChange} />
    const { rerender } = render(<Scoped>{ui('2026-12-16')}</Scoped>)
    fireEvent.click(cell('2026-12-20'))
    expect([onValueChange.mock.calls.length, selected()]).toEqual([1, '2026-12-16'])
    rerender(<Scoped>{ui('2027-02-03')}</Scoped>)
    expect([grid().getAttribute('aria-label'), selected()]).toEqual(['فبراير ٢٠٢٧', '2027-02-03'])
    rerender(<Scoped>{ui(null)}</Scoped>)
    expect([selected(), onValueChange.mock.calls.length]).toEqual([null, 1])
  })

  test('CL-17 disabled blocks everything; readOnly lets the month change and not the value', () => {
    const onValueChange = vi.fn()
    inScope(<Calendar label="x" today={TODAY} defaultValue={TODAY} disabled onValueChange={onValueChange} />)
    fireEvent.click(cell('2026-12-16'))
    fireEvent.click(screen.getByRole('button', { name: 'الشهر التالي' }))
    expect([grid().getAttribute('aria-label'), grid().getAttribute('aria-disabled'), grid().querySelectorAll('[tabindex="0"]').length]).toEqual(['ديسمبر ٢٠٢٦', 'true', 0])
    cleanup()
    inScope(<Calendar label="x" today={TODAY} defaultValue={TODAY} readOnly onValueChange={onValueChange} />)
    fireEvent.click(cell('2026-12-16'))
    fireEvent.click(screen.getByRole('button', { name: 'الشهر التالي' }))
    expect([grid().getAttribute('aria-label'), grid().getAttribute('aria-readonly'), onValueChange.mock.calls.length]).toEqual(['يناير ٢٠٢٧', 'true', 0])
  })
})

/** The default scope as a wrapper, so a test can rerender what is inside it. */
function Scoped({ children }: { children: React.ReactNode }) {
  return <ExperienceScope>{children}</ExperienceScope>
}

describe('RangeCalendar', () => {
  test('CL-18 two picks make one ordered range: a hover preview in between, one emission, Escape drops the first pick', () => {
    const onValueChange = vi.fn()
    inScope(<RangeCalendar label="المدة" today={TODAY} onValueChange={onValueChange} />)
    expect(grid().getAttribute('aria-multiselectable')).toBe('true')
    const inRange = () => [...grid().querySelectorAll('[data-in-range]')].map((el) => el.getAttribute('data-date')!.slice(8))
    expect(screen.getByText('اختيار تاريخ البداية')).toBeTruthy()
    fireEvent.click(cell('2026-12-16'))
    expect([screen.queryByText('اختيار تاريخ النهاية') !== null, onValueChange.mock.calls.length]).toEqual([true, 0])
    fireEvent.pointerEnter(cell('2026-12-13'))
    expect([inRange(), cell('2026-12-14').hasAttribute('data-range-anchor')]).toEqual([['13', '14', '15', '16'], true])
    act(() => cell('2026-12-16').focus())
    expect(fireEvent.keyDown(document.activeElement!, { key: 'Escape' })).toBe(false) // ours: a popup around it stays open
    expect(inRange()).toEqual([])
    fireEvent.click(cell('2026-12-16'))
    fireEvent.click(cell('2026-12-13'))
    expect(onValueChange.mock.calls).toEqual([[{ start: '2026-12-13', end: '2026-12-16' }, { calendar: 'gregory' }]])
    expect([cell('2026-12-13').getAttribute('aria-label'), cell('2026-12-16').getAttribute('aria-label')]).toEqual([expect.stringMatching(/بداية المدة$/), expect.stringMatching(/نهاية المدة$/)])
  })

  test('CL-19 a range stops before an unavailable day unless the app lets it run over it; an inline value object does not move the month', () => {
    const closed = (d: string) => d === '2026-12-18'
    const App = ({ spans }: { spans: boolean }) => {
      const [value, setValue] = useState<CalendarDateRange | null>(null)
      return (
        <>
          <RangeCalendar label="x" today={TODAY} value={value && { ...value }} onValueChange={setValue} isDateUnavailable={closed} rangeSpansUnavailable={spans} />
          <output>{JSON.stringify(value)}</output>
        </>
      )
    }
    for (const [spans, end] of [[false, '2026-12-17'], [true, '2026-12-20']] as const) {
      inScope(<App spans={spans} />)
      fireEvent.click(cell('2026-12-16'))
      fireEvent.click(cell('2026-12-20'))
      expect(JSON.parse(document.querySelector('output')!.textContent!)).toEqual({ start: '2026-12-16', end })
      fireEvent.click(screen.getByRole('button', { name: 'الشهر التالي' }))
      expect(grid().getAttribute('aria-label')).toBe('يناير ٢٠٢٧')
      cleanup()
    }
  })
})

describe('useCalendar', () => {
  test('CL-20 the hook drives plain elements with no hayzo component and no scope, with stated options and sensible defaults', () => {
    const onValueChange = vi.fn()
    function Plain(options: UseCalendarOptions) {
      const cal = useCalendar(options)
      return (
        <div>
          <button {...cal.getPreviousProps()}>‹</button>
          <h2>{cal.heading}</h2>
          <button {...cal.getNextProps()}>›</button>
          <div {...cal.getGridProps()}>
            {cal.weeks.map((week, i) => (
              <div role="row" key={i}>{week.map((day) => <span key={day.iso} {...cal.getCellProps(day)}>{day.inMonth ? day.text : null}</span>)}</div>
            ))}
          </div>
        </div>
      )
    }
    render(<Plain today={TODAY} onValueChange={onValueChange} />)
    expect(screen.getByRole('heading').textContent).toBe('ديسمبر 2026') // ar-EG, Latin digits
    act(() => cell(TODAY).focus())
    press('ArrowLeft')
    press('Enter')
    expect([focused(), onValueChange.mock.calls[0]![0]]).toEqual(['2026-12-24', '2026-12-24'])
    cleanup()
    render(<Plain today={TODAY} locale="en-US" calendar="islamic-umalqura" />)
    expect(screen.getByRole('heading').textContent).toBe('Rajab 1448 AH')
    act(() => cell(TODAY).focus())
    press('ArrowLeft')
    expect(focused()).toBe('2026-12-22')
  })
})

describe('Calendar — gates', () => {
  const same: Pick<CalendarProps, 'today' | 'firstDayOfWeek' | 'weekend'> = { today: TODAY, firstDayOfWeek: 'sat', weekend: ['fri', 'sat'] }
  const Sample = () => (
    <>
      <Calendar label="a" {...same} defaultValue="2026-12-16" calendars={['gregory', 'islamic-umalqura']} min="2026-12-05" isDateUnavailable={(d) => d === '2026-12-20'} />
      <Calendar label="b" {...same} calendar="islamic-umalqura" defaultValue="1850-01-01" dualDisplay />
      <RangeCalendar label="c" {...same} defaultValue={{ start: '2026-12-07', end: '2026-12-12' }} />
    </>
  )

  test('CL-21 identical behaviour DOM in every selection once the regional facts (week start, weekend) are held equal', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=calendar', 'data-mode=range', 'aria-selected=true', 'aria-current=date', 'data-weekend=', 'data-unavailable=', 'data-range-start=']) expect(shape, hook).toContain(hook)
  })

  test('CL-22 calendar.css is layered, colour-free, logical, reads only calendar tokens, and its line heights are safe for the three system fonts', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'calendar', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\b(left|right)\b|letter-spacing|overflow/)
    const paragraph = Math.max(...['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro'].map((font) => safeLineHeight(font, { lines: 'multi' })))
    expect(paragraph).toBeLessThanOrEqual(1.75)
  })

  test('CL-23 the contract anatomy is exactly the rendered slots; ref and attributes reach the root', () => {
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(CALENDAR_CONTRACT, container.querySelectorAll("[data-hz='calendar']"))
    cleanup()
    const ref = createRef<HTMLDivElement>()
    inScope(<Calendar label="x" today={TODAY} ref={ref} id="due" className="card" data-testid="cal" />)
    expect([ref.current?.id, ref.current?.className, ref.current?.getAttribute('data-hz'), screen.getByTestId('cal') === ref.current]).toEqual(['due', 'card', 'calendar', true])
  })
})
