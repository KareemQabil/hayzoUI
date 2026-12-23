// @vitest-environment jsdom
/** Independent review: attacks on the calendar that its own tests did not make. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { ExperienceScope } from '../../platform/experience'
import { inScope } from '../../testing'
import { Calendar, RangeCalendar } from './index'

afterEach(cleanup)

const TODAY = '2026-12-23'
const cell = (date: string) => screen.getByRole('grid').querySelector<HTMLElement>(`[data-date="${date}"]`)!
const press = (key: string, more: object = {}) => act(() => void fireEvent.keyDown(document.activeElement!, { key, ...more }))

describe('Calendar — review', () => {
  test('CL-24 a key that cannot move (at the limit) does not pull the focus into the grid on a later render', () => {
    const App = () => {
      const [n, setN] = useState(0)
      return <><Calendar label="x" today={TODAY} min={TODAY} /><button type="button" onClick={() => setN(n + 1)}>{`other ${n}`}</button></>
    }
    inScope(<App />)
    act(() => cell(TODAY).focus())
    press('ArrowRight') // RTL: the day before min
    expect(document.activeElement).toBe(cell(TODAY))
    const other = screen.getByRole('button', { name: /other/ })
    act(() => other.focus())
    fireEvent.click(other)
    expect(document.activeElement).toBe(other)
    const next = screen.getByRole('button', { name: 'الشهر التالي' })
    act(() => next.focus())
    fireEvent.click(next)
    expect(document.activeElement).toBe(next)
  })

  test('CL-25 Enter on an unavailable day that a click focused picks nothing, not the day that Tab would reach', () => {
    const onValueChange = vi.fn()
    inScope(<Calendar label="x" today={TODAY} isDateUnavailable={(d) => d === '2026-12-24'} onValueChange={onValueChange} />)
    act(() => cell('2026-12-24').focus())
    press('Enter')
    press(' ')
    expect(onValueChange).not.toHaveBeenCalled()
    press('ArrowLeft')
    press('Enter')
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual(['2026-12-25'])
  })

  test('CL-26 a selected date in the first or last Hijri month of the table, which has no grid, is reported and not silently missing', () => {
    for (const value of ['1882-11-20', '2174-11-10']) {
      inScope(<Calendar label="x" today={TODAY} calendar="islamic-umalqura" value={value} />)
      expect(screen.queryByRole('gridcell', { selected: true }), value).toBeNull()
      expect(document.querySelector('[data-slot="notice"]'), value).not.toBeNull()
      cleanup()
    }
    inScope(<Calendar label="x" today={TODAY} calendar="islamic-umalqura" value="1882-12-12" />) // 1 Safar 1300: the first day with a grid
    expect([screen.getByRole('gridcell', { selected: true }).getAttribute('data-date'), document.querySelector('[data-slot="notice"]')]).toEqual(['1882-12-12', null])
  })

  test('CL-27 a `today` that is not ISO is reported with the fix and the real day is used; the page does not crash', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    inScope(<Calendar label="x" today="23/12/2026" />)
    expect(screen.getByRole('grid').querySelectorAll('[aria-current="date"]')).toHaveLength(1)
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/today="23\/12\/2026".*YYYY-MM-DD/)
    warn.mockRestore()
  })

  test('CL-28 StrictMode: one emission per pick, a half range is dropped by a new value, and rapid keys do not lose a step', () => {
    const picks: unknown[] = []
    const ui = (value: { start: string; end: string } | null) => (
      <StrictMode><ExperienceScope><RangeCalendar label="x" today={TODAY} value={value} onValueChange={(next) => picks.push(next)} /></ExperienceScope></StrictMode>
    )
    const { rerender, unmount } = render(ui(null))
    act(() => cell(TODAY).focus())
    for (let i = 0; i < 40; i++) press('ArrowLeft')
    expect(document.activeElement?.getAttribute('data-date')).toBe('2027-02-01')
    press('Enter')
    expect(picks).toEqual([])
    rerender(ui({ start: '2027-02-10', end: '2027-02-12' }))
    expect([...document.querySelectorAll('[data-in-range]')].map((el) => el.getAttribute('data-date'))).toEqual(['2027-02-10', '2027-02-11', '2027-02-12'])
    expect(document.querySelector('[data-range-anchor]')).toBeNull()
    fireEvent.click(cell('2027-02-20'))
    fireEvent.click(cell('2027-02-18'))
    expect(picks).toEqual([{ start: '2027-02-18', end: '2027-02-20' }])
    unmount()
  })
})
