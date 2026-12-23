// @vitest-environment jsdom
/** Independent review of Accordion. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { Accordion, useAccordion } from './index'

afterEach(cleanup)

const open = () => screen.getAllByRole('button').filter((b) => b.getAttribute('aria-expanded') === 'true').map((b) => b.textContent)

describe('Accordion — review', () => {
  test('AC-11 two sections toggled in one handler both open: the second toggle does not undo the first', () => {
    const onValueChange = vi.fn()
    function Host() {
      const { toggle, getTriggerProps } = useAccordion({ items: ['a', 'b', 'c'], multiple: true, onValueChange })
      return <>{['a', 'b', 'c'].map((k) => <button key={k} {...getTriggerProps(k)}>{k}</button>)}<i data-testid="both" onClick={() => (toggle('a'), toggle('b'))} /></>
    }
    render(<Host />)
    fireEvent.click(screen.getByTestId('both'))
    expect([open(), onValueChange.mock.calls]).toEqual([['a', 'b'], [[['a']], [['a', 'b']]]])
  })

  test('AC-12 StrictMode and a controlled parent: one report per press, and a value that names no section opens nothing', () => {
    const seen = vi.fn()
    function Host() {
      const [value, setValue] = useState<string | null>('غير موجود')
      return <Accordion items={[{ value: 'a', label: 'أ', content: '١' }, { value: 'b', label: 'ب', content: '٢' }]} value={value} onValueChange={(next) => (seen(next), setValue(next))} />
    }
    inScope(<StrictMode><Host /></StrictMode>)
    expect(open()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'أ' }))
    fireEvent.click(screen.getByRole('button', { name: 'أ' }))
    expect(seen.mock.calls).toEqual([['a'], [null]])
  })

  test('AC-14 a parent that says no is asked the same thing again at the next press, not the opposite', () => {
    const onValueChange = vi.fn()
    inScope(<Accordion value="a" onValueChange={onValueChange} items={[{ value: 'a', label: 'أ', content: '١' }, { value: 'b', label: 'ب', content: '٢' }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'ب' }))
    fireEvent.click(screen.getByRole('button', { name: 'ب' }))
    expect([onValueChange.mock.calls, open()]).toEqual([[['b'], ['b']], ['أ']])
  })

  test('AC-13 sections that arrive or leave keep the open one open and the arrows skip what left', () => {
    let set: (n: string[]) => void = () => {}
    function Host() {
      const [keys, setKeys] = useState(['a', 'b', 'c'])
      set = setKeys
      return <Accordion defaultValue="c" items={keys.map((value) => ({ value, label: value, content: value }))} />
    }
    inScope(<Host />)
    act(() => set(['x', 'c']))
    expect(open()).toEqual(['c'])
    screen.getByRole('button', { name: 'c' }).focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(document.activeElement!.textContent).toBe('x')
  })
})
