// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/date-picker'
import { ExperienceScope } from '../../platform/experience'
import { ALL_APPEARANCE_SELECTIONS, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, type ScopeSelection } from '../../testing'
import { DATE_PICKER_CONTRACT, DatePicker, type DatePickerProps } from './index'

afterEach(cleanup)

const TODAY = '2026-12-23'
const recipe = readStyles('@hayzo/styles/components/date-picker/date-picker.css')
const parts = () => [...document.querySelectorAll<HTMLInputElement>('[data-segment]')].map((el) => el.value)
const cell = (date: string) => document.querySelector<HTMLElement>(`[data-date="${date}"]`)!
const trigger = () => screen.getByRole('button', { name: /^فتح التقويم/ })
const openWith = (el: HTMLElement) => act(() => { el.focus(); fireEvent.click(el) })
const press = (key: string, more: object = {}) => act(() => void fireEvent.keyDown(document.activeElement!, { key, ...more }))

describe('DatePicker', () => {
  test('DP-11 README snippet: a label is enough; open, pick a day, and the field, the value and the focus are right', () => {
    const onValueChange = vi.fn()
    inScope(<DatePicker label="تاريخ التسليم" today={TODAY} onValueChange={onValueChange} />)
    const button = screen.getByRole('button', { name: 'فتح التقويم، تاريخ التسليم' })
    expect([button.getAttribute('aria-haspopup'), button.getAttribute('aria-expanded'), screen.queryByRole('dialog')]).toEqual(['dialog', 'false', null])
    openWith(button)
    const dialog = screen.getByRole('dialog', { name: 'اختيار تاريخ' })
    expect(within(dialog).getByRole('grid').getAttribute('aria-label')).toBe('ديسمبر ٢٠٢٦')
    expect(document.activeElement).toBe(cell(TODAY)) // a day, not the first button
    fireEvent.click(cell('2026-12-16'))
    expect([parts(), onValueChange.mock.calls, screen.queryByRole('dialog'), document.activeElement === button]).toEqual([['١٦', '١٢', '٢٠٢٦'], [['2026-12-16', { source: 'calendar', calendar: 'gregory', issue: null }]], null, true])
  })

  test('DP-12 typing and picking edit one value: a typed date is the selected day when the calendar opens', () => {
    inScope(<DatePicker label="x" today={TODAY} />)
    for (const [i, text] of ['05', '02', '2027'].entries()) fireEvent.change(document.querySelectorAll('[data-segment]')[i]!, { target: { value: text } })
    openWith(trigger())
    expect([screen.getByRole('grid').getAttribute('aria-label'), screen.getByRole('gridcell', { selected: true }).getAttribute('data-date')]).toEqual(['فبراير ٢٠٢٧', '2027-02-05'])
  })

  test('DP-13 Alt + ArrowDown opens from a part; Enter picks and returns there; arrows are logical in RTL', () => {
    const onValueChange = vi.fn()
    inScope(<DatePicker label="x" today={TODAY} defaultValue={TODAY} onValueChange={onValueChange} />)
    const month = document.querySelector<HTMLInputElement>('[data-segment="month"]')!
    act(() => month.focus())
    press('ArrowDown', { altKey: true })
    expect(document.activeElement).toBe(cell(TODAY))
    press('ArrowLeft')
    press('Enter')
    expect([onValueChange.mock.calls.map((c) => c[0]), screen.queryByRole('dialog'), document.activeElement === month]).toEqual([['2026-12-24'], null, true])
  })

  test('DP-14 Escape closes without a change and returns the focus; picking the selected day again closes too and emits nothing', () => {
    const onValueChange = vi.fn()
    const onOpenChange = vi.fn()
    inScope(<DatePicker label="x" today={TODAY} defaultValue={TODAY} onValueChange={onValueChange} onOpenChange={onOpenChange} />)
    openWith(trigger())
    press('ArrowDown')
    press('Escape')
    expect([screen.queryByRole('dialog'), document.activeElement === trigger()]).toEqual([null, true])
    openWith(trigger())
    fireEvent.click(cell(TODAY))
    expect([screen.queryByRole('dialog'), onValueChange.mock.calls.length, onOpenChange.mock.calls.map((c) => c[0])]).toEqual([null, 0, [true, false, true, false]])
  })

  test('DP-15 one display calendar for the field and the grid: switching either switches both, the value stays', () => {
    const onValueChange = vi.fn()
    inScope(<DatePicker label="x" today={TODAY} defaultValue="2026-12-16" calendars={['gregory', 'islamic-umalqura']} dualDisplay onValueChange={onValueChange} />)
    openWith(trigger())
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'هجري' }))
    expect([parts(), screen.getByRole('grid').getAttribute('aria-label')]).toEqual([['٠٧', '٠٧', '١٤٤٨'], 'رجب ١٤٤٨ هـ'])
    fireEvent.click(screen.getByRole('button', { name: 'هجري، التبديل إلى الميلادي' }))
    expect([parts(), screen.getByRole('grid').getAttribute('aria-label')]).toEqual([['١٦', '١٢', '٢٠٢٦'], 'ديسمبر ٢٠٢٦'])
    expect(document.querySelector('[data-slot="dual-date"]')!.textContent!.replace(/[\u2066-\u2069]/g, '')).toBe('١٦ ديسمبر ٢٠٢٦ م — ٧ رجب ١٤٤٨ هـ')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  test('DP-16 today and clear: today is off when it cannot be picked; clear is there only for an optional filled field', () => {
    const onValueChange = vi.fn()
    const footer = (name: string) => screen.queryByRole('button', { name }) as HTMLButtonElement | null
    inScope(<DatePicker label="x" today={TODAY} defaultValue="2026-12-16" onValueChange={onValueChange} />)
    openWith(trigger())
    fireEvent.click(footer('تاريخ اليوم')!)
    openWith(trigger())
    fireEvent.click(footer('مسح')!)
    expect([onValueChange.mock.calls.map(([v, d]) => [v, d.source]), parts()]).toEqual([[[TODAY, 'today'], [null, 'clear']], ['', '', '']])
    openWith(trigger())
    expect(footer('مسح')).toBeNull()
    cleanup()
    inScope(<DatePicker label="x" today={TODAY} defaultValue="2027-01-05" min="2027-01-01" required />)
    openWith(trigger())
    expect([footer('تاريخ اليوم')!.disabled, footer('مسح')]).toEqual([true, null])
  })

  test('DP-17 limits hold in both places: a typed date outside them is explained, the same day is not pickable', () => {
    inScope(<DatePicker label="x" today={TODAY} defaultValue="2026-12-10" min="2026-12-15" />)
    expect(screen.getByRole('alert').textContent).toContain('أول تاريخ مقبول')
    openWith(trigger())
    expect(cell('2026-12-10').getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(cell('2026-12-15'))
  })

  test('DP-18 controlled value and open state: the props decide, and a refused change is not shown', () => {
    const App = (props: Partial<DatePickerProps>) => {
      const [value, setValue] = useState<string | null>('2026-12-16')
      return <DatePicker label="x" today={TODAY} value={value} onValueChange={(next) => next !== '2026-12-25' && setValue(next)} {...props} />
    }
    const { rerender } = render(<ExperienceScope><App open /></ExperienceScope>)
    fireEvent.click(cell('2026-12-25'))
    expect([parts()[0], screen.queryByRole('dialog') !== null]).toEqual(['١٦', true])
    fireEvent.click(cell('2026-12-24'))
    expect(parts()[0]).toBe('٢٤')
    rerender(<ExperienceScope><App open={false} /></ExperienceScope>)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('DP-19 disabled and readOnly pickers do not open', () => {
    for (const state of [{ disabled: true }, { readOnly: true }]) {
      inScope(<DatePicker label="x" defaultValue={TODAY} {...state} />)
      expect((trigger() as HTMLButtonElement).disabled).toBe(true)
      fireEvent.keyDown(document.querySelector('[data-segment]')!, { key: 'ArrowDown', altKey: true })
      expect(screen.queryByRole('dialog')).toBeNull()
      cleanup()
    }
  })
})

describe('DatePicker — gates', () => {
  const Sample = () => <DatePicker label="x" today={TODAY} defaultValue="2026-12-16" defaultOpen firstDayOfWeek="sat" weekend={['fri', 'sat']} calendars={['gregory', 'islamic-umalqura']} />
  const by = (language: 'ar' | 'en'): readonly ScopeSelection[] => ALL_APPEARANCE_SELECTIONS.filter((s) => s.language === language)

  test('DP-20 identical behaviour DOM, open panel included, in every selection of a language (the languages order the parts differently)', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    for (const language of ['ar', 'en'] as const) {
      const shape = expectIdenticalBehaviorDom(<Sample />, { selections: by(language) })
      for (const hook of ['data-hz=date-field', 'data-part=trigger', 'aria-expanded=true', 'role=dialog', 'data-part=panel', 'data-hz=calendar', 'data-autofocus=']) expect(shape, hook).toContain(hook)
    }
  })

  test('DP-21 date-picker.css is layered, colour-free, logical and reads only date-picker tokens', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'date-picker', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\b(left|right)\b|letter-spacing|overflow/)
  })

  test('DP-22 the contract anatomy is exactly the slots of the button and the panel', () => {
    inScope(<Sample />)
    expect(expectContractMatchesDom(DATE_PICKER_CONTRACT, document.querySelectorAll("[data-hz='date-picker']"))).toEqual(['footer', 'trigger-icon'])
  })
})
