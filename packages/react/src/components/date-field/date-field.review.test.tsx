// @vitest-environment jsdom
/** Independent review: attacks on the date field that its own tests did not make. */
import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { createRef, StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { fromCalendarDate, toCalendarDate, type CalendarId } from '@hayzo/arabic/date'
import { ExperienceScope } from '../../platform/experience'
import { inScope } from '../../testing'
import { DateField } from './index'

afterEach(cleanup)

const part = (segment: string) => document.querySelector<HTMLInputElement>(`[data-segment="${segment}"]`)!
const parts = () => [...document.querySelectorAll<HTMLInputElement>('[data-segment]')].map((el) => el.value)
const at = () => document.activeElement?.getAttribute('data-segment')
const set = (segment: string, value: string) => fireEvent.change(part(segment), { target: { value } })
const focus = (segment: string) => act(() => part(segment).focus())
const leave = () => act(() => (document.activeElement as HTMLElement).blur())
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })
const paste = (text: string) => {
  const event = createEvent.paste(document.activeElement!, { clipboardData: { getData: () => text } })
  fireEvent(document.activeElement!, event)
  return event.defaultPrevented
}
const alert = () => screen.queryByRole('alert')?.textContent ?? ''

describe('DateField — review', () => {
  test('DF-28 a letter typed over a filled part is ignored: it neither clears the part nor empties the value', async () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" defaultValue="2026-12-23" onValueChange={onValueChange} />)
    focus('day')
    for (const stray of ['ا', 'x', 'َ', '٪', '٢٣x', '٢٣ا']) set('day', stray)
    await act(async () => {})
    expect([parts(), at(), onValueChange.mock.calls.length]).toEqual([['٢٣', '١٢', '٢٠٢٦'], 'day', 0])
    set('day', '') // a real deletion still clears
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([null])
  })

  test('DF-29 arrows on a day the month does not have go to its last or first day, not to the 2nd', () => {
    for (const [key, day] of [['ArrowDown', '٢٨'], ['PageDown', '٢٨'], ['ArrowUp', '٠١']] as const) {
      const onValueChange = vi.fn()
      inScope(<DateField label="x" defaultValue="2026-01-31" onValueChange={onValueChange} />)
      focus('month')
      press('ArrowUp')
      focus('day')
      press(key)
      expect([part('day').value, alert(), onValueChange.mock.calls.length], key).toEqual([day, '', 2])
      cleanup()
    }
  })

  test('DF-30 with `form`, the submitted value belongs to that form too', () => {
    inScope(<><form id="checkout" /><DateField label="x" name="due" form="checkout" defaultValue="2026-12-23" /></>)
    expect(new FormData(document.getElementById('checkout') as HTMLFormElement).get('due')).toBe('2026-12-23')
  })

  test('DF-31 `ref` is the first part, also after the language changes the order of the parts', () => {
    const ref = createRef<HTMLInputElement>()
    const ui = (language: 'ar' | 'en') => <ExperienceScope selection={{ language }}><DateField label="x" ref={ref} /></ExperienceScope>
    const { rerender } = render(ui('ar'))
    expect(ref.current).toBe(part('day'))
    rerender(ui('en'))
    expect(ref.current).toBe(part('month'))
    rerender(ui('ar'))
    expect(ref.current).toBe(part('day'))
  })

  test('DF-32 paste: extended digits, NBSP, RLM and LRI are read; a number too long for its part is reported, not cut', () => {
    for (const text of ['۲۳/۱۲/۲۰۲۶', '٢٣\u00a0/\u00a0١٢\u202f/ ٢٠٢٦', '\u200f٢٣\u200f/\u200f١٢\u200f/\u200f٢٠٢٦\u200f', '\u2066 2026-12-23 \u2069\n']) {
      const onValueChange = vi.fn()
      inScope(<DateField label="x" onValueChange={onValueChange} />)
      focus('month')
      paste(text)
      expect(onValueChange.mock.calls.map((c) => c[0]), JSON.stringify(text)).toEqual(['2026-12-23'])
      cleanup()
    }
    inScope(<DateField label="x" defaultValue="2026-12-23" />)
    focus('day')
    expect(paste('٢٠٢٧')).toBe(false) // one number goes in natively, where the browser then reports it as a change
    set('day', '٢٠٢٧')
    expect([parts(), alert(), at()]).toEqual([['٢٣', '١٢', '٢٠٢٦'], expect.stringContaining('غير صالح'), 'day'])
    expect([paste('٢٤'), paste('9'.repeat(20_000)), paste('سارة '.repeat(5_000))]).toEqual([false, true, true])
    focus('year')
    expect(paste('٢٠٢٧')).toBe(false)
  })

  test('DF-37 pasting a real date that the Hijri table does not have changes nothing and is reported', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" calendar="islamic-umalqura" defaultValue="2026-12-16" onValueChange={onValueChange} />)
    focus('day')
    paste('01/01/1850 م')
    expect([parts(), alert(), onValueChange.mock.calls.length]).toEqual([['٠٧', '٠٧', '١٤٤٨'], expect.stringContaining('غير صالح'), 0])
  })

  test('DF-33 a limit that is not ISO is reported with the fix instead of silently not limiting', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    inScope(<DateField label="x" min="20/12/2026" max="tomorrow" />)
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([expect.stringMatching(/min="20\/12\/2026".*YYYY-MM-DD/), expect.stringMatching(/max="tomorrow".*YYYY-MM-DD/)])
    warn.mockRestore()
  })

  test('DF-34 StrictMode: one emission per change, null round trips, and unmounting a half-typed field emits and leaves nothing', async () => {
    const seen: Array<string | null> = []
    const App = () => {
      const [value, setValue] = useState<string | null>(null)
      return <><DateField label="x" value={value} onValueChange={(next) => { seen.push(next); setValue(next) }} /><button type="button" onClick={() => setValue(null)}>reset</button></>
    }
    const { unmount } = render(<StrictMode><ExperienceScope><App /></ExperienceScope></StrictMode>)
    const fill = () => { set('day', '٢٣'); set('month', '12'); set('year', '۲۰۲۶') }
    fill()
    fireEvent.click(screen.getByText('reset'))
    expect(parts()).toEqual(['', '', ''])
    fill()
    expect(seen).toEqual(['2026-12-23', '2026-12-23'])
    set('day', '1') // could become 10–19: not judged yet
    unmount()
    await act(async () => {})
    expect(seen).toHaveLength(2)
  })

  test('DF-35 seeded property (mulberry32, seed 20261223, 500 dates): what is typed in either calendar is exactly the date stored', () => {
    let s = 20261223
    const random = () => {
      s = (s + 0x6d2b79f5) | 0
      let t = Math.imul(s ^ (s >>> 15), 1 | s)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
    const digits = ['0123456789', '٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹']
    const write = (n: number, length: number) => [...String(n).padStart(length, '0')].map((d) => digits[int(0, 2)]![Number(d)]).join('')
    for (const calendar of ['gregory', 'islamic-umalqura'] as const satisfies readonly CalendarId[]) {
      let value: string | null = null
      inScope(<DateField label="x" calendar={calendar} onValueChange={(next) => { value = next }} />)
      for (let i = 0; i < 250; i++) {
        const typed = { day: int(1, 31), month: int(1, 12), year: calendar === 'gregory' ? int(1900, 2100) : int(1300, 1600) }
        set('day', write(typed.day, 2))
        set('month', write(typed.month, 2))
        set('year', write(typed.year, 4))
        const expected = fromCalendarDate({ calendar, ...typed })
        expect(value, JSON.stringify({ calendar, typed })).toBe(expected.ok ? expected.value : null)
        if (value !== null) expect(toCalendarDate(value, calendar)).toMatchObject({ ok: true, value: typed })
      }
      cleanup()
    }
  })

  test('DF-36 nothing is announced while a part is being typed: no alert appears between the first digit and the last', () => {
    inScope(<DateField label="x" defaultValue="2026-12-23" min="2026-12-20" />)
    focus('year')
    for (const text of ['1', '19', '199']) {
      set('year', text)
      expect([alert(), part('year').getAttribute('aria-invalid')], text).toEqual(['', null])
    }
    leave()
    expect(alert()).toContain('السنة غير مكتملة')
  })
})
