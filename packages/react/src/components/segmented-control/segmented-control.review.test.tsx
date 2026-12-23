// @vitest-environment jsdom
/** Independent review of SegmentedControl. */
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { SegmentedControl } from './index'

afterEach(cleanup)

const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
const chosen = () => screen.getAllByRole<HTMLInputElement>('radio').filter((r) => r.checked).map((r) => r.value)

describe('SegmentedControl — review', () => {
  test('SG-12 autoFocus reaches the chosen segment, the one Tab would enter', () => {
    inScope(<SegmentedControl autoFocus label="الفترة" options={['يوم', 'أسبوع', 'شهر']} defaultValue="أسبوع" />)
    expect(document.activeElement).toBe(radio('أسبوع'))
  })

  test('SG-13 StrictMode, value → null → value: nothing is reported for the parent’s changes and the radios follow', () => {
    const onValueChange = vi.fn()
    function Host() {
      const [value, setValue] = useState<string | null>('a')
      return <><button onClick={() => setValue(null)}>امسح</button><SegmentedControl label="x" options={['a', 'b']} value={value} onValueChange={(next) => (onValueChange(next), setValue(next))} /></>
    }
    inScope(<StrictMode><Host /></StrictMode>)
    fireEvent.click(screen.getByRole('button', { name: 'امسح' }))
    expect([chosen(), onValueChange.mock.calls.length]).toEqual([[], 0])
    fireEvent.click(radio('a'))
    expect([chosen(), onValueChange.mock.calls]).toEqual([['a'], [['a']]])
  })

  test('SG-14 two controls with the same options on one page do not share a radio group', () => {
    inScope(<><SegmentedControl label="أ" options={['x', 'y']} /><SegmentedControl label="ب" options={['x', 'y']} defaultValue="y" /></>)
    fireEvent.click(screen.getAllByRole('radio', { name: 'y' })[0]!)
    expect(chosen()).toEqual(['y', 'y'])
    fireEvent.click(screen.getAllByRole('radio', { name: 'x' })[1]!)
    expect(chosen()).toEqual(['y', 'x'])
  })
})
