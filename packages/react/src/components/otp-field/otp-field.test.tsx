// @vitest-environment jsdom
import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { createRef, StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/otp-field'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { edit, expectContrast, expectRoomForArabic, fieldPairs } from '../phone-field/field-kit.testing'
import { OTP_FIELD_CONTRACT, OtpField, useOtpField } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/otp-field/otp-field.css')
const group = () => screen.getByRole('group')
const cells = () => screen.getAllByRole<HTMLInputElement>('textbox')
const shown = () => cells().map((cell) => cell.value || '_').join('')
const active = () => cells().indexOf(document.activeElement as HTMLInputElement)
const start = () => act(() => cells()[0]!.focus())
/** Types into whichever cell has the focus, one key at a time, as a person does. */
const typeCode = (text: string) => [...text].forEach((char) => edit(document.activeElement as HTMLInputElement, char))
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })
const paste = (text: string, target: Element = document.activeElement!) => {
  const event = createEvent.paste(target, { clipboardData: { getData: () => text } })
  fireEvent(target, event)
  return event
}
const LATN = { numerals: 'latn' } as const

describe('OtpField — behaviour', () => {
  test('OT-01 README snippet: <OtpField label /> alone is six named cells that read Arabic-Indic digits and hand over ASCII', () => {
    const onComplete = vi.fn()
    const onValueChange = vi.fn()
    inScope(<OtpField label="رمز التحقق" onComplete={onComplete} onValueChange={onValueChange} />)
    expect(screen.getByRole('group', { name: 'رمز التحقق' })).toBe(group())
    expect(cells().map((cell) => cell.getAttribute('aria-label'))).toEqual(['الخانة ١ من ٦', 'الخانة ٢ من ٦', 'الخانة ٣ من ٦', 'الخانة ٤ من ٦', 'الخانة ٥ من ٦', 'الخانة ٦ من ٦'])
    start()
    typeCode('٤٨٢٩١')
    expect([shown(), active(), onValueChange.mock.calls.length]).toEqual(['٤٨٢٩١_', 5, 0])
    typeCode('٣')
    expect([shown(), onComplete.mock.calls, onValueChange.mock.calls]).toEqual(['٤٨٢٩١٣', [['482913']], [['482913']]])
  })

  test('OT-02 any mix of digit systems is one code, shown in the numerals of the scope', () => {
    const onComplete = vi.fn()
    inScope(<StrictMode><OtpField label="رمز التحقق" onComplete={onComplete} /></StrictMode>, LATN)
    start()
    typeCode('4٨۲9١۳')
    expect([shown(), onComplete.mock.calls]).toEqual(['482913', [['482913']]])
  })

  test('OT-03 cell 1 is the leftmost in every interface, and the arrows follow the eye in RTL and LTR alike', () => {
    for (const language of ['ar', 'en'] as const) {
      inScope(<OtpField label="رمز التحقق" defaultValue="123456" />, { language })
      expect(group().getAttribute('dir')).toBe('ltr')
      start()
      press('ArrowRight')
      press('ArrowRight')
      expect(active(), language).toBe(2)
      press('ArrowLeft')
      expect(active(), language).toBe(1)
      press('End')
      expect(active()).toBe(5)
      press('Home')
      expect(active()).toBe(0)
      cleanup()
    }
  })

  test('OT-04 the group is one Tab stop, and focus never lands beyond the first empty cell', () => {
    inScope(<OtpField label="رمز التحقق" />, LATN)
    const stops = () => cells().map((cell) => cell.tabIndex)
    expect(stops()).toEqual([0, -1, -1, -1, -1, -1])
    start()
    typeCode('12')
    expect(stops()).toEqual([-1, -1, 0, -1, -1, -1])
    act(() => cells()[5]!.focus()) // a click on a far cell
    expect(active()).toBe(2)
  })

  test('OT-05 Backspace empties a cell, then steps back; six digits need six presses; Delete stays in place', () => {
    inScope(<OtpField label="رمز التحقق" />, LATN)
    start()
    typeCode('123456')
    press('Backspace')
    expect([shown(), active()]).toEqual(['12345_', 5])
    press('Backspace')
    expect([shown(), active()]).toEqual(['1234__', 4])
    for (let i = 0; i < 4; i++) press('Backspace')
    expect([shown(), active()]).toEqual(['______', 0])
    typeCode('123')
    press('Home')
    press('Delete')
    expect([shown(), active()]).toEqual(['_23___', 0])
  })

  test('OT-06 typing on a filled cell replaces it, wherever the caret is and whether or not the browser reports what was typed', () => {
    inScope(<OtpField label="رمز التحقق" defaultValue="123456" />, LATN)
    start()
    const first = cells()[0]!
    expect([first.selectionStart, first.selectionEnd]).toEqual([0, 1]) // selected, so a key replaces
    act(() => first.setSelectionRange(1, 1))
    edit(first, '9')
    expect([shown(), active()]).toEqual(['923456', 1])
    act(() => cells()[1]!.setSelectionRange(0, 0))
    edit(cells()[1]!, '7', { data: null })
    expect(shown()).toBe('973456')
    act(() => cells()[2]!.setSelectionRange(1, 1))
    edit(cells()[2]!, '3', { data: null }) // the same digit again
    expect([shown(), active()]).toEqual(['973456', 3])
  })

  test('OT-07 paste fills the cells from any cell: separators and direction marks go, Arabic digits are read', () => {
    for (const text of ['482913', '٤٨٢ ٩١٣', '482-913', '\u200f482\u00a0913\u200e']) {
      const onComplete = vi.fn()
      inScope(<OtpField label="رمز التحقق" defaultValue="11" onComplete={onComplete} />, LATN)
      act(() => cells()[2]!.focus())
      const event = paste(text)
      expect([event.defaultPrevented, shown(), onComplete.mock.calls], text).toEqual([true, '482913', [['482913']]])
      cleanup()
    }
  })

  test('OT-08 autofill: the whole code arriving in one cell is spread out; only the first cell asks for it', () => {
    const onComplete = vi.fn()
    inScope(<OtpField label="رمز التحقق" onComplete={onComplete} />, LATN)
    expect(cells().map((cell) => cell.autocomplete)).toEqual(['one-time-code', 'off', 'off', 'off', 'off', 'off'])
    expect(cells().every((cell) => cell.inputMode === 'numeric' && cell.type === 'text' && cell.maxLength >= 6)).toBe(true)
    fireEvent.input(cells()[0]!, { target: { value: '482913' } })
    expect([shown(), onComplete.mock.calls]).toEqual(['482913', [['482913']]])
    fireEvent.input(cells()[0]!, { target: { value: '000000' } }) // again, over a filled code
    expect([shown(), onComplete.mock.lastCall]).toEqual(['000000', ['000000']])
  })

  test('OT-09 what is refused changes nothing and is said politely, until something is accepted', () => {
    inScope(<OtpField label="رمز التحقق" />, LATN)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    start()
    typeCode('1')
    typeCode('ش')
    expect([shown(), active(), region.textContent]).toEqual(['1_____', 1, 'الرمز أرقام فقط. اكتب رقمًا.'])
    paste('رمزك 48')
    expect([shown(), region.textContent]).toEqual(['1_____', 'النص الملصق ليس رمزًا. الصق الرمز وحده.'])
    paste('12345678')
    expect(region.textContent).toContain('أطول من الخانات')
    typeCode('2')
    expect([shown(), region.textContent]).toEqual(['12____', ''])
  })

  test('OT-10 options of the engine: length, letters, and a code read out of a whole message', () => {
    const onComplete = vi.fn()
    inScope(<OtpField label="Code" length={4} type="alphanumeric" onComplete={onComplete} />, { language: 'en' })
    start()
    typeCode('a٤B')
    expect(cells().map((cell) => cell.getAttribute('aria-label'))[3]).toBe('Character 4 of 4')
    typeCode('9')
    expect(onComplete.mock.calls).toEqual([['a4B9']])
    cleanup()
    inScope(<OtpField label="رمز التحقق" paste="extract" onComplete={onComplete} />)
    start()
    paste('رمز التحقق هو ٤٨٢٩١٣ صالح لمدة 5 دقائق')
    expect(onComplete.mock.lastCall).toEqual(['482913'])
  })

  test('OT-11 validation: nothing while inside the group; an unfinished or missing code is said when focus leaves it', () => {
    inScope(<><OtpField label="رمز التحقق" required /><button>بعد</button></>, LATN)
    expect(cells().every((cell) => cell.required)).toBe(true)
    start()
    typeCode('12')
    expect(group().hasAttribute('aria-describedby')).toBe(false)
    act(() => screen.getByRole('button').focus())
    const error = () => document.getElementById(group().getAttribute('aria-describedby') ?? '')?.textContent
    expect(error()).toMatch(/أقل طول مقبول \u20686\u2069 أحرف/)
    expect(cells().every((cell) => cell.getAttribute('aria-invalid') === 'true')).toBe(true)
    act(() => cells()[2]!.focus())
    paste('482913')
    expect([error(), cells()[0]!.hasAttribute('aria-invalid')]).toEqual([undefined, false])
    cleanup()
    inScope(<><OtpField label="رمز التحقق" required /><button>بعد</button></>)
    start()
    act(() => screen.getByRole('button').focus())
    expect(document.querySelector("[data-slot='error']")!.textContent).toContain('هذا الحقل مطلوب')
  })

  test('OT-12 controlled: a refused code can be cleared from outside; an edit that empties a cell keeps the rest', () => {
    let set!: (value: string | null) => void
    const seen = vi.fn()
    function Host() {
      const [value, setValue] = useState<string | null>(null)
      set = setValue
      return <OtpField label="رمز التحقق" name="code" value={value} error={value === '000000' ? 'الرمز غير صحيح.' : undefined} onValueChange={(next) => (seen(next), setValue(next))} />
    }
    const { container } = inScope(<form><Host /></form>, LATN)
    const submitted = () => new FormData(container.querySelector('form')!).getAll('code')
    start()
    typeCode('000000')
    expect([group().getAttribute('aria-describedby') !== null, submitted()]).toEqual([true, ['000000']])
    press('Backspace')
    expect([shown(), seen.mock.calls, submitted()]).toEqual(['00000_', [['000000'], [null]], ['']])
    typeCode('0')
    act(() => set(null))
    expect(shown()).toBe('______')
    act(() => set('123456'))
    expect([shown(), seen.mock.calls.length]).toEqual(['123456', 3]) // no event for a value from outside
  })

  test('OT-13 disabled and read-only cells cannot be edited; passthrough goes to the root, the group and the first cell', () => {
    for (const props of [{ disabled: true }, { readOnly: true }]) {
      inScope(<OtpField label="رمز التحقق" defaultValue="123456" {...props} />, LATN)
      fireEvent.keyDown(cells()[0]!, { key: 'Backspace' })
      paste('999999', cells()[0]!)
      expect(shown()).toBe('123456')
      cleanup()
    }
    const ref = createRef<HTMLInputElement>()
    const onKeyDown = vi.fn()
    inScope(<OtpField ref={ref} label="رمز التحقق" id="otp" className="host" data-testid="root" autoFocus aria-describedby="outside" description="أرسلناه برسالة." onKeyDown={onKeyDown} />)
    const root = screen.getByTestId('root')
    expect([ref.current === cells()[0], active(), root.id, root.className, cells()[0]!.id, cells()[1]!.id]).toEqual([true, 0, 'otp', 'host', 'otp-control', 'otp-control-2'])
    expect(group().getAttribute('aria-describedby')).toBe('otp-description outside')
    press('ArrowRight')
    expect(onKeyDown).toHaveBeenCalledTimes(1)
  })

  test('OT-14 the hook drives bare <input>s with no hayzo component and no ExperienceScope', () => {
    const onComplete = vi.fn()
    function Bare() {
      const otp = useOtpField({ length: 4, onComplete, locale: 'en' })
      return (
        <>
          <label {...otp.getLabelProps()}>Code</label>
          <div {...otp.getGroupProps()}>{otp.cells.map((cell) => <input key={cell.index} {...otp.getInputProps(cell.index, { className: 'shadcn' })} />)}</div>
          <button onClick={otp.clear}>Clear</button>
        </>
      )
    }
    render(<Bare />)
    expect(screen.getByRole('group', { name: 'Code' }).dir).toBe('ltr')
    start()
    typeCode('١٢٣٤')
    expect([shown(), onComplete.mock.calls, cells()[0]!.className]).toEqual(['1234', [['1234']], 'shadcn'])
    fireEvent.click(screen.getByRole('button'))
    expect([shown(), active()]).toEqual(['____', 0])
  })
})

describe('OtpField — gates', () => {
  const Sample = () => (
    <>
      <OtpField label="رمز التحقق" required description="أرسلناه برسالة." defaultValue="12" error="الرمز غير صحيح." />
      <OtpField label="رمز" length={4} disabled readOnly name="x" />
    </>
  )

  test('OT-15 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=otp-field', 'role=group', 'data-slot=cell', 'data-filled=', 'tabindex=0', 'data-invalid=', 'role=status']) expect(shape, hook).toContain(hook)
  })

  test('OT-16 the recipe reads only its own tokens, they resolve everywhere and pass contrast, and the anatomy is what is rendered', () => {
    expect(layer.id).toBe('hz-components-otp-field')
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'otp-field', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expectContrast(layer, fieldPairs('otp-field'))
    expectRoomForArabic(recipe)
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(OTP_FIELD_CONTRACT, container.querySelectorAll("[data-hz='otp-field']"))
    for (const slot of OTP_FIELD_CONTRACT.anatomy.filter((s) => s !== 'root')) expect(recipe).toContain(`[data-slot='${slot}']`)
  })
})
