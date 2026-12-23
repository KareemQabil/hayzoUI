// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { PAGE, checkContrast } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/slider'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { RANGE_SLIDER_CONTRACT, RangeSlider, SLIDER_CONTRACT, Slider, useSlider } from './index'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const recipe = readStyles('@hayzo/styles/components/slider/slider.css')
const EN = { language: 'en' } as const
const thumb = (name?: string) => screen.getByRole<HTMLInputElement>('slider', name ? { name } : {})
const key = (el: HTMLElement, name: string, init = {}) => fireEvent.keyDown(el, { key: name, ...init })
/** jsdom has no layout: the track is 200 px wide and high from (0, 0). */
const track = () => {
  const el = document.querySelector<HTMLElement>("[data-slot='track']")!
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200, right: 200, bottom: 200, x: 0, y: 0, toJSON: () => ({}) })
  return el
}
/** jsdom has no PointerEvent: a mouse event under the pointer name carries the coordinates and the button. */
const pointer = (el: HTMLElement, type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y = 0) => {
  const event = createEvent[type](el, { button: 0 })
  Object.defineProperties(event, { clientX: { value: x }, clientY: { value: y }, button: { value: 0 }, pointerId: { value: 1 } })
  fireEvent(el, event)
}

describe('Slider — behaviour', () => {
  test('SLD-01 README snippet: a label alone is a slider from 0 to 100 at its minimum, read out in Arabic-Indic digits', () => {
    inScope(<Slider label="مستوى الصوت" />)
    const input = thumb('مستوى الصوت')
    expect([input.type, input.min, input.max, input.step, input.value, input.getAttribute('aria-valuetext')]).toEqual(['range', '0', '100', '1', '0', '٠'])
    key(input, 'PageUp')
    expect([input.value, input.getAttribute('aria-valuetext')]).toEqual(['10', '١٠'])
    cleanup()
    inScope(<Slider label="Volume" max={5000} defaultValue={1250} />, EN)
    expect(thumb().getAttribute('aria-valuetext')).toBe('1,250')
  })

  test('SLD-02 RTL: ArrowLeft goes up and ArrowRight down; LTR is the mirror; every other key means the same in both', () => {
    const run = (selection: object) => {
      inScope(<Slider label="x" defaultValue={50} />, selection)
      const values = ['ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'End', 'Home'].map((name) => {
        expect(key(thumb(), name), `${name} must not scroll the page`).toBe(false)
        return Number(thumb().value)
      })
      cleanup()
      return values
    }
    expect(run({ language: 'ar' })).toEqual([51, 50, 49, 50, 49, 59, 49, 100, 0])
    expect(run(EN)).toEqual([49, 50, 51, 52, 51, 61, 51, 100, 0])
  })

  test('SLD-03 a press or a drag counts from the inline start: a quarter from the left edge is 75 in RTL and 25 in LTR; the thumb takes focus', () => {
    for (const [selection, first, last] of [[{ language: 'ar' }, 75, 100], [EN, 25, 0]] as const) {
      const onValueChange = vi.fn()
      const onValueCommit = vi.fn()
      inScope(<Slider label="x" defaultValue={50} onValueChange={onValueChange} onValueCommit={onValueCommit} />, selection)
      pointer(track(), 'pointerDown', 50)
      expect([thumb().value, document.activeElement === thumb(), onValueCommit.mock.calls.length]).toEqual([String(first), true, 0])
      pointer(track(), 'pointerMove', -400)
      pointer(track(), 'pointerUp', -400)
      pointer(track(), 'pointerMove', 100) // released: a passing pointer moves nothing
      expect([onValueChange.mock.calls, onValueCommit.mock.calls]).toEqual([[[first], [last]], [[last]]])
      cleanup()
    }
  })

  test('SLD-04 decimal steps are exact, the value is announced through formatValue, and nothing is reported at an end', () => {
    const onValueChange = vi.fn()
    inScope(<Slider label="x" max={1} step={0.1} onValueChange={onValueChange} formatValue={(value) => `${value} كجم`} />)
    for (let i = 0; i < 3; i++) key(thumb(), 'ArrowUp')
    expect(onValueChange.mock.calls).toEqual([[0.1], [0.2], [0.3]])
    expect(thumb().getAttribute('aria-valuetext')).toBe('0.3 كجم')
    key(thumb(), 'End')
    key(thumb(), 'ArrowUp')
    expect(onValueChange).toHaveBeenCalledTimes(4)
  })

  test('SLD-05 controlled: a parent that does not follow gets its own value back; a value off the step is shown on it without a callback', () => {
    const onValueChange = vi.fn()
    inScope(<Slider label="x" value={20} step={5} onValueChange={onValueChange} />)
    key(thumb(), 'ArrowUp')
    key(thumb(), 'ArrowUp')
    expect([onValueChange.mock.calls, thumb().value]).toEqual([[[25], [25]], '20'])
    cleanup()
    onValueChange.mockClear()
    inScope(<RangeSlider label="x" value={[80, 12]} step={5} onValueChange={onValueChange} />)
    expect([screen.getAllByRole<HTMLInputElement>('slider').map((i) => i.value), onValueChange.mock.calls]).toEqual([['10', '80'], []])
  })

  test('SLD-06 disabled and read-only change nothing by key, pointer or a screen reader’s own gesture; read-only stays focusable', () => {
    for (const state of [{ disabled: true }, { readOnly: true }]) {
      const onValueChange = vi.fn()
      inScope(<Slider label="x" defaultValue={50} onValueChange={onValueChange} {...state} />)
      key(thumb(), 'ArrowUp')
      pointer(track(), 'pointerDown', 10)
      fireEvent.change(thumb(), { target: { value: '60' } })
      expect([thumb().value, onValueChange.mock.calls.length, thumb().disabled]).toEqual(['50', 0, 'disabled' in state])
      cleanup()
    }
  })

  test('SLD-07 the change a screen reader makes on the native input is taken, and committed when it leaves', () => {
    const onValueCommit = vi.fn()
    inScope(<RangeSlider label="x" defaultValue={[20, 60]} onValueCommit={onValueCommit} />)
    const [from] = screen.getAllByRole<HTMLInputElement>('slider')
    fireEvent.change(from!, { target: { value: '30' } })
    expect(from!.value).toBe('30')
    fireEvent.blur(from!)
    expect(onValueCommit.mock.calls).toEqual([[[30, 60]]])
  })

  test('SLD-08 aria-*, autoFocus, ref and handlers go to the input, the rest to the root; error and description are announced', () => {
    const ref = createRef<HTMLInputElement>()
    const onKeyDown = vi.fn()
    inScope(<Slider ref={ref} id="v" className="c" data-testid="r" autoFocus aria-describedby="more" onKeyDown={onKeyDown} label="x" hideLabel description="شرح" error="عالٍ" name="vol" />)
    const input = thumb('x')
    expect([ref.current === input, document.activeElement === input, input.name, input.getAttribute('aria-describedby'), input.getAttribute('aria-invalid')]).toEqual([true, true, 'vol', 'v-error v-description more', 'true'])
    key(input, 'ArrowUp')
    expect([onKeyDown.mock.calls.length, input.value]).toEqual([1, '1'])
    const root = document.getElementById('v')!
    expect([root.className, root.dataset.testid, root.dataset.hz, root.hasAttribute('aria-describedby')]).toEqual(['c', 'r', 'slider', false])
  })
})

describe('RangeSlider — behaviour', () => {
  test('SLD-09 README snippet: a named group with a lower and an upper bound that stop at each other; the range is said in words', () => {
    const search = vi.fn()
    inScope(<RangeSlider label="السعر" max={5000} step={50} onValueCommit={([from, to]) => search(from, to)} />)
    key(thumb('السعر الحد الأعلى'), 'ArrowRight')
    expect(search.mock.calls).toEqual([[0, 4950]])
    cleanup()
    const onValueChange = vi.fn()
    inScope(<RangeSlider label="السعر" defaultValue={[20, 25]} minDistance={5} name="price" onValueChange={onValueChange} />)
    expect(screen.getByRole('group', { name: 'السعر' })).toBeTruthy()
    const from = thumb('السعر الحد الأدنى')
    const to = thumb('السعر الحد الأعلى')
    expect([from.max, to.min]).toEqual(['20', '25'])
    key(from, 'ArrowUp')
    expect([from.value, onValueChange.mock.calls.length]).toEqual(['20', 0])
    key(to, 'ArrowLeft')
    expect(onValueChange.mock.calls).toEqual([[[20, 26]]])
    expect(document.querySelector("[data-slot='value']")!.textContent).toBe('من ٢٠ إلى ٢٦')
  })

  test('SLD-10 the lower bound is first in the tab order and at the inline start in both directions; a press takes the nearer thumb', () => {
    for (const [selection, x] of [[{ language: 'ar' }, 190], [EN, 10]] as const) {
      inScope(<RangeSlider label="x" defaultValue={[20, 80]} />, selection)
      const [from, to] = screen.getAllByRole<HTMLInputElement>('slider')
      expect([...document.querySelectorAll<HTMLElement>("[data-slot='thumb']")].map((t) => t.style.getPropertyValue('--_at'))).toEqual(['20%', '80%'])
      pointer(track(), 'pointerDown', x)
      expect([from!.value, to!.value, document.activeElement === from]).toEqual(['5', '80', true])
      cleanup()
    }
  })

  test('SLD-11 vertical: the minimum is at the bottom, also in RTL', () => {
    inScope(<Slider label="x" orientation="vertical" />)
    pointer(track(), 'pointerDown', 0, 50)
    expect([thumb().value, thumb().getAttribute('aria-orientation')]).toEqual(['75', 'vertical'])
  })

  test('SLD-12 contentDirection pins a physical scale: pointer and arrows are left to right inside an Arabic page', () => {
    inScope(<Slider label="توازن" contentDirection="ltr" defaultValue={50} marks={[0, { value: 100, label: 'R' }]} />)
    expect(document.querySelector("[data-slot='control']")!.getAttribute('dir')).toBe('ltr')
    key(thumb(), 'ArrowRight')
    expect(thumb().value).toBe('51')
    pointer(track(), 'pointerDown', 50)
    expect(thumb().value).toBe('25')
  })

  test('SLD-13 forms: a range sends two entries of ASCII numbers, the lower first', () => {
    inScope(<form><RangeSlider label="x" name="price" defaultValue={[10, 90]} /></form>)
    expect([...new FormData(document.querySelector('form')!)]).toEqual([['price', '10'], ['price', '90']])
  })

  test('SLD-14 useSlider drives a bare <input> without hayzo components or a scope; the arrows follow the direction of the page', () => {
    function Host() {
      const volume = useSlider({ defaultValue: 40, locale: 'en-US' })
      return <><label {...volume.getLabelProps()}>Volume</label><input {...volume.getInputProps()} /><output>{volume.valueText}</output></>
    }
    for (const [dir, value] of [['rtl', '41'], ['ltr', '39']] as const) {
      render(<div dir={dir}><Host /></div>)
      key(thumb('Volume'), 'ArrowLeft')
      fireEvent.change(thumb(), { target: { value: String(Number(thumb().value) + 1) } })
      expect([dir, document.querySelector('output')!.textContent]).toEqual([dir, String(Number(value) + 1)])
      cleanup()
    }
  })
})

describe('Slider — gates', () => {
  const Sample = () => <><Slider label="أ" description="و" error="خ" marks={[0, { value: 50, label: 'نصف' }]} /><Slider label="ب" orientation="vertical" disabled /><RangeSlider label="ج" readOnly showValue={false} defaultValue={[10, 20]} marks={[{ value: 15, label: '١٥' }]} description="و" error="خ" /></>

  test('SLD-15 identical behaviour DOM in every experience selection; the anatomy is what is rendered', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expectIdenticalBehaviorDom(<Sample />)
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(SLIDER_CONTRACT, container.querySelectorAll("[data-hz='slider']"))
    expectContractMatchesDom(RANGE_SLIDER_CONTRACT, container.querySelectorAll("[data-hz='range-slider']"), { notRendered: ['value'] })
    for (const slot of SLIDER_CONTRACT.anatomy.slice(1)) expect(recipe, slot).toContain(`[data-slot='${slot}']`)
  })

  test('SLD-16 the recipe reads exactly its own tokens, they resolve and name their owner in every selection, and its colours pass contrast in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'slider', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const c = 'component.slider'
    const pairs = [
      ...['foreground', 'muted', 'error-color'].map((name) => ({ use: 'text' as const, foreground: `${c}.${name}`, backgrounds: [...PAGE] })),
      ...['track-color', 'fill', 'focus-color'].map((name) => ({ use: 'ui' as const, foreground: `${c}.${name}`, backgrounds: [...PAGE, `${c}.thumb-background`] })),
    ]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs).failures, JSON.stringify(selection)).toEqual([])
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing/)
  })
})
