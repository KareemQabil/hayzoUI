// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { createRef, StrictMode, useState, type ComponentPropsWithRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { stripIsolates } from '@hayzo/arabic/messages'
import { decimal, toCanonical, type Decimal } from '@hayzo/arabic/number'
import { layer as currencyLayer } from '@hayzo/styles/components/currency-field'
import { layer } from '@hayzo/styles/components/number-field'
import { layer as percentLayer } from '@hayzo/styles/components/percent-field'
import { safeLineHeight } from '@hayzo/styles/typography'
import { contrastRatio, parseColor } from '@hayzo/tokens/color'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { Dialog } from '../dialog'
import { NUMBER_FIELD_CONTRACT, NumberField, useNumberField, type NumberFieldDetails, type UseNumberFieldOptions } from './index'
import { backspace, blur, caretOf, edit, fill, focus, paste, type } from './typing.testing'

afterEach(cleanup)

const EN = { language: 'en' } as const
const recipe = readStyles('@hayzo/styles/components/number-field/number-field.css')
const input = (name: string | RegExp = 'الوزن') => screen.getByRole<HTMLInputElement>('textbox', { name })
const root = () => document.querySelector<HTMLElement>("[data-hz='number-field']")!
const slot = (name: string) => root().querySelector<HTMLElement>(`[data-slot='${name}']`)

/** Records every emission as [canonical, reason]. */
function spy() {
  const calls: Array<[string | null, string]> = []
  const details: NumberFieldDetails[] = []
  const onValueChange = (value: Decimal | null, d: NumberFieldDetails) => {
    calls.push([value && toCanonical(value), d.reason])
    details.push(d)
  }
  return { calls, details, onValueChange }
}

describe('NumberField — values', () => {
  test('NF-01 README snippet: a label is enough — Arabic digits in, an exact Decimal out, display numerals and grouping on blur', () => {
    const { calls, details, onValueChange } = spy()
    inScope(<NumberField label="الوزن" onValueChange={onValueChange} />)
    const el = input()
    expect([el.type, el.inputMode, el.dir, el.autocomplete, el.value]).toEqual(['text', 'decimal', 'ltr', 'off', ''])
    focus(el)
    type(el, '١٢٥٠٫٥')
    expect(el.value).toBe('١٢٥٠٫٥')
    blur(el)
    expect(el.value).toBe('١\u202f٢٥٠٫٥')
    expect(calls.at(-1)).toEqual(['1250.5', 'input'])
    expect(details.at(-1)!.number).toEqual({ value: 1250.5, lossy: false })
    cleanup()
    inScope(<NumberField label="Weight" onValueChange={onValueChange} />, EN)
    fill(input('Weight'), '1250.5')
    expect(input('Weight').value).toBe('1,250.5')
  })

  test('NF-02 the three digit systems and both decimal marks give the same value; digits are never dropped (competitor defect N1)', () => {
    for (const text of ['1234.5', '١٢٣٤٫٥', '۱۲۳۴٫۵', '١٢٣٤.٥', '1234٫5', '١٬٢٣٤٫٥', '١ ٢٣٤٫٥']) {
      const { calls, onValueChange } = spy()
      inScope(<NumberField label="الوزن" onValueChange={onValueChange} />)
      fill(input(), text)
      expect(calls.at(-1)![0], text).toBe('1234.5')
      expect(input().value, text).toBe('١\u202f٢٣٤٫٥')
      cleanup()
    }
  })

  test('NF-03 no float: 20 significant digits survive, and `number` says when a JavaScript number cannot hold them', () => {
    const { calls, details, onValueChange } = spy()
    inScope(<NumberField label="الوزن" onValueChange={onValueChange} />, EN)
    fill(input(), '123456789.01234567891')
    expect(calls.at(-1)![0]).toBe('123456789.01234567891')
    expect(details.at(-1)!.number!.lossy).toBe(true)
    expect(input().value).toBe('123,456,789.01234567891')
  })

  test('NF-04 empty is null, zero is a value; clearing emits null once', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumberField label="الوزن" onValueChange={onValueChange} />, EN)
    fill(input(), '0')
    fill(input(), '')
    fill(input(), '')
    expect(calls).toEqual([['0', 'input'], [null, 'input']])
    expect(input().value).toBe('')
  })

  test('NF-05 nothing is emitted when the value did not change: a trailing zero, a separator, a blur, a prop change', () => {
    const { calls, onValueChange } = spy()
    const { rerender } = render(<Bare defaultValue="1.5" locale="en" onValueChange={onValueChange} />)
    const el = screen.getByLabelText<HTMLInputElement>('n')
    focus(el)
    edit(el, '1.50', 4)
    blur(el)
    rerender(<Bare defaultValue="9" locale="ar" numerals="arab" onValueChange={onValueChange} />)
    expect(calls).toEqual([])
    expect(el.value).toBe('١٫٥٠') // display numerals follow the options while the field is not being edited
  })

  test('NF-06 a letter stays in the draft and is explained after blur; it never becomes a value', () => {
    const { calls, details, onValueChange } = spy()
    inScope(<NumberField label="الوزن" onValueChange={onValueChange} />)
    focus(input())
    type(input(), '12a')
    expect([input().value, slot('error'), input().getAttribute('aria-invalid')]).toEqual(['12a', null, null])
    blur(input())
    expect(input().value).toBe('12a')
    expect(slot('error')!.textContent).toContain('«a»')
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(input().getAttribute('aria-describedby')).toBe(slot('error')!.id)
    expect(calls.at(-1)).toEqual([null, 'input'])
    expect([details.at(-1)!.status, details.at(-1)!.error!.code]).toEqual(['invalid', 'invalid-character'])
  })

  test('NF-07 controlled: null is controlled, an outside change replaces the text, and an owner that refuses keeps its own value', () => {
    const { calls, onValueChange } = spy()
    const Owner = ({ value }: { value: string | null }) => <Bare value={value} locale="en" onValueChange={onValueChange} />
    const { rerender } = render(<Owner value={null} />)
    const el = screen.getByLabelText<HTMLInputElement>('n')
    fill(el, '7')
    expect(calls).toEqual([['7', 'input']])
    expect(el.value).toBe('') // the owner kept null
    rerender(<Owner value="1234.50" />)
    expect(el.value).toBe('1,234.50')
    expect(calls).toHaveLength(1)
    focus(el)
    type(el, '9')
    expect(el.value).not.toBe('1234.50') // never in the middle of typing
    blur(el)
    expect(el.value).toBe('1,234.50')
  })

  test('NF-08 typing "12.50" character by character into a controlled field with two decimals keeps every character (competitor defect N2)', () => {
    const seen: string[] = []
    function Owner() {
      const [value, setValue] = useState<Decimal | null>(null)
      return <NumberField label="السعر" value={value} onValueChange={setValue} minFractionDigits={2} maxFractionDigits={2} />
    }
    inScope(<StrictMode><Owner /></StrictMode>, EN)
    const el = input('السعر')
    focus(el)
    for (const ch of '12.50') {
      type(el, ch)
      seen.push(el.value)
    }
    expect(seen).toEqual(['1', '12', '12.', '12.5', '12.50'])
    expect(caretOf(el)).toEqual([5, 5])
  })
})

describe('NumberField — caret', () => {
  test('NF-09 focus and blur move the caret with the digits: «١ ٢٣٤|٫٥» → «١٢٣٤|٫٥» → back', () => {
    inScope(<NumberField label="الوزن" defaultValue="1234.5" />)
    const el = input()
    expect(el.value).toBe('١\u202f٢٣٤٫٥')
    el.setSelectionRange(5, 5)
    focus(el)
    expect([el.value, ...caretOf(el)]).toEqual(['١٢٣٤٫٥', 4, 4])
    // The window loses focus: `blur` fires while the input stays the active element.
    fireEvent.blur(el)
    expect([el.value, ...caretOf(el)]).toEqual(['١\u202f٢٣٤٫٥', 5, 5])
    fireEvent.focus(el)
    expect([el.value, ...caretOf(el)]).toEqual(['١٢٣٤٫٥', 4, 4])
  })

  test('NF-10 a selection survives the reformat: all of it (Tab) stays all of it, a range keeps its digits', () => {
    inScope(<NumberField label="الوزن" defaultValue="-1234567.5" />, EN)
    const el = input()
    el.setSelectionRange(0, el.value.length)
    focus(el)
    expect([el.value, ...caretOf(el)]).toEqual(['-1234567.5', 0, 10])
    blur(el)
    el.setSelectionRange(3, 6) // -1,|234|,567.5
    focus(el)
    expect(el.value.slice(...caretOf(el))).toBe('234')
  })

  test('NF-11 transliteration while typing in the middle keeps the caret after the typed digit', () => {
    inScope(<NumberField label="الوزن" defaultValue="1250" transliterate />)
    const el = input()
    focus(el)
    el.setSelectionRange(2, 2)
    type(el, '9')
    expect([el.value, ...caretOf(el)]).toEqual(['١٢٩٥٠', 3, 3])
    backspace(el)
    expect([el.value, ...caretOf(el)]).toEqual(['١٢٥٠', 2, 2])
  })

  test('NF-12 a typed ASCII space becomes U+202F in place, caret after it, so Arabic digit groups cannot swap', () => {
    inScope(<NumberField label="الوزن" />)
    const el = input()
    focus(el)
    type(el, '١٢٥٠')
    el.setSelectionRange(1, 1)
    type(el, ' ')
    expect([el.value, ...caretOf(el)]).toEqual(['١\u202f٢٥٠', 2, 2])
    // The same edit again gives the same draft: the text the browser changed is still put back, caret included.
    edit(el, '١ ٢٥٠', 2)
    expect([el.value, ...caretOf(el)]).toEqual(['١\u202f٢٥٠', 2, 2])
  })

  test('NF-13 600 random edits match a plain-text model for text and caret (seed 20261401)', () => {
    let seed = 20261401
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const pick = (n: number) => Math.floor(random() * n)
    render(<Bare />)
    const el = screen.getByLabelText<HTMLInputElement>('n')
    focus(el)
    let model = ''
    let caret = 0
    const alphabet = Array.from('0123456789٠١٢٣٤٥٦٧٨٩۴۵۶.٫٬,- a')
    for (let i = 0; i < 600; i++) {
      if (model.length > 14 || random() < 0.35) {
        if (caret > 0) {
          model = model.slice(0, caret - 1) + model.slice(caret)
          caret--
        }
        backspace(el)
      } else {
        const ch = alphabet[pick(alphabet.length)]!
        model = model.slice(0, caret) + (ch === ' ' ? '\u202f' : ch) + model.slice(caret)
        caret++
        type(el, ch)
      }
      expect([el.value, ...caretOf(el)], `step ${i}`).toEqual([model, caret, caret])
      if (random() < 0.3) {
        caret = pick(model.length + 1)
        el.setSelectionRange(caret, caret)
      }
    }
  })

  test('NF-14 while an input method is composing nothing is rewritten; the draft is cleaned when it ends', () => {
    inScope(<NumberField label="الوزن" transliterate />)
    const el = input()
    focus(el)
    edit(el, '1 2', 3, true)
    expect(el.value).toBe('1 2')
    fireEvent.compositionEnd(el)
    expect(el.value).toBe('١\u202f٢')
  })
})

describe('NumberField — ambiguity, paste, bounds', () => {
  test('NF-15 "1,234" is not guessed: the value is null until a reading is chosen, and choosing emits it exactly', () => {
    const { calls, details, onValueChange } = spy()
    inScope(<NumberField label="الوزن" onValueChange={onValueChange} />, EN)
    fill(input(), '1,234')
    expect([calls, input().value, details.at(-1)!.error!.code]).toEqual([[['1', 'input'], [null, 'input']], '1,234', 'ambiguous-comma'])
    fireEvent.click(screen.getByRole('button', { name: '1.234 decimal comma' }))
    expect(calls.at(-1)).toEqual(['1.234', 'suggestion'])
  })

  test('NF-16 the readings say what the comma means in each', () => {
    inScope(<NumberField label="الوزن" defaultValue={null} />)
    fill(input(), '1,234')
    const group = screen.getByRole('group', { name: 'هل المقصود:' })
    const buttons = [...group.querySelectorAll('button')]
    expect(buttons.map((b) => [b.querySelector('bdi')!.textContent, b.querySelector('bdi')!.dir, b.querySelector("[data-slot='suggestion-meaning']")!.textContent])).toEqual([
      ['١٫٢٣٤', 'ltr', 'الفاصلة عشرية'],
      ['١\u202f٢٣٤', 'ltr', 'الفاصلة للآلاف'],
    ])
    fireEvent.click(buttons[1]!)
    expect(document.activeElement).toBe(input())
    expect([input().value, slot('error'), slot('suggestions')]).toEqual(['١٢٣٤', null, null])
    blur(input())
    expect(input().value).toBe('١\u202f٢٣٤')
  })

  test('NF-17 a pinned decimalSeparator reads and writes the Maghreb convention: 1.234,5', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumberField label="الوزن" decimalSeparator="," onValueChange={onValueChange} />, EN)
    fill(input(), '1.234,5')
    expect([calls.at(-1)![0], input().value]).toEqual(['1234.5', '1.234,5'])
  })

  test('NF-34 the documented blind-spot cases D1, D3, D4 and I3 hold end to end: a value, or the documented error', () => {
    const cases: Array<[string, string, UseNumberFieldOptions?]> = [
      ['١٢٥', '125'], ['۱۲۵', '125'], ['12٥', '125'], ['٠١٠', '10'], // D1, I3
      ['١٢٫٥', '12.5'], ['١٬٢٣٤٫٥', '1234.5'], ['١٢،٥', 'ambiguous-comma'], ['١٬٢٣', 'invalid-grouping'], // D3
      ['1.234,56', '1234.56', { decimalSeparator: ',' }], ['1.234', '1234', { decimalSeparator: ',' }], ['1.234,56', 'ambiguous-comma'], ['12,34', 'ambiguous-comma'], // D4
      ['12a', 'invalid-character'], // I3
    ]
    for (const [text, expected, options] of cases) {
      let got: string | null = null
      const { unmount } = render(<Bare {...options} onDraftChange={(d) => (got = d.canonical ?? d.error?.code ?? null)} />)
      fill(screen.getByLabelText<HTMLInputElement>('n'), text)
      expect(got, text).toBe(expected)
      unmount()
    }
  })

  test('NF-18 a paste from a spreadsheet, a chat or a PDF is cleaned, says what it removed, and keeps the caret', () => {
    const { calls, details, onValueChange } = spy()
    inScope(<NumberField label="الوزن" onValueChange={onValueChange} />)
    const el = input()
    focus(el)
    expect(paste(el, '\u200f١٬٢٥٠٫٥٠ كجم ')).toBe(true)
    expect([el.value, ...caretOf(el)]).toEqual(['١٬٢٥٠٫٥٠', 8, 8])
    expect(calls).toEqual([['1250.50', 'paste']])
    expect([details[0]!.paste!.trailing.trim(), details[0]!.paste!.bidiControls]).toEqual(['كجم', 1])
    expect(stripIsolates(slot('notice')!.textContent!)).toBe('حُذف من النص الملصوق: «كجم»، علامات اتجاه غير مرئية.')
    expect(slot('messages')!.contains(slot('notice'))).toBe(true)
    // NBSP groups (Excel, PDF), in the middle of a draft.
    el.setSelectionRange(0, el.value.length)
    paste(el, '12\u00a0345\u00a0678')
    expect([el.value, calls.at(-1)![0], slot('notice')]).toEqual(['12\u00a0345\u00a0678', '12345678', null])
    el.setSelectionRange(2, 2)
    paste(el, '9')
    expect([el.value, ...caretOf(el)]).toEqual(['129\u00a0345\u00a0678', 3, 3])
  })

  test('NF-19 a paste without a number changes nothing and says so; one that would change meaning stays visible as an error', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumberField label="الوزن" defaultValue="5" onValueChange={onValueChange} />)
    const el = input()
    focus(el)
    paste(el, 'لا شيء')
    expect([el.value, slot('notice')!.textContent, calls]).toEqual(['٥', 'لا يوجد رقم في النص الملصوق، فلم يتغير الحقل.', []])
    el.setSelectionRange(0, 1)
    paste(el, '12 ألف')
    expect(el.value).toBe('12\u202fألف')
    expect(slot('error')).not.toBeNull() // at once: a paste is finished input
    expect(calls).toEqual([[null, 'paste']])
  })

  test('NF-20 min and max: the default keeps the typed value and says the bound; outOfRange="clamp" moves it and says so', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumberField label="الوزن" min={5} max={10} onValueChange={onValueChange} />)
    fill(input(), '12')
    expect([input().value, calls]).toEqual(['12', []]) // "1" and "12" are both outside: nothing to report
    expect(stripIsolates(slot('error')!.textContent!)).toContain('أعلى قيمة مقبولة ١٠.')
    cleanup()
    const clamp = spy()
    inScope(<NumberField label="الوزن" min={5} max={10} outOfRange="clamp" onValueChange={clamp.onValueChange} />)
    focus(input())
    type(input(), '12')
    expect(slot('error')).toBeNull()
    blur(input())
    expect([input().value, clamp.calls.at(-1), slot('error')]).toEqual(['١٠', ['10', 'clamp'], null])
    expect(slot('notice')!.textContent).toBe('عُدّلت القيمة إلى الحد الأقصى ١٠.')
  })

  test('NF-21 required: the message appears after leaving, follows the language, and never before it is touched', () => {
    inScope(<NumberField label="Weight" required />, EN)
    const el = screen.getByRole<HTMLInputElement>('textbox', { name: 'Weight (required)' })
    expect([slot('error'), el.required]).toEqual([null, true])
    focus(el)
    blur(el)
    expect(slot('error')!.textContent).toBe('This field is required. Fill it in to continue.')
    focus(el)
    type(el, '3')
    expect(slot('error')).toBeNull()
  })
})

describe('NumberField — keyboard, forms, attributes', () => {
  test('NF-22 step makes it a spinbutton: arrows and page keys, the same in Arabic and English, exact, stopped at the bound', () => {
    for (const selection of [{}, EN]) {
      const { calls, onValueChange } = spy()
      inScope(<NumberField label="الوزن" step="0.1" max="1" onValueChange={onValueChange} defaultValue="0.1" />, selection)
      const el = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'الوزن' })
      focus(el)
      fireEvent.keyDown(el, { key: 'ArrowUp' })
      fireEvent.keyDown(el, { key: 'ArrowUp' })
      expect(calls).toEqual([['0.2', 'step'], ['0.3', 'step']]) // 0.1 + 0.1 + 0.1, not 0.30000000000000004
      expect([el.getAttribute('aria-valuenow'), el.getAttribute('aria-valuemax'), el.hasAttribute('aria-valuemin')]).toEqual(['0.3', '1', false])
      fireEvent.keyDown(el, { key: 'PageUp' })
      expect(calls.at(-1)).toEqual(['1', 'step'])
      expect(slot('notice')).not.toBeNull()
      fireEvent.keyDown(el, { key: 'ArrowLeft' })
      fireEvent.keyDown(el, { key: 'Home' })
      fireEvent.keyDown(el, { key: 'ArrowDown', shiftKey: true })
      expect(calls).toHaveLength(3)
      cleanup()
    }
    inScope(<NumberField label="الوزن" defaultValue="5" />)
    focus(input())
    expect(fireEvent.keyDown(input(), { key: 'ArrowUp' })).toBe(true) // no step: the arrow stays with the caret
  })

  test('NF-23 Escape puts the draft back and leaves a surrounding dialog open; the next Escape closes it', () => {
    const { calls, onValueChange } = spy()
    const onOpenChange = vi.fn()
    inScope(
      <Dialog open onOpenChange={onOpenChange} title="تعديل">
        <NumberField label="الوزن" defaultValue="1250" onValueChange={onValueChange} />
      </Dialog>,
    )
    const el = input()
    focus(el)
    el.setSelectionRange(0, 4)
    type(el, '7')
    fireEvent.keyDown(el, { key: 'Escape' })
    expect([el.value, calls.at(-1), onOpenChange.mock.calls.length]).toEqual(['١٢٥٠', ['1250', 'escape'], 0])
    fireEvent.keyDown(el, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledTimes(1)
  })

  test('NF-24 a native form gets the exact value in ASCII digits, is blocked by an unreadable draft, and can be reset', () => {
    const { container } = inScope(
      <form>
        <NumberField label="الوزن" name="weight" defaultValue="5" />
      </form>,
    )
    const form = container.querySelector('form')!
    const data = () => new FormData(form).get('weight')
    fill(input(), '١٢٥٠٫٥')
    expect([data(), form.checkValidity()]).toEqual(['1250.5', true])
    fill(input(), '12x')
    expect([data(), form.checkValidity(), input().validationMessage !== '']).toEqual(['', false, true])
    act(() => form.reset())
    expect([input().value, data(), form.checkValidity(), slot('error')]).toEqual(['٥', '5', true, null])
  })

  test('NF-25 className, style and data-* go to the root; ref, autoFocus, maxLength, aria-* and handlers go to the input', () => {
    const ref = createRef<HTMLInputElement>()
    const onBlur = vi.fn()
    inScope(<NumberField ref={ref} label="الوزن" id="w" className="col" style={{ marginBlock: 4 }} data-testid="t" autoFocus maxLength={9} aria-describedby="more" onBlur={onBlur} description="بالكيلوجرام" size="lg" defaultValue="1234" />)
    const el = input()
    expect(ref.current).toBe(el)
    expect(document.activeElement).toBe(el)
    expect([root().id, root().className, root().style.marginBlock, root().dataset.testid, root().dataset.size]).toEqual(['w', 'col', '4px', 't', 'lg'])
    expect([el.id, el.maxLength, el.getAttribute('aria-describedby'), el.className]).toEqual(['w-control', 9, 'w-description more', ''])
    type(el, '5') // focused before any focus handler could matter: the editing form is used
    blur(el)
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  test('NF-26 disabled and read-only fields do not change, and a server error is shown without touching the value', () => {
    const { calls, onValueChange } = spy()
    const { rerender } = render(<Bare defaultValue="1234" readOnly step={1} onValueChange={onValueChange} />)
    const el = screen.getByLabelText<HTMLInputElement>('n')
    focus(el)
    fireEvent.keyDown(el, { key: 'ArrowUp' })
    paste(el, '9')
    expect([el.value, calls]).toEqual(['١\u202f٢٣٤', []])
    rerender(<Bare defaultValue="1234" disabled onValueChange={onValueChange} />)
    expect(el.disabled).toBe(true)
    cleanup()
    inScope(<NumberField label="الوزن" defaultValue="5" error="الوزن محجوز لطلب آخر" />)
    expect([slot('error')!.textContent, input().getAttribute('aria-invalid'), input().value]).toEqual(['الوزن محجوز لطلب آخر', 'true', '٥'])
  })
})

/** Nothing from hayzo but the hook. */
function Bare(options: UseNumberFieldOptions) {
  const field = useNumberField(options)
  return (
    <>
      <input aria-label="n" {...field.getInputProps()} />
      {field.error ? <em {...field.getErrorProps()}>{field.error}</em> : null}
      {field.suggestions.map((s) => <button key={s.key} onClick={s.choose}>{s.text}</button>)}
    </>
  )
}

describe('useNumberField — another library', () => {
  test('NF-27 a bare <input>, no hayzo component and no ExperienceScope: Arabic defaults, and every fact can be passed', () => {
    const { calls, onValueChange } = spy()
    render(<Bare onValueChange={onValueChange} min={1} />)
    const el = screen.getByLabelText<HTMLInputElement>('n')
    expect([el.dir, el.style.textAlign]).toEqual(['ltr', 'right'])
    fill(el, '۱۲۳۴٫۵')
    expect([el.value, calls.at(-1)![0]]).toEqual(['١\u202f٢٣٤٫٥', '1234.5'])
    fill(el, '0')
    expect(stripIsolates(document.querySelector('em')!.textContent!)).toBe('القيمة أقل من الحد الأدنى. أقل قيمة مقبولة ١.')
    cleanup()
    render(<Bare locale="en-GB" numerals="arabext" defaultValue={12.5} />)
    const other = screen.getByLabelText<HTMLInputElement>('n')
    expect([other.value, other.style.textAlign]).toEqual(['۱۲٫۵', 'left'])
    fill(other, '1,2')
    expect(document.querySelector('em')!.textContent).toContain('The comma here can be read two ways')
    fireEvent.click(screen.getByRole('button', { name: '۱٫۲' }))
    expect(other.value).toBe('۱٫۲')
  })

  test('NF-28 a third-party input that wraps its element and hands back an object ref still works, caret included', () => {
    // The shape of Ant Design's Input: ref is { input, focus }, not the element.
    function ThirdParty({ ref, ...props }: Omit<ComponentPropsWithRef<'input'>, 'ref'> & { ref?: unknown }) {
      return (
        <span className="third-input">
          <input
            {...props}
            ref={(node) => {
              if (typeof ref === 'function') (ref as (value: unknown) => void)(node && { input: node, focus: () => node.focus() })
            }}
          />
        </span>
      )
    }
    function App() {
      const field = useNumberField({ defaultValue: decimal('1234567') })
      return <ThirdParty aria-label="n" {...field.getInputProps()} />
    }
    render(<App />)
    const el = screen.getByLabelText<HTMLInputElement>('n')
    el.setSelectionRange(5, 5) // ١ ٢٣٤|
    focus(el)
    expect([el.value, ...caretOf(el)]).toEqual(['١٢٣٤٥٦٧', 4, 4])
  })
})

describe('NumberField — owner, forms and lifecycle under attack', () => {
  test('NF-35 visiting a field whose value the rules refuse emits nothing; editing it emits null, and Escape gives the owner its value back', () => {
    for (const props of [{ value: '12', min: 18 }, { defaultValue: '12', min: 18 }, { value: '1.234', maxFractionDigits: 2 }]) {
      const { calls, onValueChange } = spy()
      inScope(<NumberField label="الوزن" {...props} onValueChange={onValueChange} />)
      const own = 'value' in props ? props.value : props.defaultValue
      focus(input())
      blur(input())
      expect([calls, slot('error') !== null], own).toEqual([[], true])
      focus(input())
      edit(input(), '1x', 2)
      expect(calls, own).toEqual([[null, 'input']])
      fireEvent.keyDown(input(), { key: 'Escape' })
      expect(calls.at(-1), own).toEqual([own, 'escape'])
      blur(input())
      expect(calls, own).toHaveLength(2)
      cleanup()
    }
  })

  test('NF-36 a lone sign or separator blocks a native form: it is not an empty field', () => {
    const { container } = inScope(<form><NumberField label="الوزن" name="w" /></form>)
    for (const [text, valid] of [['-', false], ['٫', false], ['-5', true], ['', true]] as const) {
      focus(input())
      edit(input(), text, text.length)
      expect([container.querySelector('form')!.checkValidity(), slot('error')], text).toEqual([valid, null])
    }
  })

  test('NF-37 a disabled field complains about nothing: no required message, and validate() passes', () => {
    let field: ReturnType<typeof useNumberField> | null = null
    const Probe = (options: UseNumberFieldOptions) => <input {...(field = useNumberField({ required: true, showValidation: true, ...options })).getInputProps()} />
    const { rerender } = render(<Probe disabled />)
    let passed: boolean | null = null
    act(() => void (passed = field!.validate()))
    expect([passed, field!.errorCode, field!.invalid]).toEqual([true, null, false])
    rerender(<Probe />)
    act(() => void (passed = field!.validate()))
    expect([passed, field!.errorCode]).toEqual([false, 'required'])
  })

  test('NF-38 reset and the native validity follow an input that is mounted late and replaced; nothing stays on the document', () => {
    const live = new Set<unknown>()
    const add = vi.spyOn(document, 'addEventListener').mockImplementation((type: string, fn: EventListenerOrEventListenerObject) => {
      if (type === 'reset') live.add(fn)
      EventTarget.prototype.addEventListener.call(document, type, fn)
    })
    const remove = vi.spyOn(document, 'removeEventListener').mockImplementation((type: string, fn: EventListenerOrEventListenerObject) => {
      if (type === 'reset') live.delete(fn)
      EventTarget.prototype.removeEventListener.call(document, type, fn)
    })
    function Late({ shown }: { shown: boolean }) {
      const field = useNumberField({ defaultValue: '5' })
      return <form>{shown ? <input aria-label="n" {...field.getInputProps()} /> : null}</form>
    }
    const el = () => screen.getByLabelText<HTMLInputElement>('n')
    const at = (shown: boolean) => <StrictMode><Late shown={shown} /></StrictMode>
    const { rerender, unmount } = render(at(false))
    rerender(at(true))
    fill(el(), '5x')
    rerender(at(false))
    rerender(at(true))
    expect([el().value, el().validity.valid, live.size]).toEqual(['5x', false, 1])
    act(() => el().form!.reset())
    expect([el().value, el().validity.valid]).toEqual(['٥', true])
    unmount()
    expect(live.size).toBe(0)
    add.mockRestore()
    remove.mockRestore()
  })

  test('NF-40 focus() followed by select() in one tick, as apps and browser tests do, keeps everything selected: typing replaces the number', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumberField label="الوزن" defaultValue="1200" onValueChange={onValueChange} />)
    act(() => {
      input().focus()
      input().select()
    })
    expect([input().value, ...caretOf(input())]).toEqual(['١٢٠٠', 0, 4])
    type(input(), '7')
    expect([input().value, calls]).toEqual(['7', [['7', 'input']]])
    fill(input(), '1234567')
    act(() => {
      input().focus()
      input().setSelectionRange(2, 5) // «٢٣٤» of the displayed «١ ٢٣٤ ٥٦٧»
    })
    expect([input().value, ...caretOf(input())]).toEqual(['١٢٣٤٥٦٧', 1, 4])
  })

  test('NF-39 tashkeel, mixed script and 20,000 digits stay in the draft with an error; StrictMode emits each change once', () => {
    const { calls, onValueChange } = spy()
    inScope(<StrictMode><NumberField label="الوزن" onValueChange={onValueChange} /></StrictMode>)
    for (const text of ['ثَلاثة', '٥ُ', '12 abc عربي', '٩'.repeat(20_000)]) {
      focus(input())
      edit(input(), text, text.length)
      blur(input())
      expect([input().value.replace(/\s/g, ' '), slot('error') !== null], text.slice(0, 20)).toEqual([text, true])
      fill(input(), '')
    }
    expect(calls).toEqual([])
    fill(input(), '۱٢3')
    expect(calls).toEqual([['1', 'input'], ['12', 'input'], ['123', 'input']])
  })
})

describe('useNumberField — server rendering', () => {
  test('NF-33 hydrates a server-rendered field without a mismatch; one focused before hydration goes to the editing form', async () => {
    const App = () => <Bare defaultValue="1234567" locale="en" />
    const host = document.body.appendChild(document.createElement('div'))
    host.innerHTML = renderToString(<App />)
    const el = host.querySelector('input')!
    expect(el.value).toBe('1,234,567')
    el.focus()
    el.setSelectionRange(5, 5) // 1,234|
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const view = render(<App />, { container: host, hydrate: true })
    expect([el.isConnected, el.value, ...caretOf(el), error.mock.calls]).toEqual([true, '1234567', 4, 4, []])
    error.mockRestore()
    view.unmount()
    host.remove()
  })
})

describe('NumberField — gates', () => {
  const Sample = () => (
    <>
      <NumberField label="فارغ" />
      <NumberField label="كامل" id="full" defaultValue="1234.5" step="0.5" stepButtons clearable required description="بالكيلوجرام" max={5000} />
      <NumberField label="خطأ" error="قيمة محجوزة" size="sm" />
      <NumberField label="معطل" disabled defaultValue={3} size="lg" />
      <NumberField label="للقراءة" readOnly defaultValue={3} />
    </>
  )

  test('NF-29 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=number-field', 'role=spinbutton', 'aria-live=polite', 'data-slot=increment', 'aria-invalid=true', 'data-readonly=', 'data-disabled=']) expect(shape, hook).toContain(hook)
  })

  test('NF-30 the recipe is layered, colour-free, reads only its own tokens, uses all of them, and they resolve in every selection', () => {
    const own = expectRecipeReadsOnlyOwnTokens(recipe, 'number-field', layer)
    expect(own).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing|!important/)
    // Every wrapped line clears the metric bound of the three interface fonts; the input is a single line box.
    const heights = [...recipe.matchAll(/line-height: ([\d.]+)/g)].map((m) => Number(m[1]))
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) {
      expect(Math.min(...heights), font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi' }))
      expect(Number(/\[data-slot='input'\] \{[^}]*line-height: ([\d.]+)/.exec(recipe)![1]), font).toBeGreaterThanOrEqual(safeLineHeight(font))
    }
  })

  test('NF-32 contrast, light and dark, every visual system: 4.5:1 for text, 3:1 for boundaries and glyphs (Soft draws no field boundary, by design)', () => {
    const n = '--hz-component-number-field-'
    const page = ['--hz-color-surface-canvas', '--hz-color-surface-raised']
    const field = [`${n}background`, `${n}background-disabled`] // the second is the read-only surface
    const pairs: Array<[number, string, string[]]> = [
      [4.5, `${n}foreground`, field],
      [4.5, `${n}placeholder`, field],
      [4.5, `${n}label-color`, page],
      [4.5, `${n}help-color`, page],
      [4.5, `${n}error-color`, page],
      [4.5, `${n}suggestion-color`, [`${n}suggestion-background`, `${n}button-background-hover`]],
      [4.5, `${n}help-color`, [`${n}suggestion-background`, `${n}button-background-hover`]],
      [3, `${n}button-color`, field],
      [3, `${n}button-color-hover`, [`${n}button-background-hover`]],
      [3, `${n}border-color`, page],
      [3, `${n}border-color-invalid`, page],
      [3, `${n}focus-color`, page],
      [3, `${n}suggestion-border`, page],
      [4.5, '--hz-component-currency-field-mark-color', field],
      [4.5, '--hz-component-percent-field-sign-color', field],
    ]
    const failures: string[] = []
    const all = [resolveWithComponentLayer(layer), resolveWithComponentLayer(currencyLayer), resolveWithComponentLayer(percentLayer)]
    all[0]!.forEach(({ selection }, i) => {
      const variables = Object.assign({}, ...all.map((list) => list[i]!.variables)) as Record<string, string>
      const color = (name: string) => variables[name]!
      for (const [minimum, foreground, backgrounds] of pairs) {
        for (const background of backgrounds) {
          if (color(foreground) === 'transparent') continue
          for (const under of color(background) === 'transparent' ? page : [background]) {
            const ratio = contrastRatio(parseColor(color(foreground))!, parseColor(color(under))!)
            if (ratio < minimum) failures.push(`${selection.visual}/${selection.appearance}: ${foreground} on ${under} ${ratio.toFixed(2)}`)
          }
        }
      }
    })
    expect([...new Set(failures)]).toEqual([])
  })

  test('NF-31 the contract anatomy is exactly the rendered slots, each with a selector in the recipe', () => {
    inScope(<Sample />)
    fill(screen.getByRole('textbox', { name: 'فارغ' }), '1,234')
    const el = screen.getByRole<HTMLInputElement>('spinbutton', { name: /كامل/ })
    focus(el)
    paste(el, 'EGP 5')
    const slots = expectContractMatchesDom(NUMBER_FIELD_CONTRACT, document.querySelectorAll("[data-hz='number-field']"))
    for (const name of slots) expect(recipe, name).toContain(`[data-slot='${name}']`)
  })
})
