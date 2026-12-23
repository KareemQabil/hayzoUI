// @vitest-environment jsdom
/** Independent review of OtpField: what the builder's own tests did not ask. */
import { act, cleanup, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { edit } from '../phone-field/field-kit.testing'
import { OtpField, useOtpField } from './index'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const cells = () => screen.getAllByRole<HTMLInputElement>('textbox')
const shown = () => cells().map((cell) => cell.value || '_').join('')
const typeCode = (text: string) => [...text].forEach((char) => edit(document.activeElement as HTMLInputElement, char))
const errorText = () => document.querySelector("[data-slot='error']")?.textContent
const LATN = { numerals: 'latn' } as const

describe('OtpField — review', () => {
  test('OT-17 leaving an untouched optional code does not arm the error: the first digit typed later is not called too short', () => {
    inScope(<OtpField label="رمز" />, LATN)
    act(() => cells()[0]!.focus())
    act(() => cells()[0]!.blur())
    act(() => cells()[0]!.focus())
    typeCode('1')
    expect(errorText()).toBeUndefined()
    act(() => (document.activeElement as HTMLElement).blur())
    expect(errorText()).toContain('أقل طول مقبول')
  })

  test('OT-18 going to another window to read the code is not leaving the field: no error is waiting on return', () => {
    inScope(<OtpField label="رمز" required />, LATN)
    act(() => cells()[0]!.focus())
    // What a browser does when the window loses focus: `blur` is dispatched, the element stays document.activeElement.
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    act(() => void cells()[0]!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null })))
    expect(document.activeElement).toBe(cells()[0])
    expect(errorText()).toBeUndefined()
    vi.restoreAllMocks()
    act(() => cells()[0]!.blur())
    expect(errorText()).toContain('مطلوب')
  })

  test('OT-19 a callback ref that returns a cleanup gets the cleanup called, not null', () => {
    const cleaned = vi.fn()
    const seen: unknown[] = []
    const ref = (node: HTMLInputElement | null) => {
      seen.push(node === null ? null : 'node')
      return cleaned
    }
    const { unmount } = inScope(<OtpField label="رمز" ref={ref} />)
    unmount()
    expect([seen, cleaned.mock.calls.length]).toEqual([['node'], 1])
  })

  test('OT-20 StrictMode, a changing length and rapid input keep one event per code', () => {
    const onComplete = vi.fn()
    let setLength!: (n: number) => void
    function Host() {
      const [length, set] = useState(6)
      setLength = set
      return <OtpField label="رمز" length={length} onComplete={onComplete} />
    }
    inScope(<StrictMode><Host /></StrictMode>, LATN)
    act(() => cells()[0]!.focus())
    act(() => typeCode('٤٨۲'))
    act(() => setLength(4))
    expect([shown(), onComplete.mock.calls]).toEqual(['482_', []])
    typeCode('۹')
    expect([shown(), onComplete.mock.calls]).toEqual(['4829', [['4829']]])
  })

  test('OT-21 one Tab stop also when the code is complete, disabled cells included, in the hook without a label prop', () => {
    function Bare() {
      const otp = useOtpField({ defaultValue: '123456', locale: 'ar' })
      return <div {...otp.getGroupProps()}>{otp.cells.map((c) => <input key={c.index} {...otp.getInputProps(c.index)} />)}</div>
    }
    inScope(<Bare />, LATN)
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1)
  })
})
