// @vitest-environment jsdom
/** Independent review of IbanField: what the builder's own tests did not ask. */
import { act, cleanup, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { pasteText, type } from '../phone-field/field-kit.testing'
import { IbanField } from './index'

afterEach(cleanup)

const field = () => screen.getByRole<HTMLInputElement>('textbox')
const leave = () => act(() => field().blur())

describe('IbanField — review', () => {
  test('IB-13 leaving an untouched optional field does not arm the error for the first letter typed later', () => {
    inScope(<IbanField label="الآيبان" />)
    act(() => field().focus())
    leave()
    type(field(), 's')
    expect([field().value, field().hasAttribute('aria-invalid')]).toEqual(['S', false])
    leave()
    expect(field().getAttribute('aria-invalid')).toBe('true')
  })

  test('IB-14 the electronic format is submitted with a form the field only refers to by `form`', () => {
    const { container } = inScope(<><form id="outer" /><IbanField label="الآيبان" name="iban" form="outer" defaultValue="SA0380000000608010167519" /></>)
    expect(new FormData(container.querySelector('form')!).getAll('iban')).toEqual(['SA0380000000608010167519'])
  })

  test('IB-15 Extended digits, NBSP, RLM and lower case pasted in StrictMode give one event with the electronic format', () => {
    const onValueChange = vi.fn()
    inScope(<StrictMode><IbanField label="الآيبان" onValueChange={onValueChange} /></StrictMode>)
    pasteText(field(), '\u200fsa۰۳\u00a0۸۰۰۰\u00a0۰۰۰۰ ۶۰۸۰ ۱۰۱۶ ٧٥١٩\u200f')
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual(['SA0380000000608010167519'])
  })

  test('IB-16 a code quoted in a message stays in Latin digits when the scope shows Arabic-Indic ones', () => {
    inScope(<IbanField label="الآيبان" />, { numerals: 'arab' })
    pasteText(field(), `KW81${'1'.repeat(26)}`)
    leave()
    const error = document.querySelector("[data-slot='error']")!.textContent
    expect(error).toContain('الخانة ٥')
    expect(error).toContain('\u20681\u2069')
  })
})
