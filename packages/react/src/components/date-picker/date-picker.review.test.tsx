// @vitest-environment jsdom
/** Independent review: attacks on the date picker that its own tests did not make. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { ExperienceScope } from '../../platform/experience'
import { inScope } from '../../testing'
import { DatePicker } from './index'

afterEach(cleanup)

const TODAY = '2026-12-23'
const cell = (date: string) => document.querySelector<HTMLElement>(`[data-date="${date}"]`)!
const trigger = () => screen.getByRole('button', { name: /^(فتح التقويم|Open calendar)/ })
const open = () => act(() => { trigger().focus(); fireEvent.click(trigger()) })
const press = (key: string, more: object = {}) => act(() => void fireEvent.keyDown(document.activeElement!, { key, ...more }))

describe('DatePicker — review', () => {
  test('DP-23 onOpenChange(open, { reason }) says why: trigger, keyboard, escape, outside, select, today, clear', () => {
    const calls: Array<[boolean, string]> = []
    inScope(<><DatePicker label="x" today={TODAY} defaultValue="2026-12-16" onOpenChange={(next, { reason }) => calls.push([next, reason])} /><button type="button">out</button></>)
    open()
    press('Escape')
    act(() => document.querySelector<HTMLElement>('[data-segment="day"]')!.focus())
    press('ArrowDown', { altKey: true })
    fireEvent.click(cell('2026-12-17'))
    open()
    fireEvent.click(screen.getByRole('button', { name: 'تاريخ اليوم' }))
    open()
    fireEvent.click(screen.getByRole('button', { name: 'مسح' }))
    open()
    act(() => { fireEvent.pointerDown(screen.getByText('out')); fireEvent.mouseDown(screen.getByText('out')); fireEvent.click(screen.getByText('out')) })
    expect(calls).toEqual([[true, 'trigger'], [false, 'escape'], [true, 'keyboard'], [false, 'select'], [true, 'trigger'], [false, 'today'], [true, 'trigger'], [false, 'clear'], [true, 'trigger'], [false, 'outside']])
  })

  test('DP-24 unmounted while open, in StrictMode: no portal, inert, scroll lock or document listener is left', () => {
    const added = new Map<string, number>()
    const count = (by: 1 | -1) => (type: string) => void added.set(type, (added.get(type) ?? 0) + by)
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const { unmount } = render(<StrictMode><ExperienceScope><DatePicker label="x" today={TODAY} /></ExperienceScope></StrictMode>)
    add.mockClear()
    remove.mockClear()
    open()
    expect(document.activeElement).toBe(cell(TODAY))
    unmount()
    add.mock.calls.forEach(([type]) => count(1)(type))
    remove.mock.calls.forEach(([type]) => count(-1)(type))
    expect([...added].filter(([type, n]) => type !== 'selectionchange' && n > 0)).toEqual([])
    expect([document.querySelector('[role="dialog"], [data-hz-portal], [inert]'), document.body.style.overflow, document.documentElement.style.overflow]).toEqual([null, '', ''])
    add.mockRestore()
    remove.mockRestore()
  })

  test('DP-25 keys in the open panel never reach the parts of the field, in RTL and in LTR', () => {
    for (const language of ['ar', 'en'] as const) {
      const onValueChange = vi.fn()
      const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
      inScope(<form onSubmit={onSubmit}><DatePicker label="x" today={TODAY} defaultValue={TODAY} onValueChange={onValueChange} /></form>, { language })
      open()
      press(language === 'ar' ? 'ArrowLeft' : 'ArrowRight')
      press('PageDown')
      press('ArrowUp')
      expect([document.activeElement?.getAttribute('data-date'), onValueChange.mock.calls.length], language).toEqual(['2027-01-17', 0])
      press('Enter')
      expect([onValueChange.mock.calls.map((c) => c[0]), onSubmit.mock.calls.length, document.activeElement === trigger()], language).toEqual([['2027-01-17'], 0, true])
      cleanup()
    }
  })

  test('DP-26 «today» is off when today is after max or unavailable, and on when it is a limit itself', () => {
    for (const [props, off] of [[{ max: '2026-12-22' }, true], [{ isDateUnavailable: (d: string) => d === TODAY }, true], [{ min: TODAY, max: TODAY }, false]] as const) {
      inScope(<DatePicker label="x" today={TODAY} {...props} />)
      open()
      expect((screen.getByRole('button', { name: 'تاريخ اليوم' }) as HTMLButtonElement).disabled).toBe(off)
      cleanup()
    }
  })
})
