// @vitest-environment jsdom
/** Independent review of TreeView. */
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { TreeView } from './index'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const rows = () => screen.getAllByRole('treeitem')
const names = () => rows().map((row) => row.querySelector("[data-slot='item-label']")!.textContent)
const toggle = (index: number) => rows()[index]!.querySelector("[data-slot='toggle']")!
const LAZY = [{ key: 'cairo', label: 'القاهرة', hasChildren: true }]

describe('TreeView — review', () => {
  test('TV-14 a branch that starts open and has its children elsewhere fetches them once, without reporting a change nobody made', async () => {
    const loadChildren = vi.fn(async () => ['مدينة نصر'])
    const onExpandedChange = vi.fn()
    inScope(<StrictMode><TreeView label="x" items={LAZY} defaultExpanded={['cairo']} loadChildren={loadChildren} onExpandedChange={onExpandedChange} /></StrictMode>)
    await act(async () => {})
    expect([names(), loadChildren.mock.calls, onExpandedChange.mock.calls]).toEqual([['القاهرة', 'مدينة نصر'], [['cairo']], []])
  })

  test('TV-15 a branch the parent opens through `expanded` fetches its children too, and a failure is not retried in a loop', async () => {
    const loadChildren = vi.fn<(key: string) => Promise<string[]>>().mockRejectedValue(new Error('offline'))
    const onExpandedChange = vi.fn()
    function Host() {
      const [expanded, setExpanded] = useState<string[]>([])
      return <><button onClick={() => setExpanded(['cairo'])}>افتح</button><TreeView label="x" items={LAZY} expanded={expanded} onExpandedChange={onExpandedChange} loadChildren={loadChildren} /></>
    }
    inScope(<Host />)
    fireEvent.click(screen.getByRole('button', { name: 'افتح' }))
    for (let i = 0; i < 5; i++) await act(async () => {})
    expect([loadChildren.mock.calls.length, onExpandedChange.mock.calls]).toEqual([1, [[[]]]])
    expect(screen.getByRole('status').textContent).toBe('تعذّر التحميل. افتحه مرة أخرى للمحاولة.')
  })

  test('TV-16 two quick presses on the arrow open and close the branch; they are not a double click on the item', () => {
    const onAction = vi.fn()
    inScope(<TreeView label="x" items={[{ key: 'a', label: 'أ', children: ['ب'] }]} onAction={onAction} />)
    fireEvent.click(toggle(0))
    fireEvent.click(toggle(0))
    fireEvent.doubleClick(toggle(0))
    expect([names(), onAction.mock.calls]).toEqual([['أ'], []])
  })

  test('TV-17 unmounting while children are on their way: the answer is dropped without a warning or a callback', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    let answer: (children: string[]) => void = () => {}
    const onExpandedChange = vi.fn()
    const { unmount } = inScope(<TreeView label="x" items={LAZY} loadChildren={() => new Promise((resolve) => (answer = resolve))} onExpandedChange={onExpandedChange} />)
    fireEvent.click(toggle(0))
    await act(async () => {})
    unmount()
    await act(async () => answer([]))
    expect([error.mock.calls.length, onExpandedChange.mock.calls]).toEqual([0, [[['cairo']]]])
  })

  test('TV-18 every item has a valid, distinct id even when keys are Arabic phrases with spaces', () => {
    inScope(<TreeView label="x" items={['المبيعات اليومية', 'المبيعات_اليومية', 'المبيعات  اليومية']} />)
    const ids = rows().map((row) => row.id)
    expect(ids.every((id) => !/\s/.test(id))).toBe(true)
    expect(new Set(ids).size).toBe(3)
  })

  test('TV-19 value → null → value in single and [] in multiple follow the parent and report nothing', () => {
    const onValueChange = vi.fn()
    function Host() {
      const [value, setValue] = useState<string | null>('a')
      return <><button onClick={() => setValue(value ? null : 'b')}>بدّل</button><TreeView label="x" items={['a', 'b']} value={value} onValueChange={onValueChange} /></>
    }
    inScope(<StrictMode><Host /></StrictMode>)
    const selected = () => rows().map((r) => r.getAttribute('aria-selected'))
    fireEvent.click(screen.getByRole('button', { name: 'بدّل' }))
    expect(selected()).toEqual(['false', 'false'])
    fireEvent.click(screen.getByRole('button', { name: 'بدّل' }))
    expect([selected(), onValueChange.mock.calls]).toEqual([['false', 'true'], []])
  })

  test('TV-20 typeahead finds a label by its number whatever digits are typed, and through tashkeel and tatweel', () => {
    inScope(<TreeView label="x" items={['بداية', '٣ فروع', 'مُحـمَّد']} />)
    act(() => rows()[0]!.focus())
    let now = 10_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    for (const digit of ['3', '۳', '٣']) {
      act(() => rows()[0]!.focus())
      now += 5000
      fireEvent.keyDown(document.activeElement!, { key: digit })
      expect(document.activeElement!.textContent, digit).toBe('٣ فروع')
    }
    now += 5000
    for (const letter of 'محمد') fireEvent.keyDown(document.activeElement!, { key: letter })
    expect(document.activeElement!.textContent).toBe('مُحـمَّد')
  })

  test('TV-21 Shift with a click or an arrow extends a multiple selection over the visible rows only, never into a closed branch', () => {
    const onValueChange = vi.fn()
    inScope(<TreeView selectionMode="multiple" label="x" items={['a', { key: 'b', label: 'b', children: ['hidden'] }, 'c', 'd']} onValueChange={onValueChange} />)
    fireEvent.click(rows()[0]!)
    fireEvent.click(rows()[2]!, { shiftKey: true })
    expect(onValueChange.mock.lastCall).toEqual([['a', 'b', 'c']])
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown', shiftKey: true })
    expect(onValueChange.mock.lastCall).toEqual([['a', 'b', 'c', 'd']])
  })
})
