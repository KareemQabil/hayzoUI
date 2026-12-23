// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { stripIsolates } from '@hayzo/arabic/messages'
import { money, parseMoney, type Money } from '@hayzo/arabic/money'
import { layer } from '@hayzo/styles/components/currency-field'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { blur, caretOf, fill, focus, paste, type } from '../number-field/typing.testing'
import { CURRENCY_FIELD_CONTRACT, CurrencyField, useCurrencyField, type CurrencyFieldDetails, type UseCurrencyFieldOptions } from './index'

afterEach(cleanup)

const EN = { language: 'en', currency: 'EGP' } as const
const recipe = readStyles('@hayzo/styles/components/currency-field/currency-field.css')
const frame = readStyles('@hayzo/styles/components/number-field/number-field.css')
const input = () => screen.getByRole<HTMLInputElement>('textbox')
const slot = (name: string) => document.querySelector<HTMLElement>(`[data-hz='currency-field'] [data-slot='${name}']`)
const message = () => stripIsolates(slot('error')!.querySelector('span')!.textContent!)

function spy() {
  const calls: Array<[Money<number> | null, string]> = []
  return { calls, onValueChange: (value: Money<number> | null, d: CurrencyFieldDetails) => void calls.push([value, d.reason]) }
}

describe('CurrencyField', () => {
  test('CF-01 README snippet: a label is enough — Arabic digits in, exact minor units out, two decimals and the currency shown', () => {
    const { calls, onValueChange } = spy()
    inScope(<CurrencyField label="المبلغ" onValueChange={onValueChange} />)
    const el = screen.getByRole<HTMLInputElement>('textbox', { name: 'المبلغ (بعملة جنيه مصري)' })
    fill(el, '١٢٥٠٫٥')
    expect(calls.at(-1)).toEqual([{ minor: 125050, currency: 'EGP' }, 'input'])
    expect([el.value, el.inputMode, slot('currency')!.textContent]).toEqual(['١\u202f٢٥٠٫٥٠', 'decimal', 'ج.م'])
    cleanup()
    inScope(<CurrencyField label="Amount" onValueChange={onValueChange} currency="USD" />, { language: 'en' })
    fill(screen.getByRole('textbox', { name: 'Amount (in US Dollar)' }), '1250.5')
    expect([input().value, slot('currency')!.textContent, calls.at(-1)![0]]).toEqual(['1,250.50', '$', { minor: 125050, currency: 'USD' }])
  })

  test('CF-02 no float: 0.07, 1.15, 4.35 and the largest amount are exact integers in currencies of 0, 2 and 3 decimals', () => {
    for (const [currency, text, minor] of [
      ['EGP', '0.07', 7],
      ['EGP', '1.15', 115],
      ['EGP', '4.35', 435],
      ['EGP', '999999999999.99', 99999999999999],
      ['KWD', '1.005', 1005],
      ['KWD', '٠٫١', 100],
      ['DJF', '250', 250],
    ] as const) {
      const { calls, onValueChange } = spy()
      inScope(<CurrencyField label="المبلغ" currency={currency} onValueChange={onValueChange} />)
      fill(input(), text)
      expect(calls.at(-1)![0], `${currency} ${text}`).toEqual({ minor, currency })
      cleanup()
    }
  })

  test('CF-03 more decimals than the currency has is an error in its own words, never a rounding', () => {
    for (const [currency, text, ar] of [
      ['EGP', '1.005', 'لم نقرّب المبلغ'],
      ['USD', '1.005', 'لا يُقرَّب تلقائيًّا'],
      ['DJF', '1.5', 'ليس لها كسور'],
    ] as const) {
      const { calls, onValueChange } = spy()
      inScope(<CurrencyField label="المبلغ" currency={currency} onValueChange={onValueChange} />)
      fill(input(), text)
      expect([input().value, calls.at(-1)![0]], currency).toEqual([text, null])
      expect(message(), currency).toContain(ar)
      cleanup()
    }
  })

  test('CF-04 the field reads every text as parseMoney does: same amount, or the same error code', () => {
    const texts = ['1234.50', '١٬٢٣٤٫٥٠', '1,234', '1,23', '1,234.50', '١٢،٥', '1.234,56', '12.345', '1..2', '٥٠٠ ٠٠٠', '1 23', '-5', '5x', '$5', '0', '0.00', '000.10', '٫٥', '.', '1234567890123', '۷۵']
    for (const text of texts) {
      let got: string | null = null
      let code: string | null = null
      const { unmount } = inScope(<CurrencyField label="المبلغ" onDraftChange={(d) => ((got = d.canonical), (code = d.error?.code ?? null))} />)
      fill(input(), text)
      const expected = parseMoney(text, 'EGP')
      expect([code, got === null ? null : Math.round(Number(got) * 100)], text).toEqual([expected.error?.code ?? null, expected.money?.minor ?? null])
      unmount()
    }
  })

  test('CF-05 bounds are minor units; the message writes them as money in the display numerals', () => {
    inScope(<CurrencyField label="المبلغ" min={10000} max={500050} />)
    fill(input(), '99.99')
    expect(message()).toMatch(/^أقل مبلغ مسموح به ١٠٠٫٠٠\sج\.م\.$/)
    fill(input(), '5000.51')
    expect(message()).toContain('٥\u202f٠٠٠٫٥٠')
    cleanup()
    inScope(<CurrencyField label="Amount" currency="USD" max={10000} />, EN)
    fill(input(), '100.01')
    expect(message()).toBe('This value is too high. The highest value accepted is $100.00.')
  })

  test('CF-06 empty, zero and required are three different things', () => {
    const { calls, onValueChange } = spy()
    inScope(<CurrencyField label="المبلغ" required onValueChange={onValueChange} />)
    fill(input(), '0')
    expect([calls, input().value, slot('error')]).toEqual([[[{ minor: 0, currency: 'EGP' }, 'input']], '٠٫٠٠', null])
    fill(input(), '')
    expect([calls.at(-1), message()]).toEqual([[null, 'input'], 'أدخل المبلغ.'])
  })

  test('CF-07 clear empties the field, emits null, returns to it, and is named after its field', () => {
    const { calls, onValueChange } = spy()
    inScope(<CurrencyField label="المبلغ" defaultValue={money(500, 'EGP')} onValueChange={onValueChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'مسح المبلغ' }))
    expect([calls, input().value, document.activeElement, slot('clear')]).toEqual([[[null, 'clear']], '', input(), null])
    cleanup()
    inScope(<CurrencyField label="المبلغ" defaultValue={money(500, 'EGP')} readOnly />)
    expect(slot('clear')).toBeNull()
  })

  test('CF-08 an ambiguous comma offers the readings the currency allows, in money form, and Escape returns to the first draft', () => {
    const { calls, onValueChange } = spy()
    inScope(<CurrencyField label="المبلغ" defaultValue={money(100, 'EGP')} onValueChange={onValueChange} />)
    fill(input(), '1,234')
    const offered = [...slot('suggestions')!.querySelectorAll('button')].map((b) => b.textContent)
    expect(offered).toEqual(['١\u202f٢٣٤٫٠٠ ج.م الفاصلة للآلاف']) // three decimals are not a reading in pounds
    fireEvent.click(slot('suggestion')!)
    expect([calls.at(-1), input().value]).toEqual([[{ minor: 123400, currency: 'EGP' }, 'suggestion'], '١٢٣٤'])
    type(input(), '9')
    fireEvent.keyDown(input(), { key: 'Escape' })
    expect([input().value, calls.at(-1)]).toEqual(['١٢٣٤', [{ minor: 123400, currency: 'EGP' }, 'escape']])
  })

  test('CF-09 paste: this currency is removed and reported, whatever its writing', () => {
    for (const [text, removed] of [
      ['\u200f١٬٢٥٠٫٥٠ ج.م.\u200f', 'ج.م.'],
      ['EGP 1250.50', 'EGP'],
      ['١٢٥٠٫٥٠ جنيهًا', 'جنيهًا'],
      ['المبلغ: ١٢٥٠٫٥٠', 'المبلغ:'],
      ['1\u00a0250.50 جنيه مصري', 'جنيه مصري'],
    ] as const) {
      const { calls, onValueChange } = spy()
      inScope(<CurrencyField label="المبلغ" onValueChange={onValueChange} />)
      focus(input())
      paste(input(), text)
      expect(calls, text).toEqual([[{ minor: 125050, currency: 'EGP' }, 'paste']])
      expect(slot('notice')!.textContent, text).toContain(removed)
      cleanup()
    }
  })

  test('CF-10 paste: an amount in another currency is refused with the reason, never relabelled', () => {
    for (const [text, other] of [['50 USD', 'USD'], ['$50', '$'], ['٥٠ دولارًا', 'دولارًا'], ['٥ دولارات', 'دولارات'], ['٢٠ دينار كويتي', 'دينار كويتي'], ['50 ر.س', 'ر.س'], ['٥٠ جنيه إسترليني', 'جنيه إسترليني'], ['€ 50', '€']] as const) {
      const { calls, onValueChange } = spy()
      inScope(<CurrencyField label="المبلغ" defaultValue={money(100, 'EGP')} onValueChange={onValueChange} />)
      focus(input())
      input().setSelectionRange(0, input().value.length)
      paste(input(), text)
      expect([calls, input().value], text).toEqual([[], '١٫٠٠'])
      expect(stripIsolates(slot('notice')!.textContent!), text).toBe(`النص الملصوق بعملة أخرى «${other}»، وعملة هذا الحقل جنيه مصري. لم يتغير الحقل.`)
      cleanup()
    }
  })

  test('CF-19 paste: another currency is recognised with the article and its preposition; this one never is refused for them', () => {
    for (const [text, refused] of [['٥٠ بالدولار', true], ['الدولار ٥٠', true], ['٥٠ للريال السعودي', true], ['٥٠ بالجنيه الإسترليني', true], ['٥٠ بالجنيه المصري', false], ['٥٠ بالجنيه', false], ['الإجمالي ٥٠', false], ['المبلغ المستحق: ٥٠', false]] as const) {
      const { calls, onValueChange } = spy()
      inScope(<CurrencyField label="المبلغ" currency="EGP" onValueChange={onValueChange} />)
      focus(input())
      paste(input(), text)
      expect(calls, text).toEqual(refused ? [] : [[{ minor: 5000, currency: 'EGP' }, 'paste']])
      cleanup()
    }
  })

  test('CF-20 visiting an amount below the minimum does not take it from its owner', () => {
    const { calls, onValueChange } = spy()
    inScope(<CurrencyField label="المبلغ" currency="EGP" min={10000} value={money(5025, 'EGP')} onValueChange={onValueChange} />)
    focus(input())
    blur(input())
    expect([calls, slot('error') !== null]).toEqual([[], true])
    focus(input())
    type(input(), 'x')
    fireEvent.keyDown(input(), { key: 'Escape' })
    expect(calls).toEqual([[null, 'input'], [{ minor: 5025, currency: 'EGP' }, 'escape']])
  })

  test('CF-11 the caret stays between the same digits when the amount is formatted and unformatted', () => {
    inScope(<CurrencyField label="المبلغ" defaultValue={money(123456789, 'EGP')} />)
    const el = input()
    expect(el.value).toBe('١\u202f٢٣٤\u202f٥٦٧٫٨٩')
    el.setSelectionRange(7, 7) // ١ ٢٣٤ ٥|٦٧٫٨٩
    focus(el)
    expect([el.value, ...caretOf(el)]).toEqual(['١٢٣٤٥٦٧٫٨٩', 5, 5])
    type(el, '0')
    fireEvent.blur(el) // the window, not the field
    expect([el.value, ...caretOf(el)]).toEqual(['١٢\u202f٣٤٥\u202f٠٦٧٫٨٩', 8, 8])
  })

  test('CF-12 a value always shows in its own currency; changing value and currency together never keeps the old label', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { rerender } = render(<Bare value={money(1500, 'KWD')} currency="EGP" />)
    expect([screen.getByLabelText<HTMLInputElement>('a').value, document.querySelector('i')!.textContent]).toEqual(['١٫٥٠٠', 'د.ك'])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('value is in KWD but currency is EGP'))
    rerender(<Bare value={money(1500, 'EGP')} currency="EGP" />)
    expect([screen.getByLabelText<HTMLInputElement>('a').value, document.querySelector('i')!.textContent]).toEqual(['١٥٫٠٠', 'ج.م'])
    warn.mockRestore()
  })

  test('CF-13 uncontrolled, switching the currency keeps the typed figure and rereads it; the next commit reports the new currency', () => {
    const { calls, onValueChange } = spy()
    const { rerender } = render(<Bare currency="EGP" onValueChange={onValueChange} />)
    const el = screen.getByLabelText<HTMLInputElement>('a')
    fill(el, '1.25')
    rerender(<Bare currency="KWD" onValueChange={onValueChange} />)
    expect([el.value, calls.at(-1)![0]]).toEqual(['١٫٢٥٠', { minor: 125, currency: 'EGP' }]) // no emission on a prop change
    focus(el)
    blur(el)
    expect(calls.at(-1)).toEqual([{ minor: 1250, currency: 'KWD' }, 'blur'])
  })

  test('CF-14 no currency anywhere: EGP, with one warning that says what to pass', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    inScope(<CurrencyField label="Amount" />, { language: 'en' })
    expect(slot('currency')!.textContent).toBe('EGP')
    expect(warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('Pass currency='))).toHaveLength(1)
    warn.mockRestore()
    expect(() => render(<Bare currency="XXX" />)).toThrow(/not in the currency table/)
  })

  test('CF-15 the hook on a bare <input> without a scope, driven by a controlled owner', () => {
    function App() {
      const [total, setTotal] = useState<Money<number> | null>(null)
      return (
        <>
          <Bare value={total} onValueChange={setTotal} currency="SAR" locale="ar-SA" />
          <output>{JSON.stringify(total)}</output>
        </>
      )
    }
    render(<App />)
    const el = screen.getByLabelText<HTMLInputElement>('a')
    fill(el, '۷۵')
    expect([el.value, document.querySelector('output')!.textContent]).toEqual(['٧٥٫٠٠', '{"minor":7500,"currency":"SAR"}'])
  })
})

function Bare(options: UseCurrencyFieldOptions) {
  const field = useCurrencyField(options)
  return (
    <>
      <input aria-label="a" {...field.getInputProps()} />
      <i>{field.currencySymbol}</i>
    </>
  )
}

describe('CurrencyField — gates', () => {
  const Sample = () => (
    <>
      <CurrencyField label="فارغ" currency="EGP" />
      <CurrencyField label="كامل" currency="SAR" defaultValue={money(123450, 'SAR')} required description="شامل الضريبة" />
      <CurrencyField label="خطأ" currency="EGP" error="تجاوز الرصيد" currencyDisplay="code" />
      <CurrencyField label="معطل" currency="EGP" disabled currencyDisplay="none" />
    </>
  )

  test('CF-16 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=currency-field', 'data-slot=currency', 'data-slot=clear', 'aria-live=polite']) expect(shape, hook).toContain(hook)
  })

  test('CF-17 the recipe reads exactly its own tokens, they resolve in every selection, and the currency is placed by language', () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'currency-field', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expect(recipe).toContain(':lang(ar) { order: 1; }')
    expect(recipe).not.toMatch(/\b(left|right)\b|letter-spacing|!important/)
  })

  test('CF-18 the contract anatomy is exactly the rendered slots, each with a selector in one of its two recipes', () => {
    inScope(<Sample />)
    const el = screen.getByRole<HTMLInputElement>('textbox', { name: /فارغ/ })
    fill(el, '1,234')
    focus(el)
    paste(el, '5 USD')
    const slots = expectContractMatchesDom(CURRENCY_FIELD_CONTRACT, document.querySelectorAll("[data-hz='currency-field']"))
    for (const name of slots) expect(frame + recipe, name).toContain(`[data-slot='${name}']`)
  })
})
