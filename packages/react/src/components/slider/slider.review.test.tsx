// @vitest-environment jsdom
/** Independent review of Slider and RangeSlider. */
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { ExperienceScope } from '../../platform/experience'
import { inScope } from '../../testing'
import { RangeSlider, Slider } from './index'

afterEach(cleanup)

const thumbs = () => screen.getAllByRole<HTMLInputElement>('slider').map((i) => i.value)
const track = () => {
  const el = document.querySelector<HTMLElement>("[data-slot='track']")!
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200, right: 200, bottom: 200, x: 0, y: 0, toJSON: () => ({}) })
  return el
}
const pointer = (type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', x: number, pointerId = 1) => {
  const el = track()
  const event = createEvent[type](el, { button: 0 })
  Object.defineProperties(event, { clientX: { value: x }, clientY: { value: 0 }, button: { value: 0 }, pointerId: { value: pointerId } })
  fireEvent(el, event)
}

describe('Slider — review', () => {
  test('SLD-17 a slider that becomes disabled or read-only in the middle of a drag stops following the pointer', () => {
    for (const state of [{ disabled: true }, { readOnly: true }]) {
      const onValueChange = vi.fn()
      const ui = (props = {}) => <ExperienceScope selection={{ language: 'en' }}><Slider label="x" onValueChange={onValueChange} {...props} /></ExperienceScope>
      const { rerender } = render(ui())
      pointer('pointerDown', 50)
      rerender(ui(state))
      pointer('pointerMove', 150)
      expect([thumbs(), onValueChange.mock.calls], JSON.stringify(state)).toEqual([['25'], [[25]]])
      pointer('pointerUp', 150)
      rerender(ui())
      pointer('pointerMove', 180)
      expect(thumbs()).toEqual(['25'])
      cleanup()
    }
  })

  test('SLD-18 a second finger neither moves the thumb the first one holds nor ends its drag', () => {
    const onValueCommit = vi.fn()
    inScope(<RangeSlider label="x" defaultValue={[20, 80]} onValueCommit={onValueCommit} />, { language: 'en' })
    pointer('pointerDown', 40, 1)
    pointer('pointerDown', 180, 2)
    pointer('pointerMove', 190, 2)
    expect(thumbs()).toEqual(['20', '80'])
    pointer('pointerUp', 190, 2)
    pointer('pointerMove', 60, 1)
    pointer('pointerUp', 60, 1)
    expect([thumbs(), onValueCommit.mock.calls]).toEqual([['30', '80'], [[[30, 80]]]])
  })

  test('SLD-22 a drag whose release was never seen (its capture is gone) does not lock the slider: the next finger takes over', () => {
    inScope(<Slider label="x" />, { language: 'en' })
    pointer('pointerDown', 40, 1)
    Object.assign(track(), { hasPointerCapture: () => false })
    pointer('pointerDown', 100, 2)
    pointer('pointerMove', 120, 2)
    expect(thumbs()).toEqual(['60'])
  })

  test('SLD-19 StrictMode and a parent that follows: rapid keys add up, each press commits once, a cancelled drag commits once', () => {
    const onValueCommit = vi.fn()
    function Host() {
      const [value, setValue] = useState(0)
      return <Slider label="x" value={value} onValueChange={setValue} onValueCommit={onValueCommit} />
    }
    inScope(<StrictMode><Host /></StrictMode>)
    for (let i = 0; i < 5; i++) fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' })
    expect([thumbs(), onValueCommit.mock.calls]).toEqual([['5'], [[1], [2], [3], [4], [5]]])
    pointer('pointerDown', 100)
    pointer('pointerCancel', 100)
    fireEvent.blur(screen.getByRole('slider'))
    expect(onValueCommit).toHaveBeenCalledTimes(6)
  })

  test('SLD-20 unmounting in the middle of a drag neither commits nor throws, and leaves the page clean', () => {
    const onValueCommit = vi.fn()
    const { unmount } = inScope(<Slider label="x" onValueCommit={onValueCommit} />)
    pointer('pointerDown', 100)
    unmount()
    fireEvent.pointerMove(document.body)
    fireEvent.pointerUp(document.body)
    expect([onValueCommit.mock.calls.length, document.body.getAttribute('style')]).toEqual([0, null])
  })

  test('SLD-21 the shown and announced value keeps every digit of a fine step, in the display numerals', () => {
    inScope(<Slider label="x" min={0} max={1} step={0.0001} defaultValue={0.1235} />)
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('٠٫١٢٣٥')
    cleanup()
    inScope(<Slider label="x" min={-10} max={10} defaultValue={-5} />)
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toMatch(/٥/)
  })
})
