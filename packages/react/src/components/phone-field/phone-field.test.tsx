// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef, useState, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/phone-field'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope as inExperience, readStyles, type ScopeSelection } from '../../testing'
import { caretTo, described, edit, erase, expectContrast, expectRoomForArabic, fieldPairs, pasteText, type } from '../../internal/field-kit.testing'
import { PHONE_FIELD_CONTRACT, PhoneField, usePhoneField } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/phone-field/phone-field.css')
const NB = '\u00a0'
const field = (name = 'رقم الهاتف') => screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(name) })
/** The default Arabic scope, with Latin digits unless a test asks otherwise: they are easier to read here. */
const inScope = (ui: ReactNode, selection: ScopeSelection = {}) => inExperience(ui, { numerals: 'latn', ...selection })
const EN = { language: 'en' } as const
const SA = { region: 'SA' } as const

describe('PhoneField — behaviour', () => {
  test('PN-01 README snippet: <PhoneField label /> alone reads an Egyptian number typed in Arabic-Indic digits and stores E.164', () => {
    const onValueChange = vi.fn()
    inScope(<PhoneField label="رقم الهاتف" onValueChange={onValueChange} />)
    const input = field()
    expect([input.type, input.dir, input.inputMode, input.autocomplete, input.value]).toEqual(['tel', 'ltr', 'tel', 'tel', ''])
    type(input, '٠١٠١٢٣٤٥٦٧٨')
    expect(input.value).toBe(`٠١٠${NB}١٢٣٤٥٦٧٨`)
    expect(onValueChange).toHaveBeenCalledTimes(1) // null while incomplete is no change; then the number
    expect(onValueChange.mock.calls[0]![0]).toBe('+201012345678')
    expect(onValueChange.mock.calls[0]![1]).toMatchObject({ status: 'valid', region: 'EG', type: 'mobile' })
    expect(input.hasAttribute('aria-invalid')).toBe(false)
  })

  test('PN-02 the same component in English and in Saudi Arabia: region from the scope, country named beside the number', () => {
    const onValueChange = vi.fn()
    inScope(<PhoneField label="Phone" onValueChange={onValueChange} />, { ...EN, ...SA })
    const input = field('Phone')
    type(input, '0512345678')
    expect(input.value).toBe(`051${NB}234${NB}5678`)
    expect(onValueChange.mock.lastCall![0]).toBe('+966512345678')
    expect(described(input)).toEqual(['Country: Saudi Arabia'])
    expect(input.placeholder).toBe(`051${NB}234${NB}5678`)
  })

  test('PN-03 digits of three systems, mixed, give one value; while typing the digits stay as typed', () => {
    for (const typed of ['01012345678', '٠١٠١٢٣٤٥٦٧٨', '۰۱۰۱۲۳۴۵۶۷۸', '٠1۰١2۳٤5۶٧8']) {
      const onValueChange = vi.fn()
      inScope(<PhoneField label="رقم الهاتف" onValueChange={onValueChange} />)
      type(field(), typed)
      expect(field().value.replace(NB, ''), typed).toBe(typed)
      expect(onValueChange.mock.lastCall![0], typed).toBe('+201012345678')
      cleanup()
    }
  })

  test('PN-04 the caret stays after the same digit when a digit is typed or removed in the middle', () => {
    inScope(<PhoneField label="رقم الهاتف" region="SA" defaultValue="+966512345678" />)
    const input = field()
    act(() => input.focus())
    expect(input.value).toBe(`051${NB}234${NB}5678`)
    caretTo(input, 5) // 051 2|34 5678
    erase(input)
    expect([input.value, input.selectionStart]).toEqual([`051${NB}345${NB}678`, 3])
    edit(input, '9')
    expect([input.value, input.selectionStart]).toEqual([`051${NB}934${NB}5678`, 5])
    // A typed space is a separator like any other: dropped, and the caret does not jump to the end.
    caretTo(input, 2)
    edit(input, ' ')
    expect([input.value, input.selectionStart]).toEqual([`051${NB}934${NB}5678`, 2])
  })

  test('PN-05 Backspace and Delete beside a separator remove the digit, not only the separator the formatter puts back', () => {
    inScope(<PhoneField label="رقم الهاتف" region="SA" defaultValue="+966512345678" />)
    const input = field()
    act(() => input.focus())
    caretTo(input, 4) // 051 |234 5678
    erase(input)
    expect([input.value, input.selectionStart]).toEqual([`052${NB}345${NB}678`, 2])
    caretTo(input, 3) // 052| 345 678
    erase(input, 'Forward')
    expect([input.value, input.selectionStart]).toEqual([`052${NB}456${NB}78`, 3])
  })

  test('PN-06 paste: "+", "00", spaces, dashes and invisible direction marks are read; the text never keeps an ASCII space', () => {
    for (const [pasted, shown] of [
      ['+20 10 1234 5678', `+20${NB}10${NB}12345678`],
      ['\u200f+20\u200e 10-1234-5678\u200f', `+20${NB}10${NB}12345678`],
      ['٠٠٢٠ ١٠١٢٣٤٥٦٧٨', `٠٠${NB}٢٠${NB}١٠${NB}١٢٣٤٥٦٧٨`],
      ['\u2067(010) 1234.5678\u2069', `010${NB}12345678`],
    ] as const) {
      const onValueChange = vi.fn()
      inScope(<PhoneField label="رقم الهاتف" onValueChange={onValueChange} />)
      pasteText(field(), pasted)
      expect(field().value, pasted).toBe(shown)
      expect(onValueChange.mock.lastCall![0], pasted).toBe('+201012345678')
      cleanup()
    }
  })

  test('PN-07 a number of an unsupported region is said to be unsupported, not invalid; the affix shows its calling code', () => {
    const onValueChange = vi.fn()
    const onStatusChange = vi.fn()
    inScope(<PhoneField label="رقم الهاتف" id="p" onValueChange={onValueChange} onStatusChange={onStatusChange} />)
    const input = field()
    pasteText(input, '+971 50 123 4567')
    fireEvent.blur(input)
    expect(input.hasAttribute('aria-invalid')).toBe(false)
    const root = document.getElementById('p')!
    expect([root.hasAttribute('data-invalid'), root.getAttribute('data-status'), root.querySelector("[data-slot='error']")]).toEqual([false, 'unsupported', null])
    expect(described(input)[0]).toContain('خارج المناطق المدعومة')
    expect(described(input)[1]).toBe('الدولة: \u2066+971\u2069')
    expect(onValueChange).not.toHaveBeenCalled() // still null
    expect(onStatusChange.mock.calls.map((c) => c[0])).toEqual(['unsupported'])
    expect(input.value).toBe(`+971${NB}501234567`) // what was typed is kept
  })

  test('PN-08 a region without a plan reads no national number as Egyptian, and still reads an international one', () => {
    const onValueChange = vi.fn()
    inScope(<PhoneField label="رقم الهاتف" region="AE" onValueChange={onValueChange} />)
    type(field(), '01012345678')
    fireEvent.blur(field())
    expect(onValueChange).not.toHaveBeenCalled()
    expect(field().hasAttribute('aria-invalid')).toBe(false)
    expect(described(field())[0]).toContain('غير مدعومة')
    act(() => field().select())
    pasteText(field(), '+201012345678')
    expect(onValueChange.mock.lastCall![0]).toBe('+201012345678')
    expect(described(field())).toContain('الدولة: مصر')
  })

  test('PN-09 the error waits for blur, names the problem and the fix, and goes away as soon as the number is right', () => {
    inScope(<PhoneField label="رقم الهاتف" />, { numerals: 'arab' })
    const input = field()
    type(input, '0101234567')
    expect(input.hasAttribute('aria-invalid')).toBe(false)
    fireEvent.blur(input)
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(described(input)[0]).toMatch(/^الرقم ناقص\. أكمل الرقم\. مثال: \u2066٠١٠٠١٢٣٤٥٦٧\u2069$/)
    expect(input.value).toBe(`010${NB}1234567`) // not corrected, not cleared
    type(input, '8')
    expect(input.hasAttribute('aria-invalid')).toBe(false)
  })

  test('PN-10 validateOn: "change" shows it at once, "none" never; a Latin letter that looks like a digit is named', () => {
    inScope(<PhoneField label="رقم الهاتف" validateOn="change" />)
    type(field(), 'O')
    expect(field().getAttribute('aria-invalid')).toBe('true')
    expect(described(field())[0]).toContain('يشبه الرقم 0')
    cleanup()
    inScope(<PhoneField label="رقم الهاتف" validateOn="none" required />)
    type(field(), '010')
    fireEvent.blur(field())
    expect([field().hasAttribute('aria-invalid'), field().validationMessage]).toEqual([false, ''])
  })

  test('PN-11 required: shown beside the label, native on the input, and said after leaving the field empty', () => {
    inScope(<PhoneField label="رقم الهاتف" required />)
    expect(field().required).toBe(true)
    expect(screen.getByText('(مطلوب)')).toBeTruthy()
    fireEvent.blur(field())
    expect(described(field())[0]).toBe('هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.')
  })

  test('PN-12 an own `error` replaces the built-in one; `description` is read after it; `invalid` alone marks the field', () => {
    inScope(<PhoneField label="رقم الهاتف" error="الرقم مسجّل لعميل آخر." description="لإرسال الفاتورة." defaultValue="+201012345678" />)
    expect(described(field())).toEqual(['الرقم مسجّل لعميل آخر.', 'الدولة: مصر', 'لإرسال الفاتورة.'])
    expect(field().getAttribute('aria-invalid')).toBe('true')
    cleanup()
    inScope(<PhoneField label="رقم الهاتف" invalid />)
    expect([field().getAttribute('aria-invalid'), document.querySelector("[data-slot='error']")]).toEqual(['true', null])
  })

  test('PN-13 a stored value is shown in the national form and the display numerals; a number of the other region keeps its country code', () => {
    inScope(<PhoneField label="رقم الهاتف" value="+201012345678" />, { numerals: 'arab' })
    expect(field().value).toBe(`٠١٠${NB}١٢٣٤٥٦٧٨`)
    cleanup()
    inScope(<PhoneField label="رقم الهاتف" value="+966512345678" />)
    expect(field().value).toBe(`+966${NB}51${NB}234${NB}5678`)
    expect(described(field())).toEqual(['الدولة: السعودية'])
    cleanup()
    // On blur a finished draft gives way to the same form.
    inScope(<PhoneField label="رقم الهاتف" />, { numerals: 'arab' })
    type(field(), '+201012345678')
    fireEvent.blur(field())
    expect(field().value).toBe(`٠١٠${NB}١٢٣٤٥٦٧٨`)
  })

  test('PN-14 controlled: a new value from outside replaces the text and emits nothing; the echo of what was typed does not touch it', () => {
    const seen = vi.fn()
    let set!: (value: string | null) => void
    function Host() {
      const [value, setValue] = useState<string | null>(null)
      set = setValue
      return <PhoneField label="رقم الهاتف" value={value} onValueChange={(next) => (seen(next), setValue(next))} />
    }
    inScope(<Host />)
    type(field(), '+201012345678')
    expect(field().value).toBe(`+20${NB}10${NB}12345678`)
    act(() => set('+201112345678'))
    expect(field().value).toBe(`011${NB}12345678`)
    act(() => set(null))
    expect(field().value).toBe('')
    expect(seen.mock.calls).toEqual([['+201012345678']])
    type(field(), '01012345678')
    erase(field())
    expect(field().value).toBe(`010${NB}1234567`) // the value went back to null and the draft stayed
    expect(seen.mock.calls.slice(1)).toEqual([['+201012345678'], [null]])
  })

  test('PN-15 a composing keyboard is left alone until the composition ends', () => {
    const onValueChange = vi.fn()
    inScope(<PhoneField label="رقم الهاتف" onValueChange={onValueChange} />)
    const input = field()
    act(() => input.focus())
    fireEvent.compositionStart(input)
    edit(input, '٠١٠١', { inputType: 'insertCompositionText', isComposing: true })
    expect(input.value).toBe('٠١٠١')
    fireEvent.compositionEnd(input)
    expect(input.value).toBe(`٠١٠${NB}١`)
  })

  test('PN-16 native forms: the name submits E.164, a half-typed number stops the form, reset restores the default', () => {
    const { container } = inScope(<form><PhoneField label="رقم الهاتف" name="phone" defaultValue="+201012345678" /></form>)
    const form = container.querySelector('form')!
    expect(new FormData(form).getAll('phone')).toEqual(['+201012345678'])
    erase(field())
    expect([form.checkValidity(), field().validationMessage.startsWith('الرقم ناقص.')]).toEqual([false, true])
    act(() => form.reset())
    expect([field().value, form.checkValidity(), new FormData(form).get('phone')]).toEqual([`010${NB}12345678`, true, '+201012345678'])
  })

  test('PN-17 `types` and `regions` narrow what is accepted and the message says what the number is', () => {
    inScope(<PhoneField label="رقم الهاتف" types={['mobile']} />)
    pasteText(field(), '0223456789')
    fireEvent.blur(field())
    expect(described(field())[0]).toContain('هذا رقم أرضي')
    cleanup()
    inScope(<PhoneField label="رقم الهاتف" regions={['EG']} />)
    pasteText(field(), '+966512345678')
    fireEvent.blur(field())
    expect(field().getAttribute('aria-invalid')).toBe('true')
  })

  test('PN-18 passthrough: ref and control attributes reach the input; className, style, id and data-* the root; handlers compose', () => {
    const ref = createRef<HTMLInputElement>()
    const onKeyDown = vi.fn()
    const onChange = vi.fn()
    inScope(<PhoneField ref={ref} label="رقم الهاتف" id="phone" className="host" style={{ marginBlock: 8 }} data-testid="root" data-hz="mine" maxLength={20} pattern=".*" aria-describedby="outside" autoComplete="tel-national" onKeyDown={onKeyDown} onChange={onChange} />)
    const root = screen.getByTestId('root')
    const input = field()
    expect(ref.current).toBe(input)
    expect([root.id, root.className, root.style.marginBlock, root.getAttribute('data-hz')]).toEqual(['phone', 'host', '8px', 'phone-field'])
    expect([input.id, input.maxLength, input.pattern, input.autocomplete, root.hasAttribute('maxlength')]).toEqual(['phone-control', 20, '.*', 'tel-national', false])
    expect(input.getAttribute('aria-describedby')).toBe('phone-affix outside')
    fireEvent.keyDown(input, { key: 'a' })
    type(input, '0')
    expect([onKeyDown.mock.calls.length, onChange.mock.calls.length]).toEqual([1, 1])
    cleanup()
    inScope(<PhoneField label="رقم الهاتف" disabled readOnly />)
    expect([field().disabled, field().readOnly]).toEqual([true, true])
  })
})

describe('usePhoneField — any input, no scope', () => {
  test('PN-19 the hook drives a bare <input> with no hayzo component and no ExperienceScope', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const onValueChange = vi.fn()
    function Bare(props: { region?: string; locale?: string }) {
      const phone = usePhoneField({ onValueChange, required: true, ...props })
      return (
        <>
          <label {...phone.getLabelProps()}>Mobile</label>
          <input {...phone.getInputProps({ className: 'shadcn' })} />
          {phone.errorMessage ? <p {...phone.getErrorProps()}>{phone.errorMessage}</p> : null}
        </>
      )
    }
    render(<Bare />)
    const input = screen.getByLabelText<HTMLInputElement>('Mobile')
    type(input, '٠١٠١٢٣٤٥٦٧٨')
    expect([onValueChange.mock.lastCall![0], input.className, input.value]).toEqual(['+201012345678', 'shadcn', `٠١٠${NB}١٢٣٤٥٦٧٨`])
    expect(warn).toHaveBeenCalledTimes(1) // the region was assumed, and that is said once, with the fix
    expect(warn.mock.calls[0]![0]).toMatch(/region: "SA"/)
    cleanup()
    render(<Bare locale="en-SA" />)
    type(screen.getByLabelText('Mobile'), '051')
    fireEvent.blur(screen.getByLabelText('Mobile'))
    expect(described(screen.getByLabelText('Mobile'))[0]).toBe('The number is too short. Complete the number. Example: 0512345678')
    cleanup()
    render(<Bare region="SA" />)
    type(screen.getByLabelText('Mobile'), '0512345678')
    expect(onValueChange.mock.lastCall![0]).toBe('+966512345678')
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})

describe('PhoneField — gates', () => {
  const Sample = () => (
    <>
      <PhoneField label="رقم الهاتف" required description="للتواصل." defaultValue="+201012345678" error="الرقم مسجّل." />
      <PhoneField label="هاتف" defaultValue="+971501234567" disabled readOnly name="x" />
    </>
  )

  test('PN-20 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=phone-field', 'data-status=valid', 'data-status=unsupported', 'data-invalid=', 'data-disabled=', 'data-readonly=', 'aria-invalid=true', 'data-slot=affix', 'type=tel']) expect(shape, hook).toContain(hook)
  })

  test('PN-21 phone-field.css reads only its own tokens, they resolve everywhere, pass contrast in light and dark, and leave room for Arabic', () => {
    expect(layer.id).toBe('hz-components-phone-field')
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'phone-field', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const fill = ['component.phone-field.background']
    expectContrast(layer, fieldPairs('phone-field', [{ use: 'text', foreground: 'component.phone-field.placeholder', backgrounds: fill }, { use: 'text', foreground: 'component.phone-field.affix.color', backgrounds: [...fill, 'component.phone-field.background-disabled'] }]))
    expectRoomForArabic(recipe)
  })

  test('PN-22 the contract anatomy is exactly the rendered slots, and every slot has a selector in the recipe', () => {
    const { container } = inScope(<><Sample /><PhoneField label="ثالث" id="third" /></>)
    const third = document.querySelector<HTMLInputElement>('#third-control')!
    pasteText(third, '+971501234567')
    fireEvent.blur(third)
    expectContractMatchesDom(PHONE_FIELD_CONTRACT, container.querySelectorAll("[data-hz='phone-field']"))
    for (const slot of PHONE_FIELD_CONTRACT.anatomy.filter((s) => s !== 'root')) expect(recipe).toContain(`[data-slot='${slot}']`)
    expect(PHONE_FIELD_CONTRACT.tests).toHaveLength(29)
  })
})
