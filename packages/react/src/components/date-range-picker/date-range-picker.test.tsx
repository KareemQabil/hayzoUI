// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/date-range-picker'
import { ExperienceScope } from '../../platform/experience'
import { ALL_APPEARANCE_SELECTIONS, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import type { CalendarDateRange } from '../calendar'
import { DATE_RANGE_PICKER_CONTRACT, DateRangePicker } from './index'

afterEach(cleanup)

const TODAY = '2026-12-23'
const WEEK: CalendarDateRange = { start: '2026-12-07', end: '2026-12-12' }
const recipe = readStyles('@hayzo/styles/components/date-range-picker/date-range-picker.css')
const parts = (name: string) => within(screen.getByRole('group', { name })).getAllByRole('spinbutton').map((el) => (el as HTMLInputElement).value)
const fill = (name: string, ...texts: string[]) => texts.forEach((text, i) => fireEvent.change(within(screen.getByRole('group', { name })).getAllByRole('spinbutton')[i]!, { target: { value: text } }))
const cell = (date: string) => document.querySelector<HTMLElement>(`[data-date="${date}"]`)!
const trigger = () => screen.getByRole('button', { name: /^فتح التقويم/ })
const open = () => act(() => { trigger().focus(); fireEvent.click(trigger()) })
const alert = () => screen.queryByRole('alert')?.textContent ?? ''

describe('DateRangePicker', () => {
  test('DR-11 README snippet: a label is enough; two picks give { start, end } in ISO, fill both fields and close', () => {
    const onValueChange = vi.fn()
    inScope(<DateRangePicker label="فترة الإجازة" today={TODAY} onValueChange={onValueChange} />)
    expect(screen.getByRole('group', { name: 'فترة الإجازة' }).getAttribute('data-hz')).toBe('date-range-picker')
    open()
    expect(document.activeElement).toBe(cell(TODAY))
    fireEvent.click(cell('2026-12-07'))
    expect([onValueChange.mock.calls.length, screen.queryByRole('dialog') !== null]).toEqual([0, true])
    fireEvent.pointerEnter(cell('2026-12-09'))
    expect(document.querySelectorAll('[data-in-range]')).toHaveLength(3)
    fireEvent.click(cell('2026-12-12'))
    expect(onValueChange.mock.calls).toEqual([[WEEK, { source: 'calendar', calendar: 'gregory', issue: null }]])
    expect([parts('من'), parts('إلى'), screen.queryByRole('dialog'), document.activeElement === trigger()]).toEqual([['٠٧', '١٢', '٢٠٢٦'], ['١٢', '١٢', '٢٠٢٦'], null, true])
  })

  test('DR-12 typed: nothing is emitted for half a range, then the whole range once', () => {
    const onValueChange = vi.fn()
    inScope(<DateRangePicker label="x" onValueChange={onValueChange} />)
    fill('من', '٠٧', '١٢', '٢٠٢٦')
    expect([onValueChange.mock.calls.length, alert()]).toEqual([0, ''])
    fill('إلى', '12', '12', '2026')
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([WEEK])
  })

  test('DR-13 an end before the start is explained and gives null; the dates are not swapped, and fixing one end is enough', () => {
    const onValueChange = vi.fn()
    inScope(<DateRangePicker label="x" defaultValue={WEEK} onValueChange={onValueChange} />)
    fill('إلى', '05')
    expect([onValueChange.mock.calls[0]![0], onValueChange.mock.calls[0]![1].issue.code, alert()]).toEqual([null, 'date-end-before-start', expect.stringContaining('تاريخ النهاية قبل تاريخ البداية')])
    expect([parts('من')[0], parts('إلى')[0], screen.getByRole('group', { name: 'x' }).hasAttribute('data-invalid')]).toEqual(['٠٧', '٠٥', true])
    fill('من', '01')
    expect([onValueChange.mock.calls.at(-1)![0], alert()]).toEqual([{ start: '2026-12-01', end: '2026-12-05' }, ''])
  })

  test('DR-14 Hijri ends store Gregorian: 1 Muharram to 29 Dhu al-Hijjah 1448', () => {
    const onValueChange = vi.fn()
    inScope(<DateRangePicker label="x" defaultCalendar="islamic-umalqura" onValueChange={onValueChange} />)
    fill('من', '01', '01', '1448')
    fill('إلى', '29', '12', '1448')
    const { start, end } = onValueChange.mock.calls.at(-1)![0] as CalendarDateRange
    const icu = (date: string) => new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric' }).format(new Date(`${date}T00:00:00Z`))
    expect([icu(start), icu(end)]).toEqual([expect.stringMatching(/^1\/1/), expect.stringMatching(/^12\/29/)])
  })

  test('DR-15 Escape gives up a half-picked range first and closes second; the value is untouched', () => {
    const onValueChange = vi.fn()
    inScope(<DateRangePicker label="x" today={TODAY} defaultValue={WEEK} onValueChange={onValueChange} />)
    open()
    act(() => cell('2026-12-20').focus())
    act(() => void fireEvent.keyDown(document.activeElement!, { key: 'Enter' }))
    expect(cell('2026-12-20').hasAttribute('data-range-anchor')).toBe(true)
    act(() => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' }))
    expect([screen.queryByRole('dialog') !== null, cell('2026-12-07').hasAttribute('data-range-start')]).toEqual([true, true])
    act(() => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' }))
    expect([screen.queryByRole('dialog'), onValueChange.mock.calls.length]).toEqual([null, 0])
  })

  test('DR-16 a typed range over an unavailable day is explained like the grid would refuse it, unless the app allows it', () => {
    const closed = (d: string) => d === '2026-12-09'
    inScope(<DateRangePicker label="x" defaultValue={WEEK} isDateUnavailable={closed} />)
    expect(alert()).toContain('المدة تشمل يومًا غير متاح')
    cleanup()
    inScope(<DateRangePicker label="x" defaultValue={WEEK} isDateUnavailable={closed} rangeSpansUnavailable />)
    expect(alert()).toBe('')
  })

  test('DR-17 presets and clear set the range and close; the active preset is marked', () => {
    const onValueChange = vi.fn()
    inScope(<DateRangePicker label="x" today={TODAY} presets={[{ label: 'هذا الأسبوع', value: WEEK }]} onValueChange={onValueChange} />)
    open()
    expect(screen.queryByRole('button', { name: 'مسح' })).toBeNull()
    fireEvent.click(within(screen.getByRole('group', { name: 'مدد جاهزة' })).getByRole('button', { name: 'هذا الأسبوع' }))
    open()
    expect(screen.getByRole('button', { name: 'هذا الأسبوع' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'مسح' }))
    expect([onValueChange.mock.calls.map(([v, d]) => [v, d.source]), parts('من')]).toEqual([[[WEEK, 'preset'], [null, 'clear']], ['', '', '']])
  })

  test('DR-18 controlled: an inline value object is stable, a new value rewrites both ends, null clears them, props never emit', () => {
    const onValueChange = vi.fn()
    const ui = (value: CalendarDateRange | null) => <ExperienceScope><DateRangePicker label="x" value={value && { ...value }} onValueChange={onValueChange} /></ExperienceScope>
    const { rerender } = render(ui(WEEK))
    fill('من', '01')
    expect(parts('من')[0]).toBe('٠٧') // refused by the app
    rerender(ui({ start: '2027-01-01', end: '2027-01-31' }))
    expect([parts('من')[2], parts('إلى')[0]]).toEqual(['٢٠٢٧', '٣١'])
    rerender(ui(null))
    expect([parts('من'), onValueChange.mock.calls.length]).toEqual([['', '', ''], 1])
  })

  test('DR-19 one calendar for both ends and the grid; switching it changes no value', () => {
    const onValueChange = vi.fn()
    inScope(<DateRangePicker label="x" today={TODAY} defaultValue={WEEK} calendars={['gregory', 'islamic-umalqura']} onValueChange={onValueChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'ميلادي، التبديل إلى الهجري' }))
    expect([parts('من')[2], parts('إلى')[2], onValueChange.mock.calls.length]).toEqual(['١٤٤٨', '١٤٤٨', 0])
    open()
    expect(screen.getByRole('grid').getAttribute('aria-label')).toMatch(/١٤٤٨ هـ$/)
  })

  test('DR-20 wiring: form names, root attributes, ref, error and description on the group; disabled does not open', () => {
    const ref = createRef<HTMLInputElement>()
    const { container } = inScope(
      <form><DateRangePicker label="x" ref={ref} id="leave" className="wide" startName="from" endName="to" defaultValue={WEEK} error="متداخلة" description="وصف" /></form>,
    )
    expect(Object.fromEntries(new FormData(container.querySelector('form')!))).toEqual({ from: WEEK.start, to: WEEK.end })
    const root = document.getElementById('leave')!
    expect([root.className, root.getAttribute('aria-describedby'), document.getElementById('leave-error')!.textContent, screen.queryByRole('alert')]).toEqual(['wide', 'leave-error leave-description', 'متداخلة', null])
    expect(ref.current).toBe(within(screen.getByRole('group', { name: 'من' })).getAllByRole('spinbutton')[0])
    cleanup()
    inScope(<DateRangePicker label="x" disabled />)
    expect((trigger() as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('DateRangePicker — gates', () => {
  const Sample = () => <DateRangePicker label="x" today={TODAY} defaultValue={WEEK} defaultOpen firstDayOfWeek="sat" weekend={['fri', 'sat']} presets={[{ label: 'p', value: WEEK }]} error="e" description="d" />

  test('DR-21 identical behaviour DOM, open panel included, in every selection of a language', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    for (const language of ['ar', 'en'] as const) {
      const shape = expectIdenticalBehaviorDom(<Sample />, { selections: ALL_APPEARANCE_SELECTIONS.filter((s) => s.language === language) })
      for (const hook of ['data-hz=date-range-picker', 'data-part=presets', 'data-mode=range', 'role=dialog']) expect(shape, hook).toContain(hook)
    }
  })

  test('DR-22 the recipe reads only its own tokens, and the contract anatomy is exactly the rendered slots', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'date-range-picker', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\b(left|right)\b|letter-spacing|overflow/)
    inScope(<Sample />)
    expectContractMatchesDom(DATE_RANGE_PICKER_CONTRACT, document.querySelectorAll("[data-hz='date-range-picker']"))
  })
})
