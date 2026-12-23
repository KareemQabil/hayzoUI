// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRef, StrictMode, useState, type ComponentProps } from 'react'
import { afterEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/combobox'
import { safeLineHeight } from '@hayzo/styles/typography'
import { contrastRatio, parseColor } from '@hayzo/tokens/color'
import { ExperienceScope } from '../../platform/experience'
import { DEFAULT_SELECTION, EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { Dialog } from '../dialog'
import { COMBOBOX_CONTRACT, Combobox, useCombobox, type ComboboxOption, type UseComboboxOptions } from './index'
import { comboboxTextParts, createOptionList } from './options'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/combobox/combobox.css')
const EN = { ...DEFAULT_SELECTION, language: 'en' } as const
const CITIES = ['القاهرة', 'الإسكندرية', 'أسوان']
const PEOPLE: ComboboxOption[] = [
  { value: 'c1', label: 'أحمد عبد الرحمن', description: '+20 100 123 4567' },
  { value: 'c2', label: 'مُحَمَّد الحلبي', description: '+20 111 222 3344' },
  { value: 'c3', label: 'فاطمة مصطفى', description: 'CUS-0008' },
  { value: 'c4', label: 'أحمد Khaled' },
]

const input = () => screen.getByRole<HTMLInputElement>('combobox')
const type = (text: string, init: object = {}) => fireEvent.input(input(), { target: { value: text }, ...init })
const press = (key: string, init: object = {}) => fireEvent.keyDown(input(), { key, ...init })
const optionTexts = () => screen.queryAllByRole('option').map((o) => o.querySelector("[data-slot='option-label']")!.textContent)
const activeText = () => document.getElementById(input().getAttribute('aria-activedescendant') ?? '')?.querySelector("[data-slot='option-label']")?.textContent ?? null
const marks = () => [...document.querySelectorAll('mark')].map((m) => m.textContent)
const trigger = () => document.querySelector<HTMLButtonElement>("[data-slot='trigger']")!
const flush = () => act(async () => { await Promise.resolve() })

describe('Combobox — Arabic matching end to end', () => {
  test('CB-01 README snippet: label and strings are enough — «اسك» without hamza finds «الإسكندرية» and Enter commits it', () => {
    const onValueChange = vi.fn()
    inScope(<Combobox label="المدينة" options={CITIES} onValueChange={onValueChange} />)
    expect(screen.getByRole('combobox', { name: 'المدينة' })).toBe(input())
    expect([input().value, input().getAttribute('aria-expanded'), input().hasAttribute('dir')]).toEqual(['', 'false', false])
    type('اسك')
    expect(optionTexts()).toEqual(['الإسكندرية'])
    expect(marks()).toEqual(['لإسك']) // «لإ» is one glyph, so it is highlighted whole
    expect(press('Enter')).toBe(false) // prevented: Enter belongs to the list
    expect(onValueChange.mock.calls).toEqual([['الإسكندرية', { reason: 'enter', option: { value: 'الإسكندرية', label: 'الإسكندرية' }, text: 'الإسكندرية' }]])
    expect([input().value, input().getAttribute('aria-expanded'), screen.queryByRole('listbox')]).toEqual(['الإسكندرية', 'false', null])
  })

  test.each([
    ['hamza', 'احمد', 'أحمد عبد الرحمن', 'أحمد'],
    ['teh marbuta typed as heh', 'فاطمه', 'فاطمة مصطفى', 'فاطمة'],
    ['alef maksura typed as yeh', 'مصطفي', 'فاطمة مصطفى', 'مصطفى'],
    ['no tashkeel', 'محمد', 'مُحَمَّد الحلبي', 'مُحَمَّد'],
    ['tatweel', 'محـــمد', 'مُحَمَّد الحلبي', 'مُحَمَّد'],
    ['a Persian keyboard', 'الحلبی', 'مُحَمَّد الحلبي', 'الحلبي'],
    ['decomposed hamza', 'ا\u0654حمد', 'أحمد عبد الرحمن', 'أحمد'],
    ['an invisible mark', '\u200fاحمد', 'أحمد عبد الرحمن', 'أحمد'],
    ['words in another order', 'الرحمن احمد', 'أحمد عبد الرحمن', 'أحمد'],
    ['a joined compound name', 'عبدالرحمن', 'أحمد عبد الرحمن', 'عبد الرحمن'],
  ])('CB-02 tolerant filter: %s («%s») finds the option and highlights its own spelling', (_, query, label, mark) => {
    inScope(<Combobox label="العميل" options={PEOPLE} />)
    type(query)
    expect(optionTexts()).toContain(label)
    expect(marks()).toContain(mark)
    expect(input().value).toBe(query) // what was typed is never corrected
  })

  test.each(['0100123', '٠١٠٠١٢٣', '۰۱۰۰۱۲۳', '100 123', '+20 100'])('CB-03 «%s» finds a customer by the phone number in the description, whatever the digits', (query) => {
    inScope(<Combobox label="العميل" options={PEOPLE} />)
    type(query)
    // «0100…» is the national form of «+20 100…»: the digits of the international number contain it.
    expect(optionTexts()).toEqual(['أحمد عبد الرحمن'])
    expect(marks().join('')).toMatch(/١٠٠/)
  })

  test('CB-04 descriptions follow the display numerals of the scope; codes keep their Latin digits; the highlight stays on the right characters', () => {
    inScope(<Combobox label="العميل" options={PEOPLE} />)
    press('ArrowDown')
    const shown = () => [...document.querySelectorAll("[data-slot='option-description']")].map((d) => d.textContent!.replace(/[\u202f\u00a0]/g, ' '))
    expect(shown()).toEqual(['+٢٠ ١٠٠ ١٢٣ ٤٥٦٧', '+٢٠ ١١١ ٢٢٢ ٣٣٤٤', 'CUS-0008'])
    expect(document.querySelector("[data-slot='option-description'] > bdi")!.getAttribute('dir')).toBe('ltr')
    expect(document.querySelector("[data-slot='option-description']")!.textContent).not.toMatch(/\d| /) // no ASCII space between digit groups
    type('0008')
    expect(marks()).toEqual(['0008'])
    cleanup()
    inScope(<Combobox label="Customer" options={PEOPLE} />, EN)
    press('ArrowDown')
    expect(shown()[0]).toBe('+20 100 123 4567')
  })

  test('CB-05 the exact spelling comes first: «علاء» before «علا», so Enter does not take the wrong person', () => {
    inScope(<Combobox label="الاسم" options={['علا', 'علاء', 'منى', 'مني']} />)
    type('علاء')
    expect(optionTexts()[0]).toBe('علاء')
    expect(activeText()).toBe('علاء')
    type('علا')
    expect(activeText()).toBe('علا')
    type('مني')
    expect(activeText()).toBe('مني')
    type('ء') // folds to nothing: it must not match every option
    expect(optionTexts()).toEqual(['علاء'])
  })

  test('CB-06 better matches come first, inside groups as well; without a query the order is yours', () => {
    const options = [{ value: '1', label: 'بني سويف', group: 'أ' }, { value: '2', label: 'سوهاج', group: 'ب' }, { value: '3', label: 'سويف', group: 'ب' }]
    inScope(<Combobox label="المدينة" options={options} />)
    press('ArrowDown')
    expect(optionTexts()).toEqual(['بني سويف', 'سوهاج', 'سويف'])
    type('سويف')
    expect(optionTexts()).toEqual(['سويف', 'بني سويف'])
    expect(screen.getAllByRole('group').map((g) => [g.getAttribute('aria-labelledby') !== null, g.querySelectorAll('[role=option]').length])).toEqual([[true, 1], [true, 1]])
    expect(screen.getByRole('group', { name: 'ب' }).textContent).toContain('سويف')
  })

  test('CB-07 keywords find an option without being shown, and «الكتاب» finds «للكتاب»', () => {
    inScope(<Combobox label="بحث" options={[{ value: 'cai', label: 'القاهرة', keywords: ['Cairo', 'مصر'] }, { value: 'b', label: 'الهيئة العامة للكتاب' }, { value: 'l', label: 'مجمع للغة العربية' }]} />)
    type('cairo')
    expect([optionTexts(), marks()]).toEqual([['القاهرة'], []])
    type('الكتاب')
    expect([optionTexts(), marks()]).toEqual([['الهيئة العامة للكتاب'], ['للكتاب']])
    type('اللغة')
    expect(optionTexts()).toEqual(['مجمع للغة العربية'])
  })
})

describe('Combobox — highlighting and direction', () => {
  test('CB-08 highlighted parts never split a letter from its tashkeel or «لا», and always join back to the text', () => {
    expect(comboboxTextParts('مُحَمَّد', [[0, 1]])).toEqual([{ text: 'مُ', match: true }, { text: 'حَمَّد', match: false }])
    expect(comboboxTextParts('سلام', [[1, 2]])).toEqual([{ text: 'س', match: false }, { text: 'لا', match: true }, { text: 'م', match: false }])
    expect(comboboxTextParts('👩‍👧 أم', [[0, 2]])[0]).toEqual({ text: '👩‍👧', match: true })
    expect(comboboxTextParts('', [])).toEqual([])
  })

  test('CB-09 seed 20261223, 600 cases: parts join back to the label, and a query cut from a label finds it and marks something', () => {
    let seed = 20261223
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const letters = ['أ', 'ا', 'ل', 'م', 'حَ', 'ة', 'ى', 'ي', 'ـ', ' ', 'b', 'K', '٣', '4', 'شّ', 'ؤ']
    const word = (n: number) => Array.from({ length: n }, () => letters[Math.floor(random() * letters.length)]).join('')
    for (let i = 0; i < 600; i++) {
      const options = [...new Set(Array.from({ length: 4 }, () => `س${word(3 + Math.floor(random() * 8))}`))].map((label) => ({ value: label, label }))
      const target = options[Math.floor(random() * options.length)]!
      const from = Math.floor(random() * target.label.length)
      const query = target.label.slice(from, from + 1 + Math.floor(random() * 4))
      const list = createOptionList(options, 'arabic').arrange(query)
      const folded = query.replace(/[\u064b-\u0652\u0640\s]/g, '')
      if (folded === '') continue
      expect(list.matcher(query, target.label, target.value).match, `${JSON.stringify(query)} in ${JSON.stringify(target.label)}`).toBe(true)
      const parts = comboboxTextParts(target.label, list.marks(target.value).label)
      expect(parts.map((p) => p.text).join('')).toBe(target.label)
      expect(parts.some((p) => p.match)).toBe(true)
    }
  })

  test('CB-10 a match inside a mixed label is marked inside the isolated run, and the label keeps its bidi structure', () => {
    inScope(<Combobox label="العميل" options={PEOPLE} />)
    type('khal')
    const label = document.querySelector("[data-slot='option-label'] > bdi")!
    expect([label.getAttribute('dir'), label.textContent]).toEqual(['rtl', 'أحمد Khaled'])
    expect([...label.querySelectorAll('bdi[dir=ltr] mark')].map((m) => m.textContent)).toEqual(['Khal'])
    type('احمد khaled')
    expect(marks()).toEqual(['أحمد', 'Khaled'])
  })

  test('CB-11 the input follows what is typed and stays on the interface side; the list follows the interface', () => {
    inScope(<Combobox label="العميل" options={PEOPLE} allowCustomValue />)
    const seen = (text: string) => {
      type(text)
      return [input().getAttribute('dir'), input().style.textAlign]
    }
    expect(seen('محمد')).toEqual(['rtl', ''])
    expect(seen('Khaled')).toEqual(['ltr', 'right'])
    expect(seen('0100')).toEqual([null, '']) // one run of digits: nothing to protect
    expect(seen('0100 123 4567')).toEqual(['ltr', 'right']) // groups would be drawn in reverse order
    expect(seen('+20')).toEqual(['ltr', 'right'])
    expect(seen('')).toEqual([null, ''])
    type('Khaled')
    expect(document.querySelector('[data-hz-portal]')!.getAttribute('dir')).toBe('rtl')
    cleanup()
    inScope(<Combobox label="Customer" options={PEOPLE} />, EN)
    type('محمد')
    expect([input().getAttribute('dir'), input().style.textAlign, document.querySelector('[data-hz-portal]')!.getAttribute('dir')]).toEqual(['rtl', 'left', 'ltr'])
  })
})

describe('Combobox — keyboard, focus and value', () => {
  test.each([['RTL', DEFAULT_SELECTION], ['LTR', EN]] as const)('CB-12 keyboard in %s: arrows wrap and skip disabled options, Home/End/Left/Right stay with the caret, focus never leaves the input', (_, selection) => {
    inScope(<Combobox label="x" options={[{ value: 'a', label: 'ألف' }, { value: 'b', label: 'باء', disabled: true }, { value: 'c', label: 'جيم' }]} />, selection)
    input().focus()
    press('ArrowDown')
    expect([activeText(), input().getAttribute('aria-expanded')]).toEqual(['ألف', 'true'])
    press('ArrowDown')
    expect(activeText()).toBe('جيم')
    press('ArrowDown')
    expect(activeText()).toBe('ألف')
    press('ArrowUp')
    expect(activeText()).toBe('جيم')
    for (const key of ['Home', 'End', 'ArrowLeft', 'ArrowRight', 'Tab']) expect(press(key), key).toBe(true) // not prevented
    expect([activeText(), document.activeElement]).toEqual(['جيم', input()])
    press('PageUp')
    expect(activeText()).toBe('ألف')
    press('ArrowUp', { altKey: true })
    expect([input().getAttribute('aria-expanded'), input().hasAttribute('aria-activedescendant')]).toEqual(['false', false])
  })

  test('CB-13 Escape closes, then clears, then is left to the dialog around the field', () => {
    const onOpenChange = vi.fn()
    const onValueChange = vi.fn()
    inScope(<Dialog open title="فاتورة" onOpenChange={onOpenChange}><Combobox label="المدينة" options={CITIES} defaultValue="أسوان" onValueChange={onValueChange} /></Dialog>)
    input().focus()
    type('ا')
    press('Escape')
    expect([screen.queryByRole('listbox'), input().value, onOpenChange.mock.calls.length]).toEqual([null, 'ا', 0])
    press('Escape')
    expect([input().value, onValueChange.mock.lastCall, onOpenChange.mock.calls.length]).toEqual(['', [null, { reason: 'escape', option: null, text: '' }], 0])
    press('Escape')
    expect(onOpenChange).toHaveBeenCalledTimes(1)
  })

  test('CB-14 inside a modal dialog the portaled list is not inert, and pressing an option neither closes the dialog nor moves focus', () => {
    const onOpenChange = vi.fn()
    inScope(<Dialog open title="فاتورة" onOpenChange={onOpenChange}><Combobox label="المدينة" options={CITIES} /></Dialog>)
    input().focus()
    fireEvent.click(trigger())
    const option = screen.getByRole('option', { name: 'أسوان' })
    expect(option.closest('[inert]')).toBeNull()
    fireEvent.pointerDown(option)
    expect(fireEvent.mouseDown(option)).toBe(false)
    fireEvent.click(option)
    expect([input().value, onOpenChange.mock.calls.length, document.activeElement]).toEqual(['أسوان', 0, input()])
  })

  test('CB-15 the open button shows every option whatever is typed, marks the selected one and sends focus to the input', () => {
    const onOpenChange = vi.fn()
    inScope(<Combobox label="المدينة" options={CITIES} defaultValue="أسوان" onOpenChange={onOpenChange} />)
    expect([trigger().tabIndex, trigger().type]).toEqual([-1, 'button'])
    fireEvent.click(screen.getByRole('button', { name: 'عرض الخيارات المدينة' }))
    expect([optionTexts(), activeText(), document.activeElement]).toEqual([CITIES, 'أسوان', input()])
    expect(screen.getByRole('option', { selected: true }).textContent).toBe('أسوان')
    fireEvent.click(trigger())
    expect(onOpenChange.mock.calls).toEqual([[true, { reason: 'toggle' }], [false, { reason: 'toggle' }]])
  })

  test('CB-16 clear empties text and value to null once, and only shows when there is something to clear', () => {
    const onValueChange = vi.fn()
    inScope(<Combobox label="المدينة" options={CITIES} defaultValue="أسوان" onValueChange={onValueChange} />)
    fireEvent.click(screen.getByRole('button', { name: /^مسح/ }))
    expect([input().value, onValueChange.mock.calls]).toEqual(['', [[null, { reason: 'clear', option: null, text: '' }]]])
    expect(screen.queryByRole('button', { name: /^مسح/ })).toBeNull()
    cleanup()
    inScope(<Combobox label="المدينة" options={CITIES} defaultValue="أسوان" clearable={false} />)
    expect(screen.queryByRole('button', { name: /^مسح/ })).toBeNull()
  })

  test('CB-17 restricted: text that is not an option goes back to the value on blur, and the app is told', () => {
    const onValueChange = vi.fn()
    const onInputValueChange = vi.fn()
    inScope(<Combobox label="المدينة" options={CITIES} defaultValue="أسوان" onValueChange={onValueChange} onInputValueChange={onInputValueChange} />)
    input().focus()
    type('طنطا')
    act(() => input().blur())
    expect([input().value, onValueChange.mock.calls.length, onInputValueChange.mock.calls]).toEqual(['أسوان', 0, [['طنطا', { reason: 'input' }], ['أسوان', { reason: 'revert' }]]])
  })

  test('CB-18 allowCustomValue: the text is taken as written on blur or Enter, never replaced by a near match, and an exact text is the option', () => {
    const onValueChange = vi.fn()
    inScope(<Combobox label="المدينة" options={[{ value: 'asw', label: 'أسوان' }]} allowCustomValue onValueChange={onValueChange} />)
    input().focus()
    type('اسوان')
    expect(activeText()).toBeNull() // nothing highlighted: Enter must not replace what was typed
    press('Enter')
    expect(onValueChange.mock.lastCall).toEqual(['اسوان', { reason: 'enter', option: null, text: 'اسوان' }])
    type('أسوان')
    act(() => input().blur())
    expect(onValueChange.mock.lastCall).toEqual(['asw', { reason: 'blur', option: { value: 'asw', label: 'أسوان' }, text: 'أسوان' }])
    expect(input().value).toBe('أسوان')
  })

  test('CB-19 controlled: a prop change never calls back, null is controlled, and a value the parent refuses is put back', () => {
    const onValueChange = vi.fn()
    const ui = (value: string | null) => <ExperienceScope><Combobox label="العميل" options={PEOPLE} value={value} onValueChange={onValueChange} /></ExperienceScope>
    const { rerender } = render(ui('c1'))
    expect(input().value).toBe('أحمد عبد الرحمن')
    rerender(ui(null))
    expect([input().value, onValueChange.mock.calls.length]).toEqual(['', 0])
    type('فاطمه')
    press('Enter')
    expect([onValueChange.mock.calls.length, onValueChange.mock.lastCall![0], input().value]).toEqual([1, 'c3', ''])
    rerender(ui('c3'))
    expect(input().value).toBe('فاطمة مصطفى')
    press('ArrowDown')
    press('Enter') // the same value again
    expect(onValueChange).toHaveBeenCalledTimes(1)
  })

  test('CB-20 controlled open: requests are reported and the prop decides', () => {
    const onOpenChange = vi.fn()
    const ui = (open: boolean) => <ExperienceScope><Combobox label="المدينة" options={CITIES} open={open} onOpenChange={onOpenChange} /></ExperienceScope>
    const { rerender } = render(ui(false))
    press('ArrowDown')
    expect([onOpenChange.mock.calls, screen.queryByRole('listbox')]).toEqual([[[true, { reason: 'arrow' }]], null])
    rerender(ui(true))
    expect([screen.getByRole('listbox', { name: 'المدينة' }) !== null, onOpenChange.mock.calls.length]).toEqual([true, 1])
  })

  test('CB-21 disabled and read-only fields never open; Enter submits the form only when the list is closed; reset restores the default', () => {
    const onSubmit = vi.fn((event: { preventDefault(): void }) => event.preventDefault())
    const { container } = inScope(
      <form onSubmit={onSubmit}>
        <Combobox label="المدينة" name="city" options={PEOPLE} defaultValue="c1" />
      </form>,
    )
    const form = container.querySelector('form')!
    expect(new FormData(form).get('city')).toBe('c1') // the value, not the visible text
    press('ArrowDown')
    expect(press('Enter')).toBe(false)
    expect(press('Enter')).toBe(true) // closed: left to the browser's implicit submission
    press('Escape')
    expect(new FormData(form).get('city')).toBe('')
    act(() => form.reset())
    expect([new FormData(form).get('city'), input().value]).toEqual(['c1', 'أحمد عبد الرحمن'])
    cleanup()
    for (const state of [{ disabled: true }, { readOnly: true }]) {
      inScope(<Combobox label="المدينة" options={CITIES} defaultValue="أسوان" {...state} />)
      press('ArrowDown')
      fireEvent.click(trigger())
      expect([screen.queryByRole('listbox'), trigger().disabled, screen.queryByRole('button', { name: /^مسح/ })]).toEqual([null, true, null])
      cleanup()
    }
  })

  test('CB-22 a finger that scrolls does not highlight; a mouse does; a disabled option cannot be pressed', () => {
    inScope(<Combobox label="x" options={['ألف', { value: 'b', label: 'باء', disabled: true }, 'جيم']} />)
    fireEvent.click(trigger())
    const [, disabled, last] = screen.getAllByRole('option')
    const move = (pointerType: string) => {
      const event = new MouseEvent('pointermove', { bubbles: true })
      Object.defineProperty(event, 'pointerType', { value: pointerType })
      fireEvent(last!, event)
    }
    move('touch')
    expect(activeText()).toBeNull()
    move('mouse')
    expect(activeText()).toBe('جيم')
    expect(disabled!.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(disabled!)
    expect([input().value, screen.queryByRole('listbox') !== null]).toEqual(['', true])
  })
})

describe('Combobox — composition', () => {
  test('CB-23 while composing: the list filters, but Enter, Escape and arrows are left to the input method and the text is not rewritten', () => {
    const onValueChange = vi.fn()
    inScope(<Combobox label="المدينة" options={CITIES} onValueChange={onValueChange} />)
    fireEvent.compositionStart(input())
    type('اسو', { isComposing: true })
    expect(optionTexts()).toEqual(['أسوان'])
    for (const key of ['Enter', 'Escape', 'ArrowDown']) expect(press(key, { isComposing: true }), key).toBe(true)
    expect(press('Enter', { keyCode: 229 })).toBe(true) // Safari: the Enter that ends a composition
    expect([onValueChange.mock.calls.length, input().value]).toEqual([0, 'اسو'])
    fireEvent.compositionEnd(input())
    press('Enter')
    expect([input().value, onValueChange.mock.calls.length]).toEqual(['أسوان', 1])
  })

  test('CB-24 pressing an option during a composition commits it, and the late compositionend does not bring the old text back', () => {
    inScope(<Combobox label="المدينة" options={CITIES} />)
    fireEvent.compositionStart(input())
    type('اسو', { isComposing: true })
    fireEvent.click(screen.getByRole('option', { name: 'أسوان' }))
    fireEvent.compositionEnd(input())
    expect([input().value, screen.queryByRole('listbox')]).toEqual(['أسوان', null])
  })
})

describe('Combobox — server options and creation', () => {
  const deferred = () => {
    const calls: Array<{ query: string; signal: AbortSignal; resolve: (options: ComboboxOption[]) => void; reject: () => void }> = []
    const loadOptions = vi.fn((query: string, { signal }: { signal: AbortSignal }) => new Promise<ComboboxOption[]>((resolve, reject) => calls.push({ query, signal, resolve, reject: () => reject(new Error('offline')) })))
    return { calls, loadOptions }
  }

  test('CB-25 a late answer is dropped: the list shows the answer to the last text, and the older request is aborted', async () => {
    const { calls, loadOptions } = deferred()
    const { container } = inScope(<Combobox label="العميل" loadOptions={loadOptions} loadDelay={0} />)
    type('ا')
    type('اح')
    expect(calls.map((c) => [c.query, c.signal.aborted])).toEqual([['ا', true], ['اح', false]])
    expect(container.querySelector('[data-hz=combobox]')!.hasAttribute('data-loading')).toBe(true)
    expect([screen.getByRole('listbox', { hidden: true }).getAttribute('aria-busy')]).toEqual(['true'])
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('جارٍ التحميل…'), { timeout: 5000 })
    await act(async () => calls[1]!.resolve([PEOPLE[0]!]))
    await act(async () => calls[0]!.resolve([PEOPLE[2]!]))
    expect([optionTexts(), marks(), activeText()]).toEqual([['أحمد عبد الرحمن'], ['أح'], 'أحمد عبد الرحمن'])
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('نتيجة واحدة'), { timeout: 5000 })
  })

  test('CB-26 typing waits loadDelay after the last keystroke; the first list does not wait', () => {
    vi.useFakeTimers()
    try {
      const { calls, loadOptions } = deferred()
      inScope(<Combobox label="العميل" loadOptions={loadOptions} />)
      press('ArrowDown')
      expect(calls.map((c) => c.query)).toEqual([''])
      for (const text of ['م', 'مح', 'محم']) type(text)
      act(() => void vi.advanceTimersByTime(249))
      expect(calls).toHaveLength(1)
      act(() => void vi.advanceTimersByTime(1))
      expect(calls.map((c) => c.query)).toEqual(['', 'محم'])
    } finally {
      vi.useRealTimers()
    }
  })

  test('CB-27 a failed request says so and reopening tries again; the value keeps its label when it leaves the list', async () => {
    const { calls, loadOptions } = deferred()
    inScope(<Combobox label="العميل" loadOptions={loadOptions} loadDelay={0} defaultValue="c9" selectedOption={{ value: 'c9', label: 'منى' }} />)
    expect(input().value).toBe('منى')
    press('ArrowDown')
    await act(async () => calls[0]!.reject())
    expect(document.querySelector("[data-slot='message']")!.getAttribute('data-status')).toBe('error')
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/تعذّر/), { timeout: 5000 })
    press('Escape')
    press('ArrowDown')
    await act(async () => calls[1]!.resolve(PEOPLE))
    press('Enter')
    expect(input().value).toBe('أحمد عبد الرحمن')
    type('x')
    await act(async () => calls.at(-1)!.resolve([]))
    act(() => input().focus())
    act(() => input().blur())
    expect(input().value).toBe('أحمد عبد الرحمن')
  })

  test('CB-28 unmounting aborts the request, and StrictMode loads a list that starts open', async () => {
    const { calls, loadOptions } = deferred()
    const { unmount } = render(<StrictMode><ExperienceScope><Combobox label="العميل" loadOptions={loadOptions} defaultOpen /></ExperienceScope></StrictMode>)
    await act(async () => calls.at(-1)!.resolve([PEOPLE[0]!]))
    expect(optionTexts()).toEqual(['أحمد عبد الرحمن'])
    type('م')
    await waitFor(() => expect(calls.at(-1)!.query).toBe('م'))
    unmount()
    expect(calls.at(-1)!.signal.aborted).toBe(true)
  })

  test('CB-29 the create row: offered only when no option equals the text (tolerantly), isolates what was typed, and selects what onCreate returns', async () => {
    const onValueChange = vi.fn()
    const onCreate = vi.fn(async (text: string) => ({ value: 'new', label: text }))
    inScope(<Combobox label="الوسم" options={['أحمد']} onCreate={onCreate} onValueChange={onValueChange} />)
    type('احمد')
    expect(screen.getAllByRole('option')).toHaveLength(1)
    type('VIP 2026')
    const row = screen.getByRole('option', { name: 'إضافة «VIP 2026»' })
    expect(row.querySelector('bdi')!.textContent).toBe('VIP 2026')
    expect(activeText()).toBe('إضافة «VIP 2026»')
    press('Enter')
    await flush()
    expect(onCreate.mock.calls).toEqual([['VIP 2026']])
    expect(onValueChange.mock.calls).toEqual([['new', { reason: 'create', option: { value: 'new', label: 'VIP 2026' }, text: 'VIP 2026' }]])
    expect(input().value).toBe('VIP 2026')
  })
})

describe('Combobox — accessibility and passthrough', () => {
  test('CB-30 result counts use Arabic plural forms and display numerals; no result is said and shown', () => {
    const options = Array.from({ length: 11 }, (_, i) => `فرع ${i + 1}`)
    inScope(<Combobox label="الفرع" options={options} />)
    vi.useFakeTimers()
    onTestFinished(() => void vi.useRealTimers())
    const say = (text: string) => { type(text); act(() => void vi.advanceTimersByTime(500)); return screen.getByRole('status').textContent }
    expect(say('فرع')).toBe('١١ نتيجة')
    expect(say('1')).toBe('٣ نتائج')
    expect(say('٧')).toBe('نتيجة واحدة')
    expect(say('زز')).toBe('لا توجد نتائج مطابقة.')
    expect(document.querySelector("[data-slot='message']")!.textContent).toBe('لا توجد نتائج مطابقة.')
    cleanup()
    inScope(<Combobox label="Branch" options={options} labels={{ empty: 'Nothing here' }} />, EN)
    expect([say('فرع'), say('٧'), say('zz')]).toEqual(['11 results', '1 result', 'Nothing here'])
    cleanup()
    inScope(<Combobox label="الفرع" />)
    press('ArrowDown')
    expect(document.querySelector("[data-slot='message']")!.textContent).toBe('لا توجد خيارات.')
  })

  test('CB-31 names, description, error and required are wired; an option is named by its label and description', () => {
    inScope(<Combobox label="العميل" options={PEOPLE} description="الاسم أو الهاتف" error="العميل مطلوب" required aria-describedby="hint" id="customer" />)
    const describedBy = input().getAttribute('aria-describedby')!.split(' ')
    expect(describedBy).toEqual(['customer-error', 'customer-description', 'hint'])
    expect([input().getAttribute('aria-invalid'), input().required, input().getAttribute('aria-autocomplete')]).toEqual(['true', true, 'list'])
    expect(screen.getByRole('combobox', { name: 'العميل (مطلوب)' })).toBe(input())
    press('ArrowDown')
    expect(input().getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id)
    expect(screen.getByRole('listbox').tabIndex).toBe(-1)
    expect(screen.getByRole('option', { name: 'فاطمة مصطفى CUS-0008' })).toBeTruthy()
  })

  test('CB-32 passthrough: className, style, id and data-* on the root; ref, maxLength, autoFocus, aria-* and handlers on the input', () => {
    const ref = createRef<HTMLInputElement>()
    const onBlur = vi.fn()
    const { container } = inScope(<Combobox ref={ref} label="المدينة" options={CITIES} id="city" className="w" style={{ marginBlock: 8 }} data-testid="t" data-hz="mine" maxLength={12} pattern=".+" autoFocus onBlur={onBlur} aria-details="more" />)
    const root = container.querySelector<HTMLElement>("[data-hz='combobox']")!
    expect([root.id, root.className, root.style.marginBlock, root.dataset.testid]).toEqual(['city', 'w', '8px', 't'])
    expect([ref.current, input().maxLength, input().pattern, input().getAttribute('aria-details'), input().id, document.activeElement]).toEqual([input(), 12, '.+', 'more', 'city-control', input()])
    act(() => input().blur())
    expect(onBlur).toHaveBeenCalledTimes(1)
    expect([root.hasAttribute('maxlength'), root.hasAttribute('dir')]).toEqual([false, false])
  })

  test('CB-33 options written inline do not reset anything, and a duplicate or empty value is reported once instead of crashing', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    function Host() {
      const [n, setN] = useState(0)
      return <><button type="button" onClick={() => setN(n + 1)}>{n}</button><Combobox label="x" options={[{ value: 'dup-33', label: 'ألف' }, { value: 'dup-33', label: 'باء' }, '']} /></>
    }
    inScope(<Host />)
    type('ال')
    fireEvent.click(screen.getByRole('button', { name: '0' }))
    expect([input().value, optionTexts()]).toEqual(['ال', ['ألف']])
    expect(error.mock.calls.filter(([m]) => String(m).includes('dup-33'))).toHaveLength(1)
    error.mockRestore()
  })
})

describe('useCombobox — on a bare input', () => {
  function Bare({ inputProps, ...options }: UseComboboxOptions & { inputProps?: ComponentProps<'input'> }) {
    const box = useCombobox(options)
    return (
      <>
        <label {...box.getLabelProps()}>المدينة</label>
        <input {...box.getInputProps(inputProps)} />
        {box.open ? <ul {...(box.getListProps() as object)}>{box.rows.map((row) => row.kind === 'option' ? <li key={row.id} {...(box.getOptionProps(row) as object)}>{row.labelParts.map((p, i) => p.match ? <mark key={i}>{p.text}</mark> : p.text)}</li> : null)}</ul> : null}
        <output>{String(box.value)}</output>
      </>
    )
  }

  test('CB-34 no hayzo component and no ExperienceScope: Arabic matching, keyboard, ARIA and value work through the prop-getters', () => {
    const onKeyDown = vi.fn()
    render(<Bare options={CITIES} inputProps={{ onKeyDown, className: 'mui' }} />)
    expect(screen.getByRole('combobox', { name: 'المدينة' }).className).toBe('mui')
    type('اسوان')
    const option = screen.getByRole('option', { name: 'أسوان' })
    expect([option.tagName, input().getAttribute('aria-activedescendant'), marks()]).toEqual(['LI', option.id, ['أسوان']])
    press('Enter')
    expect([input().value, screen.getByText('أسوان', { selector: 'output' }) !== null, onKeyDown.mock.calls.length]).toEqual(['أسوان', true, 1])
  })

  test('CB-35 explicit locale, direction and numerals; a caller’s preventDefault skips our key handling', () => {
    let box!: ReturnType<typeof useCombobox>
    function Probe() {
      box = useCombobox({ options: PEOPLE, locale: 'en-US', numerals: 'arab', defaultOpen: true })
      return <input {...box.getInputProps({ onKeyDown: (event) => event.preventDefault() })} />
    }
    render(<Probe />)
    const row = box.rows.find((r) => r.kind === 'option')!
    expect([box.direction, box.labels.clear, row.kind === 'option' && row.description!.replace(/\u202f/g, ' ')]).toEqual(['ltr', 'Clear', '+٢٠ ١٠٠ ١٢٣ ٤٥٦٧'])
    press('Escape')
    expect(box.open).toBe(true)
  })
})

describe('Combobox — gates', () => {
  const OPTIONS: ComboboxOption[] = [{ value: 'a', label: 'أحمد', description: '0100 123', group: 'عملاء' }, { value: 'b', label: 'منى', group: 'عملاء', disabled: true }, { value: 'c', label: 'سامي' }]
  const Closed = () => <Combobox label="العميل" options={OPTIONS} defaultValue="a" description="مساعدة" error="خطأ" required loading />
  const Open = () => <Combobox label="العميل" options={OPTIONS} defaultValue="a" onCreate={() => {}} open />

  test('CB-36 identical behaviour DOM in every experience selection, closed and open', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<><Closed /><Open /></>)
    for (const hook of ['data-hz=combobox', 'data-hz=combobox-popup', 'role=combobox', 'role=listbox', 'role=group', 'aria-selected=true', 'data-invalid=', 'data-slot=option-description', 'data-hz-portal=']) expect(shape, hook).toContain(hook)
  })

  test('CB-37 the recipe is layered, colour-free, reads exactly its own tokens, and they resolve in every selection', () => {
    expect(layer.id).toBe('hz-components-combobox')
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'combobox', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).not.toMatch(/(?:^|[\s;{-])(left|right)\b|letter-spacing/)
    const mark = recipe.match(/\n {2}\[data-hz='combobox-popup'\] mark \{([^}]*)\}/)![1]!
    expect([...mark.matchAll(/([a-z-]+):/g)].map((m) => m[1])).toEqual(['margin', 'padding', 'color', 'background']) // nothing that breaks joining
  })

  test('CB-38 the contract anatomy is exactly the rendered slots, and every slot has a selector in the recipe', () => {
    const { container } = inScope(<><Closed /><Open /></>)
    const roots = () => document.querySelectorAll("[data-hz^='combobox']")
    const slots = new Set<string>()
    const collect = () => roots().forEach((r) => r.querySelectorAll('[data-slot]').forEach((el) => slots.add(el.getAttribute('data-slot')!)))
    collect()
    fireEvent.input(container.querySelectorAll('input')[1]!, { target: { value: 'جديد' } })
    collect()
    cleanup()
    inScope(<Combobox label="x" options={[]} open />)
    collect()
    expect([...slots].sort()).toEqual(COMBOBOX_CONTRACT.anatomy.filter((s) => s !== 'root').sort())
    expectContractMatchesDom(COMBOBOX_CONTRACT, roots(), { notRendered: COMBOBOX_CONTRACT.anatomy.filter((s) => !['root', 'label', 'control', 'input', 'trigger', 'icon', 'status', 'list', 'message'].includes(s)) })
    for (const slot of slots) if (slot !== 'status') expect(recipe, slot).toContain(`[data-slot='${slot}']`)
    for (const size of COMBOBOX_CONTRACT.variants.size!) expect(recipe).toContain(`[data-size='${size}']`)
  })

  test('CB-39 colour pairs: 4.5:1 for text and 3:1 for indicators, in every selection, light and dark', () => {
    const PAIRS: Array<[string, string, number]> = [
      ...['foreground', 'help-color', 'mark-color'].flatMap((fg): Array<[string, string, number]> => ['list-background', 'option-background-active'].map((bg) => [fg, bg, 4.5])),
      ['mark-color', 'mark-background', 4.5],
      ['error-color', 'list-background', 4.5],
      ['option-accent', 'option-background-active', 3],
      ['option-accent', 'list-background', 3],
      ['icon-color', 'background-disabled', 3],
      ['placeholder', 'background-disabled', 4.5],
    ]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) {
      for (const [fg, bg, floor] of PAIRS) {
        const color = (name: string) => parseColor(variables[`--hz-component-combobox-${name}`]!)!
        expect(contrastRatio(color(fg), color(bg)), `${fg} on ${bg} in ${JSON.stringify(selection)}`).toBeGreaterThanOrEqual(floor)
      }
    }
  })

  test('CB-40 line heights leave room for the three built-in Arabic families, with sparse tashkeel on wrapping labels', () => {
    const heights = [...recipe.matchAll(/line-height: ([\d.]+)/g)].map((m) => Number(m[1]))
    const label = Number(recipe.match(/\[data-slot='option-label'\] \{[^}]*line-height: ([\d.]+)/)![1])
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) {
      for (const height of heights) expect(height, font).toBeGreaterThanOrEqual(safeLineHeight(font))
      expect(label, font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' }))
    }
  })
})
