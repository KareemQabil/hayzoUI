// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { PAGE, checkContrast } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/segmented-control'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { SEGMENTED_CONTROL_CONTRACT, SegmentedControl, useSegmentedControl } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/segmented-control/segmented-control.css')
const DAYS = ['يوم', 'أسبوع', 'شهر']
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
const chosen = () => screen.getAllByRole<HTMLInputElement>('radio').filter((r) => r.checked).map((r) => r.value)
const focused = () => (document.activeElement as HTMLInputElement).value
const press = (key: string, init = {}) => fireEvent.keyDown(document.activeElement!, { key, ...init })

describe('SegmentedControl — behaviour', () => {
  test('SG-01 README snippet: a named radio group with the first option chosen, and nothing reported for it', () => {
    const onValueChange = vi.fn()
    inScope(<SegmentedControl label="الفترة" options={DAYS} onValueChange={onValueChange} />)
    expect(screen.getByRole('radiogroup', { name: 'الفترة' })).toBeTruthy()
    expect([chosen(), onValueChange.mock.calls]).toEqual([['يوم'], []])
    fireEvent.click(radio('شهر'))
    fireEvent.click(radio('شهر'))
    expect([chosen(), onValueChange.mock.calls]).toEqual([['شهر'], [['شهر']]])
  })

  test('SG-02 RTL: ArrowLeft chooses the next segment, ArrowRight the previous one, both wrap', () => {
    inScope(<SegmentedControl label="الفترة" options={DAYS} />)
    radio('يوم').focus()
    expect(press('ArrowLeft')).toBe(false)
    expect([focused(), chosen()]).toEqual(['أسبوع', ['أسبوع']])
    press('ArrowRight')
    press('ArrowRight')
    expect([focused(), chosen()]).toEqual(['شهر', ['شهر']])
  })

  test('SG-03 LTR mirrors the horizontal arrows only; ArrowDown, ArrowUp, Home and End mean the same in both', () => {
    for (const [language, next] of [['en', 'ArrowRight'], ['ar', 'ArrowLeft']] as const) {
      inScope(<SegmentedControl label="x" options={['a', { value: 'b', disabled: true }, 'c', 'd']} />, { language })
      radio('a').focus()
      const walk = (key: string) => (press(key), chosen()[0])
      expect([walk(next), walk('ArrowDown'), walk('ArrowUp'), walk('Home'), walk('End')], language).toEqual(['c', 'd', 'c', 'a', 'd'])
      cleanup()
    }
  })

  test('SG-04 one tab stop: the chosen segment, or the first enabled one when nothing is chosen', () => {
    const stops = () => screen.getAllByRole<HTMLInputElement>('radio').map((r) => r.tabIndex)
    inScope(<SegmentedControl label="x" options={DAYS} defaultValue="أسبوع" />)
    expect(stops()).toEqual([-1, 0, -1])
    cleanup()
    inScope(<SegmentedControl label="x" options={[{ value: 'a', disabled: true }, 'b', 'c']} defaultValue={null} />)
    expect([stops(), chosen()]).toEqual([[-1, 0, -1], []])
  })

  test('SG-05 controlled: null is nothing chosen, and the parent decides', () => {
    const onValueChange = vi.fn()
    inScope(<SegmentedControl label="x" options={DAYS} value={null} onValueChange={onValueChange} />)
    fireEvent.click(radio('شهر'))
    expect([onValueChange.mock.calls, chosen()]).toEqual([[['شهر']], []])
  })

  test('SG-06 disabled and read-only change nothing; read-only stays focusable; modified arrows are left to the browser', () => {
    const onValueChange = vi.fn()
    inScope(<SegmentedControl label="x" options={DAYS} disabled onValueChange={onValueChange} />)
    expect(screen.getAllByRole<HTMLInputElement>('radio').every((r) => r.disabled)).toBe(true)
    cleanup()
    inScope(<SegmentedControl label="x" options={DAYS} readOnly onValueChange={onValueChange} />)
    expect(screen.getByRole('radiogroup').getAttribute('aria-readonly')).toBe('true')
    radio('يوم').focus()
    press('ArrowLeft')
    fireEvent.click(radio('شهر'))
    expect([chosen(), onValueChange.mock.calls.length]).toEqual([['يوم'], 0])
    expect(press('ArrowLeft', { altKey: true })).toBe(true)
  })

  test('SG-07 forms: the native radios send the value under `name`; required is native', () => {
    inScope(<form><SegmentedControl label="x" name="period" required options={DAYS} defaultValue="شهر" /></form>)
    expect([...new FormData(document.querySelector('form')!)]).toEqual([['period', 'شهر']])
    expect(radio('شهر').required).toBe(true)
  })

  test('SG-08 an icon alone keeps its name; hidden label, description, error, aria-* and ref reach the right element', () => {
    const ref = createRef<HTMLDivElement>()
    inScope(<SegmentedControl ref={ref} id="v" className="c" aria-describedby="more" label="العرض" hideLabel description="شرح" error="اختر" options={[{ value: 'list', label: 'قائمة', icon: <svg />, iconOnly: true }, { value: 'grid', label: 'شبكة' }]} />)
    expect(radio('قائمة')).toBeTruthy()
    const group = screen.getByRole('radiogroup', { name: 'العرض' })
    expect(ref.current).toBe(group)
    expect([group.id, group.getAttribute('aria-describedby'), group.getAttribute('aria-invalid')]).toEqual(['v-control', 'v-error v-description more', 'true'])
    const root = document.getElementById('v')!
    expect([root.className, root.dataset.hz, root.hasAttribute('data-invalid'), root.hasAttribute('aria-describedby')]).toEqual(['c', 'segmented-control', true, false])
  })

  test('SG-09 useSegmentedControl drives bare <input> elements without a scope; the arrows follow the direction of the page', () => {
    const seen = vi.fn()
    function Host(props: { direction?: 'ltr' | 'rtl' }) {
      const view = useSegmentedControl({ options: ['a', 'b', 'c'], onValueChange: seen, ...props })
      return <div {...view.getGroupProps()}><b {...view.getLabelProps()}>view</b>{view.options.map((o) => <label key={o.value}><input {...view.getInputProps(o.value)} />{o.value}</label>)}</div>
    }
    render(<div dir="ltr"><Host /></div>)
    act(() => radio('a').focus())
    press('ArrowRight')
    expect([screen.getByRole('radiogroup', { name: 'view' }) !== null, chosen(), seen.mock.calls]).toEqual([true, ['b'], [['b']]])
    cleanup()
    render(<div dir="ltr"><Host direction="rtl" /></div>)
    act(() => radio('a').focus())
    press('ArrowRight')
    expect(chosen()).toEqual(['c'])
  })
})

describe('SegmentedControl — gates', () => {
  const Sample = () => <><SegmentedControl label="أ" required description="و" error="خ" options={[{ value: 'x', label: 'س', icon: <svg /> }, { value: 'y', disabled: true }]} /><SegmentedControl label="ب" size="lg" fullWidth readOnly options={DAYS} /><SegmentedControl label="ج" size="sm" hideLabel disabled options={DAYS} defaultValue={null} /></>

  test('SG-10 identical behaviour DOM in every experience selection; the anatomy is what is rendered', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expectIdenticalBehaviorDom(<Sample />)
    expectContractMatchesDom(SEGMENTED_CONTROL_CONTRACT, inScope(<Sample />).container.querySelectorAll("[data-hz='segmented-control']"))
    for (const slot of SEGMENTED_CONTROL_CONTRACT.anatomy.slice(1)) expect(recipe, slot).toContain(`[data-slot='${slot}']`)
  })

  test('SG-11 the recipe reads exactly its own tokens, they resolve and name their owner in every selection, and its colours pass contrast in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'segmented-control', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const c = 'component.segmented-control'
    const pairs = [
      { use: 'text', foreground: `${c}.muted`, backgrounds: [`${c}.track`, ...PAGE] },
      { use: 'text', foreground: `${c}.foreground`, backgrounds: [`${c}.track`, `${c}.background-selected`, ...PAGE] },
      { use: 'text', foreground: `${c}.error-color`, backgrounds: [...PAGE] },
      { use: 'ui', foreground: `${c}.border-color-selected`, backgrounds: [`${c}.track`, `${c}.background-selected`] },
      { use: 'ui', foreground: `${c}.focus-color`, backgrounds: [...PAGE, `${c}.track`] },
    ] as const
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs).failures, JSON.stringify(selection)).toEqual([])
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing/)
  })
})
