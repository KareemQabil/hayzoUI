// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, test } from 'vitest'
import { stripIsolates } from '@hayzo/arabic/messages'
import { layer } from '@hayzo/styles/components/quantity-field'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { fill, focus, manualScheduler, paste } from '../number-field/typing.testing'
import { QUANTITY_FIELD_CONTRACT, QuantityField, useQuantityField, type UseQuantityFieldOptions } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/quantity-field/quantity-field.css')
const frame = readStyles('@hayzo/styles/components/number-field/number-field.css')
const input = () => screen.getByRole<HTMLInputElement>('spinbutton')
const button = (name: string) => screen.getByRole('button', { name })
const slot = (name: string) => document.querySelector<HTMLElement>(`[data-hz='quantity-field'] [data-slot='${name}']`)
const down = (el: Element, pointerType = 'mouse') => fireEvent.pointerDown(el, { button: 0, pointerType })

function spy() {
  const calls: Array<[number | null, string]> = []
  return { calls, onValueChange: (v: number | null, d: { reason: string }) => void calls.push([v, d.reason]) }
}

describe('QuantityField', () => {
  test('QF-01 README snippet: a label is enough — a whole number from 0 up, with named minus and plus', () => {
    const { calls, onValueChange } = spy()
    inScope(<QuantityField label="الكمية" onValueChange={onValueChange} />)
    const el = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'الكمية' })
    expect([el.type, el.inputMode, el.getAttribute('aria-valuemin'), el.hasAttribute('aria-valuenow')]).toEqual(['text', 'numeric', '0', false])
    fireEvent.click(button('زيادة الكمية'))
    fireEvent.click(button('زيادة الكمية'))
    fireEvent.click(button('إنقاص الكمية'))
    expect(calls).toEqual([[1, 'step'], [2, 'step'], [1, 'step']])
    fill(el, '١٥٠٠')
    expect([calls.at(-1), el.value, el.getAttribute('aria-valuenow'), el.getAttribute('aria-valuetext')]).toEqual([[1500, 'input'], '١\u202f٥٠٠', '1500', '١\u202f٥٠٠'])
  })

  test('QF-02 a fraction, a minus and a letter are explained, not dropped', () => {
    for (const [text, code] of [['2.5', 'عدد صحيح'], ['-3', 'أقل قيمة مقبولة ٠'], ['3k', '«k»']] as const) {
      const { calls, onValueChange } = spy()
      inScope(<QuantityField label="الكمية" onValueChange={onValueChange} />)
      fill(input(), text)
      expect([input().value, stripIsolates(slot('error')!.textContent!)]).toEqual([text, expect.stringContaining(code)])
      expect(calls.every(([v]) => v === null || Number.isInteger(v))).toBe(true)
      cleanup()
    }
  })

  test('QF-03 press and hold with a mouse: one step now, then repeats after a delay, and stops on release', () => {
    const clock = manualScheduler()
    const { calls, onValueChange } = spy()
    inScope(<QuantityField label="الكمية" scheduler={clock} onValueChange={onValueChange} />)
    const plus = button('زيادة الكمية')
    down(plus)
    expect([calls.length, [...clock.pending.values()].map((t) => t.ms)]).toEqual([1, [400]])
    clock.tick()
    clock.tick()
    expect([calls.at(-1), [...clock.pending.values()].map((t) => t.ms)]).toEqual([[3, 'step'], [70]])
    fireEvent.pointerUp(plus)
    fireEvent.click(plus, { detail: 1 }) // the click that ends the press is not another step
    expect([calls.length, clock.pending.size]).toEqual([3, 0])
    fireEvent.click(plus) // a screen reader's click
    expect(calls.at(-1)).toEqual([4, 'step'])
  })

  test('QF-04 touch steps on release, so a scroll that starts on the button changes nothing; a hold repeats and adds no extra step', () => {
    const clock = manualScheduler()
    const { calls, onValueChange } = spy()
    inScope(<QuantityField label="الكمية" scheduler={clock} onValueChange={onValueChange} />)
    const plus = button('زيادة الكمية')
    down(plus, 'touch')
    fireEvent.pointerCancel(plus) // the browser took the gesture for scrolling
    expect([calls, clock.pending.size]).toEqual([[], 0])
    down(plus, 'touch')
    fireEvent.pointerUp(plus)
    fireEvent.pointerLeave(plus)
    fireEvent.click(plus, { detail: 1 })
    expect(calls).toEqual([[1, 'step']])
    down(plus, 'touch')
    expect(fireEvent.contextMenu(plus)).toBe(false) // Android's long-press menu would end the hold
    clock.tick()
    clock.tick()
    fireEvent.pointerUp(plus)
    fireEvent.pointerLeave(plus)
    fireEvent.click(plus, { detail: 1 })
    expect(calls.at(-1)).toEqual([3, 'step'])
  })

  test('QF-05 a hold stops at the bound, the button becomes aria-disabled without losing the press, and the bound is said', () => {
    const clock = manualScheduler()
    const { calls, onValueChange } = spy()
    inScope(<QuantityField label="الكمية" min={1} max={3} defaultValue={2} scheduler={clock} onValueChange={onValueChange} />)
    const plus = button('زيادة الكمية')
    down(plus)
    clock.tick()
    expect([calls, clock.pending.size]).toEqual([[[3, 'step']], 0])
    expect([plus.getAttribute('aria-disabled'), plus.hasAttribute('disabled'), slot('notice')!.textContent]).toEqual(['true', false, 'الحد الأقصى ٣.'])
    expect(button('إنقاص الكمية').hasAttribute('aria-disabled')).toBe(false)
  })

  test('QF-06 leaving the button, or unmounting, stops the repeat', () => {
    const clock = manualScheduler()
    inScope(<QuantityField label="الكمية" scheduler={clock} />)
    down(button('زيادة الكمية'))
    fireEvent.pointerLeave(button('زيادة الكمية'))
    expect(clock.pending.size).toBe(0)
    down(button('زيادة الكمية'))
    cleanup()
    expect(clock.pending.size).toBe(0)
  })

  test('QF-15 a mouse press that drifts off the button and comes back is one step, and the next click still works', () => {
    const { calls, onValueChange } = spy()
    inScope(<QuantityField label="الكمية" scheduler={manualScheduler()} onValueChange={onValueChange} />)
    const plus = button('زيادة الكمية')
    down(plus)
    fireEvent.pointerLeave(plus)
    fireEvent.pointerUp(plus)
    fireEvent.click(plus, { detail: 1 })
    expect(calls).toEqual([[1, 'step']])
    fireEvent.click(plus, { detail: 0 })
    down(plus, 'touch')
    fireEvent.pointerUp(plus)
    fireEvent.click(plus, { detail: 1 })
    expect(calls).toEqual([[1, 'step'], [2, 'step'], [3, 'step']])
  })

  test('QF-16 a hold is announced where it ends, not at every repeat', () => {
    const clock = manualScheduler()
    inScope(<QuantityField label="الكمية" scheduler={clock} />)
    const plus = button('زيادة الكمية')
    const said: Array<string | null> = []
    down(plus)
    for (let i = 0; i < 4; i++) {
      clock.tick()
      said.push(slot('messages')!.textContent)
    }
    fireEvent.pointerUp(plus)
    fireEvent.click(plus, { detail: 1 })
    expect([said, slot('messages')!.textContent, input().value]).toEqual([['', '', '', ''], '٥', '٥'])
  })

  test('QF-07 logical placement: minus, number, plus in the document, in Arabic and English, one tab stop, focus untouched', () => {
    for (const selection of [{}, { language: 'en' }]) {
      inScope(<QuantityField label="q" />, selection)
      const order = [...slot('control')!.children].map((el) => el.getAttribute('data-slot'))
      expect(order).toEqual(['decrement', 'input', 'increment'])
      expect([slot('decrement')!.tabIndex, slot('increment')!.tabIndex, input().tabIndex]).toEqual([-1, -1, 0])
      expect(fireEvent.mouseDown(slot('increment')!)).toBe(false) // prevented: focus stays where it is
      cleanup()
    }
    expect(recipe.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\b(left|right)\b/)
  })

  test('QF-08 a step from outside the field is announced; from inside the spinbutton speaks for itself', () => {
    inScope(<QuantityField label="الكمية" defaultValue={4} />)
    fireEvent.click(button('زيادة الكمية'))
    expect(slot('messages')!.textContent).toBe('٥')
    focus(input())
    fireEvent.keyDown(input(), { key: 'ArrowUp' })
    expect([slot('messages')!.textContent, input().getAttribute('aria-valuenow')]).toEqual(['', '6'])
  })

  test('QF-09 stepping an unreadable draft changes nothing and shows why; stepping one outside the range brings it inside', () => {
    const { calls, onValueChange } = spy()
    inScope(<QuantityField label="الكمية" max={10} onValueChange={onValueChange} />)
    focus(input())
    paste(input(), 'x')
    paste(input(), '1/2')
    fireEvent.click(button('زيادة الكمية'))
    expect([input().value, calls, slot('error') !== null]).toEqual(['1/2', [], true])
    fill(input(), '50')
    fireEvent.click(button('إنقاص الكمية'))
    expect([input().value, calls.at(-1)]).toEqual(['١٠', [10, 'step']])
  })

  test('QF-10 min={null} allows negative counts and asks phones for a keyboard with a minus', () => {
    const { calls, onValueChange } = spy()
    inScope(<QuantityField label="تسوية" min={null} onValueChange={onValueChange} />)
    fireEvent.click(button('إنقاص تسوية'))
    expect([calls, input().inputMode, input().value]).toEqual([[[-1, 'step']], 'text', '-١'])
  })

  test('QF-11 disabled and read-only: buttons and keys do nothing', () => {
    const { calls, onValueChange } = spy()
    for (const state of [{ disabled: true }, { readOnly: true }]) {
      inScope(<QuantityField label="الكمية" defaultValue={2} onValueChange={onValueChange} {...state} />)
      down(button('زيادة الكمية'))
      fireEvent.click(button('زيادة الكمية'))
      fireEvent.keyDown(input(), { key: 'ArrowUp' })
      expect([input().value, calls]).toEqual(['٢', []])
      cleanup()
    }
  })

  test('QF-12 the hook gives a third-party stepper everything: a bare <input> and two bare <button>s, controlled, no scope', () => {
    function Stepper(options: UseQuantityFieldOptions) {
      const [n, setN] = useState<number | null>(1)
      const count = useQuantityField({ ...options, value: n, onValueChange: setN })
      return (
        <div>
          <label {...count.getLabelProps()}>Guests</label>
          <button {...count.getDecrementButtonProps()}>−</button>
          <input {...count.getInputProps()} />
          <button {...count.getIncrementButtonProps()}>+</button>
          <output>{n}</output>
        </div>
      )
    }
    render(<Stepper locale="en" min={1} max={8} />)
    fireEvent.click(button('Increase Guests'))
    fill(input(), '٧')
    expect([input().value, document.querySelector('output')!.textContent, input().style.textAlign]).toEqual(['7', '7', 'center'])
  })
})

describe('QuantityField — gates', () => {
  const Sample = () => (
    <>
      <QuantityField label="فارغ" />
      <QuantityField label="كامل" defaultValue={10} max={10} clearable required description="عشر قطع على الأكثر" />
      <QuantityField label="خطأ" error="نفد المخزون" size="sm" />
      <QuantityField label="معطل" disabled defaultValue={1} size="lg" />
    </>
  )

  test('QF-13 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['role=spinbutton', 'data-slot=decrement', 'aria-disabled=true', 'tabindex=-1']) expect(shape, hook).toContain(hook)
  })

  test('QF-14 the recipe reads exactly its own tokens and they resolve in every selection; the anatomy is exactly the rendered slots', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'quantity-field', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).not.toMatch(/letter-spacing|!important/)
    inScope(<Sample />)
    const el = screen.getByRole<HTMLInputElement>('spinbutton', { name: /فارغ/ })
    fill(el, '1,234')
    focus(el)
    paste(el, 'قطعة')
    const slots = expectContractMatchesDom(QUANTITY_FIELD_CONTRACT, document.querySelectorAll("[data-hz='quantity-field']"))
    for (const name of slots) expect(frame + recipe, name).toContain(`[data-slot='${name}']`)
  })
})
