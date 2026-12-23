// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef, StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/search-field'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { described, edit, expectContrast, expectRoomForArabic, fieldPairs, type } from '../phone-field/field-kit.testing'
import { ExperienceScope } from '../../platform/experience'
import { Dialog } from '../dialog'
import { SEARCH_FIELD_CONTRACT, SearchField, useSearchField, type SearchFieldScheduler } from './index'

afterEach(() => {
  cleanup()
  document.body.removeAttribute('style')
})

const recipe = readStyles('@hayzo/styles/components/search-field/search-field.css')
const field = (name = 'بحث') => screen.getByRole<HTMLInputElement>('searchbox', { name: new RegExp(name) })
const status = () => screen.getByRole('status').textContent

/** A clock the test moves by hand. */
function handClock(): SearchFieldScheduler & { advance: (ms: number) => void; readonly waiting: number } {
  let now = 0
  const timers = new Map<number, { at: number; run: () => void }>()
  let id = 0
  return {
    setTimeout: (run, ms) => (timers.set(++id, { at: now + ms, run }), id),
    clearTimeout: (handle) => void timers.delete(handle as number),
    advance(ms) {
      now += ms
      for (const [key, timer] of [...timers]) if (timer.at <= now) (timers.delete(key), act(timer.run))
    },
    get waiting() {
      return timers.size
    },
  }
}

describe('SearchField — behaviour', () => {
  test('SF-01 README snippet: <SearchField label /> alone is a named searchbox whose text is null when empty', () => {
    const onValueChange = vi.fn()
    inScope(<SearchField label="بحث في الأصناف" onValueChange={onValueChange} />)
    const input = field()
    expect([input.type, input.autocomplete, input.getAttribute('enterkeyhint'), input.value]).toEqual(['search', 'off', 'search', ''])
    type(input, 'قهوة')
    fireEvent.click(screen.getByRole('button', { name: 'مسح البحث' }))
    expect(onValueChange.mock.calls).toEqual([['ق', { reason: 'input' }], ['قه', { reason: 'input' }], ['قهو', { reason: 'input' }], ['قهوة', { reason: 'input' }], [null, { reason: 'clear' }]])
    expect(document.activeElement).toBe(input)
    expect(screen.queryByRole('button')).toBeNull()
  })

  test('SF-02 the query is handed over exactly as typed: tashkeel, tatweel, digits and spaces', () => {
    const onSearch = vi.fn()
    inScope(<SearchField label="بحث" onSearch={onSearch} scheduler={handClock()} />)
    type(field(), ' مُحـمَّد ٠١٠ ')
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(onSearch.mock.calls).toEqual([[' مُحـمَّد ٠١٠ ', { reason: 'submit' }]])
  })

  test('SF-03 onSearch waits for a pause: one call for a burst of letters, none for a pause that lands on the same query', () => {
    const clock = handClock()
    const onSearch = vi.fn()
    inScope(<SearchField label="بحث" onSearch={onSearch} scheduler={clock} />)
    type(field(), 'شا')
    clock.advance(299)
    expect(onSearch).not.toHaveBeenCalled()
    type(field(), 'ي')
    clock.advance(299)
    expect(onSearch).not.toHaveBeenCalled()
    clock.advance(1)
    expect(onSearch.mock.calls).toEqual([['شاي', { reason: 'input' }]])
    type(field(), 'ة')
    act(() => field().setSelectionRange(3, 4))
    edit(field(), '', { inputType: 'deleteContentBackward', data: null })
    clock.advance(300)
    expect(onSearch).toHaveBeenCalledTimes(1)
    cleanup()
    const slow = handClock()
    inScope(<SearchField label="بحث" onSearch={onSearch} searchDelay={1000} scheduler={slow} />)
    type(field(), 'ش')
    slow.advance(999)
    expect(onSearch).toHaveBeenCalledTimes(1)
    slow.advance(1)
    expect(onSearch).toHaveBeenCalledTimes(2)
  })

  test('SF-04 Enter and clear search at once and cancel the waiting search; unmounting cancels it too', () => {
    const clock = handClock()
    const onSearch = vi.fn()
    const { unmount } = inScope(<StrictMode><SearchField label="بحث" onSearch={onSearch} scheduler={clock} /></StrictMode>)
    type(field(), 'بن')
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect([onSearch.mock.calls, clock.waiting]).toEqual([[['بن', { reason: 'submit' }]], 0])
    type(field(), 'ا')
    fireEvent.click(screen.getByRole('button', { name: 'مسح البحث' }))
    expect([onSearch.mock.lastCall, clock.waiting]).toEqual([[null, { reason: 'clear' }], 0])
    type(field(), 'ب')
    expect(clock.waiting).toBe(1)
    unmount()
    expect(clock.waiting).toBe(0)
    clock.advance(1000)
    expect(onSearch).toHaveBeenCalledTimes(2)
  })

  test('SF-05 Escape clears a query without closing the dialog around it; the next Escape closes the dialog', () => {
    const onOpenChange = vi.fn()
    const onValueChange = vi.fn()
    inScope(<Dialog open onOpenChange={onOpenChange} title="اختيار صنف"><SearchField label="بحث" onValueChange={onValueChange} /></Dialog>)
    const input = field()
    type(input, 'ش')
    fireEvent.keyDown(input, { key: 'Escape' })
    expect([input.value, onValueChange.mock.lastCall, onOpenChange.mock.calls.length]).toEqual(['', [null, { reason: 'escape' }], 0])
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: 'escape' }))
  })

  test('SF-06 Escape and Enter of a composition belong to the keyboard, and composed text is not rewritten', () => {
    const onSearch = vi.fn()
    const onValueChange = vi.fn()
    inScope(<SearchField label="بحث" onSearch={onSearch} onValueChange={onValueChange} scheduler={handClock()} />)
    const input = field()
    edit(input, 'مح', { inputType: 'insertCompositionText', isComposing: true })
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true })
    expect([input.value, onSearch.mock.calls.length, onValueChange.mock.calls]).toEqual(['مح', 0, [['مح', { reason: 'input' }]]])
  })

  test('SF-07 the result count is a polite status in correct Arabic and in the numerals of the scope', () => {
    const words = (numerals: 'arab' | 'latn', language: 'ar' | 'en', counts: number[]) =>
      counts.map((resultCount) => {
        inScope(<SearchField label="بحث" resultCount={resultCount} />, { numerals, language })
        const said = status()
        cleanup()
        return said
      })
    expect(words('arab', 'ar', [0, 1, 2, 3, 11, 100, 1250])).toEqual(['لا نتائج', 'نتيجة واحدة', 'نتيجتان', '٣ نتائج', '١١ نتيجة', '١٠٠ نتيجة', '١\u202f٢٥٠ نتيجة'])
    expect(words('latn', 'ar', [3, 11])).toEqual(['3 نتائج', '11 نتيجة'])
    expect(words('latn', 'en', [0, 1, 2, 1250])).toEqual(['No results', '1 result', '2 results', '1,250 results'])
  })

  test('SF-08 the status region is there before it has anything to say; loading replaces the count', () => {
    const { rerender } = render(<div />)
    const show = (props: object) => rerender(<BareScope {...props} />)
    show({})
    const region = screen.getByRole('status')
    expect([region.textContent, region.getAttribute('aria-live')]).toEqual(['', 'polite'])
    show({ resultCount: 5, loading: true })
    expect([screen.getByRole('status') === region, region.textContent]).toEqual([true, 'جارٍ البحث'])
    show({ resultCount: 5 })
    expect(region.textContent).toBe('5 نتائج')
  })

  test('SF-09 direction: the interface’s while empty or digits only, the text’s own once there is a letter', () => {
    inScope(<SearchField label="بحث" placeholder="اسم الصنف أو رقمه" />)
    expect(field().hasAttribute('dir')).toBe(false)
    type(field(), '٠١٠')
    expect(field().hasAttribute('dir')).toBe(false)
    type(field(), ' iPhone')
    expect([field().getAttribute('dir'), field().getAttribute('data-align')]).toEqual(['auto', 'right'])
  })

  test('SF-10 labels, hideLabel, description, error and required', () => {
    inScope(<SearchField label="بحث" hideLabel required description="بالاسم أو الرقم." error="تعذّر البحث." resultCount={3} defaultValue="ش" labels={{ clear: 'محو', results: (n) => `${n} صنف` }} />)
    expect(field().required).toBe(true)
    expect(screen.getByText('بحث').style.position).toBe('absolute') // hidden from sight, still the name
    expect(described(field())).toEqual(['تعذّر البحث.', 'بالاسم أو الرقم.'])
    expect([screen.getByRole('button', { name: 'محو' }).getAttribute('type'), status()]).toEqual(['button', '3 صنف'])
    cleanup()
    for (const props of [{ disabled: true }, { readOnly: true }]) {
      inScope(<SearchField label="بحث" defaultValue="ش" {...props} />)
      fireEvent.keyDown(field(), { key: 'Escape' })
      expect([field().value, screen.queryByRole('button')]).toEqual(['ش', null])
      cleanup()
    }
  })

  test('SF-11 controlled value and passthrough: "" is empty, no event on a prop change, a caller’s preventDefault keeps the query', () => {
    const ref = createRef<HTMLInputElement>()
    const onValueChange = vi.fn()
    let set!: (value: string | null) => void
    function Host() {
      const [value, setValue] = useState<string | null>('شاي')
      set = setValue
      return <SearchField ref={ref} label="بحث" id="q" className="host" data-testid="root" name="q" maxLength={40} value={value} onValueChange={onValueChange} onKeyDown={(e) => e.key === 'Escape' && e.preventDefault()} />
    }
    inScope(<Host />)
    fireEvent.keyDown(field(), { key: 'Escape' })
    act(() => set(''))
    expect([field().value, onValueChange.mock.calls.length, screen.queryByRole('button')]).toEqual(['', 0, null])
    const root = screen.getByTestId('root')
    expect([ref.current === field(), root.id, root.className, field().id, field().name, field().maxLength]).toEqual([true, 'q', 'host', 'q-control', 'q', 40])
  })

  test('SF-12 the hook drives a bare <input> with no hayzo component and no ExperienceScope', () => {
    const onSearch = vi.fn()
    const clock = handClock()
    function Bare() {
      const search = useSearchField({ onSearch, scheduler: clock, resultCount: 2 })
      return (
        <>
          <label {...search.getLabelProps()}>بحث</label>
          <input {...search.getInputProps({ className: 'shadcn' })} />
          {search.canClear ? <button {...search.getClearButtonProps()}>×</button> : null}
          <p {...search.getStatusProps()}>{search.status}</p>
        </>
      )
    }
    render(<Bare />)
    type(field(), 'شاي')
    clock.advance(300)
    expect([onSearch.mock.calls, status(), field().className]).toEqual([[['شاي', { reason: 'input' }]], 'نتيجتان', 'shadcn'])
    fireEvent.click(screen.getByRole('button', { name: 'مسح البحث' }))
    expect([field().value, document.activeElement === field()]).toEqual(['', true])
  })
})

function BareScope(props: object) {
  return <ExperienceScope selection={{ numerals: 'latn' }}><SearchField label="بحث" {...props} /></ExperienceScope>
}

describe('SearchField — gates', () => {
  const Sample = () => (
    <>
      <SearchField label="بحث" required defaultValue="قهوة" resultCount={3} description="بالاسم." error="تعذّر البحث." />
      <SearchField label="بحث آخر" hideLabel loading disabled readOnly />
    </>
  )

  test('SF-13 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=search-field', 'data-loading=', 'data-invalid=', 'role=status', 'type=search', 'data-slot=clear']) expect(shape, hook).toContain(hook)
  })

  test('SF-14 the recipe reads only its own tokens, they resolve everywhere and pass contrast, and the anatomy is what is rendered', () => {
    expect(layer.id).toBe('hz-components-search-field')
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'search-field', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const k = 'component.search-field'
    expectContrast(layer, fieldPairs('search-field', [{ use: 'text', foreground: `${k}.placeholder`, backgrounds: [`${k}.background`] }, ...['icon.color', 'clear.color', 'clear.color-hover'].map((token) => ({ use: 'ui' as const, foreground: `${k}.${token}`, backgrounds: [`${k}.background`, `${k}.background-disabled`] }))]))
    expectRoomForArabic(recipe)
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(SEARCH_FIELD_CONTRACT, container.querySelectorAll("[data-hz='search-field']"))
    // The status is hidden by its inline style, so it needs no rule.
    for (const slot of SEARCH_FIELD_CONTRACT.anatomy.filter((s) => s !== 'root' && s !== 'status')) expect(recipe).toContain(`[data-slot='${slot}']`)
  })
})
