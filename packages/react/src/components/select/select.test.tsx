// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode, createRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { PAGE, checkContrast } from '@hayzo/styles'
import { layer as listboxLayer } from '@hayzo/styles/components/listbox'
import { layer } from '@hayzo/styles/components/select'
import { safeLineHeight } from '@hayzo/styles/typography'
import { layerCount, scrollLockCount } from '../../behavior/overlay'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { Dialog } from '../dialog'
import { SELECT_CONTRACT, Select, useSelect } from './index'

let clock = 0
beforeEach(() => {
  clock = 1_000
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  document.body.removeAttribute('style')
})

const recipe = readStyles('@hayzo/styles/components/select/select.css')
const CITIES = ['القاهرة', 'الرياض', 'جدة']
const EN = { language: 'en' } as const

const trigger = (name?: string | RegExp) => screen.getByRole('combobox', name ? { name } : {})
const shown = () => trigger().querySelector("[data-slot='value']")!.textContent
const popup = () => screen.queryByRole('listbox')
const option = (name: string | RegExp) => screen.getByRole('option', { name })
const active = () => {
  const id = trigger().getAttribute('aria-activedescendant')
  return id ? document.getElementById(id)?.querySelector("[data-slot='option-label']")?.textContent : null
}
const press = (key: string, init: Record<string, unknown> = {}) => fireEvent.keyDown(document.activeElement!, { key, ...init })
const type = (...keys: string[]) => keys.forEach((key) => press(key))
const focus = (name?: string | RegExp) => act(() => trigger(name).focus())
/** Long enough for the type-to-select buffer to expire. */
const pause = () => void (clock += 5_000)

describe('Select — behaviour', () => {
  test('SL-01 README snippet: a label and strings give a named, closed combobox with a neutral placeholder; choosing closes and shows the choice', () => {
    const onValueChange = vi.fn()
    const onOpenChange = vi.fn()
    inScope(<Select label="المدينة" options={CITIES} onValueChange={onValueChange} onOpenChange={onOpenChange} />)
    const t = trigger('المدينة')
    expect([t.tagName, t.getAttribute('type'), t.getAttribute('aria-expanded'), t.getAttribute('aria-haspopup'), t.hasAttribute('aria-controls'), t.hasAttribute('dir')]).toEqual(['BUTTON', 'button', 'false', 'listbox', false, false])
    expect([shown(), popup()]).toEqual(['اختيار من القائمة', null])
    fireEvent.click(t)
    expect([t.getAttribute('aria-expanded'), t.getAttribute('aria-controls')]).toEqual(['true', screen.getByRole('listbox', { name: 'المدينة' }).id])
    expect([active(), document.activeElement === t]).toEqual(['القاهرة', true])
    fireEvent.click(option('جدة'))
    expect([popup(), shown(), document.activeElement === t]).toEqual([null, 'جدة', true])
    expect(onValueChange.mock.calls).toEqual([['جدة', { reason: 'press', options: [{ value: 'جدة', label: 'جدة' }] }]])
    expect(onOpenChange.mock.calls).toEqual([[true, { reason: 'trigger' }], [false, { reason: 'select' }]])
  })

  test.each([['ar', {}], ['en', EN]] as const)('SL-02 keyboard (%s): Enter, Space and the vertical arrows open on the choice; ArrowUp with none opens on the last; Home and End on the ends; horizontal arrows are left alone', (_, selection) => {
    inScope(<Select label="م" options={CITIES} />, selection)
    focus()
    for (const [key, landed] of [['Enter', 'القاهرة'], [' ', 'القاهرة'], ['ArrowDown', 'القاهرة'], ['ArrowUp', 'جدة'], ['Home', 'القاهرة'], ['End', 'جدة']] as const) {
      expect(press(key), key).toBe(false)
      expect(active(), key).toBe(landed)
      press('Escape')
      expect(popup(), key).toBeNull()
    }
    expect([press('ArrowLeft'), press('ArrowRight'), popup()]).toEqual([true, true, null])
    press('ArrowDown', { altKey: true })
    expect(popup()).not.toBeNull()
    expect([press('ArrowLeft'), press('ArrowRight'), active()]).toEqual([true, true, 'القاهرة'])
    type('ArrowDown', 'Enter')
    expect([shown(), popup()]).toEqual(['الرياض', null])
    press('ArrowUp')
    expect(active()).toBe('الرياض')
    press('ArrowUp')
    press('ArrowUp', { altKey: true })
    expect([shown(), popup()]).toEqual(['القاهرة', null])
  })

  test('SL-03 Escape closes without changing the value, keeps focus on the trigger, and closes only the select inside a dialog', () => {
    const onDialog = vi.fn()
    const onValueChange = vi.fn()
    inScope(<Dialog open onOpenChange={onDialog} title="تعديل"><Select label="م" options={CITIES} defaultValue="جدة" onValueChange={onValueChange} /></Dialog>)
    focus()
    type('Enter', 'Home')
    expect(active()).toBe('القاهرة')
    press('Escape')
    expect([popup(), shown(), document.activeElement === trigger(), onValueChange.mock.calls.length, onDialog.mock.calls.length]).toEqual([null, 'جدة', true, 0, 0])
    press('Escape')
    expect(onDialog).toHaveBeenCalledTimes(1)
  })

  test('SL-04 typing on the closed control chooses at once, with Arabic tolerance and several words, and never opens it', () => {
    const onValueChange = vi.fn()
    inScope(<Select label="عميل" options={['سارة', 'أحمد', 'إبراهيم', 'عبد الرحمن', 'عبد الله', 'لانا']} onValueChange={onValueChange} />)
    focus()
    press('ا')
    expect([shown(), popup()]).toEqual(['أحمد', null])
    press('ا')
    expect(shown()).toBe('إبراهيم') // the same letter goes round
    pause()
    type(...'عبد', ' ', ...'الل')
    expect([shown(), popup()]).toEqual(['عبد الله', null])
    pause()
    press('لا')
    expect(shown()).toBe('لانا')
    expect(onValueChange.mock.calls.at(-1)![1].reason).toBe('typeahead')
    expect(press('ا', { ctrlKey: true })).toBe(true)
    pause()
    press(' ')
    expect(popup()).not.toBeNull() // no name in progress: Space opens
  })

  test('SL-05 typing while open moves the active option without choosing', () => {
    const onValueChange = vi.fn()
    inScope(<Select label="م" options={CITIES} onValueChange={onValueChange} />)
    focus()
    type('Enter', 'ج')
    expect([active(), onValueChange.mock.calls.length]).toEqual(['جدة', 0])
    press('Enter')
    expect(shown()).toBe('جدة')
  })

  test('SL-06 Tab while open commits the option the keyboard moved to, and nothing when the list was only opened or hovered; `commitOnTab={false}` never commits', () => {
    const onOpenChange = vi.fn()
    inScope(<Select label="م" options={CITIES} onOpenChange={onOpenChange} />)
    focus()
    press('Enter')
    expect(press('Tab')).toBe(true) // the browser moves focus on
    expect([popup(), shown()]).toEqual([null, 'اختيار من القائمة'])
    press('Enter')
    fireEvent.pointerMove(option('جدة'), { screenX: 5, screenY: 5 })
    expect(active()).toBe('جدة')
    press('Tab')
    expect(shown()).toBe('اختيار من القائمة')
    type('Enter', 'ArrowDown', 'Tab')
    expect([popup(), shown(), onOpenChange.mock.calls.at(-1)]).toEqual([null, 'الرياض', [false, { reason: 'tab-out' }]])
    cleanup()
    inScope(<Select label="م" options={CITIES} commitOnTab={false} />)
    focus()
    type('Enter', 'ArrowDown', 'Tab')
    expect([popup(), shown()]).toEqual([null, 'اختيار من القائمة'])
  })

  test('SL-07 multiple: the list stays open while options toggle; Escape and Tab only close; an empty choice is null', () => {
    const onValueChange = vi.fn()
    inScope(<Select multiple label="المدن" options={CITIES} onValueChange={onValueChange} />)
    focus()
    type('Enter', ' ', 'End', 'Enter')
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([['القاهرة'], ['القاهرة', 'جدة']])
    expect([popup()!.getAttribute('aria-multiselectable'), option('جدة').getAttribute('aria-selected')]).toEqual(['true', 'true'])
    fireEvent.click(option('جدة'))
    fireEvent.click(option('القاهرة'))
    expect([onValueChange.mock.calls.at(-1)![0], popup() !== null]).toEqual([null, true])
    type('ArrowDown', 'Tab')
    expect([popup(), onValueChange.mock.calls.length]).toEqual([null, 4])
    press('ج')
    expect([active(), onValueChange.mock.calls.length]).toEqual(['جدة', 4]) // typing on a closed multiple opens and moves
  })

  test('SL-08 the summary counts in display numerals with the right plural form; one choice shows its own label', () => {
    const many = Array.from({ length: 120 }, (_, i) => `خيار ${i}`)
    const says = (count: number, selection: Parameters<typeof inScope>[1], props = {}) => {
      inScope(<Select multiple label="م" options={many} defaultValue={many.slice(0, count)} {...props} />, selection)
      const text = shown()
      cleanup()
      return text
    }
    expect([0, 1, 2, 3, 11, 100].map((n) => says(n, { numerals: 'arab' }))).toEqual(['اختيار من القائمة', 'خيار 0', 'اثنان مختاران', '٣ مختارة', '١١ مختارًا', '١٠٠ مختار'])
    expect([3, 11].map((n) => says(n, { numerals: 'latn' }))).toEqual(['3 مختارة', '11 مختارًا'])
    expect(says(3, EN)).toMatch(/^3 selected$/)
    expect(says(3, EN, { labels: { selected: (n: number) => `${n} branches` } })).toBe('3 branches')
  })

  test('SL-09 clearable: a named button and the Delete key clear to null and return focus; no button when there is nothing to clear or it is not allowed', () => {
    const onValueChange = vi.fn()
    inScope(<Select label="المدينة" options={CITIES} clearable defaultValue="جدة" onValueChange={onValueChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'مسح الاختيار المدينة' }))
    expect(onValueChange.mock.calls).toEqual([[null, { reason: 'clear', options: [] }]])
    expect([shown(), screen.queryByRole('button'), document.activeElement === trigger()]).toEqual(['اختيار من القائمة', null, true])
    press('ج')
    expect(press('Backspace')).toBe(false)
    expect(shown()).toBe('اختيار من القائمة')
    cleanup()
    for (const props of [{ readOnly: true }, { disabled: true }, { clearable: false }]) {
      inScope(<Select label="م" options={CITIES} clearable defaultValue="جدة" {...props} />)
      focus()
      press('Delete')
      expect([screen.queryByRole('button'), shown()]).toEqual([null, 'جدة'])
      cleanup()
    }
  })

  test('SL-10 the popup is a layer: a press outside closes it and leaves focus where the user pressed; a press inside keeps focus on the trigger', () => {
    const onOpenChange = vi.fn()
    inScope(<><Select label="م" options={CITIES} onOpenChange={onOpenChange} /><button type="button">آخر</button></>)
    fireEvent.click(trigger())
    expect(layerCount()).toBe(1)
    expect(fireEvent.mouseDown(option('جدة'))).toBe(false)
    fireEvent.pointerDown(popup()!)
    expect(popup()).not.toBeNull()
    fireEvent.pointerDown(screen.getByRole('button', { name: 'آخر' }))
    expect([popup(), layerCount(), onOpenChange.mock.calls.at(-1)]).toEqual([null, 0, [false, { reason: 'outside' }]])
    fireEvent.click(trigger())
    act(() => screen.getByRole('button', { name: 'آخر' }).focus())
    expect([popup(), document.activeElement?.textContent, onOpenChange.mock.calls.at(-1)]).toEqual([null, 'آخر', [false, { reason: 'focus-out' }]])
    fireEvent.click(trigger())
    fireEvent.click(trigger())
    expect(popup()).toBeNull()
  })

  test('SL-11 the popup is portaled with its experience scope and hangs from the trigger’s reading start, at least as wide, in both directions', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const r = this.getAttribute('role') === 'combobox' ? [300, 100, 200, 40] : this.dataset.hz === 'select-popup' ? [0, 0, 260, 120] : [0, 0, 0, 0]
      return { x: r[0], y: r[1], left: r[0], top: r[1], width: r[2], height: r[3], right: r[0]! + r[2]!, bottom: r[1]! + r[3]!, toJSON: () => r } as DOMRect
    })
    const place = () => {
      const el = document.querySelector<HTMLElement>("[data-hz='select-popup']")!
      return [el.style.left, el.style.top, el.style.minWidth, el.style.maxHeight, el.dataset.placement]
    }
    inScope(<Select label="م" options={CITIES} defaultOpen />, { numerals: 'arab' })
    const portal = popup()!.closest('[data-hz-portal]')!
    expect([portal.parentElement === document.body, portal.getAttribute('dir'), portal.getAttribute('data-numerals')]).toEqual([true, 'rtl', 'arab'])
    expect(place()).toEqual(['240px', '144px', '200px', '320px', 'block-end-start']) // right edges meet: 500 − 260
    cleanup()
    inScope(<Select label="م" options={CITIES} defaultOpen maxPopupHeight={100} />, EN)
    expect(place()).toEqual(['300px', '144px', '200px', '100px', 'block-end-start'])
  })

  test('SL-12 disabled cannot be focused or opened; read-only is focusable but nothing opens or changes it', () => {
    inScope(<Select label="م" options={CITIES} disabled defaultValue="جدة" />)
    expect((trigger() as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(trigger())
    expect(popup()).toBeNull()
    cleanup()
    inScope(<Select label="م" options={CITIES} readOnly defaultValue="جدة" defaultOpen />)
    focus()
    fireEvent.click(trigger())
    type('Enter', 'ا', 'ArrowDown')
    expect([trigger().getAttribute('aria-readonly'), trigger().getAttribute('aria-expanded'), popup(), shown()]).toEqual(['true', 'false', null, 'جدة'])
  })

  test('SL-13 controlled value and open are obeyed; null is controlled; a prop change emits nothing', () => {
    const onValueChange = vi.fn()
    const onOpenChange = vi.fn()
    const { container } = inScope(<Select label="م" options={CITIES} value={null} open onValueChange={onValueChange} onOpenChange={onOpenChange} />)
    fireEvent.click(option('جدة'))
    expect([onValueChange.mock.calls[0]![0], shown(), popup() !== null, onOpenChange.mock.calls]).toEqual(['جدة', 'اختيار من القائمة', true, [[false, { reason: 'select' }]]])
    expect(container.querySelector('input')!.value).toBe('')
    cleanup()
    const spy = vi.fn()
    const Owner = () => {
      const [value, setValue] = useState<'a' | 'b' | null>('a')
      return (
        <>
          <Select label="م" options={[{ value: 'a', label: 'ألف' }, { value: 'b', label: 'باء' }]} value={value} onValueChange={(next, details) => { spy(next, details); setValue(next) }} />
          <button type="button" onClick={() => setValue(null)}>فرّغ</button>
        </>
      )
    }
    inScope(<StrictMode><Owner /></StrictMode>)
    focus()
    type('Enter', 'ArrowDown', 'Enter')
    expect(shown()).toBe('باء')
    fireEvent.click(screen.getByRole('button', { name: 'فرّغ' }))
    expect([shown(), spy.mock.calls.length]).toEqual(['اختيار من القائمة', 1])
  })

  test('SL-28 types: inline options, literal or string state, one or many — each compiles without a type argument, and the callback gets the narrow type', () => {
    const OPTIONS = [{ value: 'a', label: 'ألف', disabled: true }, { value: 'b', label: 'باء' }, { value: 'c', label: 'جيم' }] as const
    const text: string | null = 'b' as string | null
    const texts: string[] = ['b']
    const narrow: 'b' | 'c' | null = 'b' as 'b' | 'c' | null
    inScope(
      <>
        <Select label="1" options={['a', 'b']} value={text} onValueChange={(value) => value?.trim()} />
        <Select label="2" options={[{ value: 'b', label: 'باء' }, { value: 'c', label: 'جيم' }]} value={narrow} onValueChange={(value) => { const same: 'b' | 'c' | null = value; return void same }} />
        <Select label="3" multiple options={[{ value: 'a', label: 'ألف', disabled: true }, { value: 'b', label: 'باء' }, { value: 'c', label: 'جيم' }]} defaultValue={['b']} />
        <Select label="4" multiple options={[{ value: 'b', label: 'باء' }, { value: 'c', label: 'جيم' }]} defaultValue={texts} onValueChange={(value) => value?.length} />
        <Select label="5" multiple options={OPTIONS} value={texts} />
        {/* @ts-expect-error one value cannot start as a list */}
        <Select label="6" options={['a']} defaultValue={['a']} />
      </>,
    )
    expect(screen.getAllByRole('combobox')).toHaveLength(6)
  })

  test('SL-14 disabled options are announced, skipped by the keyboard and not chosen by a press', () => {
    inScope(<Select label="م" options={[{ value: 'a', label: 'أ', disabled: true }, 'ب', { value: 'c', label: 'ج', disabled: true }, 'د']} />)
    focus()
    type('Enter')
    expect([active(), option('أ').getAttribute('aria-disabled')]).toEqual(['ب', 'true'])
    press('ArrowDown')
    expect(active()).toBe('د')
    fireEvent.click(option('ج'))
    expect([popup() !== null, shown()]).toEqual([true, 'اختيار من القائمة'])
  })

  test('SL-15 options carry groups and descriptions, and mixed-script labels are isolated in the list and in the trigger', () => {
    inScope(<Select label="البنك" defaultValue="x" options={[{ value: 'x', label: 'حساب جديد في HSBC', description: 'فرع المعادي', group: 'مصر' }, { value: 'y', label: 'بنك آخر', group: 'مصر' }]} />)
    const isolated = (el: Element) => [...el.querySelectorAll('bdi bdi')].map((b) => [b.getAttribute('dir'), b.textContent])
    expect([shown(), isolated(trigger())]).toEqual(['حساب جديد في HSBC', [['ltr', 'HSBC']]])
    fireEvent.click(trigger())
    const item = within(screen.getByRole('group', { name: 'مصر' })).getByRole('option', { name: 'حساب جديد في HSBC', description: 'فرع المعادي' })
    expect(isolated(item)).toEqual([['ltr', 'HSBC']])
  })

  test('SL-16 a stored value is never lost while options load: it is kept, submitted, and shown by its label once they arrive', () => {
    const onValueChange = vi.fn()
    const ui = (options: { value: string; label: string }[], loading: boolean) => <form><Select label="الفرع" name="branch" defaultValue="b7" options={options} loading={loading} onValueChange={onValueChange} /></form>
    const Loader = () => {
      const [ready, setReady] = useState(false)
      return <>{ui(ready ? [{ value: 'b1', label: 'الدقي' }, { value: 'b7', label: 'المعادي' }] : [], !ready)}<button type="button" onClick={() => setReady(true)}>وصل</button></>
    }
    const { container } = inScope(<Loader />)
    expect(shown()).toBe('جارٍ التحميل…')
    focus()
    press('Enter')
    expect([screen.getByRole('status').textContent, popup()!.getAttribute('aria-busy')]).toEqual(['جارٍ التحميل…', 'true'])
    expect(press('Enter')).toBe(false)
    press('Escape')
    fireEvent.click(screen.getByRole('button', { name: 'وصل' }))
    expect([shown(), new FormData(container.querySelector('form')!).get('branch'), onValueChange.mock.calls.length]).toEqual(['المعادي', 'b7', 0])
  })

  test('SL-17 an empty list opens and says so', () => {
    inScope(<Select label="City" options={[]} />, EN)
    focus()
    press('ArrowDown')
    expect([screen.getByRole('status').textContent, trigger().hasAttribute('aria-activedescendant'), shown()]).toEqual(['No options.', false, 'Select an option'])
  })

  test('SL-18 forms: single, multiple and disabled submit as native selects do; reset restores the default; browser autofill is matched by label or value', () => {
    const onValueChange = vi.fn()
    const { container } = inScope(
      <form>
        <Select label="البلد" name="country" autoComplete="country-name" options={[{ value: 'EG', label: 'مصر' }, { value: 'SA', label: 'السعودية' }]} onValueChange={onValueChange} />
        <Select label="المدن" name="cities" multiple options={CITIES} defaultValue={['جدة', 'القاهرة']} />
        <Select label="معطل" name="off" options={CITIES} defaultValue="جدة" disabled />
      </form>,
    )
    const form = container.querySelector('form')!
    const data = () => [...new FormData(form).entries()]
    expect(data()).toEqual([['country', ''], ['cities', 'القاهرة'], ['cities', 'جدة']])
    const native = form.querySelector<HTMLInputElement>('[name=country]')!
    expect([native.tabIndex, native.getAttribute('aria-hidden'), native.autocomplete]).toEqual([-1, 'true', 'country-name'])
    fireEvent.change(native, { target: { value: 'السعودية' } })
    expect([data()[0], onValueChange.mock.calls[0]![1].reason]).toEqual([['country', 'SA'], 'autofill'])
    act(() => form.reset())
    expect(data()[0]).toEqual(['country', ''])
  })

  test('SL-19 required: a refused submit speaks the interface language, focuses the first invalid control only, and choosing clears it', () => {
    const onSubmit = vi.fn((event: { preventDefault(): void }) => event.preventDefault())
    const { container } = inScope(
      <form onSubmit={onSubmit}>
        <Select label="المدينة" required options={CITIES} />
        <Select label="الأدوار" required multiple options={['أ', 'ب']} />
      </form>,
    )
    const form = container.querySelector('form')!
    expect(trigger(/المدينة/).getAttribute('aria-required')).toBe('true')
    act(() => form.requestSubmit())
    expect([onSubmit.mock.calls.length, document.activeElement === trigger(/المدينة/)]).toEqual([0, true])
    expect(screen.getAllByRole('combobox', { description: 'هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.' })).toHaveLength(2)
    press('ج')
    expect([trigger(/المدينة/).hasAttribute('aria-invalid'), trigger(/الأدوار/).getAttribute('aria-invalid')]).toEqual([false, 'true'])
    fireEvent.click(trigger(/الأدوار/))
    fireEvent.click(option('ب'))
    act(() => form.requestSubmit())
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  test('SL-20 error, description and the caller’s ids describe the trigger in that order; clicking the label focuses without opening', () => {
    inScope(<><Select label="م" options={CITIES} error="غير مدعومة" description="مدينة التسليم" aria-describedby="extra" /><p id="extra">ملاحظة</p></>)
    expect(screen.getByRole('combobox', { description: 'غير مدعومة مدينة التسليم ملاحظة' }).getAttribute('aria-invalid')).toBe('true')
    fireEvent.click(screen.getByText('م'))
    expect([document.activeElement === trigger(), popup()]).toEqual([true, null])
  })

  test('SL-21 passthrough: ref, aria-*, autoFocus and key handlers reach the trigger; className, style, id, data-* the root; own hooks survive', () => {
    const ref = createRef<HTMLButtonElement>()
    const hostile = { 'data-hz': 'mine', 'data-state': 'mine' }
    const onKeyDown = vi.fn((event: { preventDefault(): void }) => event.preventDefault())
    const { container } = inScope(<Select ref={ref} label="م" size="lg" options={CITIES} autoFocus aria-keyshortcuts="Alt+M" onKeyDown={onKeyDown} className="host" style={{ marginBlockStart: 12 }} id="city" data-testid="t" {...hostile} />)
    const root = container.querySelector('#city') as HTMLElement
    expect([root.className, root.style.marginBlockStart, root.dataset.testid, root.dataset.hz, root.dataset.state, root.dataset.size]).toEqual(['host', '12px', 't', 'select', 'closed', 'lg'])
    expect([ref.current === trigger(), document.activeElement === trigger(), trigger().id, trigger().getAttribute('aria-keyshortcuts')]).toEqual([true, true, 'city-control', 'Alt+M'])
    press('Enter')
    expect([onKeyDown.mock.calls.length, popup()]).toEqual([1, null]) // preventDefault opts out
  })

  test('SL-22 the hook drives a bare read-only <input>, a <ul> and a hidden <input> with no hayzo component and no ExperienceScope', () => {
    function Bare({ dir }: { dir?: 'ltr' }) {
      const city = useSelect({ options: CITIES, name: 'city', required: true })
      return (
        <form dir={dir}>
          <label {...city.getLabelProps()}>المدينة</label>
          <input {...city.getTriggerProps()} type="text" readOnly value={city.valueText ?? ''} placeholder={city.placeholder} />
          <input {...city.getInputProps()} />
          {city.error ? <p {...city.getErrorProps()}>{city.error}</p> : null}
          {city.open ? (
            <div {...city.getPopupProps()}>
              <ul {...city.getListboxProps()}>{city.options.map((o) => <li key={o.value} {...city.getOptionProps(o.value)}>{o.label}</li>)}</ul>
            </div>
          ) : null}
        </form>
      )
    }
    const { container } = render(<Bare dir="ltr" />)
    const form = container.querySelector('form')!
    const field = trigger('المدينة') as HTMLInputElement
    expect(field.placeholder).toBe('اختيار من القائمة')
    act(() => void form.checkValidity())
    expect([document.activeElement === field, screen.getByText(/هذا الحقل مطلوب/).id]).toEqual([true, field.getAttribute('aria-describedby')])
    type('ArrowDown', 'ArrowDown')
    expect([option('الرياض').hasAttribute('data-active'), field.getAttribute('aria-activedescendant')]).toEqual([true, option('الرياض').id])
    press('Escape')
    expect(popup()).toBeNull()
    type('ArrowDown', 'End', 'Enter')
    expect([field.value, new FormData(form).get('city')]).toEqual(['جدة', 'جدة'])
  })

  test('SL-23 opening with the keyboard scrolls the list to the choice, after it has its final height; hovering never scrolls', () => {
    const many = Array.from({ length: 40 }, (_, i) => `خيار ${i}`)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const index = this.getAttribute('role') === 'option' ? Number(this.id.split('-').at(-1)) : -1
      const list = document.querySelector('[role=listbox]')
      const top = index >= 0 ? index * 40 - (list?.scrollTop ?? 0) : 0
      // Until the popup has been placed it has no max-height, so the list is as tall as its options.
      const placed = document.querySelector<HTMLElement>("[data-hz='select-popup']")?.style.maxHeight
      const height = index >= 0 ? 40 : placed ? 200 : 1600
      return { x: 0, y: top, left: 0, top, width: 100, height, right: 100, bottom: top + height, toJSON: () => null } as DOMRect
    })
    inScope(<Select label="م" options={many} defaultValue="خيار 30" />)
    focus()
    press('Enter')
    expect(popup()!.scrollTop).toBe(31 * 40 - 200 + 4)
    fireEvent.pointerMove(option('خيار 2'), { screenX: 9, screenY: 9 })
    expect(popup()!.scrollTop).toBe(31 * 40 - 200 + 4)
    press('Home')
    expect(popup()!.scrollTop).toBe(0)
  })

  test("SL-29 `value=''` reads as empty: the placeholder shows, and a refused submit is explained instead of silently blocked", () => {
    const { container } = inScope(<form><Select label="م" required value={'' as string} options={CITIES} /></form>)
    expect([shown(), trigger().hasAttribute('data-placeholder')]).toEqual(['اختيار من القائمة', true])
    act(() => container.querySelector('form')!.requestSubmit())
    expect(screen.getByRole('combobox', { description: /هذا الحقل مطلوب/ }).getAttribute('aria-invalid')).toBe('true')
  })

  test('SL-30 a held Enter or Space opens the list and chooses nothing', () => {
    const onValueChange = vi.fn()
    inScope(<Select label="م" options={CITIES} onValueChange={onValueChange} />)
    focus()
    for (const key of ['Enter', ' ']) {
      press(key)
      expect([press(key, { repeat: true }), press(key, { repeat: true }), popup() !== null], key).toEqual([false, false, true])
      press('Escape')
    }
    expect(onValueChange).not.toHaveBeenCalled()
  })

  test('SL-31 Tab commits the option the user named by typing even when the list opened on it, and text that matches nothing commits nothing', () => {
    inScope(<Select label="م" options={['جدة', 'الرياض']} />)
    focus()
    type('Enter', 'ز', 'Tab')
    expect(shown()).toBe('اختيار من القائمة')
    pause()
    type('Enter', 'ج', 'Tab')
    expect([shown(), popup()]).toEqual(['جدة', null])
  })

  test('SL-32 text typed on the closed trigger ends when the list opens: an immediate Space chooses instead of continuing it', () => {
    inScope(<Select label="م" options={CITIES} />)
    focus()
    type('ج', 'Enter', ' ')
    expect([shown(), popup()]).toEqual(['جدة', null])
  })

  test('SL-33 options that arrive while the list is open make the stored choice active', () => {
    const Late = () => {
      const [options, setOptions] = useState<string[]>([])
      return <><Select label="م" loading={options.length === 0} defaultValue="الرياض" options={options} /><i data-testid="arrive" onClick={() => setOptions(CITIES)} /></>
    }
    inScope(<Late />)
    focus()
    press('Enter')
    expect(active()).toBeNull()
    fireEvent.click(screen.getByTestId('arrive'))
    expect(active()).toBe('الرياض')
    type('ArrowDown', 'Enter')
    expect(shown()).toBe('جدة')
  })

  test('SL-34 `setOpen(true)` of the hook does nothing while disabled or read-only, and works otherwise', () => {
    const onOpenChange = vi.fn()
    let select!: ReturnType<typeof useSelect>
    const Bare = (props: { disabled?: boolean; readOnly?: boolean }) => {
      select = useSelect({ options: CITIES, onOpenChange, ...props })
      return <button {...select.getTriggerProps()}>{select.valueText}</button>
    }
    const { rerender } = render(<Bare disabled />)
    act(() => select.setOpen(true))
    rerender(<Bare readOnly />)
    act(() => select.setOpen(true))
    expect([select.open, onOpenChange.mock.calls.length]).toEqual([false, 0])
    rerender(<Bare />)
    act(() => select.setOpen(true))
    expect([select.open, onOpenChange.mock.calls]).toEqual([true, [[true, { reason: 'trigger' }]]])
  })

  test('SL-35 unmounting while open, in StrictMode, leaves no layer, portal, scroll lock, inert or listener behind', () => {
    const added = [vi.spyOn(document, 'addEventListener'), vi.spyOn(window, 'addEventListener')]
    const removed = [vi.spyOn(document, 'removeEventListener'), vi.spyOn(window, 'removeEventListener')]
    const { unmount } = inScope(<StrictMode><Select label="م" options={CITIES} defaultOpen /></StrictMode>)
    expect([layerCount(), scrollLockCount(), popup() !== null]).toEqual([1, 0, true])
    unmount()
    expect([layerCount(), scrollLockCount(), document.querySelector('[data-hz-portal], [inert]')]).toEqual([0, 0, null])
    const count = (spies: typeof added, name: string) => spies.flatMap((spy) => spy.mock.calls).filter((call) => call[0] === name).length
    for (const name of ['keydown', 'pointerdown', 'scroll', 'resize']) expect([name, count(added, name)]).toEqual([name, count(removed as unknown as typeof added, name)])
  })

  test('SL-36 typing finds digits of every system, tashkeel, tatweel and labels that begin with an invisible mark', () => {
    const options = ['فرع ٣', '\u200fفرع 12', 'مُحَمَّد', '۴ أدوار']
    inScope(<Select label="م" options={options} />)
    focus()
    const typed = (text: string) => {
      pause()
      type(...text)
      return shown()
    }
    expect(['فرع ۱۲', 'فرع ۳', 'مـُحمد', '٤', '4'].map(typed)).toEqual([options[1], options[0], options[2], options[3], options[3]])
  })

  test('SL-37 a real press on the open trigger closes it and does not reopen; a press on the scrim closes; Space never clicks the button on key up', () => {
    const onOpenChange = vi.fn()
    inScope(<Select label="م" options={CITIES} onOpenChange={onOpenChange} />)
    fireEvent.click(trigger())
    fireEvent.pointerDown(trigger())
    fireEvent.click(trigger())
    expect([popup(), onOpenChange.mock.calls.length]).toEqual([null, 2])
    fireEvent.click(trigger())
    fireEvent.click(document.querySelector("[data-slot='panel']")!)
    expect(popup()).not.toBeNull()
    fireEvent.click(document.querySelector("[data-hz='select-popup']")!)
    expect([popup(), onOpenChange.mock.calls.at(-1)]).toEqual([null, [false, { reason: 'outside' }]])
    expect(fireEvent.keyUp(trigger(), { key: ' ' })).toBe(false)
  })

  test('SL-38 hovering after a keyboard move takes back what Tab would commit, and choosing in a list opened by the page brings focus to the trigger', () => {
    inScope(<Select label="م" options={CITIES} />)
    focus()
    type('Enter', 'ArrowDown')
    fireEvent.pointerMove(option('جدة'), { screenX: 5, screenY: 5 })
    expect(active()).toBe('جدة')
    press('Tab')
    expect(shown()).toBe('اختيار من القائمة')
    cleanup()
    inScope(<Select label="م" options={CITIES} defaultOpen />)
    expect(document.activeElement).toBe(document.body)
    fireEvent.click(option('جدة'))
    expect([shown(), document.activeElement === trigger()]).toEqual(['جدة', true])
  })
})

describe('Select — gates', () => {
  const Sample = () => (
    <>
      <Select label="المدينة" required name="city" clearable defaultOpen defaultValue="ruh" description="مدينة التسليم" error="غير مدعومة" options={[{ value: 'cai', label: 'القاهرة', group: 'مصر', description: 'Cairo' }, { value: 'ruh', label: 'الرياض' }]} />
      <Select label="المدن" multiple size="sm" name="cities" defaultValue={['a', 'b', 'c']} options={['a', 'b', 'c']} />
      <Select label="مغلق" disabled size="lg" options={['a']} />
      <Select label="للقراءة" readOnly options={['a']} />
    </>
  )

  test('SL-24 one behaviour DOM in every experience selection, touch included: the sheet is style, not markup', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz-portal', 'data-hz=select-popup', 'role=combobox', 'aria-activedescendant=#', 'data-slot=clear', 'data-size=lg']) expect(shape, hook).toContain(hook)
  })

  test('SL-25 the recipe reads every select token and only those, they resolve in every selection beside the listbox layer, and nothing physical is left', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'select', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\b(left|right)\b|letter-spacing/)
    const paths = [...layer.tokens, ...listboxLayer.tokens].map((t) => t.path)
    expect(new Set(paths).size).toBe(paths.length)
  })

  test('SL-26 the contract anatomy is exactly what is rendered, every slot has a style, and a clipped line keeps its Arabic on the block axis', () => {
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(SELECT_CONTRACT, [...container.querySelectorAll("[data-hz='select']"), document.querySelector("[data-hz='select-popup']")!])
    for (const slot of SELECT_CONTRACT.anatomy.filter((s) => !['root', 'input'].includes(s))) expect(recipe, slot).toContain(`[data-slot='${slot}']`)
    for (const size of SELECT_CONTRACT.variants.size!) expect(recipe).toContain(`[data-size='${size}']`)

    const value = recipe.slice(recipe.indexOf("[data-slot='value'] > bdi {"), recipe.indexOf("[data-slot='value'] > bdi {") + 200)
    expect(value).toMatch(/overflow-x: clip; overflow-y: visible; text-overflow: ellipsis/)
    const single = Math.max(...['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro'].map((font) => safeLineHeight(font)))
    expect(Number(/\[data-slot='trigger'\] \{[^}]*line-height: ([\d.]+)/.exec(recipe)![1])).toBeGreaterThanOrEqual(single)
  })

  test('SL-27 contrast in every selection, light and dark; the only missing boundary is the borderless field of the soft system', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const own = (path: string) => (path.startsWith('color.') ? path : `component.select.${path}`)
    const pair = (use: 'text' | 'ui', foreground: string, ...backgrounds: string[]) => ({ use, foreground: own(foreground), backgrounds: backgrounds.map(own) })
    const pairs = [
      pair('text', 'foreground', 'background', 'background-disabled'),
      pair('text', 'placeholder', 'background', 'background-disabled'),
      pair('text', 'label.color', ...PAGE),
      pair('text', 'help.color', ...PAGE, 'popup.background'),
      pair('text', 'error.color', ...PAGE),
      pair('ui', 'icon-color', 'background', 'background-disabled', 'clear.background-hover'),
      pair('ui', 'border-color', ...PAGE),
      pair('ui', 'border-color-hover', ...PAGE),
      pair('ui', 'border-color-invalid', ...PAGE),
      pair('ui', 'focus.color', ...PAGE),
    ]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) {
      const absent = selection.visual === 'soft' ? [{ foreground: 'component.select.border-color', use: 'ui' }] : []
      expect(checkContrast(variables, 'minimum', pairs), JSON.stringify(selection)).toMatchObject({ failures: [], absent, uncomputable: [] })
    }
  })
})
