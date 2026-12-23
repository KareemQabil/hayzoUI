// @vitest-environment jsdom
/** Independent review of SearchField: what the builder's own tests did not ask. */
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { type } from '../../internal/field-kit.testing'
import { SearchField } from './index'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const field = () => screen.getByRole<HTMLInputElement>('searchbox')
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

describe('SearchField — review', () => {
  let set!: (v: string | null) => void
  function Host({ onSearch, tidy = (v) => v }: { onSearch: (q: string | null) => void; tidy?: (v: string | null) => string | null }) {
    const [value, setValue] = useState<string | null>(null)
    set = setValue
    return <SearchField label="بحث" value={value} onValueChange={(next) => setValue(tidy(next))} onSearch={(q) => onSearch(q)} />
  }

  test('SF-15 a query cleared from outside while a search waits is not searched for', () => {
    const onSearch = vi.fn()
    inScope(<Host onSearch={onSearch} />)
    type(field(), 'قهوة')
    act(() => set(null))
    wait(1000)
    expect([field().value, onSearch.mock.calls]).toEqual(['', []])
  })

  test('SF-16 after a query is cleared from outside, typing the same query searches again', () => {
    const onSearch = vi.fn()
    inScope(<Host onSearch={onSearch} />)
    type(field(), 'قهوة')
    wait(300)
    act(() => set(null))
    type(field(), 'قهوة')
    wait(300)
    expect(onSearch.mock.calls).toEqual([['قهوة'], ['قهوة']])
  })

  test('SF-17 a parent that rewrites the query is searched with what it shows', () => {
    const onSearch = vi.fn()
    inScope(<Host onSearch={onSearch} tidy={(v) => v?.trimStart().toLowerCase() || null} />)
    type(field(), ' Shai')
    wait(300)
    expect([field().value, onSearch.mock.calls]).toEqual(['shai', [['shai']]])
  })

  test('SF-18 a count that changes with every letter (a list filtered in place) is said once typing pauses, not per letter', () => {
    const items = ['شاي', 'شاي أحمر', 'شاورما', 'قهوة']
    function Filter() {
      const [query, setQuery] = useState<string | null>(null)
      return <SearchField label="بحث" value={query} onValueChange={setQuery} resultCount={items.filter((i) => i.includes(query ?? '')).length} />
    }
    inScope(<Filter />, { numerals: 'latn' })
    const said = [screen.getByRole('status').textContent]
    for (const char of 'شاي ') {
      type(field(), char)
      said.push(screen.getByRole('status').textContent)
    }
    expect(new Set(said)).toEqual(new Set(['4 نتائج']))
    wait(300)
    expect(screen.getByRole('status').textContent).toBe('نتيجة واحدة')
    fireEvent.keyDown(field(), { key: 'Escape' })
    expect(screen.getByRole('status').textContent).toBe('4 نتائج')
  })

  test('SF-19 the Escape that cleared the query never reaches a host overlay; an Escape on an empty field does', () => {
    const heard = vi.fn()
    // A host overlay of another library may not look at defaultPrevented.
    document.addEventListener('keydown', heard)
    inScope(<SearchField label="بحث" defaultValue="شاي" />)
    fireEvent.keyDown(field(), { key: 'Escape' })
    expect([field().value, heard.mock.calls.length]).toEqual(['', 0])
    fireEvent.keyDown(field(), { key: 'Escape' })
    expect(heard).toHaveBeenCalledTimes(1)
    document.removeEventListener('keydown', heard)
  })
})
