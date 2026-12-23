// @vitest-environment jsdom
import { act, cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/date-field'
import { ExperienceScope } from '../../platform/experience'
import { ALL_APPEARANCE_SELECTIONS, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, type ScopeSelection } from '../../testing'
import { DATE_FIELD_CONTRACT, DateField, useDateField, type DateFieldProps, type UseDateFieldOptions } from './index'

afterEach(cleanup)

const TODAY = '2026-12-23'
const recipe = readStyles('@hayzo/styles/components/date-field/date-field.css')
const english: ScopeSelection = { language: 'en' }
const part = (segment: string) => document.querySelector<HTMLInputElement>(`[data-segment="${segment}"]`)!
const parts = () => [...document.querySelectorAll<HTMLInputElement>('[data-segment]')].map((el) => el.value)
const at = () => document.activeElement?.getAttribute('data-segment')
const press = (key: string, more: object = {}) => fireEvent.keyDown(document.activeElement!, { key, ...more })
/** Types like a keyboard: each character replaces the selection of the focused input, or goes at its end. */
const type = (text: string) => {
  for (const char of text) {
    const input = document.activeElement as HTMLInputElement
    const all = input.value !== '' && input.selectionStart === 0 && input.selectionEnd === input.value.length
    act(() => void fireEvent.change(input, { target: { value: (all ? '' : input.value) + char } }))
  }
}
const focus = (segment: string) => act(() => part(segment).focus())
const leave = () => act(() => (document.activeElement as HTMLElement).blur())
const paste = (text: string) => {
  const event = createEvent.paste(document.activeElement!, { clipboardData: { getData: () => text } })
  fireEvent(document.activeElement!, event)
  return event.defaultPrevented
}
const alert = () => (screen.queryByRole('alert')?.textContent ?? '').replace(/[\u2066-\u2069]/g, '')

describe('DateField — typing', () => {
  test('DF-01 README snippet: a label is enough; day, month, year in Arabic order, typed in Arabic digits, stored as ISO', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="تاريخ الميلاد" onValueChange={onValueChange} />)
    const group = screen.getByRole('group', { name: 'تاريخ الميلاد' })
    expect(within(group).getAllByRole('spinbutton').map((el) => el.getAttribute('aria-label'))).toEqual(['اليوم', 'الشهر', 'السنة'])
    fireEvent.click(screen.getByText('تاريخ الميلاد'))
    focus('day')
    type('٢٣١٢٢٠٢٦')
    expect(parts()).toEqual(['٢٣', '١٢', '٢٠٢٦'])
    expect(onValueChange.mock.calls).toEqual([['2026-12-23', { source: 'typing', calendar: 'gregory', issue: null }]])
  })

  test('DF-02 any digit system in any scope, also mixed in one field; display follows the scope', () => {
    for (const text of ['23122026', '٢٣١٢٢٠٢٦', '۲۳۱۲۲۰۲۶', '٢3۱2٢0۲6']) {
      const onValueChange = vi.fn()
      inScope(<DateField label="x" onValueChange={onValueChange} />, { language: 'ar', numerals: 'latn' })
      focus('day')
      type(text)
      expect([parts(), onValueChange.mock.calls.at(-1)?.[0]], text).toEqual([['23', '12', '2026'], '2026-12-23'])
      cleanup()
    }
  })

  test('DF-03 English puts the month first and stores the same date', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="Due" onValueChange={onValueChange} />, english)
    expect(screen.getAllByRole('spinbutton').map((el) => el.getAttribute('aria-label'))).toEqual(['Month', 'Day', 'Year'])
    focus('month')
    type('12232026')
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe('2026-12-23')
  })

  test('DF-04 auto-advance: only when no further digit could belong to the part; separators finish a part early', () => {
    inScope(<DateField label="x" />)
    focus('day')
    type('1')
    expect(at()).toBe('day') // could become 10–19
    type('/')
    expect([at(), part('day').value]).toEqual(['month', '٠١'])
    type('4')
    expect([at(), part('month').value]).toEqual(['year', '٠٤']) // no month 4x
    act(() => part('day').focus())
    type('.') // the part is selected: a separator moves on and keeps what is there
    expect([at(), part('day').value]).toEqual(['month', '٠١'])
  })

  test('DF-05 the app hears of a date once: no year 2, 20 or 202 on the way to 2026', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" defaultValue="2025-12-23" onValueChange={onValueChange} />)
    focus('year')
    type('202')
    expect(onValueChange).not.toHaveBeenCalled()
    type('6')
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual(['2026-12-23'])
    focus('day')
    type('0')
    leave()
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual(['2026-12-23', null])
  })

  test('DF-06 typing in Hijri stores Gregorian ISO: 1 Ramadan 1447 is 2026-02-18', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" calendar="islamic-umalqura" onValueChange={onValueChange} />)
    focus('day')
    type('٠١٠٩١٤٤٧')
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe('2026-02-18')
    expect(part('month').getAttribute('aria-valuetext')).toBe('٩ رمضان')
    expect(screen.getByText('هجري').getAttribute('data-slot')).toBe('calendar')
  })
})

describe('DateField — what is not a date', () => {
  test('DF-07 impossible days stay as typed, are explained, and the value is null: 31 in Hijri, 30 in a 29-day month, 31 April', () => {
    const cases: Array<[string, DateFieldProps['calendar'], string]> = [
      ['31121447', 'islamic-umalqura', 'رقم اليوم غير صحيح. اليوم من ١ إلى ٣٠.'],
      ['30021447', 'islamic-umalqura', 'اليوم ٣٠ غير موجود في صفر ١٤٤٧. آخر يوم فيه ٢٩.'],
      ['31042026', 'gregory', 'اليوم ٣١ غير موجود في أبريل ٢٠٢٦. آخر يوم فيه ٣٠.'],
      ['29022026', 'gregory', 'اليوم ٢٩ غير موجود في فبراير ٢٠٢٦. آخر يوم فيه ٢٨.'],
    ]
    for (const [text, calendar, message] of cases) {
      const onValueChange = vi.fn()
      inScope(<DateField label="x" calendar={calendar} onValueChange={onValueChange} />)
      for (const [segment, digits] of [['day', text.slice(0, 2)], ['month', text.slice(2, 4)], ['year', text.slice(4)]] as const) {
        focus(segment)
        type(digits)
      }
      expect([part('day').value, alert(), part('day').getAttribute('aria-invalid'), onValueChange.mock.calls.length], text).toEqual([expect.any(String), message, 'true', 0])
      expect(screen.getByRole('group').getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
      cleanup()
    }
  })

  test('DF-08 a wrong number keeps the focus so the next digit replaces it', async () => {
    inScope(<DateField label="x" />)
    focus('month')
    type('13')
    expect([at(), alert()]).toEqual(['month', 'رقم الشهر غير صحيح. الشهر من ١ إلى ١٢.'])
    await act(async () => {})
    type('12')
    expect([at(), alert(), part('month').value]).toEqual(['year', '', '١٢'])
  })

  test('DF-09 a two-digit year is asked about, never completed', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" today={TODAY} onValueChange={onValueChange} />)
    focus('day')
    type('231226')
    expect(alert()).toBe('')
    leave()
    expect([part('year').value, alert(), onValueChange.mock.calls.length]).toEqual(['٢٦', 'السنة غير مكتملة. تُكتب بأربعة أرقام، مثل ٢٠٢٦.', 0])
  })

  test('DF-10 an unfinished date is reported when focus leaves the field, not while moving inside it', () => {
    inScope(<DateField label="x" />)
    focus('day')
    type('23')
    expect([at(), alert()]).toEqual(['month', ''])
    leave()
    expect(alert()).toBe('التاريخ ناقص. يلزم ملء اليوم والشهر والسنة، أو مسح الخانات الثلاث.')
  })

  test('DF-11 Hijri years outside the table are refused with the range; a stored date outside it is reported and kept', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" calendar="islamic-umalqura" onValueChange={onValueChange} />)
    focus('day')
    type('01011299')
    expect(alert()).toBe('السنة خارج نطاق التقويم. السنوات المتاحة من ١٣٠٠ إلى ١٦٠٠.')
    cleanup()
    inScope(<DateField label="x" calendar="islamic-umalqura" value="1850-01-01" name="d" dualDisplay onValueChange={onValueChange} />)
    expect([parts(), alert()]).toEqual([['', '', ''], expect.stringContaining('التاريخ المحفوظ ١ يناير ١٨٥٠ خارج جدول تقويم أم القرى')])
    expect(document.querySelector<HTMLInputElement>('input[name="d"]')!.value).toBe('1850-01-01')
    expect(document.querySelector('[data-slot="dual-date"]')!.textContent).toMatch(/^لا مقابل هجري في جدول أم القرى — .*١ يناير ١٨٥٠ م/)
    expect(onValueChange).not.toHaveBeenCalled()
  })

  test('DF-12 a real date outside min/max or unavailable is the value, with the reason in the details', () => {
    const onValueChange = vi.fn()
    const Sample = (p: Partial<DateFieldProps>) => <DateField label="x" defaultValue="2026-12-23" onValueChange={onValueChange} {...p} />
    inScope(<Sample min="2026-12-20" max="2026-12-28" isDateUnavailable={(d) => d === '2026-12-25'} />)
    for (const day of ['10', '30', '25', '24']) {
      focus('day')
      type(day)
    }
    expect(onValueChange.mock.calls.map(([value, details]) => [value, details.issue?.code ?? null])).toEqual([['2026-12-10', 'date-before-min'], ['2026-12-30', 'date-after-max'], ['2026-12-25', 'date-unavailable'], ['2026-12-24', null]])
    cleanup()
    inScope(<Sample min="2026-12-24" />)
    expect(alert()).toBe('التاريخ قبل أول موعد مسموح. أول تاريخ مقبول ٢٤ ديسمبر ٢٠٢٦.')
  })
})

describe('DateField — keyboard and paste', () => {
  test('DF-13 horizontal arrows move between parts by reading direction in RTL and LTR, and stop at the ends', () => {
    inScope(<DateField label="x" />)
    focus('day')
    press('ArrowLeft')
    expect(at()).toBe('month')
    press('ArrowRight')
    press('ArrowRight')
    expect(at()).toBe('day')
    cleanup()
    inScope(<DateField label="x" />, english)
    focus('month')
    press('ArrowRight')
    expect(at()).toBe('day')
    press('ArrowLeft')
    expect(at()).toBe('month')
  })

  test('DF-14 vertical arrows count and wrap inside the real length of the month; an empty part starts from today', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" calendar="islamic-umalqura" today={TODAY} defaultValue="2025-08-23" onValueChange={onValueChange} />)
    expect(parts()).toEqual(['٢٩', '٠٢', '١٤٤٧']) // the last day of a 29-day Safar
    focus('day')
    press('ArrowUp')
    expect([part('day').value, onValueChange.mock.calls.at(-1)]).toEqual(['٠١', ['2025-07-26', { source: 'step', calendar: 'islamic-umalqura', issue: null }]])
    press('ArrowDown')
    expect(part('day').value).toBe('٢٩')
    cleanup()
    inScope(<DateField label="x" today={TODAY} />)
    for (const segment of ['day', 'month', 'year']) {
      focus(segment)
      press('ArrowUp')
    }
    expect(parts()).toEqual(['٢٣', '١٢', '٢٠٢٦'])
    press('PageDown')
    expect(part('year').value).toBe('٢٠١٦')
    focus('month')
    press('Home')
    press('End')
    expect(part('month').value).toBe('١٢')
  })

  test('DF-15 a month step that leaves an impossible day says so; it does not move the day', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" defaultValue="2026-01-31" onValueChange={onValueChange} />)
    focus('month')
    press('ArrowUp')
    expect([parts(), onValueChange.mock.calls.at(-1)![0], onValueChange.mock.calls.at(-1)![1].issue.code]).toEqual([['٣١', '٠٢', '٢٠٢٦'], null, 'date-day-out-of-month'])
  })

  test('DF-16 Backspace in an empty part goes back; Tab, Alt+arrows and shortcuts are left alone', () => {
    inScope(<DateField label="x" />)
    focus('month')
    press('Backspace')
    expect(at()).toBe('day')
    expect(press('Backspace')).toBe(true)
    expect([press('Tab'), press('ArrowDown', { altKey: true }), press('a', { ctrlKey: true }), press('Enter')]).toEqual([true, true, true, true])
  })

  test('DF-17 pasting a whole date fills the parts: Arabic digits, bidi marks from a formatted date, ISO, and a Hijri mark in a Gregorian field', () => {
    for (const [text, value] of [['٢٣/١٢/٢٠٢٦', '2026-12-23'], ['\u2067٢٣\u200f/١٢\u200f/٢٠٢٦\u2069', '2026-12-23'], ['2026-12-23', '2026-12-23'], ['01/09/1447 هـ', '2026-02-18']] as const) {
      const onValueChange = vi.fn()
      inScope(<DateField label="x" onValueChange={onValueChange} />)
      focus('day')
      expect(paste(text)).toBe(true)
      expect(onValueChange.mock.calls, text).toEqual([[value, { source: 'paste', calendar: 'gregory', issue: null }]])
      cleanup()
    }
  })

  test('DF-18 pasted text that is not one date changes nothing and says so until the next edit; one part pastes natively', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" defaultValue="2026-12-23" onValueChange={onValueChange} />)
    focus('day')
    for (const text of ['غدًا', '31/04/2026', '3-4-26']) {
      paste(text)
      expect([parts(), alert()], text).toEqual([['٢٣', '١٢', '٢٠٢٦'], expect.stringContaining('التاريخ المكتوب غير صالح')])
    }
    expect(onValueChange).not.toHaveBeenCalled()
    type('24')
    expect(alert()).toBe('')
    expect(paste('٢٠٢٦')).toBe(false)
  })
})

describe('DateField — value, calendar, form', () => {
  test('DF-19 controlled: a refused change goes back to the prop, a new value rewrites the parts, null clears a full date, and props never emit', () => {
    const onValueChange = vi.fn()
    const ui = (value: string | null) => <ExperienceScope><DateField label="x" value={value} onValueChange={onValueChange} /></ExperienceScope>
    const { rerender } = render(ui('2026-12-23'))
    focus('day')
    type('24')
    expect([onValueChange.mock.calls.length, parts()]).toEqual([1, ['٢٣', '١٢', '٢٠٢٦']])
    rerender(ui('2027-01-05'))
    expect(parts()).toEqual(['٠٥', '٠١', '٢٠٢٧'])
    rerender(ui(null))
    expect([parts(), onValueChange.mock.calls.length]).toEqual([['', '', ''], 1])
  })

  test('DF-20 controlled by an app that accepts: parts typed on the way to a date survive while the value is null', () => {
    const App = () => {
      const [value, setValue] = useState<string | null>('2026-12-23')
      return <><DateField label="x" value={value} onValueChange={setValue} /><output>{String(value)}</output></>
    }
    inScope(<App />)
    focus('month')
    act(() => void fireEvent.change(part('month'), { target: { value: '' } }))
    expect([parts(), document.querySelector('output')!.textContent]).toEqual([['٢٣', '', '٢٠٢٦'], 'null'])
    type('11')
    expect([parts(), document.querySelector('output')!.textContent]).toEqual([['٢٣', '١١', '٢٠٢٦'], '2026-11-23'])
  })

  test('DF-21 the calendar button rewrites the same date in the other calendar and does not touch the value', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" defaultValue="2026-12-16" calendars={['gregory', 'islamic-umalqura']} dualDisplay onValueChange={onValueChange} />)
    expect(document.querySelector('[data-slot="dual-date"]')!.textContent!.replace(/[\u2066-\u2069]/g, '')).toBe('١٦ ديسمبر ٢٠٢٦ م — ٧ رجب ١٤٤٨ هـ')
    fireEvent.click(screen.getByRole('button', { name: 'ميلادي، التبديل إلى الهجري' }))
    expect(parts()).toEqual(['٠٧', '٠٧', '١٤٤٨'])
    expect([screen.getByRole('button', { name: 'هجري، التبديل إلى الميلادي' }).textContent, onValueChange.mock.calls.length]).toEqual(['هجري', 0])
  })

  test('DF-22 wiring: ISO in the form, native required, the app error wins and is not an alert, attributes land where they belong', () => {
    const ref = createRef<HTMLInputElement>()
    const { container } = inScope(
      <form id="f">
        <DateField label="x" ref={ref} id="due" name="due" defaultValue="2026-12-23" required min="2027-01-01" error="محجوز" description="وصف" className="wide" data-testid="root" autoFocus form="f" aria-describedby="more" autoComplete="bday" />
      </form>,
    )
    expect(new FormData(container.querySelector('form')!).get('due')).toBe('2026-12-23')
    const root = screen.getByTestId('root')
    expect([root.id, root.className, root.getAttribute('data-hz'), root.hasAttribute('data-invalid'), root.hasAttribute('form')]).toEqual(['due', 'wide', 'date-field', true, false])
    expect([ref.current, document.activeElement]).toEqual([part('day'), part('day')])
    expect([part('day').id, part('year').getAttribute('form'), part('day').required, part('month').autocomplete]).toEqual(['due-control', 'f', true, 'bday-month'])
    expect(screen.getByRole('group').getAttribute('aria-describedby')).toBe('due-error due-description more')
    expect([document.getElementById('due-error')!.textContent, screen.queryByRole('alert')]).toEqual(['محجوز', null])
  })

  test('DF-23 disabled and readOnly parts do not change; a value that is not ISO is reported and shown empty', () => {
    const onValueChange = vi.fn()
    inScope(<DateField label="x" defaultValue="2026-12-23" readOnly onValueChange={onValueChange} />)
    focus('day')
    press('ArrowUp')
    paste('01/01/2026')
    expect([parts()[0], part('day').readOnly, onValueChange.mock.calls.length]).toEqual(['٢٣', true, 0])
    cleanup()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    inScope(<DateField label="x" value="23/12/2026" />)
    expect([parts(), alert(), String(warn.mock.calls[0]![0])]).toEqual([['', '', ''], expect.stringContaining('غير صالح'), expect.stringContaining('YYYY-MM-DD')])
    warn.mockRestore()
  })
})

describe('useDateField', () => {
  function Bare(options: UseDateFieldOptions) {
    const date = useDateField(options)
    return (
      <>
        <label {...date.getLabelProps()}>Date</label>
        <div {...date.getGroupProps()}>{date.segments.map((s) => <input key={s.segment} {...date.getInputProps(s.segment)} />)}</div>
        {date.issue ? <p {...date.getErrorProps()} role="alert">{date.issue.message}</p> : null}
      </>
    )
  }

  test('DF-24 the hook drives three bare inputs with no hayzo component and no scope: Arabic by default, English when asked', () => {
    const onValueChange = vi.fn()
    render(<Bare onValueChange={onValueChange} />)
    focus('day')
    type('٣١٠٤٢٠٢٦')
    expect([parts(), alert()]).toEqual([['31', '04', '2026'], 'اليوم 31 غير موجود في أبريل 2026. آخر يوم فيه 30.'])
    focus('day')
    type('30')
    expect([alert(), onValueChange.mock.calls.map((c) => c[0])]).toEqual(['', ['2026-04-30']])
    press('ArrowLeft')
    expect(at()).toBe('year') // RTL without a scope, from the locale
    cleanup()
    render(<Bare locale="en-US" calendar="islamic-umalqura" onValueChange={onValueChange} />)
    focus('month')
    type('02301447')
    expect(alert()).toBe('Safar 1447 has no day 30. Its last day is 29.')
  })
})

describe('DateField — gates', () => {
  const Sample = () => (
    <>
      <DateField label="a" today={TODAY} defaultValue="2026-12-16" calendars={['gregory', 'islamic-umalqura']} dualDisplay required description="d" min="2027-01-01" suffix={<i />} />
      <DateField label="b" today={TODAY} calendar="islamic-umalqura" defaultValue="2026-12-16" disabled />
      <DateField label="c" today={TODAY} readOnly error="e" />
    </>
  )

  test('DF-25 identical behaviour DOM in every selection of a language; the languages differ only in the order of the parts', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const [ar, en] = (['ar', 'en'] as const).map((language) => expectIdenticalBehaviorDom(<Sample />, { selections: ALL_APPEARANCE_SELECTIONS.filter((s) => s.language === language) }))
    const order = (shape: string) => [...shape.matchAll(/data-segment=(\w+)/g)].map((m) => m[1]).slice(0, 3)
    expect([order(ar!), order(en!)]).toEqual([['day', 'month', 'year'], ['month', 'day', 'year']])
    // The first part also carries the description; with that and the order set aside the shapes are the same.
    const unordered = (shape: string) => shape.replace(/aria-describedby=[# ]+/g, '').split('<').map((s) => s.trim()).sort().join('<')
    expect(unordered(en!)).toBe(unordered(ar!))
  })

  test('DF-26 date-field.css is layered, colour-free, logical and reads only date-field tokens', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'date-field', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\b(left|right)\b|letter-spacing|overflow/)
  })

  test('DF-27 the contract anatomy is exactly the rendered slots', () => {
    const { container } = inScope(<><DateField label="q" /><Sample /></>)
    focus('day')
    type('01091447') // a year that looks Hijri: the question is on screen
    expectContractMatchesDom(DATE_FIELD_CONTRACT, container.querySelectorAll("[data-hz='date-field']"))
  })
})
