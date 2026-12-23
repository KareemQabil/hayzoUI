// @vitest-environment jsdom
/** Independent review of TextArea: what the builder's own tests did not ask. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { graphemeLength } from '@hayzo/arabic/text'
import { inScope } from '../../testing'
import { edit, pasteText, type } from '../phone-field/field-kit.testing'
import { TextArea, useTextArea } from './index'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const area = () => screen.getByRole<HTMLTextAreaElement>('textbox')
const LATN = { numerals: 'latn' } as const

describe('TextArea — review', () => {
  test('TA2-18 maxRows on a bare <textarea> whose line-height is the browser default (`normal`) does not collapse it', () => {
    const LINE = 18
    vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLTextAreaElement) {
      return Math.max(this.rows, this.value.split('\n').length) * LINE + 4
    })
    vi.spyOn(HTMLTextAreaElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLTextAreaElement) {
      return this.style.blockSize === 'auto' ? this.rows * LINE + 4 : 0
    })
    const real = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) =>
      el instanceof HTMLTextAreaElement ? ({ lineHeight: 'normal', paddingBlockStart: '2px', paddingBlockEnd: '2px', borderBlockStartWidth: '1px', borderBlockEndWidth: '1px', boxSizing: 'content-box', getPropertyValue: (name: string) => real(el).getPropertyValue(name) } as CSSStyleDeclaration) : real(el, pseudo),
    )
    function Bare() {
      const note = useTextArea({ autoGrow: true, rows: 2, maxRows: 4, locale: 'ar' })
      return <textarea {...note.getTextAreaProps()} />
    }
    render(<Bare />)
    const size = () => [area().style.blockSize, area().style.overflowY]
    expect(size()).toEqual([`${2 * LINE}px`, 'hidden'])
    type(area(), 'أ\nب\nج')
    expect(size()).toEqual([`${3 * LINE}px`, 'hidden'])
    type(area(), '\nد\nه')
    expect(size()).toEqual([`${4 * LINE}px`, 'auto'])
  })

  test('TA2-19 emptying a required text that was right when the field was left shows no error until it is left again', () => {
    inScope(<TextArea label="ملاحظة" required defaultValue="أ" />)
    act(() => area().focus())
    act(() => area().blur())
    act(() => area().select())
    edit(area(), '', { inputType: 'deleteContentBackward', data: null })
    expect(area().hasAttribute('aria-invalid')).toBe(false)
    fireEvent.blur(area())
    expect(area().getAttribute('aria-invalid')).toBe('true')
  })

  test('TA2-20 a very long paste of tashkeel text is cut at the limit in letters and stays fast', () => {
    const seen = vi.fn()
    inScope(<StrictMode><TextArea label="ملاحظة" maxLength={5000} onValueChange={seen} /></StrictMode>, LATN)
    const started = performance.now()
    pasteText(area(), 'مُحَمَّدٌ '.repeat(3000))
    expect([graphemeLength(area().value), seen.mock.calls.length]).toEqual([5000, 1])
    expect(performance.now() - started).toBeLessThan(5000)
  })

  test('TA2-21 the limit holds for a value with Windows line ends: a line end is one letter and nothing after it is lost', () => {
    inScope(<TextArea label="ملاحظة" maxLength={5} defaultValue={'أب\r\nجد'} />, LATN)
    act(() => area().focus())
    act(() => area().setSelectionRange(2, 2))
    type(area(), 'س')
    expect(area().value).toBe('أب\nجد')
  })

  test('TA2-22 a text replaced from outside does not leave the old warning in the live region', () => {
    let set!: (v: string | null) => void
    function Host() {
      const [value, setValue] = useState<string | null>(null)
      set = setValue
      return <TextArea label="ملاحظة" maxLength={3} value={value} onValueChange={setValue} />
    }
    inScope(<Host />, LATN)
    pasteText(area(), 'طويلة')
    expect(screen.getByRole('status').textContent).toContain('أطول من المسموح')
    act(() => set(null))
    expect(screen.getByRole('status').textContent).toBe('')
  })
})
