// @vitest-environment jsdom
/** Independent review of PhoneField: what the builder's own tests did not ask. */
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { StrictMode, useState, type ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope as inExperience } from '../../testing'
import { erase, pasteText, type } from '../../internal/field-kit.testing'
import { PhoneField } from './index'

afterEach(cleanup)

const NB = '\u00a0'
const field = () => screen.getByRole<HTMLInputElement>('textbox')
const inScope = (ui: ReactNode, selection = {}) => inExperience(ui, { numerals: 'latn', ...selection })
const leave = () => act(() => field().blur())

describe('PhoneField — review', () => {
  test('PN-23 leaving an untouched optional field does not arm the error: the first digit typed later is not called wrong', () => {
    inScope(<PhoneField label="رقم الهاتف" />)
    act(() => field().focus())
    leave()
    type(field(), '٠')
    expect([field().hasAttribute('aria-invalid'), document.querySelector("[data-slot='error']")]).toEqual([false, null])
    leave()
    expect(field().getAttribute('aria-invalid')).toBe('true')
  })

  test('PN-24 editing a number that was right when the field was left shows no error until it is left again', () => {
    inScope(<PhoneField label="رقم الهاتف" defaultValue="+201012345678" />)
    act(() => field().focus())
    leave()
    act(() => field().focus())
    act(() => field().setSelectionRange(12, 12))
    erase(field())
    expect([field().value, field().hasAttribute('aria-invalid')]).toEqual([`010${NB}1234567`, false])
    leave()
    expect(field().getAttribute('aria-invalid')).toBe('true')
  })

  test('PN-25 the E.164 value is submitted with a form the field only refers to by `form`', () => {
    const { container } = inScope(<><form id="outer" /><PhoneField label="رقم الهاتف" name="phone" form="outer" defaultValue="+201012345678" /></>)
    expect(new FormData(container.querySelector('form')!).getAll('phone')).toEqual(['+201012345678'])
  })

  test('PN-26 StrictMode: one event per change, one status change, and nothing left on the document after unmount', () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const onValueChange = vi.fn()
    const onStatusChange = vi.fn()
    const { unmount } = inScope(<StrictMode><PhoneField label="رقم الهاتف" onValueChange={onValueChange} onStatusChange={onStatusChange} /></StrictMode>)
    type(field(), '۰۱۰۱۲۳۴۵۶۷۸')
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual(['+201012345678'])
    expect(onStatusChange.mock.calls.map((c) => c[0])).toEqual(['invalid', 'valid'])
    unmount()
    const resets = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter((c) => c[0] === 'reset').length
    expect(resets(add)).toBeGreaterThan(0)
    expect(resets(remove)).toBe(resets(add))
    vi.restoreAllMocks()
  })

  test('PN-27 null round trips: number → null → the same number again, each shown once and never emitted', () => {
    const seen = vi.fn()
    let set!: (v: string | null) => void
    function Host() {
      const [value, setValue] = useState<string | null>('+201012345678')
      set = setValue
      return <PhoneField label="رقم الهاتف" value={value} onValueChange={seen} />
    }
    inScope(<Host />)
    const shown: string[] = []
    for (const next of [null, '+201012345678', null, '', '+966512345678']) {
      act(() => set(next))
      shown.push(field().value)
    }
    expect(shown).toEqual(['', `010${NB}12345678`, '', '', `+966${NB}51${NB}234${NB}5678`])
    expect(seen).not.toHaveBeenCalled()
  })

  test('PN-28 hostile text: a long mixed-script paste, tashkeel and a lone mark neither throw nor become a number', () => {
    for (const text of ['مُحَمَّد 010 iPhone '.repeat(200), '\u064b', '٠١٠\u064e١٢٣٤٥٦٧٨x', '+'.repeat(50), '\u200f\u200f']) {
      const onValueChange = vi.fn()
      inScope(<PhoneField label="رقم الهاتف" onValueChange={onValueChange} />)
      pasteText(field(), text)
      leave()
      expect(onValueChange).not.toHaveBeenCalled()
      cleanup()
    }
  })

  test('PN-29 a draft that another region makes valid is stored when the field is left, never wiped', () => {
    const seen = vi.fn()
    function Host() {
      const [region, setRegion] = useState('EG')
      return <><PhoneField label="رقم الهاتف" region={region} name="phone" onValueChange={seen} /><button onClick={() => setRegion('SA')}>السعودية</button></>
    }
    const { container } = inScope(<form><Host /></form>)
    type(field(), '0512345678')
    leave()
    expect(field().getAttribute('aria-invalid')).toBe('true')
    fireEvent.click(screen.getByRole('button'))
    act(() => field().focus())
    leave()
    expect([field().value, seen.mock.calls.map((c) => c[0])]).toEqual([`051${NB}234${NB}5678`, ['+966512345678']])
    const status = container.querySelector("[data-hz='phone-field']")!.getAttribute('data-status')
    const stored = new FormData(container.querySelector('form')!).get('phone')
    expect([status, stored]).toEqual(['valid', '+966512345678'])
  })
})
