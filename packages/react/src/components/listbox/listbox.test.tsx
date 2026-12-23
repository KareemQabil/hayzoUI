// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode, createRef, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { PAGE, checkContrast } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/listbox'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { LISTBOX_CONTRACT, Listbox, useListbox, type ListboxOptionInput } from './index'
import { arrangeOptions } from './options'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const recipe = readStyles('@hayzo/styles/components/listbox/listbox.css')
const CITIES = ['القاهرة', 'الرياض', 'جدة']
const EN = { language: 'en' } as const

const list = (name?: string | RegExp) => screen.getByRole('listbox', name ? { name } : {})
const option = (name: string | RegExp) => screen.getByRole('option', { name })
const active = () => {
  const id = document.activeElement?.getAttribute('aria-activedescendant')
  return id ? document.getElementById(id)?.querySelector("[data-slot='option-label']")?.textContent : null
}
const chosen = () => screen.getAllByRole('option').filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.querySelector("[data-slot='option-label']")!.textContent)
/** One key press on whatever has focus; returns whether the key was left to the browser. */
const press = (key: string, init: Record<string, unknown> = {}) => fireEvent.keyDown(document.activeElement!, { key, ...init })
const type = (...keys: string[]) => keys.forEach((key) => press(key))
const enter = (name?: string) => act(() => list(name).focus())

describe('Listbox — behaviour', () => {
  test('LB-01 README snippet: a label and strings are a named, focusable listbox with nothing chosen and null as its value', () => {
    const onValueChange = vi.fn()
    inScope(<Listbox label="المدينة" options={CITIES} onValueChange={onValueChange} />)
    const box = list('المدينة')
    expect([box.tabIndex, box.hasAttribute('aria-multiselectable'), box.hasAttribute('aria-activedescendant'), box.hasAttribute('dir')]).toEqual([0, false, false, false])
    expect(screen.getAllByRole('option').map((o) => [o.textContent, o.getAttribute('aria-selected')])).toEqual(CITIES.map((c) => [c, 'false']))
    fireEvent.click(option('الرياض'))
    expect(chosen()).toEqual(['الرياض'])
    expect(onValueChange.mock.calls).toEqual([['الرياض', { reason: 'press', options: [{ value: 'الرياض', label: 'الرياض' }] }]])
    fireEvent.click(option('الرياض'))
    expect(onValueChange).toHaveBeenCalledTimes(1) // the value did not change
  })

  test('LB-02 keyboard: arrows, Home, End and Page keys move without choosing, skip disabled options and stop at the ends; Space and Enter choose', () => {
    const options: ListboxOptionInput[] = [{ value: 'a', label: 'أول', disabled: true }, ...Array.from({ length: 14 }, (_, i) => `خيار ${i}`), { value: 'z', label: 'أخير', disabled: true }]
    inScope(<Listbox label="ق" options={options} />)
    enter()
    expect(active()).toBe('خيار 0')
    expect(press('ArrowUp')).toBe(false) // handled: the page must not scroll
    expect(active()).toBe('خيار 0')
    type('ArrowDown', 'ArrowDown')
    expect([active(), chosen()]).toEqual(['خيار 2', []])
    press(' ')
    expect(chosen()).toEqual(['خيار 2'])
    press('PageDown')
    expect(active()).toBe('خيار 12')
    press('End')
    expect(active()).toBe('خيار 13')
    press('Enter')
    expect(chosen()).toEqual(['خيار 13'])
    press('Home')
    expect(active()).toBe('خيار 0')
    expect(press('Tab')).toBe(true)
    expect(press('Escape')).toBe(true) // left to a dialog around the list
    expect(press('ArrowLeft')).toBe(true)
  })

  test('LB-03 horizontal: ArrowLeft is the next option in RTL and ArrowRight in LTR, and the orientation is announced', () => {
    inScope(<Listbox label="اليوم" orientation="horizontal" options={['السبت', 'الأحد', 'الاثنين']} />)
    expect(list().getAttribute('aria-orientation')).toBe('horizontal')
    enter()
    press('ArrowLeft')
    expect(active()).toBe('الأحد')
    press('ArrowRight')
    expect(active()).toBe('السبت')
    cleanup()
    inScope(<Listbox label="Day" orientation="horizontal" options={['Sat', 'Sun', 'Mon']} />, EN)
    enter()
    press('ArrowRight')
    expect(active()).toBe('Sun')
    press('ArrowLeft')
    expect(active()).toBe('Sat')
  })

  test('LB-04 type-to-select forgives hamza, ة/ه, ى/ي, tashkeel and digit systems, and takes the لا key as one press', () => {
    inScope(<Listbox label="عميل" options={['سارة', 'أحمد', 'إبراهيم', 'مُصطفى', 'فاطمة الزهراء', 'لانا', 'فرع ٣']} />)
    enter()
    press('ا')
    expect(active()).toBe('أحمد')
    act(() => void vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5_000))
    type('م', 'ص', 'ط', 'ف', 'ي')
    expect(active()).toBe('مُصطفى')
    act(() => void vi.spyOn(performance, 'now').mockReturnValue(50_000_000))
    type(...'فاطمه', ' ', 'ا')
    expect([active(), chosen()]).toEqual(['فاطمة الزهراء', []]) // the space continued the name, it did not choose
    act(() => void vi.spyOn(performance, 'now').mockReturnValue(60_000_000))
    press('لا')
    expect(active()).toBe('لانا')
    act(() => void vi.spyOn(performance, 'now').mockReturnValue(70_000_000))
    type(...'فرع', ' ', '3')
    expect(active()).toBe('فرع ٣')
  })

  test('LB-05 multiple: Space toggles, Shift extends, Ctrl+A works on an Arabic layout; values come in list order and empty is null', () => {
    const onValueChange = vi.fn()
    inScope(<Listbox multiple label="المدن" options={[...CITIES, 'دبي']} onValueChange={onValueChange} />)
    expect(list().getAttribute('aria-multiselectable')).toBe('true')
    enter()
    type('ArrowDown', ' ', 'Home', ' ')
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([['الرياض'], ['القاهرة', 'الرياض']])
    type(' ', 'ArrowDown', ' ')
    expect(onValueChange.mock.calls.at(-1)![0]).toBeNull()
    press('Home')
    press(' ')
    press('ArrowDown', { shiftKey: true })
    press('ArrowDown', { shiftKey: true })
    expect(chosen()).toEqual(CITIES)
    expect(press('ش', { ctrlKey: true, code: 'KeyA' })).toBe(false)
    expect(chosen()).toHaveLength(4)
    press('a', { ctrlKey: true, code: 'KeyQ' }) // AZERTY: the letter decides when it is Latin
    expect(chosen()).toEqual([])
  })

  test('LB-06 a chosen option that is disabled is shown, survives every user action and is never added by one', () => {
    const options = [{ value: 'owner', label: 'المالك', disabled: true }, { value: 'x', label: 'محظور', disabled: true }, 'محاسب', 'كاشير']
    const onValueChange = vi.fn()
    inScope(<Listbox multiple label="الأدوار" options={options} defaultValue={['owner']} onValueChange={onValueChange} />)
    expect(chosen()).toEqual(['المالك'])
    fireEvent.click(option('المالك'))
    fireEvent.click(option('محظور'))
    expect(onValueChange).not.toHaveBeenCalled()
    enter()
    press('a', { ctrlKey: true })
    expect(chosen()).toEqual(['المالك', 'محاسب', 'كاشير'])
    press('a', { ctrlKey: true })
    expect(chosen()).toEqual(['المالك'])
    expect(option('المالك').getAttribute('aria-disabled')).toBe('true')
  })

  test('LB-07 controlled: the owner’s value is shown whatever the user presses, null is controlled, and a prop change emits nothing', () => {
    const onValueChange = vi.fn()
    inScope(<Listbox label="م" options={CITIES} value={null} onValueChange={onValueChange} />)
    fireEvent.click(option('جدة'))
    fireEvent.click(option('جدة'))
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual(['جدة', 'جدة'])
    expect(chosen()).toEqual([])
    const Owner = () => {
      const [value, setValue] = useState<string | null>('جدة')
      return (
        <>
          <Listbox label="م" options={[...CITIES]} value={value} onValueChange={setValue} />
          <button type="button" onClick={() => setValue('الرياض')}>خارجي</button>
        </>
      )
    }
    cleanup()
    inScope(<StrictMode><Owner /></StrictMode>)
    expect(chosen()).toEqual(['جدة'])
    fireEvent.click(screen.getByRole('button', { name: 'خارجي' }))
    expect(chosen()).toEqual(['الرياض'])
    fireEvent.click(option('القاهرة'))
    expect(chosen()).toEqual(['القاهرة'])
  })

  test('LB-08 groups: each is a named group under its heading, headings are not options, and arrows cross them', () => {
    const options = [
      { value: 'cai', label: 'القاهرة', group: 'مصر' },
      { value: 'ruh', label: 'الرياض', group: 'السعودية' },
      { value: 'alx', label: 'الإسكندرية', group: 'مصر' },
    ]
    inScope(<Listbox label="المدينة" options={options} />)
    expect(within(screen.getByRole('group', { name: 'مصر' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['القاهرة', 'الإسكندرية'])
    expect(within(screen.getByRole('group', { name: 'السعودية' })).getAllByRole('option')).toHaveLength(1)
    enter()
    type('ArrowDown', 'ArrowDown')
    expect(active()).toBe('الرياض')
    press('م')
    expect(active()).toBe('الرياض') // «مصر» is a heading, not a target
  })

  test('LB-09 option name and description are separate, and mixed-script text is isolated run by run', () => {
    inScope(<Listbox label="الجهاز" options={[{ value: 'p', label: 'هاتف مستعمل من Apple', description: 'رقم الطراز A3293' }]} />)
    const item = screen.getByRole('option', { name: 'هاتف مستعمل من Apple', description: 'رقم الطراز A3293' })
    const label = item.querySelector("[data-slot='option-label']")!
    expect(label.getAttribute('dir')).toBe('rtl')
    expect([...label.querySelectorAll('bdi')].map((b) => [b.getAttribute('dir'), b.textContent!.trim()])).toEqual([['ltr', 'Apple']])
  })

  test('LB-10 disabled: not focusable and nothing can be chosen; read-only: focusable and navigable, but the value stays', () => {
    const onValueChange = vi.fn()
    inScope(<Listbox label="م" options={CITIES} disabled defaultValue="جدة" onValueChange={onValueChange} />)
    expect([list().tabIndex, list().getAttribute('aria-disabled')]).toEqual([-1, 'true'])
    fireEvent.click(option('القاهرة'))
    cleanup()
    inScope(<Listbox label="م" options={CITIES} readOnly defaultValue="جدة" onValueChange={onValueChange} />)
    expect(list().getAttribute('aria-readonly')).toBe('true')
    enter()
    expect(active()).toBe('جدة')
    type('Home', ' ', 'Enter')
    fireEvent.click(option('الرياض'))
    expect([chosen(), onValueChange.mock.calls.length]).toEqual([['جدة'], 0])
  })

  test('LB-11 error, description and the caller’s own ids describe the list in that order; an error implies invalid', () => {
    inScope(<><Listbox label="م" options={CITIES} error="المدينة غير مدعومة" description="مدينة التسليم" aria-describedby="extra" /><p id="extra">ملاحظة</p></>)
    expect(list().getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('listbox', { description: 'المدينة غير مدعومة مدينة التسليم ملاحظة' })).toBe(list())
    cleanup()
    inScope(<Listbox label="م" options={CITIES} invalid />)
    expect([list().getAttribute('aria-invalid'), list().hasAttribute('aria-describedby')]).toEqual(['true', false])
  })

  test('LB-12 loading and empty are said in a status beside the list, in the interface language, and `labels` overrides them', () => {
    const { container } = inScope(<Listbox label="م" options={[]} loading />)
    expect([screen.getByRole('status').textContent, list().getAttribute('aria-busy')]).toEqual(['جارٍ التحميل…', 'true'])
    expect(container.querySelector('[role=listbox] [role=status]')).toBeNull()
    cleanup()
    inScope(<Listbox label="City" options={[]} />, EN)
    expect(screen.getByRole('status').textContent).toBe('No options.')
    cleanup()
    inScope(<Listbox label="م" options={[]} labels={{ empty: 'لا فروع بعد' }} />)
    expect(screen.getByRole('status').textContent).toBe('لا فروع بعد')
    cleanup()
    inScope(<Listbox label="م" options={CITIES} loading />)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  test('LB-13 forms: single submits its value, multiple one entry per option, disabled nothing; reset returns to the default', () => {
    const { container } = inScope(
      <form>
        <Listbox label="م" name="city" options={CITIES} defaultValue="جدة" />
        <Listbox label="ل" name="tags" multiple options={['أ', 'ب', 'ج']} />
        <Listbox label="ي" name="off" options={['أ']} defaultValue="أ" disabled />
      </form>,
    )
    const form = container.querySelector('form')!
    const data = () => [...new FormData(form).entries()]
    expect(data()).toEqual([['city', 'جدة']])
    fireEvent.click(option('ج'))
    fireEvent.click(within(list('ل')).getByRole('option', { name: 'أ' }))
    fireEvent.click(option('القاهرة'))
    expect(data()).toEqual([['city', 'القاهرة'], ['tags', 'أ'], ['tags', 'ج']])
    act(() => form.reset())
    expect(data()).toEqual([['city', 'جدة']])
  })

  test('LB-14 required: a refused submit shows the catalogue message in the interface language, focuses the list, and choosing clears it', () => {
    const onSubmit = vi.fn((event: { preventDefault(): void }) => event.preventDefault())
    const { container } = inScope(<form onSubmit={onSubmit}><Listbox label="المدينة" required options={CITIES} /></form>)
    const form = container.querySelector('form')!
    expect([list().getAttribute('aria-required'), screen.getByText('(مطلوب)').tagName]).toEqual(['true', 'SPAN'])
    act(() => form.requestSubmit())
    expect([onSubmit.mock.calls.length, document.activeElement === list(), list().getAttribute('aria-invalid')]).toEqual([0, true, 'true'])
    expect(screen.getByRole('listbox', { description: 'هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.' })).toBe(list())
    fireEvent.click(option('جدة'))
    expect(list().hasAttribute('aria-invalid')).toBe(false)
    act(() => form.requestSubmit())
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  test('LB-15 `clearable` lets a second press take the choice back to null; `selectOnFocus` chooses with the arrows but never on Tab into the list', () => {
    const onValueChange = vi.fn()
    inScope(<Listbox label="م" options={CITIES} clearable defaultValue="جدة" onValueChange={onValueChange} />)
    fireEvent.click(option('جدة'))
    expect(onValueChange.mock.calls[0]).toEqual([null, { reason: 'press', options: [] }])
    cleanup()
    onValueChange.mockClear()
    inScope(<Listbox label="م" options={CITIES} selectOnFocus onValueChange={onValueChange} />)
    enter()
    expect(onValueChange).not.toHaveBeenCalled()
    press('ArrowDown')
    expect(onValueChange.mock.calls.map((c) => [c[0], c[1].reason])).toEqual([['الرياض', 'keyboard']])
  })

  test('LB-16 a press that focuses the list goes straight to the pressed option, without a keyboard ring', () => {
    inScope(<Listbox label="م" options={CITIES} defaultValue="القاهرة" />)
    fireEvent.mouseDown(option('جدة'))
    act(() => list().focus())
    expect([active(), option('جدة').hasAttribute('data-focus-visible')]).toEqual(['جدة', false])
    press('ArrowUp')
    expect([active(), option('الرياض').hasAttribute('data-focus-visible')]).toEqual(['الرياض', true])
    act(() => list().blur())
    expect(list().hasAttribute('aria-activedescendant')).toBe(false)
  })

  test('LB-17 passthrough: ref, aria-*, autoFocus and key handlers reach the list; className, style, id and data-* the root; own hooks survive', () => {
    const ref = createRef<HTMLElement>()
    const hostile = { 'data-hz': 'mine', 'data-invalid': '' }
    const onKeyDown = vi.fn((event: { preventDefault(): void }) => event.preventDefault())
    const { container } = inScope(<Listbox ref={ref} label="م" options={CITIES} autoFocus onKeyDown={onKeyDown} className="host" style={{ maxBlockSize: 200 }} id="city" data-testid="t" {...hostile} />)
    const root = container.querySelector('#city') as HTMLElement
    expect([root.className, root.style.maxBlockSize, root.dataset.testid, root.dataset.hz, root.hasAttribute('data-invalid')]).toEqual(['host', '200px', 't', 'listbox', false])
    expect([ref.current === list(), document.activeElement === list(), list().id]).toEqual([true, true, 'city-control'])
    press('ArrowDown')
    expect([onKeyDown.mock.calls.length, active()]).toEqual([1, 'القاهرة']) // preventDefault opts out
  })

  test('LB-18 the hook drives bare elements with no hayzo component and no ExperienceScope, and submits through a bare <input>', () => {
    function Bare() {
      const city = useListbox({ options: CITIES, name: 'city', required: true })
      return (
        <form dir="rtl">
          <span {...city.getLabelProps()}>المدينة</span>
          <ul {...city.getListboxProps()}>
            {city.options.map((o) => <li key={o.value} {...city.getOptionProps(o.value)}>{o.label}</li>)}
          </ul>
          <input {...city.getInputProps()} />
          {city.error ? <p {...city.getErrorProps()}>{city.error}</p> : null}
        </form>
      )
    }
    const { container } = render(<Bare />)
    const form = container.querySelector('form')!
    act(() => void form.checkValidity())
    expect(screen.getByText(/هذا الحقل مطلوب/).id).toBe(list('المدينة').getAttribute('aria-describedby'))
    expect(document.activeElement).toBe(list())
    type('ج', 'Enter')
    expect([option('جدة').getAttribute('aria-selected'), new FormData(form).get('city')]).toEqual(['true', 'جدة'])
  })

  test('LB-19 misuse is explained once and survived: an empty value and a duplicate are left out, and an inline array does not rebuild the list', () => {
    const warn = vi.fn()
    const arranged = arrangeOptions(['', 'أ', { value: 'أ', label: 'مكرر' }, 'ب'], warn)
    expect(arranged.options.map((o) => o.label)).toEqual(['أ', 'ب'])
    expect(warn.mock.calls.map((c) => c[0])).toEqual([expect.stringMatching(/empty value.*قيمته فارغة/), expect.stringMatching(/share the value "أ".*لهما القيمة نفسها/)])
    const seen = new Set<unknown>()
    const Inline = () => {
      const [, tick] = useState(0)
      const box = useListbox({ options: [{ value: 'a', label: 'أ' }] })
      seen.add(box.nodes)
      return <button type="button" onClick={() => tick((n) => n + 1)}>أعد</button>
    }
    render(<Inline />)
    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(screen.getByRole('button'))
    expect(seen.size).toBe(1)
  })

  /** Options that arrive when the button is pressed (a click moves no focus here). */
  const Late = ({ options }: { options: string[] }) => {
    const [ready, setReady] = useState(false)
    return <><Listbox label="م" loading={!ready} defaultValue="الرياض" options={ready ? options : []} /><button type="button" onClick={() => setReady(true)}>وصل</button></>
  }

  test('LB-25 a stored value whose option has not arrived survives toggling, a range and select-all, and options arriving under focus land on the choice', () => {
    const onValueChange = vi.fn()
    const last = () => onValueChange.mock.calls.at(-1)![0]
    inScope(<Listbox label="م" multiple defaultValue={['later']} options={CITIES} onValueChange={onValueChange} />)
    enter()
    press(' ')
    expect(last()).toEqual(['القاهرة', 'later'])
    press('ArrowDown', { shiftKey: true })
    expect(last()).toEqual(['القاهرة', 'الرياض', 'later'])
    press('a', { ctrlKey: true })
    expect(last()).toEqual([...CITIES, 'later'])
    press('a', { ctrlKey: true })
    expect(last()).toEqual(['later'])
    cleanup()
    inScope(<Late options={CITIES} />)
    enter()
    expect(active()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'وصل' }))
    expect(active()).toBe('الرياض')
  })

  test('LB-26 reset emits only when it changes something, in list order; an empty default array is already empty', () => {
    const onValueChange = vi.fn()
    const { container } = inScope(<form><Listbox label="م" multiple defaultValue={['جدة', 'القاهرة']} options={CITIES} onValueChange={onValueChange} /><Listbox label="ف" multiple defaultValue={[]} options={['أ']} onValueChange={onValueChange} /></form>)
    const reset = () => act(() => container.querySelector('form')!.reset())
    fireEvent.click(option('الرياض'))
    fireEvent.click(option('الرياض'))
    onValueChange.mockClear()
    reset()
    expect(onValueChange).not.toHaveBeenCalled()
    fireEvent.click(option('الرياض'))
    reset()
    expect(onValueChange.mock.calls.at(-1)).toEqual([['القاهرة', 'جدة'], { reason: 'reset', options: [{ value: 'القاهرة', label: 'القاهرة' }, { value: 'جدة', label: 'جدة' }] }])
  })

  test('LB-27 a disabled list is not focused by its label and never names an active option; a held Space toggles once', () => {
    inScope(<Listbox label="المدينة" disabled options={CITIES} />)
    fireEvent.click(screen.getByText('المدينة'))
    expect(document.activeElement).toBe(document.body)
    enter()
    expect(active()).toBeNull()
    cleanup()
    const onValueChange = vi.fn()
    inScope(<Listbox label="م" multiple options={CITIES} onValueChange={onValueChange} />)
    enter()
    press(' ')
    expect([press(' ', { repeat: true }), press(' ', { repeat: true }), onValueChange.mock.calls.length]).toEqual([false, false, 1]) // still handled: the page must not scroll
  })

  test('LB-28 very long, mixed and unusual labels neither break the list nor its names; keys of an input method are left alone', () => {
    const long = 'مُحَمَّد Ahmed ١٢٣ '.repeat(400).trim()
    inScope(<Listbox label="م" options={[long, '\u200f(أ) A-12', '<b>x</b>', '٣']} />)
    enter()
    expect(active()).toBe(long)
    press('٣', { isComposing: true })
    press('Process')
    expect(active()).toBe(long)
    press('End')
    expect(active()).toBe('٣')
    press('<')
    expect([active(), document.querySelector('[role=option] b')]).toEqual(['<b>x</b>', null])
  })

  test('LB-29 two presses before React renders are both kept', () => {
    const onValueChange = vi.fn()
    inScope(<Listbox label="م" multiple options={CITIES} onValueChange={onValueChange} />)
    act(() => {
      option('جدة').click()
      option('القاهرة').click()
    })
    expect(chosen()).toEqual(['القاهرة', 'جدة'])
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([['جدة'], ['القاهرة', 'جدة']])
  })
})

describe('Listbox — gates', () => {
  const Sample = () => (
    <>
      <Listbox label="المدينة" required name="city" defaultValue="ruh" description="مدينة التسليم" error="غير مدعومة" options={[{ value: 'cai', label: 'القاهرة', group: 'مصر', description: 'Cairo' }, { value: 'ruh', label: 'الرياض' }, { value: 'x', label: 'مغلقة', disabled: true }]} />
      <Listbox label="الأيام" multiple orientation="horizontal" name="days" defaultValue={['a', 'b']} options={['a', 'b', 'c']} />
      <Listbox label="فارغة" options={[]} disabled />
      <Listbox label="للقراءة" options={['a']} readOnly loading />
    </>
  )

  test('LB-20 one behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['role=listbox', 'aria-multiselectable=true', 'data-orientation=horizontal', 'data-selected=', 'role=group', 'data-readonly=']) expect(shape, hook).toContain(hook)
  })

  test('LB-21 the recipe reads every listbox token and only those, they resolve in every selection, and nothing physical is left', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'listbox', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing/)
  })

  test('LB-22 the contract anatomy is exactly what is rendered, and every slot has a style', () => {
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(LISTBOX_CONTRACT, container.querySelectorAll("[data-hz='listbox'], [data-hz='listbox-options']"))
    for (const slot of LISTBOX_CONTRACT.anatomy.filter((s) => !['root', 'input'].includes(s))) expect(recipe, slot).toContain(`[data-slot='${slot}']`)
  })

  test('LB-23 wrapped lines never collide in any of the three interface typefaces, and nothing is clipped on the block axis', () => {
    const heights = [...recipe.matchAll(/line-height:\s*([\d.]+)/g)].map((m) => Number(m[1]))
    const needed = Math.max(...['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro'].map((font) => safeLineHeight(font, { lines: 'multi' })))
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(needed)
    expect(recipe).not.toMatch(/overflow(-y)?:\s*(hidden|clip)|line-clamp/)
  })

  test('LB-24 contrast in every selection, light and dark: 4.5:1 for text on every row state, 3:1 for the frame, the ring, the check and the empty box', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const own = (path: string) => (path.startsWith('color.') ? path : `component.listbox.${path}`)
    const pair = (use: 'text' | 'ui', foreground: string, ...backgrounds: string[]) => ({ use, foreground: own(foreground), backgrounds: backgrounds.map(own) })
    const rows = ['background', 'option.background-active', 'option.background-selected']
    const pairs = [
      pair('text', 'foreground', ...rows, 'background-disabled'),
      pair('text', 'help.color', ...rows, 'background-disabled', ...PAGE),
      pair('text', 'label.color', ...PAGE),
      pair('text', 'error.color', ...PAGE),
      pair('ui', 'border-color', ...PAGE),
      pair('ui', 'border-color-invalid', ...PAGE),
      pair('ui', 'focus.color', ...rows, ...PAGE),
      pair('ui', 'indicator.color', 'background', 'option.background-selected'),
      pair('ui', 'indicator.on-color', 'indicator.color'),
      pair('ui', 'indicator.border-color', 'background', 'option.background-active'),
    ]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs), JSON.stringify(selection)).toMatchObject({ failures: [], absent: [], uncomputable: [] })
  })
})
