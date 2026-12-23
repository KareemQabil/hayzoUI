// @vitest-environment jsdom
import { act, cleanup, render, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { useControllableState } from './controllable'

afterEach(cleanup)

describe('useControllableState', () => {
  test('UCS-01 uncontrolled: set updates the value and reports it with its details', () => {
    const onValueChange = vi.fn()
    const { result } = renderHook(() => useControllableState<string | null, { reason: string }>(undefined, null, onValueChange))
    expect(result.current[0]).toBeNull()
    act(() => result.current[1]('أحمد', { reason: 'input' }))
    expect(result.current[0]).toBe('أحمد')
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('أحمد', { reason: 'input' })
  })

  test('UCS-02 never emits when the next value is Object.is-equal to the current one (uncontrolled and controlled)', () => {
    const onValueChange = vi.fn()
    const uncontrolled = renderHook(() => useControllableState<number>(undefined, 3, onValueChange))
    act(() => uncontrolled.result.current[1](3, undefined))
    expect(onValueChange).not.toHaveBeenCalled()

    const controlled = renderHook(({ value }) => useControllableState<string | null>(value, 'x', onValueChange), { initialProps: { value: null as string | null } })
    act(() => controlled.result.current[1](null, undefined))
    expect(onValueChange).not.toHaveBeenCalled()
    act(() => controlled.result.current[1]('a', undefined))
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('a', undefined)
  })

  test('UCS-03 Object.is semantics: NaN equals NaN (no emit); 0 and -0 differ; a new object with equal content is a change', () => {
    const onValueChange = vi.fn()
    const nan = renderHook(() => useControllableState<number>(undefined, NaN, onValueChange))
    act(() => nan.result.current[1](NaN, undefined))
    expect(onValueChange).not.toHaveBeenCalled()
    const zero = renderHook(() => useControllableState<number>(undefined, 0, onValueChange))
    act(() => zero.result.current[1](-0, undefined))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    const list = renderHook(() => useControllableState<readonly string[]>(undefined, [], onValueChange))
    act(() => list.result.current[1]([], undefined))
    expect(onValueChange).toHaveBeenCalledTimes(2)
  })

  test('UCS-04 uncontrolled: two equal sets in the same tick emit once; a different one emits again', () => {
    const onValueChange = vi.fn()
    const { result } = renderHook(() => useControllableState<string>(undefined, 'a', onValueChange))
    act(() => {
      const set = result.current[1]
      set('b', undefined)
      set('b', undefined)
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    act(() => result.current[1]('a', undefined))
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(result.current[0]).toBe('a')
  })

  test('UCS-05 controlled: the value follows the owner only, null is a controlled value, and a prop change never emits', () => {
    const onValueChange = vi.fn()
    const { result, rerender } = renderHook(({ value }) => useControllableState<string | null>(value, 'default', onValueChange), { initialProps: { value: null as string | null } })
    expect(result.current[0]).toBeNull() // null is controlled: the default is not used
    act(() => result.current[1]('typed', undefined))
    expect(result.current[0]).toBeNull() // the owner did not accept it
    expect(onValueChange).toHaveBeenCalledTimes(1)
    rerender({ value: 'from-owner' })
    expect(result.current[0]).toBe('from-owner')
    expect(onValueChange).toHaveBeenCalledTimes(1)
  })

  test('UCS-06 the latest onValueChange is called even when it changes identity between renders', () => {
    const seen: string[] = []
    function Probe() {
      const [tag, setTag] = useState('first')
      const [, set] = useControllableState<number>(undefined, 0, (next) => seen.push(`${tag}:${next}`))
      return (
        <button
          onClick={() => {
            set(seen.length + 1, undefined)
            setTag('second')
          }}
        />
      )
    }
    const { container } = render(<Probe />)
    const button = container.querySelector('button')!
    act(() => button.click())
    act(() => button.click())
    expect(seen).toEqual(['first:1', 'second:2'])
  })
})
