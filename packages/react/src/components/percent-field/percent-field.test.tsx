// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { stripIsolates } from '@hayzo/arabic/messages'
import { toCanonical, type Decimal } from '@hayzo/arabic/number'
import { layer } from '@hayzo/styles/components/percent-field'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { blur, caretOf, fill, focus, paste } from '../number-field/typing.testing'
import { PERCENT_FIELD_CONTRACT, PercentField, usePercentField, type PercentFieldDetails, type UsePercentFieldOptions } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/percent-field/percent-field.css')
const frame = readStyles('@hayzo/styles/components/number-field/number-field.css')
const input = () => screen.getByRole<HTMLInputElement>('textbox')
const slot = (name: string) => document.querySelector<HTMLElement>(`[data-hz='percent-field'] [data-slot='${name}']`)

function spy() {
  const calls: Array<string | null> = []
  const details: PercentFieldDetails[] = []
  return { calls, details, onValueChange: (v: Decimal | null, d: PercentFieldDetails) => void (calls.push(v && toCanonical(v)), details.push(d)) }
}

function Bare(options: UsePercentFieldOptions) {
  return <input aria-label="p" {...usePercentField(options).getInputProps()} />
}

describe('PercentField', () => {
  test('PF-01 README snippet: a label is enough — «١٢٫٥» is the exact ratio 0.125 and shows its sign in the display numerals', () => {
    const { calls, details, onValueChange } = spy()
    inScope(<PercentField label="نسبة الخصم" onValueChange={onValueChange} />)
    const el = screen.getByRole<HTMLInputElement>('textbox', { name: 'نسبة الخصم (نسبة مئوية)' })
    fill(el, '١٢٫٥')
    expect([calls.at(-1), el.value]).toEqual(['0.125', '١٢٫٥٪'])
    expect([toCanonical(details.at(-1)!.percent!), details.at(-1)!.number]).toEqual(['12.5', { value: 0.125, lossy: false }])
    cleanup()
    inScope(<PercentField label="Tax" defaultValue="0.14" />, { language: 'en' })
    expect(input().value).toBe('14%')
  })

  test('PF-02 ratios are exact where floats are not: 0.07 and 0.29 (0.07 * 100 is 7.000000000000001)', () => {
    for (const [ratio, shown] of [[0.07, '7%'], [0.29, '29%'], ['0.333333333333333333', '33.3333333333333333%'], [1.1, '110%'], [0, '0%']] as const) {
      const { calls, onValueChange } = spy()
      render(<Bare locale="en" defaultValue={ratio} onValueChange={onValueChange} />)
      const el = screen.getByLabelText<HTMLInputElement>('p')
      expect(el.value).toBe(shown)
      focus(el)
      blur(el)
      expect(calls).toEqual([])
      cleanup()
    }
  })

  test('PF-03 a sign typed or pasted on either side is understood and does not double', () => {
    for (const text of ['14%', '%14', '١٤٪', '٪١٤', '14 %']) {
      const { calls, onValueChange } = spy()
      inScope(<PercentField label="ن" onValueChange={onValueChange} />)
      focus(input())
      paste(input(), text)
      blur(input())
      expect([calls, input().value], text).toEqual([['0.14'], '١٤٪'])
      cleanup()
    }
  })

  test('PF-04 focus removes the sign and keeps the caret among the digits; the affix stands in for the sign meanwhile', () => {
    inScope(<PercentField label="ن" defaultValue="12.345" />)
    const el = input()
    expect([el.value, slot('percent-sign')!.hasAttribute('data-written')]).toEqual(['١\u202f٢٣٤٫٥٪', true])
    el.setSelectionRange(8, 8) // after the sign
    focus(el)
    expect([el.value, ...caretOf(el), slot('percent-sign')!.hasAttribute('data-written')]).toEqual(['١٢٣٤٫٥', 6, 6, false])
    expect([slot('percent-sign')!.textContent, slot('percent-sign')!.getAttribute('aria-hidden')]).toEqual(['٪', 'true'])
  })

  test('PF-05 min, max and step are ratios, and the messages speak in percent', () => {
    const { calls, onValueChange } = spy()
    inScope(<PercentField label="ن" min={0} max={1} step="0.005" defaultValue="0.99" onValueChange={onValueChange} />)
    const el = screen.getByRole<HTMLInputElement>('spinbutton')
    focus(el)
    fireEvent.keyDown(el, { key: 'ArrowUp' })
    fireEvent.keyDown(el, { key: 'ArrowUp' })
    fireEvent.keyDown(el, { key: 'ArrowUp' })
    expect(calls).toEqual(['0.995', '1.000'])
    expect([el.getAttribute('aria-valuenow'), el.getAttribute('aria-valuetext'), el.getAttribute('aria-valuemax')]).toEqual(['100', '١٠٠٪', '100'])
    fill(el, '101')
    expect(stripIsolates(slot('error')!.textContent!)).toBe('القيمة أعلى من الحد الأقصى. أعلى قيمة مقبولة ١٠٠٪.')
  })

  test('PF-06 an ambiguous comma offers readings with their sign', () => {
    const { calls, onValueChange } = spy()
    inScope(<PercentField label="ن" onValueChange={onValueChange} />, { language: 'en' })
    fill(input(), '12,5')
    fireEvent.click(screen.getByRole('button', { name: '12.5% decimal comma' }))
    expect(calls.at(-1)).toBe('0.125')
  })

  test('PF-11 a native form gets the ratio the owner gets, not the figure on the screen', () => {
    const { container } = inScope(<form><PercentField label="ن" name="tax" /></form>)
    const data = () => new FormData(container.querySelector('form')!).get('tax')
    expect(data()).toBe('')
    fill(input(), '١٢٫٥')
    expect([data(), input().value]).toEqual(['0.125', '١٢٫٥٪'])
  })

  test('PF-07 the hook on a bare <input>, controlled, without a scope', () => {
    const { calls, onValueChange } = spy()
    const { rerender } = render(<Bare value={null} onValueChange={onValueChange} maxFractionDigits={1} />)
    const el = screen.getByLabelText<HTMLInputElement>('p')
    focus(el)
    paste(el, '۷٫۵٪')
    expect(calls).toEqual(['0.075'])
    rerender(<Bare value="0.5" onValueChange={onValueChange} maxFractionDigits={1} />)
    blur(el)
    expect([el.value, calls.length]).toEqual(['٥٠٪', 1])
  })
})

describe('PercentField — gates', () => {
  const Sample = () => (
    <>
      <PercentField label="فارغ" />
      <PercentField label="كامل" defaultValue="0.14" step="0.01" max={1} clearable required description="ضريبة القيمة المضافة" />
      <PercentField label="خطأ" error="نسبة غير معتمدة" />
      <PercentField label="معطل" disabled defaultValue="0.1" />
    </>
  )

  test('PF-08 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectIdenticalBehaviorDom(<Sample />)).toContain('data-slot=percent-sign')
  })

  test('PF-09 the recipe reads exactly its own tokens and they resolve in every selection', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'percent-field', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).not.toMatch(/letter-spacing|!important/)
  })

  test('PF-10 the contract anatomy is exactly the rendered slots, each with a selector in one of its two recipes', () => {
    inScope(<Sample />)
    const el = screen.getByRole<HTMLInputElement>('textbox', { name: /فارغ/ })
    fill(el, '1,2')
    focus(el)
    paste(el, 'خصم')
    const slots = expectContractMatchesDom(PERCENT_FIELD_CONTRACT, document.querySelectorAll("[data-hz='percent-field']"))
    for (const name of slots) expect(frame + recipe, name).toContain(`[data-slot='${name}']`)
  })
})
