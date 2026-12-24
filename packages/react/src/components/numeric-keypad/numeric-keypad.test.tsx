// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode, useRef, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { money } from '@hayzo/arabic/money'
import { toCanonical, type Decimal } from '@hayzo/arabic/number'
import { layer } from '@hayzo/styles/components/numeric-keypad'
import { safeLineHeight } from '@hayzo/styles/typography'
import { contrastRatio, parseColor } from '@hayzo/tokens/color'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { ExperienceScope } from '../../platform/experience'
import { CurrencyField } from '../currency-field'
import { keypadMatrix, keypadMove } from './keypad-layout'
import { NUMERIC_KEYPAD_CONTRACT, NumericKeypad, useNumericKeypad, type NumericKeypadProps, type UseNumericKeypadOptions } from './index'

afterEach(cleanup)
const recipe = readStyles('@hayzo/styles/components/numeric-keypad/numeric-keypad.css')

const key = (id: string) => document.querySelector<HTMLButtonElement>(`[data-key='${id}']`)!
const tap = (...ids: string[]) => ids.forEach((id) => fireEvent.click(key(id)))
const shown = () => document.querySelector("[data-slot='value']")!.textContent
const message = () => document.querySelector("[data-slot='message']")!.textContent

function spy() {
  const calls: Array<string | null> = []
  return { calls, onValueChange: (value: Decimal | null) => void calls.push(value === null ? null : toCanonical(value)) }
}

function Paired({ onAmount, ...props }: { onAmount?: (minor: number | null) => void } & Partial<NumericKeypadProps>) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <CurrencyField ref={ref} label="المبلغ" onValueChange={(value) => onAmount?.(value === null ? null : Number(value.minor))} />
      <NumericKeypad label="لوحة المبلغ" target={ref} {...props} />
    </>
  )
}
const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^المبلغ/ })

describe('NumericKeypad and the decimals of the field it drives', () => {
  test('KP-35 the field’s decimals are enough: a third for pounds is refused with the reason, dinars take three, francs have no decimal key', () => {
    function Till({ currency, own }: { currency: string; own?: string }) {
      const ref = useRef<HTMLInputElement>(null)
      return <><CurrencyField ref={ref} label="المبلغ" currency={currency} /><NumericKeypad label="لوحة المبلغ" target={ref} currency={own} /></>
    }
    const enter = (currency: string, own?: string) => {
      inScope(<Till currency={currency} own={own} />)
      tap('1', '2', 'decimal', '5', '6', '7', '8')
      const seen = [field().value, message() !== '']
      cleanup()
      return seen
    }
    expect(enter('EGP')).toEqual(['١٢٫٥٦', true])
    expect(enter('KWD')).toEqual(['١٢٫٥٦٧', true])
    expect(enter('EGP', 'KWD')).toEqual(['١٢٫٥٦', true]) // the stricter of the two
    inScope(<Till currency="DJF" />)
    expect(key('decimal')).toBeNull()
    cleanup()
    // A plain input has no such rule.
    function Plain() {
      const ref = useRef<HTMLInputElement>(null)
      return <><input ref={ref} aria-label="المبلغ" /><NumericKeypad label="لوحة" target={ref} /></>
    }
    inScope(<Plain />)
    tap('1', 'decimal', '5', '6', '7')
    expect(field().value).toBe('١٫٥٦٧')
  })
})

describe('NumericKeypad holding the number', () => {
  test('KP-34 below the minimum is not a mistake while more digits can follow: said when the entry stops, is left, or cannot reach it', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const entry = () => inScope(<><NumericKeypad label="المبلغ" min={100} quickAmounts={[50]} /><button>التالي</button></>)
      const below = expect.stringContaining('١٠٠')
      entry()
      tap('1')
      expect([shown(), message()]).toEqual(['١', ''])
      act(() => void vi.advanceTimersByTime(900))
      tap('5')
      act(() => void vi.advanceTimersByTime(900))
      expect(message()).toBe('') // still typing: the wait starts again with each key
      act(() => void vi.advanceTimersByTime(900))
      expect(message()).toEqual(below)
      tap('0')
      expect([shown(), message()]).toEqual(['١٥٠', ''])
      cleanup()
      // Leaving the keypad, a mark after which 100 is out of reach, and a whole amount are finished entries.
      entry()
      act(() => key('5').focus())
      tap('5')
      act(() => key('6').focus())
      expect(message()).toBe('')
      act(() => screen.getByText('التالي').focus())
      expect(message()).toEqual(below)
      tap('clear', '5', 'decimal')
      expect(message()).toEqual(below)
      tap('clear')
      expect(message()).toBe('')
      tap('quick-0')
      expect(message()).toEqual(below)
      tap('clear', '7')
      cleanup()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  test('KP-01 README snippet: a label is enough — digits of the scope, exact value, a named group and a named output', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumericKeypad label="المبلغ" onValueChange={onValueChange} />)
    const pad = screen.getByRole('group', { name: 'المبلغ' })
    for (const name of ['١', '٢', '٥', '٠', 'العلامة العشرية', '٥']) fireEvent.click(within(pad).getByRole('button', { name }))
    expect(shown()).toBe('١\u202f٢٥٠٫٥')
    expect(calls).toEqual(['1', '12', '125', '1250', '1250.5'])
    expect(screen.getByRole('status', { name: 'المبلغ' }).textContent).toBe('١\u202f٢٥٠٫٥')
  })

  test('KP-02 nothing entered is null and reads «فارغ», zero is a value, and an unfinished number keeps its mark', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumericKeypad label="المبلغ" onValueChange={onValueChange} />)
    expect(screen.getByRole('status').textContent).toContain('فارغ')
    tap('0')
    expect([shown(), calls]).toEqual(['٠', ['0']])
    tap('5')
    expect(shown()).toBe('٥')
    tap('decimal')
    expect(shown()).toBe('٥٫')
    tap('backspace', 'backspace')
    expect(calls).toEqual(['0', '5', null])
  })

  test('KP-03 backspace removes one digit, clear removes all, and clear on empty tells nobody', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumericKeypad label="المبلغ" defaultValue="125" onValueChange={onValueChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'حذف آخر رقم' }))
    fireEvent.click(screen.getByRole('button', { name: 'مسح' }))
    tap('clear')
    expect(calls).toEqual(['12', null])
  })

  test('KP-04 a second decimal mark and one decimal too many are refused with the reason, never swallowed', () => {
    inScope(<NumericKeypad label="المبلغ" currency="EGP" />)
    tap('1', 'decimal', 'decimal')
    expect([shown(), message()]).toEqual(['١٫', expect.stringContaining('علامة عشرية')])
    tap('2', '5')
    expect(message()).toBe('')
    tap('9')
    expect(shown()).toBe('١٫٢٥')
    expect(message()).not.toBe('')
  })

  test('KP-05 decimals follow the currency: no decimal key without minor units, three digits for KWD', () => {
    inScope(<NumericKeypad label="المبلغ" currency="DJF" />)
    expect(key('decimal')).toBeNull()
    cleanup()
    inScope(<NumericKeypad label="المبلغ" currency="KWD" />)
    tap('1', 'decimal', '2', '5', '5', '5')
    expect(shown()).toBe('١٫٢٥٥')
    expect(document.querySelector("[data-slot='unit']")!.textContent).toBe('د.ك')
  })

  test('KP-06 above the maximum the number stays on screen, the value is null and the message says why', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumericKeypad label="الوزن" max={50} onValueChange={onValueChange} />)
    tap('7', '5')
    expect([shown(), calls.at(-1), message()]).toEqual(['٧٥', null, expect.stringContaining('٥٠')])
  })

  test('KP-07 controlled: follows the owner, and an owner that refuses a value gets its own back', () => {
    function Owner({ accept }: { accept: boolean }) {
      const [value, setValue] = useState<Decimal | string | null>('10')
      return (
        <>
          <button onClick={() => setValue('99')}>set</button>
          <NumericKeypad label="ع" value={value} onValueChange={(v) => accept && setValue(v)} />
        </>
      )
    }
    inScope(<Owner accept />)
    tap('5')
    expect(shown()).toBe('١٠٥')
    fireEvent.click(screen.getByText('set'))
    expect(shown()).toBe('٩٩')
    cleanup()
    inScope(<Owner accept={false} />)
    tap('5')
    expect(shown()).toBe('١٠')
  })

  test('KP-08b a quick amount with cents shows them in full, and a whole one shows none', () => {
    inScope(<NumericKeypad label="المدفوع" currency="EGP" quickAmounts={[money(35850, 'EGP'), money(36000, 'EGP')]} />)
    expect([...document.querySelectorAll('[data-slot=quick] button')].map((b) => b.textContent)).toEqual(['٣٥٨٫٥٠', '٣٦٠'])
  })

  test('KP-08 quick amounts set the number, or add to it when counting banknotes, in exact arithmetic', () => {
    inScope(<NumericKeypad label="المدفوع" currency="EGP" quickAmounts={[money(5000, 'EGP'), '0.25']} />)
    expect(screen.getByRole('group', { name: 'مبالغ سريعة' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /٥٠٫٠٠/ }))
    expect(shown()).toBe('٥٠')
    tap('quick-1')
    expect(shown()).toBe('٠٫٢٥')
    cleanup()
    const { calls, onValueChange } = spy()
    inScope(<NumericKeypad label="المدفوع" quickAmountMode="add" quickAmounts={['0.1', '0.2']} onValueChange={onValueChange} />)
    tap('quick-0', 'quick-1')
    expect(calls).toEqual(['0.1', '0.3'])
  })

  test('KP-09 two keys before a render both count, and a disabled pad does nothing', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumericKeypad label="ع" onValueChange={onValueChange} />)
    act(() => {
      key('1').click()
      key('2').click()
    })
    expect([shown(), calls.at(-1)]).toEqual(['١٢', '12'])
    cleanup()
    inScope(<NumericKeypad label="ع" defaultValue={3} disabled onValueChange={onValueChange} />)
    tap('1')
    expect([shown(), key('1').disabled]).toEqual(['٣', true])
  })

  test('KP-10 a form receives the ASCII decimal string', () => {
    const { container } = inScope(<form><NumericKeypad label="ع" name="cash" /></form>)
    const data = () => new FormData(container.querySelector('form')!).get('cash')
    expect(data()).toBe('')
    tap('1', '2', 'decimal', '5')
    expect(data()).toBe('12.5')
  })
})

describe('NumericKeypad driving a field', () => {
  test('KP-11 a hayzo field that has no focus takes every key, formats itself, and the unfinished mark is not lost', () => {
    const amounts: Array<number | null> = []
    inScope(<Paired onAmount={(minor) => amounts.push(minor)} />)
    tap('1', '2', '5', '0', 'decimal', '5')
    expect([field().value, amounts.at(-1)]).toEqual(['١\u202f٢٥٠٫٥٠', 125050])
    expect(document.activeElement).toBe(document.body)
    expect(document.querySelector("[data-slot='status']")!.textContent).toBe('١\u202f٢٥٠٫٥')
  })

  test('KP-12 a focused field is edited at its caret and keeps the focus', () => {
    inScope(<Paired />)
    act(() => field().focus())
    tap('1', '2', '3')
    field().setSelectionRange(1, 1)
    tap('9')
    expect([field().value, field().selectionStart, document.activeElement === field()]).toEqual(['١٩٢٣', 2, true])
    tap('backspace')
    expect([field().value, field().selectionStart]).toEqual(['١٢٣', 1])
    field().setSelectionRange(0, 3)
    tap('7')
    expect(field().value).toBe('٧')
    // A mouse press on a key must not take the focus away.
    expect(fireEvent.mouseDown(key('1'))).toBe(false)
  })

  test('KP-13 the pad continues from what the field shows, whoever put it there', () => {
    function Preset() {
      const ref = useRef<HTMLInputElement>(null)
      return (
        <>
          <CurrencyField ref={ref} label="المبلغ" defaultValue={{ minor: 123400, currency: 'EGP' }} />
          <NumericKeypad label="لوحة" target={ref} />
        </>
      )
    }
    inScope(<Preset />)
    tap('5')
    expect(field().value).toBe('١٢\u202f٣٤٥٫٠٠')
    cleanup()
    // Latin digits with grouping commas: the comma is the field's own separator.
    inScope(<Preset />, { language: 'ar', numerals: 'latn' })
    tap('5')
    expect(field().value).toBe('12,345.00')
  })

  test('KP-14 a disabled or read-only target is left alone', () => {
    function Locked({ readOnly }: { readOnly: boolean }) {
      const ref = useRef<HTMLInputElement>(null)
      return (
        <>
          <input ref={ref} aria-label="المبلغ" defaultValue="5" readOnly={readOnly} disabled={!readOnly} />
          <NumericKeypad label="لوحة" target={ref} />
        </>
      )
    }
    for (const readOnly of [true, false]) {
      inScope(<Locked readOnly={readOnly} />)
      tap('1')
      expect(field().value).toBe('5')
      cleanup()
    }
  })

  function Bare({ type = 'text', ...options }: { type?: string } & UseNumericKeypadOptions) {
    const keypad = useNumericKeypad(options)
    const [seen, setSeen] = useState('')
    return (
      <>
        <input aria-label="amount" type={type} {...keypad.getInputProps({ onChange: (event) => setSeen(event.target.value) })} />
        <div {...keypad.getKeypadProps()}>
          {keypad.keys.map((k) => <button key={k.id} {...keypad.getKeyProps(k.id)}>{k.text}</button>)}
        </div>
        <i data-testid="seen">{seen}</i>
      </>
    )
  }

  test('KP-15 the hook alone, on a bare <input> with no scope and no hayzo component', () => {
    const { calls, onValueChange } = spy()
    render(<Bare onValueChange={onValueChange} />)
    const input = screen.getByLabelText<HTMLInputElement>('amount')
    expect([input.inputMode || input.getAttribute('inputmode'), screen.getByRole('group').getAttribute('aria-label')]).toEqual(['none', 'لوحة الأرقام'])
    tap('1', '2', 'decimal', '5')
    // The host's own onChange saw an ordinary edit.
    expect([input.value, screen.getByTestId('seen').textContent, calls.at(-1)]).toEqual(['١٢٫٥', '١٢٫٥', '12.5'])
    cleanup()
    render(<Bare locale="en-US" maxFractionDigits={0} />)
    tap('4', '2')
    expect(screen.getByLabelText<HTMLInputElement>('amount').value).toBe('42')
    expect(key('clear').textContent).toBe('Clear')
  })

  test('KP-16 type="number" takes only ASCII: it gets the value, and an unfinished mark waits in the pad', () => {
    render(<Bare type="number" />)
    tap('1', '2', 'decimal', '5')
    expect(screen.getByLabelText<HTMLInputElement>('amount').value).toBe('12.5')
  })
})

describe('NumericKeypad keys', () => {
  test('KP-17 the order is never mirrored: the same keys in the same places, inside dir="ltr", in RTL and LTR', () => {
    const order = () => [...document.querySelectorAll<HTMLElement>('[data-key]')].map((el) => el.dataset.key)
    for (const language of ['ar', 'en'] as const) {
      inScope(<NumericKeypad label="x" />, { language })
      expect(document.querySelector("[data-slot='keys']")!.getAttribute('dir')).toBe('ltr')
      expect(order()).toEqual(['1', '2', '3', 'backspace', '4', '5', '6', '7', '8', '9', 'clear', '0', 'decimal'])
      cleanup()
    }
    inScope(<NumericKeypad label="x" layout="calculator" />)
    expect(order().slice(0, 3)).toEqual(['7', '8', '9'])
  })

  test('KP-18 one tab stop, and arrows go where they point in both directions', () => {
    for (const language of ['ar', 'en'] as const) {
      inScope(<NumericKeypad label="x" />, { language })
      expect([...document.querySelectorAll('[data-key]')].filter((el) => (el as HTMLElement).tabIndex === 0)).toEqual([key('1')])
      act(() => key('1').focus())
      const press = (name: string) => {
        fireEvent.keyDown(document.activeElement!, { key: name })
        return (document.activeElement as HTMLElement).dataset.key
      }
      expect(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'End', 'Home'].map(press)).toEqual(['2', '5', '4', '7', '0', '7', 'clear', '7'])
      expect(key('7').tabIndex).toBe(0)
      cleanup()
    }
  })

  test('KP-19 wide and tall keys: every key is reachable, and a wide key keeps the column when passed through', () => {
    const matrix = keypadMatrix('phone', true, 2)
    expect(matrix).toEqual([['quick-0', 'quick-1', 'quick-1', 'quick-1'], ['1', '2', '3', 'backspace'], ['4', '5', '6', 'backspace'], ['7', '8', '9', 'clear'], ['0', '0', 'decimal', 'clear']])
    const down = keypadMove(matrix, '8', null, { key: 'ArrowDown' })!
    expect([down.key, keypadMove(matrix, down.key, down.cell, { key: 'ArrowUp' })!.key]).toEqual(['0', '8'])
    expect(keypadMove(matrix, 'backspace', { row: 1, col: 3 }, { key: 'ArrowDown' })!.key).toBe('clear')
    expect(keypadMove(matrix, '0', null, { key: 'ArrowRight' })!.key).toBe('decimal')
    expect(keypadMove(matrix, '1', null, { key: 'a' })).toBeNull()
  })

  test('KP-20 with the focus on a key, a keyboard types: three digit systems, both marks, Backspace and Delete', () => {
    inScope(<NumericKeypad label="x" />)
    act(() => key('1').focus())
    const type = (name: string, init = {}) => fireEvent.keyDown(document.activeElement!, { key: name, ...init })
    for (const k of ['1', '٢', '۳', '٫', '4']) type(k)
    expect(shown()).toBe('١٢٣٫٤')
    type('Backspace')
    expect(type('5', { ctrlKey: true })).toBe(true) // a browser shortcut stays the browser's
    expect(shown()).toBe('١٢٣٫')
    type('Delete')
    expect(shown()).toBe('٠')
    expect(document.activeElement).toBe(key('1'))
  })

  test('KP-21 behaviour DOM is the same in every selection; the contract lists exactly the rendered slots', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const sample = <NumericKeypad label="x" currency="EGP" quickAmounts={[50]} />
    expectIdenticalBehaviorDom(sample)
    const { container } = inScope(<>{sample}<Paired /></>)
    expectContractMatchesDom(NUMERIC_KEYPAD_CONTRACT, container.querySelectorAll("[data-hz='numeric-keypad']"))
  })

  test('KP-22 the recipe reads only its own tokens, targets reach 44px on touch, text and edges keep their contrast', () => {
    expectRecipeReadsOnlyOwnTokens(recipe, 'numeric-keypad', layer)
    expectTokenNamesFollowOwnership(layer)
    const v = (variables: Readonly<Record<string, string>>, name: string) => variables[`--hz-component-numeric-keypad-${name}`]!
    for (const { selection, variables } of resolveWithComponentLayer(layer)) {
      const ratio = (a: string, b: string) => contrastRatio(parseColor(v(variables, a))!, parseColor(v(variables, b))!)
      for (const back of ['key-background', 'key-background-hover', 'quick-background']) expect(ratio('foreground', back), `${back} ${JSON.stringify(selection)}`).toBeGreaterThanOrEqual(4.5)
      // A visual system may fill the display and drop its edge; it is not a control, so that is allowed.
      for (const edge of ['display-border', 'quick-border'].filter((name) => v(variables, name) !== 'transparent')) expect(ratio(edge, 'quick-background'), edge).toBeGreaterThanOrEqual(3)
      expect(ratio('focus-color', 'quick-background')).toBeGreaterThanOrEqual(3)
      // One visual system gives fields no fill of their own: the display then sits on the page.
      const display = v(variables, 'display-background') === 'transparent' ? 'quick-background' : 'display-background'
      for (const text of ['foreground', 'muted', 'placeholder']) expect(ratio(text, display), text).toBeGreaterThanOrEqual(4.5)
      expect(ratio('message-color', 'quick-background')).toBeGreaterThanOrEqual(4.5)
      if (selection.context === 'pos') expect(parseFloat(v(variables, 'key-sm-height'))).toBeGreaterThanOrEqual(44)
    }
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) for (const [, line] of recipe.matchAll(/line-height: ([\d.]+)/g)) expect(Number(line), font).toBeGreaterThanOrEqual(safeLineHeight(font))
  })
})

describe('NumericKeypad under attack', () => {
  function Input({ type = 'text', initial = '', controlled = false, locked = false }: { type?: string; initial?: string; controlled?: boolean; locked?: boolean }) {
    const ref = useRef<HTMLInputElement>(null)
    const [value, setValue] = useState(initial)
    return (
      <>
        <fieldset disabled={locked}>
          <input ref={ref} aria-label="المبلغ" type={type} {...(controlled ? { value, onChange: (event) => setValue(event.target.value) } : { defaultValue: initial })} />
        </fieldset>
        <NumericKeypad label="لوحة" target={ref} />
      </>
    )
  }
  const input = () => screen.getByLabelText<HTMLInputElement>('المبلغ')

  test('KP-23 an owner may state a number beyond the limits: it is shown with the reason, and can be corrected', () => {
    for (const props of [{ value: '75', max: 50 }, { value: '1.255', currency: 'EGP' }, { defaultValue: '75', max: 50 }]) {
      inScope(<NumericKeypad label="ع" {...props} />)
      expect(shown()).toMatch(/^(٧٥|١٫٢٥٥)$/)
      expect(message()).not.toBe('')
      cleanup()
    }
    function Owner() {
      const [value, setValue] = useState<Decimal | string | null>('75')
      return <NumericKeypad label="ع" value={value} onValueChange={setValue} max={50} />
    }
    inScope(<Owner />)
    tap('backspace')
    expect([shown(), message()]).toEqual(['٧', ''])
  })

  test('KP-24 type="number" keeps the decimal mark whether it has the focus or not: 12.5 is never 125, nor .5 five', () => {
    for (const controlled of [false, true])
      for (const focused of [false, true])
        for (const [keys, value] of [[['1', '2', 'decimal', '5'], '12.5'], [['decimal', '5'], '0.5'], [['1', 'decimal', '0', '5'], '1.05']] as const) {
          inScope(<Input type="number" controlled={controlled} />)
          if (focused) act(() => input().focus())
          tap(...keys)
          expect(input().value, `${keys} controlled=${controlled} focused=${focused}`).toBe(value)
          cleanup()
        }
  })

  test('KP-25 the mark before any digit starts «0.», and pressing it twice does not lock the pad', () => {
    const { calls, onValueChange } = spy()
    inScope(<NumericKeypad label="ع" onValueChange={onValueChange} />)
    tap('decimal', 'decimal', '5')
    expect([shown(), calls]).toEqual(['٠٫٥', ['0', '0.5']])
  })

  test('KP-26 a field disabled by its fieldset is left alone', () => {
    inScope(<Input initial="5" locked />)
    tap('1', 'clear')
    expect(input().value).toBe('5')
  })

  test('KP-27 text the pad cannot read is extended or cleared, never replaced in silence', () => {
    inScope(<Input initial="1.250,5" />, { numerals: 'latn' })
    tap('9')
    expect(input().value).toBe('1.250,59')
    tap('clear')
    expect(input().value).toBe('')
  })

  test('KP-28 pasted digits of any system, with RLM and NBSP, are continued', () => {
    for (const [text, value] of [['\u200f١٢\u200f', '١٢٩'], ['۱۲', '١٢٩'], ['1\u00a0250', '١٢٥٠٩']] as const) {
      inScope(<Input initial={text} />)
      tap('9')
      expect(input().value).toBe(value)
      cleanup()
    }
  })

  test('KP-29 counting banknotes past the maximum keeps the count', () => {
    inScope(<NumericKeypad label="ع" max={100} quickAmountMode="add" quickAmounts={[60]} />)
    tap('quick-0', 'quick-0')
    expect([shown(), message()]).toEqual(['١٢٠', expect.stringContaining('١٠٠')])
    tap('quick-0')
    expect(shown()).toBe('١٨٠')
  })

  test('KP-30 a quick amount in another currency is an error, not that many pounds', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => inScope(<NumericKeypad label="ع" currency="EGP" quickAmounts={[money(5000, 'USD')]} />)).toThrow(/currenc/i)
    quiet.mockRestore()
  })

  test('KP-31 a form reset brings the first value back and tells the owner; a prevented reset does not', () => {
    const { calls, onValueChange } = spy()
    const { container } = inScope(<form><NumericKeypad label="ع" name="cash" defaultValue="3" onValueChange={onValueChange} /></form>)
    const form = container.querySelector('form')!
    tap('5')
    const stop = (event: Event) => event.preventDefault()
    form.addEventListener('reset', stop)
    act(() => form.reset())
    expect(shown()).toBe('٣٥')
    form.removeEventListener('reset', stop)
    act(() => form.reset())
    expect([shown(), new FormData(form).get('cash'), calls]).toEqual(['٣', '3', ['35', '3']])
  })

  test('KP-32 StrictMode counts each key once, and unmounting leaves no listener on the document', () => {
    const live = new Map<string, number>()
    const count = (step: number) => (type: string) => void live.set(type, (live.get(type) ?? 0) + step)
    const add = document.addEventListener.bind(document)
    const remove = document.removeEventListener.bind(document)
    const added = vi.spyOn(document, 'addEventListener').mockImplementation((...args: Parameters<typeof add>) => (count(1)(args[0]), add(...args)))
    const removed = vi.spyOn(document, 'removeEventListener').mockImplementation((...args: Parameters<typeof remove>) => (count(-1)(args[0]), remove(...args)))
    const { unmount } = inScope(<StrictMode><form><NumericKeypad label="ع" name="cash" /></form></StrictMode>)
    expect(live.get('reset')).toBe(1)
    tap('1', '2')
    expect(shown()).toBe('١٢')
    unmount()
    expect(live.get('reset')).toBe(0)
    added.mockRestore()
    removed.mockRestore()
  })

  test('KP-33 Extended digits on the keys, and null stated by the owner empties the pad', () => {
    function Bare() {
      const keypad = useNumericKeypad({ numerals: 'arabext' })
      return <div {...keypad.getKeypadProps()}><i data-slot="value">{keypad.display}</i>{keypad.keys.map((k) => <button key={k.id} {...keypad.getKeyProps(k.id)}>{k.text}</button>)}</div>
    }
    render(<Bare />)
    tap('4', '5', 'decimal', '6')
    expect(shown()).toBe('۴۵٫۶')
    cleanup()
    const view = (value: string | null) => <ExperienceScope><NumericKeypad label="ع" value={value} /></ExperienceScope>
    const { rerender } = render(view('12'))
    rerender(view(null))
    expect(screen.getByRole('status').textContent).toContain('فارغ')
    rerender(view('0'))
    expect(shown()).toBe('٠')
  })
})
