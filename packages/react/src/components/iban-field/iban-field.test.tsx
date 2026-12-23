// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { layer } from '@hayzo/styles/components/iban-field'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles } from '../../testing'
import { caretTo, described, edit, erase, expectContrast, expectRoomForArabic, fieldPairs, pasteText, type } from '../../internal/field-kit.testing'
import { IBAN_FIELD_CONTRACT, IbanField, useIbanField } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/iban-field/iban-field.css')
const SA = 'SA0380000000608010167519'
const EG = 'EG380019000500000000263180002'
const grouped = (iban: string) => iban.replace(/(.{4})(?=.)/g, '$1\u00a0')
const field = (name = 'الآيبان') => screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(name) })

describe('IbanField — behaviour', () => {
  test('IB-01 README snippet: <IbanField label /> alone groups by four, upper-cases, and stores the electronic format', () => {
    const onValueChange = vi.fn()
    inScope(<IbanField label="الآيبان" onValueChange={onValueChange} />)
    const input = field()
    expect([input.dir, input.type, input.getAttribute('autocapitalize'), input.getAttribute('spellcheck')]).toEqual(['ltr', 'text', 'characters', 'false'])
    type(input, SA.toLowerCase())
    expect(input.value).toBe(grouped(SA))
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([SA])
    expect(onValueChange.mock.calls[0]![1]).toMatchObject({ status: 'valid', country: 'SA', bankCode: '80' })
    cleanup()
    inScope(<IbanField label="IBAN" defaultValue={EG} />, { language: 'en' })
    expect(field('IBAN').value).toBe(grouped(EG))
  })

  test('IB-02 Arabic-Indic and Extended digits are read; the field shows Latin ones whatever the numerals of the scope', () => {
    const onValueChange = vi.fn()
    inScope(<IbanField label="الآيبان" onValueChange={onValueChange} />, { numerals: 'arab' })
    type(field(), 'SA٠٣٨٠٠٠۰۰۰۰۶۰۸۰۱۰۱۶۷۵۱۹')
    expect([field().value, onValueChange.mock.lastCall![0]]).toEqual([grouped(SA), SA])
  })

  test('IB-03 the caret stays after the same character; Backspace and Delete beside a separator remove a character', () => {
    inScope(<IbanField label="الآيبان" defaultValue={SA} />)
    const input = field()
    act(() => input.focus())
    caretTo(input, 7) // SA03 80|00
    edit(input, '١')
    expect([input.value.slice(0, 11), input.selectionStart]).toEqual(['SA03\u00a08010\u00a00', 8])
    caretTo(input, 5) // SA03 |8010
    erase(input)
    expect([input.value.slice(0, 9), input.selectionStart]).toEqual(['SA08\u00a00100', 3])
    caretTo(input, 4) // SA08| 0100
    erase(input, 'Forward')
    expect([input.value.slice(0, 9), input.selectionStart]).toEqual(['SA08\u00a01000', 4])
  })

  test('IB-04 paste: spaces and invisible direction marks go, and never enter the value; the word IBAN in front is explained, not removed', () => {
    const onValueChange = vi.fn()
    inScope(<IbanField label="الآيبان" onValueChange={onValueChange} />)
    pasteText(field(), '\u2066SA03 8000 0000 6080 1016 7519\u2069\u200f ')
    expect([field().value, onValueChange.mock.lastCall![0]]).toEqual([grouped(SA), SA])
    cleanup()
    inScope(<IbanField label="الآيبان" />)
    pasteText(field(), `IBAN ${SA}`)
    fireEvent.blur(field())
    expect(described(field())[0]).toMatch(/^كلمة \u2066IBAN\u2069 ليست جزءًا من الرقم\./)
  })

  test('IB-05 a malformed IBAN is an error after blur with the reason in the numerals of the scope; it claims nothing about the account', () => {
    inScope(<IbanField label="الآيبان" />, { numerals: 'arab' })
    type(field(), SA.slice(0, 22))
    expect(field().hasAttribute('aria-invalid')).toBe(false)
    fireEvent.blur(field())
    expect(field().getAttribute('aria-invalid')).toBe('true')
    expect(described(field())[0]).toBe('الآيبان ناقص. آيبان \u2066SA\u2069 طوله ٢٤ خانة، والمكتوب ٢٢.')
    cleanup()
    inScope(<IbanField label="IBAN" />, { language: 'en' })
    pasteText(field('IBAN'), SA.replace('7519', '7591'))
    fireEvent.blur(field('IBAN'))
    expect(described(field('IBAN'))[0]).toContain('The check digits do not match')
    expect(described(field('IBAN'))[0]).not.toMatch(/exist/)
  })

  test('IB-06 a country without a known structure is unsupported, not invalid', () => {
    const onStatusChange = vi.fn()
    const onValueChange = vi.fn()
    inScope(<IbanField label="الآيبان" id="i" onStatusChange={onStatusChange} onValueChange={onValueChange} />)
    pasteText(field(), 'GB82WEST12345698765432')
    fireEvent.blur(field())
    expect([field().hasAttribute('aria-invalid'), document.getElementById('i')!.getAttribute('data-status'), document.querySelector("[data-slot='error']")]).toEqual([false, 'unsupported', null])
    expect(described(field())[0]).toContain('ليس في جدول هذه المكتبة')
    expect([onStatusChange.mock.calls.map((c) => c[0]), onValueChange.mock.calls]).toEqual([['unsupported'], []])
  })

  test('IB-07 required, own error, description and native validity behave as in the other fields', () => {
    const { container } = inScope(<form><IbanField label="الآيبان" required description="من تطبيق البنك." name="iban" /></form>)
    const form = container.querySelector('form')!
    fireEvent.blur(field())
    expect(described(field())).toEqual(['هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.', 'من تطبيق البنك.'])
    pasteText(field(), SA.slice(0, 10))
    expect([form.checkValidity(), field().validationMessage.startsWith('الآيبان ناقص.')]).toEqual([false, true])
    act(() => field().select())
    pasteText(field(), SA)
    expect([form.checkValidity(), new FormData(form).getAll('iban')]).toEqual([true, [SA]])
    cleanup()
    inScope(<IbanField label="الآيبان" defaultValue={SA} error="الحساب مغلق." />)
    expect([described(field()), field().getAttribute('aria-invalid')]).toEqual([['الحساب مغلق.'], 'true'])
  })

  test('IB-08 controlled: a value from outside replaces the text without an event', () => {
    const seen = vi.fn()
    let set!: (value: string | null) => void
    function Host() {
      const [value, setValue] = useState<string | null>(null)
      set = setValue
      return <IbanField label="الآيبان" value={value} onValueChange={(next) => (seen(next), setValue(next))} />
    }
    inScope(<Host />)
    act(() => set(EG))
    expect(field().value).toBe(grouped(EG))
    act(() => set(null))
    expect([field().value, seen.mock.calls]).toEqual(['', []])
  })

  test('IB-09 passthrough: ref and control attributes reach the input, className, style, id and data-* the root', () => {
    const ref = createRef<HTMLInputElement>()
    inScope(<IbanField ref={ref} label="الآيبان" id="iban" className="host" data-testid="root" autoComplete="on" aria-describedby="outside" disabled />)
    const root = screen.getByTestId('root')
    expect([ref.current === field(), root.id, root.className, field().id, field().autocomplete, field().getAttribute('aria-describedby'), field().disabled, root.hasAttribute('data-disabled')]).toEqual([true, 'iban', 'host', 'iban-control', 'on', 'outside', true, true])
  })

  test('IB-10 the hook drives a bare <input> with no hayzo component and no ExperienceScope', () => {
    const onValueChange = vi.fn()
    function Bare() {
      const iban = useIbanField({ onValueChange, locale: 'en' })
      return (
        <>
          <label {...iban.getLabelProps()}>IBAN</label>
          <input {...iban.getInputProps()} />
          {iban.errorMessage ? <p {...iban.getErrorProps()}>{iban.errorMessage}</p> : null}
        </>
      )
    }
    render(<Bare />)
    const input = screen.getByLabelText<HTMLInputElement>('IBAN')
    type(input, 'sa٠٣')
    fireEvent.blur(input)
    expect([input.value, described(input)[0]]).toEqual(['SA03', 'The IBAN is too short. A SA IBAN has 24 characters; this one has 4.'])
    type(input, SA.slice(4))
    expect([onValueChange.mock.lastCall![0], input.hasAttribute('aria-invalid')]).toEqual([SA, false])
  })
})

describe('IbanField — gates', () => {
  const Sample = () => (
    <>
      <IbanField label="الآيبان" required description="من تطبيق البنك." defaultValue={SA} error="الحساب مغلق." />
      <IbanField label="آيبان" defaultValue={EG} disabled readOnly name="x" />
    </>
  )

  test('IB-11 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['data-hz=iban-field', 'data-status=valid', 'data-invalid=', 'data-disabled=', 'data-readonly=', 'aria-invalid=true']) expect(shape, hook).toContain(hook)
  })

  test('IB-12 the recipe reads only its own tokens, they resolve everywhere and pass contrast, and the anatomy is what is rendered', () => {
    expect(layer.id).toBe('hz-components-iban-field')
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'iban-field', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    expectContrast(layer, fieldPairs('iban-field', [{ use: 'text', foreground: 'component.iban-field.placeholder', backgrounds: ['component.iban-field.background'] }]))
    expectRoomForArabic(recipe)
    const { container } = inScope(<><Sample /><IbanField label="ثالث" id="third" /></>)
    const third = document.querySelector<HTMLInputElement>('#third-control')!
    pasteText(third, 'GB82WEST12345698765432')
    fireEvent.blur(third)
    expectContractMatchesDom(IBAN_FIELD_CONTRACT, container.querySelectorAll("[data-hz='iban-field']"))
    for (const slot of IBAN_FIELD_CONTRACT.anatomy.filter((s) => s !== 'root')) expect(recipe).toContain(`[data-slot='${slot}']`)
  })
})
