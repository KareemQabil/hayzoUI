// @vitest-environment jsdom
/** Independent review of the combobox: attacks on the paths the builder's tests do not reach. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layerCount, scrollLockCount } from '../../behavior/overlay'
import { ExperienceScope } from '../../platform/experience'
import { DEFAULT_SELECTION, inScope } from '../../testing'
import { Combobox, useCombobox, type ComboboxOption } from './index'

afterEach(cleanup)

const EN = { ...DEFAULT_SELECTION, language: 'en' } as const
const CITIES: ComboboxOption[] = [{ value: 'cai', label: 'القاهرة' }, { value: 'alx', label: 'الإسكندرية' }, { value: 'asw', label: 'أسوان' }]
const input = () => screen.getByRole<HTMLInputElement>('combobox')
const type = (text: string) => fireEvent.input(input(), { target: { value: text } })
const press = (key: string, init: object = {}) => fireEvent.keyDown(input(), { key, ...init })
const labels = () => screen.queryAllByRole('option').map((o) => (o.querySelector("[data-slot='option-label']") ?? o).textContent)
const active = () => document.getElementById(input().getAttribute('aria-activedescendant') ?? '')?.textContent ?? null
const said = () => screen.getByRole('status').textContent

describe('Combobox review — announcements', () => {
  test('CB-41 nothing is announced on each keystroke: the count is said once typing pauses, and not after the list is closed', () => {
    vi.useFakeTimers()
    try {
      inScope(<Combobox label="المدينة" options={CITIES} />)
      const heard: string[] = []
      for (const text of ['ا', 'اس', 'اسك']) {
        type(text)
        heard.push(said()!)
        act(() => void vi.advanceTimersByTime(120))
        heard.push(said()!)
      }
      expect(heard).toEqual(['', '', '', '', '', ''])
      act(() => void vi.advanceTimersByTime(1000))
      expect(said()).toBe('نتيجة واحدة')
      press('Escape')
      expect(said()).toBe('') // the same count can be said again next time
      type('اسو')
      press('Enter')
      act(() => void vi.advanceTimersByTime(1000))
      expect(said()).toBe('')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('Combobox review — forms', () => {
  test('CB-42 reset restores the label, not the raw value, when the options arrived after the first render', () => {
    const ui = (options: ComboboxOption[]) => <ExperienceScope><form><Combobox label="المدينة" name="city" options={options} defaultValue="cai" /></form></ExperienceScope>
    const { container, rerender } = render(ui([]))
    rerender(ui(CITIES))
    expect(input().value).toBe('القاهرة')
    type('اسوان')
    press('Enter')
    act(() => container.querySelector('form')!.reset())
    expect([input().value, new FormData(container.querySelector('form')!).get('city')]).toEqual(['القاهرة', 'cai'])
  })

  test('CB-43 the `form` attribute associates the submitted value, not only the visible input', () => {
    const { container } = inScope(<><form id="far" /><Combobox label="المدينة" name="city" form="far" options={CITIES} defaultValue="cai" /></>)
    expect(new FormData(container.querySelector<HTMLFormElement>('#far')!).get('city')).toBe('cai')
  })

  test('CB-44 Enter never submits a value that differs from the text on screen: the list opens again instead', () => {
    inScope(<Combobox label="المدينة" name="city" options={CITIES} defaultValue="asw" />)
    type('القاهره')
    press('Escape')
    expect(press('Enter')).toBe(false)
    expect([labels(), input().value]).toEqual([['القاهرة'], 'القاهره'])
    expect([active(), press('Enter'), input().value]).toEqual([null, false, 'القاهره']) // nothing is chosen for the user
    press('ArrowDown')
    press('Enter')
    expect([input().value, press('Enter')]).toEqual(['القاهرة', true])
    cleanup()
    inScope(<Combobox label="المدينة" options={CITIES} allowCustomValue />)
    type('طنطا')
    press('Escape')
    expect(press('Enter')).toBe(true) // free text is a value: it is taken and the form may go
  })
})

describe('Combobox review — value and options', () => {
  test.each(['value', 'defaultValue'])('CB-45 allowCustomValue: a `%s` that names an option shows its label even when the options arrive later', (prop) => {
    const onValueChange = vi.fn()
    const ui = (options: ComboboxOption[]) => <ExperienceScope><Combobox label="المدينة" options={options} allowCustomValue {...{ [prop]: 'cai' }} onValueChange={onValueChange} /></ExperienceScope>
    const { rerender } = render(ui([]))
    expect(input().value).toBe('cai')
    rerender(ui(CITIES))
    expect([input().value, onValueChange.mock.calls.length]).toEqual(['القاهرة', 0])
  })

  test('CB-46 free text the user typed is not turned into an option that arrives later with the same value', () => {
    function Host({ options }: { options: ComboboxOption[] }) {
      const [value, setValue] = useState<string | null>(null)
      return <Combobox label="المدينة" options={options} allowCustomValue value={value} onValueChange={setValue} />
    }
    const ui = (options: ComboboxOption[]) => <ExperienceScope><Host options={options} /></ExperienceScope>
    const { rerender } = render(ui([]))
    type('cai')
    press('Enter')
    rerender(ui(CITIES))
    expect(input().value).toBe('cai')
  })

  test('CB-47 a custom filter that hides an option of the same text still lets Enter and a press use the create row', () => {
    const onCreate = vi.fn()
    inScope(<Combobox label="الوسم" options={CITIES} filter={(_, option) => option.value !== 'cai'} onCreate={onCreate} />)
    type('القاهرة')
    const create = labels().length - 1
    fireEvent.click(screen.getAllByRole('option')[create]!)
    expect(onCreate.mock.calls).toEqual([['القاهرة']])
  })

  test('CB-48 onCreate may return any thenable', async () => {
    const onValueChange = vi.fn()
    const thenable = { then: (done: (o: ComboboxOption) => void) => done({ value: 'n1', label: 'طنطا' }) }
    inScope(<Combobox label="المدينة" options={CITIES} onCreate={() => thenable as unknown as Promise<ComboboxOption>} onValueChange={onValueChange} />)
    type('طنطا')
    await act(async () => void press('Enter'))
    expect([onValueChange.mock.lastCall?.[0], input().value]).toEqual(['n1', 'طنطا'])
  })

  test('CB-58 while a creation is pending, Enter neither submits nor chooses; another choice drops its answer', async () => {
    const onValueChange = vi.fn()
    let done!: (option: ComboboxOption) => void
    inScope(<Combobox label="المدينة" options={CITIES} onCreate={() => new Promise<ComboboxOption>((resolve) => { done = resolve })} onValueChange={onValueChange} />)
    type('طنطا')
    press('Enter')
    expect([press('Enter'), screen.queryByRole('listbox'), input().value]).toEqual([false, null, 'طنطا'])
    type('اسوان')
    press('Enter')
    await act(async () => done({ value: 'n1', label: 'طنطا' }))
    expect([input().value, onValueChange.mock.calls.map((c) => c[0])]).toEqual(['أسوان', ['asw']])
  })

  test('CB-49 null round trip, controlled: chosen, set to null, chosen again; each choice calls back once', () => {
    const calls: Array<string | null> = []
    function Host() {
      const [value, setValue] = useState<string | null>(null)
      return <><Combobox label="المدينة" options={CITIES} value={value} onValueChange={(next) => { calls.push(next); setValue(next) }} /><button type="button" onClick={() => setValue(null)}>x</button></>
    }
    render(<StrictMode><ExperienceScope><Host /></ExperienceScope></StrictMode>)
    for (let i = 0; i < 2; i++) {
      type('اسوان')
      press('Enter')
      expect(input().value).toBe('أسوان')
      fireEvent.click(screen.getByRole('button', { name: 'x' }))
      expect(input().value).toBe('')
    }
    type('اسوان')
    press('Enter')
    type('')
    expect(calls).toEqual(['asw', 'asw', 'asw', null])
  })
})

describe('Combobox review — gaps found by mutating the code', () => {
  test('CB-59 an Escape the field used does not bubble to a host dialog that listens in React; an unused one does', () => {
    const onKeyDown = vi.fn()
    inScope(<div onKeyDown={onKeyDown}><Combobox label="المدينة" options={CITIES} /></div>)
    type('ا')
    press('Escape')
    press('Escape')
    expect([input().value, onKeyDown.mock.calls.length]).toEqual(['', 0])
    press('Escape')
    expect(onKeyDown).toHaveBeenCalledTimes(1)
  })

  test('CB-60 a compositionend that still carries the old text after an option was pressed is ignored', () => {
    const onInputValueChange = vi.fn()
    inScope(<Combobox label="المدينة" options={CITIES} onInputValueChange={onInputValueChange} />)
    fireEvent.compositionStart(input())
    fireEvent.input(input(), { target: { value: 'اسو' }, isComposing: true })
    fireEvent.click(screen.getByRole('option', { name: 'أسوان' }))
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), 'اسو')
    fireEvent.compositionEnd(input())
    expect([onInputValueChange.mock.lastCall, screen.queryByRole('listbox')]).toEqual([['أسوان', { reason: 'commit' }], null])
  })

  test('CB-61 onValueChange stays silent when the value is the same: free text equal to it, or onCreate returning it', () => {
    const onValueChange = vi.fn()
    inScope(<Combobox label="المدينة" options={CITIES} defaultValue="asw" allowCustomValue onValueChange={onValueChange} />)
    type('asw')
    press('Enter')
    cleanup()
    inScope(<Combobox label="المدينة" options={CITIES} defaultValue="asw" onCreate={() => CITIES[2]} onValueChange={onValueChange} />)
    type('مدينة السد')
    press('Enter')
    expect([input().value, onValueChange.mock.calls]).toEqual(['أسوان', []])
  })
})

describe('Combobox review — what people type and paste', () => {
  test.each([
    ['Arabic-Indic digits', '٤٥٨', 'c'],
    ['Extended digits', '۴۵۸', 'c'],
    ['pasted RLM and NBSP', '\u200fشركة\u00a0Delta\u200f ', 'c'],
    ['a pasted bidi embedding', '\u202bشركة\u202c', 'c'],
    ['tashkeel in the query', 'شَرِكَة', 'c'],
    ['presentation forms', '\ufeb7\ufeae\ufedb\ufe94', 'c'],
    ['mixed scripts', 'delta للتوريد', 'c'],
  ])('CB-50 %s finds the option and leaves the typed text alone', (_, query, value) => {
    const onValueChange = vi.fn()
    inScope(<Combobox label="الجهة" options={[{ value: 'z', label: 'مصنع' }, { value: 'c', label: 'شركة Delta للتوريدات', description: 'سجل 45821' }]} onValueChange={onValueChange} />)
    type(query)
    expect([input().value, labels()]).toEqual([query, ['شركة Delta للتوريدات']])
    expect(document.querySelector('mark')).not.toBeNull()
    press('Enter')
    expect(onValueChange.mock.lastCall![0]).toBe(value)
  })

  test('CB-51 invisible or blank text is not a search and never becomes a value', () => {
    const onValueChange = vi.fn()
    inScope(<Combobox label="المدينة" options={CITIES} allowCustomValue onCreate={() => {}} onValueChange={onValueChange} />)
    input().focus()
    for (const text of ['\u200f', '\u00a0 ', '\u202b\u202c']) {
      type(text)
      expect(labels()).toHaveLength(3)
      act(() => input().blur())
      expect([input().value, onValueChange.mock.calls.length]).toEqual(['', 0])
      act(() => input().focus())
    }
  })

  test('CB-52 very long content and a long query neither crash nor lose text; rapid typing ends on the last query', () => {
    const long = Array.from({ length: 400 }, (_, i) => `كلمةٌ Word ${i}`).join(' ')
    inScope(<Combobox label="نص" options={[{ value: 'l', label: long }, 'قصير']} />)
    type(long.slice(0, 3000))
    expect(labels()).toEqual([long])
    for (let i = 1; i <= 60; i++) type('قصير'.repeat(i).slice(0, (i % 4) + 1))
    expect(labels()[0]).toBe('قصير')
  })
})

describe('Combobox review — opening, closing and leaks', () => {
  test('CB-53 a list that opened without focus closes on an outside press', () => {
    const onOpenChange = vi.fn()
    inScope(<><Combobox label="المدينة" options={CITIES} defaultOpen onOpenChange={onOpenChange} /><p>outside</p></>)
    fireEvent.pointerDown(screen.getByRole('option', { name: 'أسوان' }))
    fireEvent.pointerDown(input())
    expect(screen.queryByRole('listbox')).not.toBeNull()
    fireEvent.pointerDown(screen.getByText('outside'))
    expect([screen.queryByRole('listbox'), onOpenChange.mock.calls.length]).toEqual([null, 1])
  })

  test('CB-54 openOnFocus: choosing an option from a list opened by code closes it for good', () => {
    inScope(<Combobox label="المدينة" options={CITIES} defaultOpen openOnFocus />)
    fireEvent.click(screen.getByRole('option', { name: 'أسوان' }))
    expect([input().value, screen.queryByRole('listbox'), document.activeElement]).toEqual(['أسوان', null, input()])
  })

  test('CB-55 unmounting while open and loading, in StrictMode, leaves no layer, timer, listener, scroll lock, inert or portal', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) // jsdom keeps an interval of its own
    const error = vi.spyOn(console, 'error')
    const count = { value: 0 }
    const add = vi.spyOn(document, 'addEventListener').mockImplementation(function (this: Document, ...args: Parameters<Document['addEventListener']>) { count.value++; return EventTarget.prototype.addEventListener.apply(this, args as never) } as never)
    const remove = vi.spyOn(document, 'removeEventListener').mockImplementation(function (this: Document, ...args: Parameters<Document['removeEventListener']>) { count.value--; return EventTarget.prototype.removeEventListener.apply(this, args as never) } as never)
    try {
      const loadOptions = vi.fn(() => new Promise<ComboboxOption[]>(() => {}))
      const { unmount } = render(<StrictMode><ExperienceScope><Combobox label="المدينة" loadOptions={loadOptions} /></ExperienceScope></StrictMode>)
      input().focus()
      const before = count.value
      type('ا')
      expect([layerCount(), vi.getTimerCount() > 0]).toEqual([1, true])
      unmount()
      expect(vi.getTimerCount()).toBe(0)
      vi.runAllTimers()
      expect(loadOptions).not.toHaveBeenCalled()
      expect([layerCount(), scrollLockCount(), document.querySelector('[inert]'), document.querySelector('[data-hz-portal]'), count.value <= before]).toEqual([0, 0, null, null, true])
      expect(error).not.toHaveBeenCalled()
    } finally {
      add.mockRestore()
      remove.mockRestore()
      error.mockRestore()
      vi.useRealTimers()
    }
  })

  test('CB-56 the same keys do the same in RTL and LTR, on a bare input as well', () => {
    const run = (ui: () => void) => {
      ui()
      const trace = ['ArrowDown', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'PageDown', 'ArrowDown', 'ArrowUp', 'Escape', 'ArrowUp', 'Enter'].map((key) => [key, press(key), active(), input().getAttribute('aria-expanded'), input().value])
      cleanup()
      return trace
    }
    function Bare({ direction }: { direction: 'rtl' | 'ltr' }) {
      const box = useCombobox({ options: CITIES, direction })
      return <><input aria-label="x" {...box.getInputProps()} />{box.open ? <div {...box.getListProps()}>{box.rows.map((row) => row.kind === 'option' ? <div key={row.id} {...box.getOptionProps(row)}>{row.option.label}</div> : null)}</div> : null}</>
    }
    const rtl = run(() => void inScope(<Combobox label="x" options={CITIES} />))
    expect(rtl.map((r) => r[2])).toEqual(['القاهرة', 'القاهرة', 'الإسكندرية', 'الإسكندرية', 'أسوان', 'القاهرة', 'أسوان', null, 'أسوان', null])
    expect(run(() => void inScope(<Combobox label="x" options={CITIES} />, EN))).toEqual(rtl)
    for (const direction of ['rtl', 'ltr'] as const) expect(run(() => void render(<StrictMode><Bare direction={direction} /></StrictMode>))).toEqual(rtl)
  })

  test('CB-57 Tab order: the input is the only stop, open or closed, and the open list does not trap focus', () => {
    const { container } = inScope(<><Combobox label="المدينة" options={CITIES} defaultValue="asw" /><button type="button">next</button></>)
    input().focus()
    press('ArrowDown')
    const stops = [...document.querySelectorAll<HTMLElement>('input:not([type=hidden]),button,[tabindex]')].filter((el) => el.tabIndex >= 0)
    expect(stops).toEqual([input(), container.querySelector('button:not([data-slot])')])
    expect(press('Tab')).toBe(true)
    act(() => stops[1]!.focus())
    expect([document.activeElement, screen.queryByRole('listbox')]).toEqual([stops[1], null])
  })
})
