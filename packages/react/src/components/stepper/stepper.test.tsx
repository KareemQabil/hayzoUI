// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { PAGE, checkContrast } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/stepper'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { STEPPER_CONTRACT, Stepper, useStepper } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/stepper/stepper.css')
const STEPS = [
  { key: 'address', label: 'العنوان', content: <input aria-label="المدينة" /> },
  { key: 'pay', label: 'الدفع', content: 'ادفع' },
  { key: 'review', label: 'المراجعة', content: 'راجع' },
]
const states = () => [...document.querySelectorAll("[data-slot='item']")].map((li) => li.getAttribute('data-state'))
const step = (index: number) => within(screen.getAllByRole('listitem')[index]!).getByRole('button')
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const current = () => document.querySelector("[aria-current='step']")?.textContent

describe('Stepper — behaviour', () => {
  test('STP2-01 README snippet: strings are a named ordered list with the first step current and its number in the display numerals', () => {
    inScope(<Stepper label="إتمام الطلب" steps={['العنوان', 'الدفع', 'المراجعة']} />)
    const list = screen.getByRole('list', { name: 'إتمام الطلب' })
    expect(list.tagName).toBe('OL')
    expect([...document.querySelectorAll("[data-slot='marker']")].map((m) => m.textContent)).toEqual(['١', '٢', '٣'])
    expect([document.querySelectorAll("[aria-current='step']").length, current()]).toEqual([1, '١العنوان'])
    expect(screen.queryByRole('button', { name: 'التالي' })).toBeNull() // no content, no wizard
    cleanup()
    inScope(<Stepper label="Checkout" steps={['Address', 'Pay']} />, { language: 'en' })
    expect([...document.querySelectorAll("[data-slot='marker']")].map((m) => m.textContent)).toEqual(['1', '2'])
  })

  test('STP2-02 content makes it a wizard: next and previous move, focus goes to the new step, finish completes once', () => {
    const onComplete = vi.fn()
    const onValueChange = vi.fn()
    inScope(<Stepper label="الطلب" steps={STEPS} onValueChange={onValueChange} onComplete={onComplete} />)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'السابق' }).disabled).toBe(true)
    press('التالي')
    expect(onValueChange.mock.calls).toEqual([['pay', { from: 'address' }]])
    expect(document.activeElement).toBe(screen.getByRole('group', { name: 'الدفع' }))
    expect(states()).toEqual(['complete', 'current', 'upcoming'])
    press('السابق')
    expect(document.activeElement).toBe(screen.getByRole('group', { name: 'العنوان' }))
    press('التالي')
    press('التالي')
    press('إنهاء')
    expect([onComplete.mock.calls.length, states(), current()]).toEqual([1, ['complete', 'complete', 'complete'], undefined])
    expect(screen.queryByRole('button', { name: 'إنهاء' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('group', { name: 'المراجعة' }))
  })

  test('STP2-03 a refused move changes nothing, says why in an alert, and keeps focus where it was', () => {
    const onBlocked = vi.fn()
    function Host() {
      const [ok, setOk] = useState(false)
      return <><button onClick={() => setOk(true)}>أصلح</button><Stepper label="x" steps={STEPS} onBlocked={onBlocked} validity={{ address: ok ? 'valid' : 'invalid' }} /></>
    }
    inScope(<Host />)
    screen.getByRole('button', { name: 'التالي' }).focus()
    press('التالي')
    expect(screen.getByRole('alert').textContent).toBe('في هذه الخطوة بيانات تحتاج إلى تصحيح قبل المتابعة.')
    expect(onBlocked.mock.calls[0]![0]).toMatchObject({ code: 'STEP_INVALID', step: 'address' })
    expect(document.activeElement!.textContent).toBe('التالي')
    press('أصلح') // corrected: the complaint goes away by itself
    expect(screen.queryByRole('alert')).toBeNull()
    press('التالي')
    expect(states()[1]).toBe('current')
  })

  test('STP2-04 canAdvance gives its own reason to the person', () => {
    inScope(<Stepper label="x" steps={STEPS} canAdvance={() => ({ allowed: false, reason: 'اكتب المدينة أولًا.' })} />)
    press('التالي')
    expect([screen.getByRole('alert').textContent, states()[0]]).toEqual(['اكتب المدينة أولًا.', 'current'])
  })

  test('STP2-05 a step that is not open yet is announced as unavailable but answers with what is missing; a passed one opens', () => {
    inScope(<Stepper label="x" steps={STEPS} defaultValue="pay" />)
    expect([step(0), step(1), step(2)].map((b) => b.getAttribute('aria-disabled'))).toEqual([null, null, null])
    cleanup()
    inScope(<Stepper label="x" steps={STEPS} />)
    expect([step(2).getAttribute('aria-disabled'), step(2).hasAttribute('disabled')]).toEqual(['true', false])
    fireEvent.click(step(2))
    expect(screen.getByRole('alert').textContent).toBe('أكمل الخطوات السابقة أولًا.')
    press('التالي')
    fireEvent.click(step(0))
    expect(states()).toEqual(['current', 'complete', 'upcoming'])
  })

  test('STP2-06 linear={false} opens any enabled step and says nothing about the ones skipped', () => {
    inScope(<Stepper label="x" linear={false} steps={[...STEPS.slice(0, 2), { ...STEPS[2]!, disabled: true }, { key: 'end', label: 'نهاية' }]} />)
    fireEvent.click(step(3))
    expect(states()).toEqual(['complete', 'upcoming', 'upcoming', 'current'])
    fireEvent.click(step(2))
    expect(screen.getByRole('alert').textContent).toBe('هذه الخطوة غير متاحة الآن.')
  })

  test('STP2-07 controlled: the parent decides, a refusal leaves no trace, and a jump by the parent counts the steps before it as passed', () => {
    const onValueChange = vi.fn()
    function Host() {
      const [value, setValue] = useState('address')
      return <><button onClick={() => setValue('review')}>اقفز</button><Stepper label="x" steps={STEPS} value={value} onValueChange={onValueChange} /></>
    }
    inScope(<Host />)
    press('التالي')
    expect(onValueChange.mock.calls).toEqual([['pay', { from: 'address' }]])
    expect(states()).toEqual(['current', 'upcoming', 'upcoming'])
    press('اقفز')
    expect(states()).toEqual(['complete', 'complete', 'current'])
    expect(onValueChange).toHaveBeenCalledTimes(1)
  })

  test('STP2-08 states are said in words, not by icon or colour alone; optional steps say so', () => {
    inScope(<Stepper label="x" readOnly defaultValue="c" validity={{ b: 'invalid' }} steps={[{ key: 'a', label: 'أ' }, { key: 'b', label: 'ب' }, { key: 'c', label: 'ج' }, { key: 'd', label: 'د', optional: true }]} />)
    expect([...document.querySelectorAll("[data-slot='text']")].map((t) => t.textContent)).toEqual(['أ (اكتملت)', 'ب (فيها خطأ)', 'ج', 'د (اختيارية) (لم تبدأ)'])
    expect(screen.queryAllByRole('button')).toHaveLength(0) // read-only: progress, not controls
    expect(current()).toContain('ج')
  })

  test('STP2-09 next sits after previous and its chevron points onwards: left in RTL, right in LTR; labels and root passthrough', () => {
    const tips = () => [...document.querySelectorAll("[data-slot='action-icon'] path")].map((p) => p.getAttribute('d'))
    const ref = createRef<HTMLDivElement>()
    inScope(<Stepper ref={ref} id="w" className="c" label="x" steps={STEPS} labels={{ next: 'تابع' }} />)
    const rtl = tips()
    expect(screen.getByRole('button', { name: 'تابع' })).toBeTruthy()
    expect([ref.current!.id, ref.current!.className, ref.current!.dataset.hz, ref.current!.hasAttribute('dir')]).toEqual(['w', 'c', 'stepper', false])
    cleanup()
    inScope(<Stepper label="x" steps={STEPS} />, { language: 'en' })
    expect(tips()).toEqual([...rtl].reverse())
  })

  test('STP2-10 useStepper drives bare elements without hayzo components or a scope', () => {
    function Host() {
      const wizard = useStepper({ steps: ['a', 'b'], locale: 'en-US' })
      return <><button {...wizard.getStepProps('b')}>b</button><button {...wizard.getNextProps()}>next</button><output>{wizard.progressText}{wizard.completed ? ' done' : ''}{wizard.blocked?.message}</output></>
    }
    render(<Host />)
    const said = () => document.querySelector('output')!.textContent
    expect(said()).toBe('Step 1 of 2')
    press('next')
    expect([said(), screen.getByRole('button', { name: 'b' }).getAttribute('aria-current')]).toEqual(['Step 2 of 2', 'step'])
    press('next')
    expect(said()).toBe('Step 2 of 2 done')
  })
})

describe('Stepper — gates', () => {
  const Sample = () => <><Stepper label="أ" defaultValue="b" validity={{ a: 'invalid' }} steps={[{ key: 'a', label: 'أ', description: 'و' }, { key: 'b', label: 'ب', optional: true, content: 'م' }, { key: 'c', label: 'ج', disabled: true }]} /><Stepper readOnly orientation="vertical" label="ب" defaultValue="y" steps={['x', 'y', 'z']} /></>

  test('STP2-11 identical behaviour DOM in every experience selection; the anatomy is what is rendered', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expectIdenticalBehaviorDom(<Sample />)
    const { container } = inScope(<><Sample /><Stepper label="ج" steps={STEPS} canAdvance={() => false} /></>)
    fireEvent.click(screen.getAllByRole('button', { name: 'التالي' }).at(-1)!)
    expectContractMatchesDom(STEPPER_CONTRACT, container.querySelectorAll("[data-hz='stepper']"))
    for (const slot of STEPPER_CONTRACT.anatomy.slice(1)) expect(recipe, slot).toContain(`[data-slot='${slot}']`)
    // The content belongs to the application: a rule that matched a slot at any depth would restyle its fields and buttons.
    expect(recipe).not.toMatch(/\[data-hz='stepper'\](\[[^\]]+\])? \[data-slot/)
  })

  test('STP2-12 the recipe reads exactly its own tokens, they resolve and name their owner in every selection, and its colours pass contrast in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'stepper', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const c = 'component.stepper'
    const pairs = [
      ...['foreground', 'muted', 'error-color', 'accent'].map((name) => ({ use: 'text' as const, foreground: `${c}.${name}`, backgrounds: [...PAGE, `${c}.marker-background`] })),
      { use: 'text' as const, foreground: `${c}.on-accent`, backgrounds: [`${c}.accent`] },
      ...['marker-border-color', 'line-color', 'focus-color'].map((name) => ({ use: 'ui' as const, foreground: `${c}.${name}`, backgrounds: [...PAGE] })),
    ]
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs).failures, JSON.stringify(selection)).toEqual([])
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing/)
  })
})
