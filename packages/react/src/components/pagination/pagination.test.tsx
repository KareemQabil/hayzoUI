// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { reorderVisual, resolveLevels } from '@hayzo/arabic/bidi'
import { PAGE, checkContrast } from '@hayzo/styles'
import { layer } from '@hayzo/styles/components/pagination'
import { safeLineHeight } from '@hayzo/styles/typography'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { PAGINATION_CONTRACT, Pagination, usePagination, type PaginationProps } from './index'

afterEach(cleanup)

const recipe = readStyles('@hayzo/styles/components/pagination/pagination.css')
const EN = { language: 'en' } as const
const button = (name: string) => screen.getByRole('button', { name })
const range = () => screen.getByRole('status').textContent
const shown = (container: Element) => [...container.querySelectorAll("[data-slot='page'], [data-slot='ellipsis']")].map((el) => el.textContent)

describe('Pagination — behaviour', () => {
  test('PGN2-01 README snippet: <Pagination total={95} /> is a named landmark with Arabic-Indic pages and the row range', () => {
    const { container } = inScope(<Pagination total={95} />)
    expect(screen.getByRole('navigation', { name: 'التنقل بين الصفحات' })).toBe(container.querySelector("[data-hz='pagination']"))
    expect(shown(container)).toEqual(['١', '٢', '٣', '٤', '٥'])
    expect(range()).toBe('١ إلى ٢٠ من ٩٥')
    expect(button('صفحة ١').getAttribute('aria-current')).toBe('page')
    cleanup()
    inScope(<Pagination total={1240} defaultPage={2} />, EN)
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeTruthy()
    expect(range()).toBe('21 to 40 of 1,240')
  })

  test('PGN2-02 the range reads from–to in both paragraph directions: no dash, no ASCII space between digit groups', () => {
    inScope(<Pagination total={1240} defaultPage={52} />)
    const text = range()!
    expect(text).toBe('١\u202f٠٢١ إلى ١\u202f٠٤٠ من ١\u202f٢٤٠')
    // On screen, right to left: the first row number, then «إلى», then the last one.
    expect(reorderVisual(text, resolveLevels(text, 'rtl')).text).toMatch(/١\u202f٢٤٠.*١\u202f٠٤٠.*١\u202f٠٢١$/)
    expect(text).not.toMatch(/[-–—]/)
  })

  test('PGN2-03 previous and next are logical and their chevrons mirror: in RTL next points left', () => {
    const point = (slot: string) => document.querySelector(`[data-slot='${slot}'] path`)!.getAttribute('d')
    inScope(<Pagination total={95} defaultPage={2} />)
    const rtl = [point('previous'), point('next')]
    fireEvent.click(button('الصفحة التالية'))
    expect(button('صفحة ٣').getAttribute('aria-current')).toBe('page')
    cleanup()
    inScope(<Pagination total={95} defaultPage={2} />, EN)
    expect([point('next'), point('previous')]).toEqual(rtl)
    fireEvent.click(button('Next page'))
    expect(button('Page 3').getAttribute('aria-current')).toBe('page')
  })

  test('PGN2-04 onPageChange carries the reason and the offset, is not called for the current page, and an end stays focusable but does nothing', () => {
    const onPageChange = vi.fn()
    inScope(<Pagination total={95} onPageChange={onPageChange} />)
    const previous = button('الصفحة السابقة')
    expect([previous.getAttribute('aria-disabled'), previous.hasAttribute('disabled')]).toEqual(['true', false])
    fireEvent.click(previous)
    fireEvent.click(button('صفحة ١'))
    expect(onPageChange).not.toHaveBeenCalled()
    fireEvent.click(button('صفحة ٥'))
    expect(onPageChange.mock.calls).toEqual([[5, { reason: 'page', pageSize: 20, offset: 80 }]])
    expect(range()).toBe('٨١ إلى ٩٥ من ٩٥')
  })

  test('PGN2-05 controlled: the parent decides; a page beyond a shrunken total is shown as the last one without a callback', () => {
    const onPageChange = vi.fn()
    const { container } = inScope(<Pagination total={95} page={2} onPageChange={onPageChange} />)
    fireEvent.click(button('صفحة ٤'))
    expect(onPageChange).toHaveBeenCalledTimes(1)
    expect(button('صفحة ٢').getAttribute('aria-current')).toBe('page')
    cleanup()
    onPageChange.mockClear()
    inScope(<Pagination total={30} page={9} onPageChange={onPageChange} />)
    expect(button('صفحة ٢').getAttribute('aria-current')).toBe('page')
    expect(onPageChange).not.toHaveBeenCalled()
    expect(container).toBeTruthy()
  })

  test('PGN2-06 page size: options in the display numerals, plain numbers as values, and the first visible row stays on screen', () => {
    const onPageChange = vi.fn()
    const onPageSizeChange = vi.fn()
    inScope(<Pagination total={200} defaultPage={3} pageSizes={[10, 50]} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />)
    const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'عدد الصفوف في الصفحة' })
    expect([...select.options].map((o) => [o.textContent, o.value])).toEqual([['١٠', '10'], ['٢٠', '20'], ['٥٠', '50']]) // the current size is always there
    fireEvent.change(select, { target: { value: '10' } })
    expect(onPageSizeChange.mock.calls).toEqual([[10, { page: 5, offset: 40 }]])
    expect(onPageChange.mock.calls).toEqual([[5, { reason: 'page-size', pageSize: 10, offset: 40 }]])
    expect(range()).toBe('٤١ إلى ٥٠ من ٢٠٠')
  })

  test('PGN2-07 jump field: any digit system, on Enter only; an impossible page is refused with the possible range, never corrected', () => {
    const onPageChange = vi.fn()
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    inScope(<form onSubmit={onSubmit}><Pagination total={1000} showJump onPageChange={onPageChange} /></form>)
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'الانتقال إلى صفحة' })
    const go = (value: string) => {
      fireEvent.change(field, { target: { value } })
      return fireEvent.keyDown(field, { key: 'Enter' })
    }
    for (const [typed, page] of [['٢٠', 20], ['۲۱', 21], ['22', 22]] as const) {
      expect(go(typed), 'Enter must not send the form').toBe(false)
      expect(onPageChange.mock.lastCall![0]).toBe(page)
      expect(field.value).toBe('')
    }
    for (const wrong of ['٥١', '0', '-3', '٢٫٥', 'عشرة']) {
      go(wrong)
      expect(screen.getByRole('alert').textContent, wrong).toBe('اكتب رقم صفحة من ١ إلى ٥٠.')
      expect([field.value, field.getAttribute('aria-invalid'), field.getAttribute('aria-describedby')]).toEqual([wrong, 'true', screen.getByRole('alert').id])
    }
    expect(onPageChange).toHaveBeenCalledTimes(3)
    fireEvent.change(field, { target: { value: '٥' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('PGN2-08 unknown total: pages up to the next one and an open gap; hasNext={false} ends it; empty says so', () => {
    const { container } = inScope(<Pagination defaultPage={3} />)
    expect(shown(container)).toEqual(['١', '٢', '٣', '٤', '…'])
    expect(range()).toBe('٤١ إلى ٦٠')
    cleanup()
    inScope(<Pagination defaultPage={3} hasNext={false} rowsOnPage={7} />)
    expect(range()).toBe('٤١ إلى ٤٧')
    expect(button('الصفحة التالية').getAttribute('aria-disabled')).toBe('true')
    cleanup()
    inScope(<Pagination total={0} />)
    expect(range()).toBe('لا توجد نتائج')
  })

  test('PGN2-09 getPageHref makes links: ASCII digits in the address, modified clicks are left to the browser, an end has no address but keeps its tab stop', () => {
    const onPageChange = vi.fn()
    inScope(<Pagination total={95} getPageHref={(page) => `#p=${page}`} onPageChange={onPageChange} />)
    const third = screen.getByRole('link', { name: 'صفحة ٣' })
    expect(third.getAttribute('href')).toBe('#p=3')
    fireEvent.click(third, { ctrlKey: true })
    expect(onPageChange).not.toHaveBeenCalled()
    fireEvent.click(third)
    expect(onPageChange.mock.lastCall![0]).toBe(3)
    cleanup()
    inScope(<Pagination total={95} getPageHref={(page) => `#p=${page}`} />)
    const previous = screen.getByRole('link', { name: 'الصفحة السابقة' })
    expect([previous.hasAttribute('href'), previous.tabIndex, previous.getAttribute('aria-disabled')]).toEqual([false, 0, 'true'])
  })

  test('PGN2-10 focus stays on the pressed page while the window of pages moves around it', () => {
    inScope(<Pagination total={1000} defaultPage={5} />)
    const seven = button('صفحة ٦')
    seven.focus()
    fireEvent.click(seven)
    expect(document.activeElement).toBe(button('صفحة ٦'))
    expect(document.activeElement).toBe(seven)
  })

  test('PGN2-11 usePagination drives a bare <input> and bare buttons without hayzo components or a scope', () => {
    const seen = vi.fn()
    function Host({ locale }: { locale?: string }) {
      const [page, setPage] = useState(1)
      const pages = usePagination({ total: 95, page, onPageChange: (next) => (seen(next), setPage(next)), locale })
      return <><button {...pages.getNextProps()}>›</button><input {...pages.getJumpInputProps()} aria-label="jump" /><output>{pages.positionText}</output></>
    }
    const { rerender } = render(<Host />)
    fireEvent.click(button('الصفحة التالية'))
    const field = screen.getByLabelText('jump')
    fireEvent.change(field, { target: { value: '٤' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(seen.mock.calls).toEqual([[2], [4]])
    expect(document.querySelector('output')!.textContent).toBe('صفحة ٤ من ٥')
    rerender(<Host locale="en-US" />)
    expect(document.querySelector('output')!.textContent).toBe('Page 4 of 5')
  })

  test('PGN2-12 compact, disabled, loading, labels and root passthrough', () => {
    const ref = createRef<HTMLElement>()
    const onPageChange = vi.fn()
    const { container } = inScope(<Pagination ref={ref} id="p" className="c" data-testid="x" aria-label="صفحات الطلبات" compact disabled loading showRange={false} total={95} onPageChange={onPageChange} labels={{ next: 'التالي' }} />)
    const root = screen.getByRole('navigation', { name: 'صفحات الطلبات' })
    expect(ref.current).toBe(root)
    expect([root.id, root.className, root.getAttribute('data-testid'), root.getAttribute('aria-busy'), root.hasAttribute('dir'), root.hasAttribute('total')]).toEqual(['p', 'c', 'x', 'true', false, false])
    expect(container.querySelector("[data-slot='position']")!.textContent).toBe('صفحة ١ من ٥')
    fireEvent.click(button('التالي'))
    expect(onPageChange).not.toHaveBeenCalled()
  })
})

describe('Pagination — gates', () => {
  const Sample = (props: PaginationProps) => <><Pagination total={1000} defaultPage={9} pageSizes={[20, 50]} showJump {...props} /><Pagination compact disabled total={95} /><Pagination total={95} getPageHref={(n) => `#${n}`} loading size="lg" /></>

  test('PGN2-13 identical behaviour DOM in every experience selection; the anatomy is what is rendered', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expectIdenticalBehaviorDom(<Sample />)
    const { container } = inScope(<Sample />)
    const field = screen.getByRole('textbox')
    fireEvent.change(field, { target: { value: 'س' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expectContractMatchesDom(PAGINATION_CONTRACT, container.querySelectorAll("[data-hz='pagination']"))
    for (const slot of PAGINATION_CONTRACT.anatomy.slice(1)) expect(recipe, slot).toContain(`[data-slot='${slot}']`)
  })

  test('PGN2-14 the recipe reads exactly its own tokens, they resolve and name their owner in every selection, and its colours pass contrast in light and dark', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    expect(expectRecipeReadsOnlyOwnTokens(recipe, 'pagination', layer)).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const c = 'component.pagination'
    const pairs = [
      { use: 'text', foreground: `${c}.foreground`, backgrounds: [...PAGE, `${c}.background-hover`, `${c}.field-background`] },
      { use: 'text', foreground: `${c}.muted`, backgrounds: [...PAGE] },
      { use: 'text', foreground: `${c}.on-accent`, backgrounds: [`${c}.accent`] },
      { use: 'text', foreground: `${c}.error-color`, backgrounds: [...PAGE] },
      { use: 'ui', foreground: `${c}.accent`, backgrounds: [...PAGE] },
      { use: 'ui', foreground: `${c}.field-border-color`, backgrounds: [...PAGE] },
      { use: 'ui', foreground: `${c}.focus-color`, backgrounds: [...PAGE] },
    ] as const
    for (const { selection, variables } of resolveWithComponentLayer(layer)) expect(checkContrast(variables, 'minimum', pairs).failures, JSON.stringify(selection)).toEqual([])
    expect(recipe).not.toMatch(/\b(left|right)\b(?!:)|letter-spacing/)
  })

  test('PGN2-15 the whole navigation family leaves room for Arabic: every line height is safe for the three typefaces and nothing clips the block axis', () => {
    const fonts = ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro'] as const
    const single = Math.max(...fonts.map((font) => safeLineHeight(font)))
    const wrapping = Math.max(...fonts.map((font) => safeLineHeight(font, { lines: 'multi', tashkeel: 'sparse' })))
    expect([single <= 1.75, wrapping <= 1.92]).toEqual([true, true])
    for (const name of ['pagination', 'breadcrumb', 'accordion', 'segmented-control', 'stepper', 'slider', 'tree-view']) {
      const css = readStyles(`@hayzo/styles/components/${name}/${name}.css`)
      // 1 is the digit in a step's round marker, which is taller than any digit and clips nothing.
      expect([...css.matchAll(/line-height: ([\d.]+)/g)].map((m) => m[1]).filter((value) => !['1.75', '1.92', ...(name === 'stepper' ? ['1'] : [])].includes(value!)), name).toEqual([])
      expect(css, name).not.toMatch(/overflow(-y|-block)?: *(hidden|clip)|line-clamp/)
    }
  })
})
