// @vitest-environment jsdom
/** Independent review of Pagination: attacks written by someone who did not write the component. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { inScope } from '../../testing'
import { Pagination, usePagination } from './index'

afterEach(cleanup)

const button = (name: string) => screen.getByRole('button', { name })
const jump = () => screen.getByRole<HTMLInputElement>('textbox')
const go = (value: string) => {
  fireEvent.change(jump(), { target: { value } })
  fireEvent.keyDown(jump(), { key: 'Enter' })
}

describe('Pagination — review', () => {
  test('PGN2-16 the jump field takes a pasted number with direction marks and no-break spaces, and refuses one too large to count', () => {
    const onPageChange = vi.fn()
    inScope(<Pagination total={100_000} showJump onPageChange={onPageChange} />)
    go('\u200f١٢\u00a0')
    go('\u202a۱٬۲۳۴\u202c')
    expect(onPageChange.mock.calls.map((c) => c[0])).toEqual([12, 1234])
    go('٩'.repeat(40))
    expect([onPageChange.mock.calls.length, jump().getAttribute('aria-invalid')]).toEqual([2, 'true'])
  })

  test('PGN2-17 typing in the jump field announces nothing, an empty Enter is not an error, and Enter that ends an IME composition is ignored', () => {
    const onPageChange = vi.fn()
    inScope(<Pagination total={95} showJump onPageChange={onPageChange} />)
    for (const text of ['٩', '٩٩', '٩٩٩']) fireEvent.change(jump(), { target: { value: text } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('١ إلى ٢٠ من ٩٥')
    fireEvent.change(jump(), { target: { value: '٣' } })
    fireEvent.keyDown(jump(), { key: 'Enter', isComposing: true })
    expect(onPageChange).not.toHaveBeenCalled()
    go('   ')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('PGN2-18 StrictMode, controlled page and page size: each action reports once and the parent’s pair stays consistent', () => {
    const calls: string[] = []
    function Host() {
      const [page, setPage] = useState(4)
      const [pageSize, setPageSize] = useState(20)
      return <Pagination total={95} page={page} pageSize={pageSize} pageSizes={[50]} onPageChange={(n) => (calls.push(`page ${n}`), setPage(n))} onPageSizeChange={(n) => (calls.push(`size ${n}`), setPageSize(n))} />
    }
    inScope(<StrictMode><Host /></StrictMode>)
    fireEvent.click(button('الصفحة التالية'))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '50' } })
    expect(calls).toEqual(['page 5', 'size 50', 'page 2'])
    expect(screen.getByRole('status').textContent).toBe('٥١ إلى ٩٥ من ٩٥')
  })

  test('PGN2-19 with an unknown total the jump error names only the first page, and hasNext={false} makes the current page the last', () => {
    inScope(<Pagination showJump />)
    go('0')
    expect(screen.getByRole('alert').textContent).toBe('اكتب رقم صفحة يبدأ من ١.')
    cleanup()
    const onPageChange = vi.fn()
    inScope(<Pagination showJump defaultPage={3} hasNext={false} onPageChange={onPageChange} />)
    go('٤')
    expect([screen.getByRole('alert').textContent, onPageChange.mock.calls.length]).toEqual(['اكتب رقم صفحة من ١ إلى ٣.', 0])
  })

  test('PGN2-20 the hook without a scope takes its numerals and direction from its options, independent of its language', () => {
    function Host() {
      const p = usePagination({ total: 95, defaultPage: 2, locale: 'ar-EG', numerals: 'latn', direction: 'ltr' })
      return <output>{p.rangeText}|{p.chevrons.next}|{p.getPageProps(3)['aria-label']}</output>
    }
    render(<Host />)
    expect(document.querySelector('output')!.textContent).toBe('21 إلى 40 من 95|right|صفحة 3')
  })
})
