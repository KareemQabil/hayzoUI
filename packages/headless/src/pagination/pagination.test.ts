import { describe, expect, test } from 'vitest'
import {
  INITIAL_PAGINATION,
  PaginationUsageError,
  describePagination,
  pageChevron,
  pageCountOf,
  paginate,
  paginationKeyAction,
  paginationReducer,
  type PageItem,
  type PaginationState,
} from './index'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Compact picture of the items: page numbers, the current one in brackets, gaps as '…'. */
const picture = (items: readonly PageItem[]): string =>
  items.map((item) => (item.type === 'ellipsis' ? '…' : item.current ? `[${item.page}]` : String(item.page))).join(' ')

const NNBSP = '\u202f'

describe('pagination — smallest usage', () => {
  test('PGN-01 the README snippet: one call gives the buttons, the availability and an Arabic label', () => {
    const model = paginate({ total: 95 }) // page 1, 20 rows a page

    expect(model.pageCount).toBe(5)
    expect(model.items.map((item) => (item.type === 'page' ? item.page : '…'))).toEqual([1, 2, 3, 4, 5])
    expect([model.canPrev, model.canNext]).toEqual([false, true])
    expect(describePagination(model).range).toBe('١ إلى ٢٠ من ٩٥')
  })
})

describe('pagination — page items and ellipses', () => {
  test('PGN-02 few pages are all shown, with no gap', () => {
    expect(picture(paginate({ total: 140, page: 4 }).items)).toBe('1 2 3 [4] 5 6 7')
  })

  test('PGN-03 many pages: first, last, the current page and one sibling each side, gaps elsewhere', () => {
    expect(picture(paginate({ total: 1000, page: 25 }).items)).toBe('1 … 24 [25] 26 … 50')
  })

  test('PGN-04 near the start or the end the window slides so the number of slots stays constant', () => {
    expect(picture(paginate({ total: 1000, page: 1 }).items)).toBe('[1] 2 3 4 5 … 50')
    expect(picture(paginate({ total: 1000, page: 3 }).items)).toBe('1 2 [3] 4 5 … 50')
    expect(picture(paginate({ total: 1000, page: 50 }).items)).toBe('1 … 46 47 48 49 [50]')
    for (let page = 1; page <= 50; page++) expect(paginate({ total: 1000, page }).items).toHaveLength(7)
  })

  test('PGN-05 a gap never hides exactly one page: that page is shown instead', () => {
    // Page 4 of 50: a gap between 1 and 3 would hide only page 2.
    expect(picture(paginate({ total: 1000, page: 4 }).items)).toBe('1 2 3 [4] 5 … 50')
    expect(picture(paginate({ total: 1000, page: 47 }).items)).toBe('1 … 46 [47] 48 49 50')
  })

  test('PGN-06 sibling and boundary counts widen the window; an ellipsis reports the pages it hides', () => {
    const model = paginate({ total: 2000, page: 50, siblings: 2, boundaries: 2 })
    expect(picture(model.items)).toBe('1 2 … 48 49 [50] 51 52 … 99 100')
    expect(model.items.filter((item) => item.type === 'ellipsis')).toEqual([
      { type: 'ellipsis', from: 3, to: 47 },
      { type: 'ellipsis', from: 53, to: 98 },
    ])
  })

  test('PGN-07 zero boundaries and zero siblings still show the current page between two gaps', () => {
    expect(picture(paginate({ total: 200, page: 5, siblings: 0, boundaries: 0 }).items)).toBe('… [5] …')
    expect(picture(paginate({ total: 200, page: 1, siblings: 0, boundaries: 0 }).items)).toBe('[1] 2 …')
    expect(picture(paginate({ total: 200, page: 10, siblings: 0, boundaries: 0 }).items)).toBe('… 9 [10]')
  })

  test('PGN-08 seed 0x9a61, 800 cases: items are complete, ordered, constant in number and never hide a lone page', () => {
    const random = mulberry32(0x9a61)
    for (let i = 0; i < 800; i++) {
      const pageSize = 1 + Math.floor(random() * 50)
      const total = Math.floor(random() * 5000)
      const siblings = Math.floor(random() * 4)
      const boundaries = Math.floor(random() * 4)
      const count = pageCountOf(total, pageSize)
      const page = 1 + Math.floor(random() * count)
      const { items } = paginate({ total, pageSize, page, siblings, boundaries })
      const where = `total=${total} size=${pageSize} page=${page} s=${siblings} b=${boundaries}`

      expect(items.length, where).toBe(Math.min(count, 2 * boundaries + 2 * siblings + 3))
      // Pages and gaps together cover 1…count exactly once, in order.
      let expected = 1
      for (const item of items) {
        if (item.type === 'page') {
          expect(item.page, where).toBe(expected)
          expect(item.current, where).toBe(item.page === page)
          expected += 1
        } else {
          expect(item.from, where).toBe(expected)
          expect(item.to! - item.from + 1, where).toBeGreaterThanOrEqual(2)
          expected = item.to! + 1
        }
      }
      expect(expected - 1, where).toBe(count)
      const pages = new Set(items.flatMap((item) => (item.type === 'page' ? [item.page] : [])))
      for (let p = 1; p <= Math.min(boundaries, count); p++) expect(pages.has(p), where).toBe(true)
      for (let p = Math.max(1, count - boundaries + 1); p <= count; p++) expect(pages.has(p), where).toBe(true)
      for (let p = Math.max(1, page - siblings); p <= Math.min(count, page + siblings); p++) expect(pages.has(p), where).toBe(true)
    }
  })
})

describe('pagination — rows, totals and labels', () => {
  test('PGN-09 the row range of a full page and of the short last page', () => {
    expect(paginate({ total: 95, page: 2 }).label).toEqual({ kind: 'rows', from: 21, to: 40, total: 95, totalKind: 'exact' })
    expect(paginate({ total: 95, page: 5 }).label).toEqual({ kind: 'rows', from: 81, to: 95, total: 95, totalKind: 'exact' })
    expect(paginate({ total: 95, page: 5 }).offset).toBe(80)
  })

  test('PGN-10 an empty result is one empty page with an explicit empty label', () => {
    const model = paginate({ total: 0 })
    expect(model).toMatchObject({ page: 1, pageCount: 1, canPrev: false, canNext: false, label: { kind: 'empty' } })
    expect(describePagination(model).range).toBe('لا توجد نتائج')
    expect(describePagination(model, { language: 'en' }).range).toBe('No results')
  })

  test('PGN-11 an out-of-range page is clamped in the model; NaN and fractions become whole pages', () => {
    expect(paginate({ total: 95, page: 99 }).page).toBe(5)
    expect(paginate({ total: 95, page: -3 }).page).toBe(1)
    expect(paginate({ total: 95, page: Number.NaN }).page).toBe(1)
    expect(paginate({ total: 95, page: 2.9 }).page).toBe(2)
  })

  test('PGN-12 an estimated total is labelled as an estimate in both languages', () => {
    const model = paginate({ total: 12400, totalIsEstimate: true, page: 3 })
    expect(model.totalKind).toBe('estimated')
    expect(describePagination(model).range).toBe(`٤١ إلى ٦٠ من نحو ١٢${NNBSP}٤٠٠`)
    expect(describePagination(model).page).toBe('صفحة ٣ من نحو ٦٢٠')
    expect(describePagination(model, { language: 'en' }).range).toBe('41 to 60 of about 12,400')
  })

  test('PGN-13 unknown total: no page count, next is available until the server says otherwise, open gap at the end', () => {
    const model = paginate({ page: 3 })
    expect(model).toMatchObject({ pageCount: null, total: null, totalKind: 'unknown', canNext: true, nextPage: 4 })
    expect(picture(model.items)).toBe('1 2 [3] 4 …')
    expect(model.items[model.items.length - 1]).toEqual({ type: 'ellipsis', from: 5, to: null })
    expect(describePagination(model).range).toBe('٤١ إلى ٦٠')
    expect(describePagination(model).page).toBe('صفحة ٣')
  })

  test('PGN-14 unknown total, last page: next is unavailable and the row range uses the rows actually on the page', () => {
    const last = paginate({ page: 3, hasNext: false, rowsOnPage: 7 })
    expect(last).toMatchObject({ canNext: false, nextPage: null })
    expect(picture(last.items)).toBe('1 2 [3]')
    expect(last.label).toEqual({ kind: 'rows', from: 41, to: 47, total: null, totalKind: 'unknown' })
    // Without rowsOnPage the end of the last page is not known, and the label says so instead of guessing.
    const unknownEnd = paginate({ page: 3, hasNext: false })
    expect(unknownEnd.label).toEqual({ kind: 'rows', from: 41, to: null, total: null, totalKind: 'unknown' })
    expect(describePagination(unknownEnd).range).toBe('ابتداءً من ٤١')
    expect(paginate({ page: 3, hasNext: false, rowsOnPage: 0 }).label).toEqual({ kind: 'empty' })
  })

  test('PGN-15 the label is numbers; the default formatter writes them in Arabic-Indic or Latin digits on request', () => {
    const model = paginate({ total: 1240, page: 2 })
    expect(describePagination(model).range).toBe(`٢١ إلى ٤٠ من ١${NNBSP}٢٤٠`)
    expect(describePagination(model, { numerals: 'latn' }).range).toBe('21 إلى 40 من 1,240')
    expect(describePagination(model, { language: 'en', numerals: 'arab' }).range).toBe(`٢١ to ٤٠ of ١${NNBSP}٢٤٠`)
    // No ASCII space or dash sits between two digit groups, so bidi cannot reorder them.
    expect(describePagination(model).range).not.toMatch(/[٠-٩][ -][٠-٩]/)
  })

  test('PGN-16 button and landmark wording has Arabic and English defaults', () => {
    const ar = describePagination(paginate({ total: 95, page: 2 }))
    expect(ar.pageButton(2, true)).toBe('صفحة ٢، الصفحة الحالية')
    expect(ar.pageButton(3, false)).toBe('صفحة ٣')
    expect([ar.previous, ar.next, ar.navigation]).toEqual(['الصفحة السابقة', 'الصفحة التالية', 'التنقل بين الصفحات'])
    expect(ar.page).toBe('صفحة ٢ من ٥')
    const en = describePagination(paginate({ total: 95, page: 2 }), { language: 'en' })
    expect([en.previous, en.next, en.page, en.pageButton(2, true)]).toEqual(['Previous page', 'Next page', 'Page 2 of 5', 'Page 2, current page'])
  })

  test('PGN-17 a single-row page is written as one number, not a range', () => {
    expect(describePagination(paginate({ total: 41, page: 3 })).range).toBe('٤١ من ٤١')
  })
})

describe('pagination — reducer', () => {
  const at = (page: number, pageSize = 20): PaginationState => ({ page, pageSize })

  test('PGN-18 next and prev stop at the ends and return the same object when nothing changes', () => {
    const ctx = { total: 95 }
    expect(paginationReducer(INITIAL_PAGINATION, { type: 'next' }, ctx)).toEqual(at(2))
    const last = at(5)
    expect(paginationReducer(last, { type: 'next' }, ctx)).toBe(last)
    expect(paginationReducer(INITIAL_PAGINATION, { type: 'prev' }, ctx)).toBe(INITIAL_PAGINATION)
    expect(paginationReducer(at(3), { type: 'first' }, ctx)).toEqual(at(1))
    expect(paginationReducer(at(3), { type: 'last' }, ctx)).toEqual(at(5))
    expect(paginationReducer(at(3), { type: 'goTo', page: 99 }, ctx)).toEqual(at(5))
  })

  test('PGN-19 changing the page size keeps the first visible row on screen', () => {
    // Page 3 at 20 rows starts at row 41 (index 40). At 50 rows that row is on page 1; at 10 rows on page 5.
    expect(paginationReducer(at(3, 20), { type: 'setPageSize', pageSize: 50 }, { total: 500 })).toEqual(at(1, 50))
    expect(paginationReducer(at(3, 20), { type: 'setPageSize', pageSize: 10 }, { total: 500 })).toEqual(at(5, 10))
    expect(paginationReducer(at(3, 20), { type: 'setPageSize', pageSize: 20 }, { total: 500 })).toEqual(at(3, 20))
    expect(paginationReducer(at(7, 20), { type: 'setPageSize', pageSize: 7 })).toEqual(at(18, 7)) // unknown total
  })

  test('PGN-20 sync clamps the page after the total shrinks', () => {
    expect(paginationReducer(at(5), { type: 'sync' }, { total: 30 })).toEqual(at(2))
    const fine = at(2)
    expect(paginationReducer(fine, { type: 'sync' }, { total: 30 })).toBe(fine)
  })

  test('PGN-21 unknown total: next follows hasNext, last has nowhere to go, goTo cannot jump past a known end', () => {
    expect(paginationReducer(at(3), { type: 'next' })).toEqual(at(4))
    const end = at(3)
    expect(paginationReducer(end, { type: 'next' }, { hasNext: false })).toBe(end)
    expect(paginationReducer(end, { type: 'last' })).toBe(end)
    expect(paginationReducer(end, { type: 'goTo', page: 9 }, { hasNext: false })).toBe(end)
    expect(paginationReducer(end, { type: 'goTo', page: 2 }, { hasNext: false })).toEqual(at(2))
  })

  test('PGN-22 seed 0x9a62, 1000 steps: the reducer and the model agree with slicing a real array of rows', () => {
    const random = mulberry32(0x9a62)
    let total = 137
    let rows = Array.from({ length: total }, (_, i) => i)
    let state: PaginationState = { page: 1, pageSize: 10 }
    // Naive model: the index of the first row on screen.
    let first = 0
    const sizes = [1, 3, 7, 10, 20, 25, 50, 100]
    for (let step = 0; step < 1000; step++) {
      const roll = random()
      const size = state.pageSize
      const lastStart = total === 0 ? 0 : Math.floor((total - 1) / size) * size
      if (roll < 0.3) {
        state = paginationReducer(state, { type: 'next' }, { total })
        first = Math.min(first + size, lastStart)
      } else if (roll < 0.55) {
        state = paginationReducer(state, { type: 'prev' }, { total })
        first = Math.max(0, first - size)
      } else if (roll < 0.75) {
        const next = sizes[Math.floor(random() * sizes.length)]!
        state = paginationReducer(state, { type: 'setPageSize', pageSize: next }, { total })
        first = Math.floor(first / next) * next
      } else if (roll < 0.85) {
        const page = 1 + Math.floor(random() * 30)
        state = paginationReducer(state, { type: 'goTo', page }, { total })
        first = Math.min((page - 1) * size, lastStart)
      } else {
        total = Math.floor(random() * 300)
        rows = Array.from({ length: total }, (_, i) => i)
        state = paginationReducer(state, { type: 'sync' }, { total })
        const newLastStart = total === 0 ? 0 : Math.floor((total - 1) / size) * size
        first = Math.min(first, newLastStart)
      }
      const model = paginate({ ...state, total })
      const visible = rows.slice(first, first + state.pageSize)
      expect(model.offset, `step ${step}`).toBe(first)
      if (visible.length === 0) expect(model.label).toEqual({ kind: 'empty' })
      else expect(model.label).toMatchObject({ from: visible[0]! + 1, to: visible[visible.length - 1]! + 1, total })
      expect(model.page).toBe(state.page)
    }
  })
})

describe('pagination — direction and errors', () => {
  test('PGN-23 RTL: the next chevron points left and the previous one right; LTR is the opposite', () => {
    expect([pageChevron('next', 'rtl'), pageChevron('prev', 'rtl')]).toEqual(['left', 'right'])
    expect([pageChevron('next', 'ltr'), pageChevron('prev', 'ltr')]).toEqual(['right', 'left'])
  })

  test('PGN-24 optional arrow shortcuts mirror in RTL; Home and End do not; modified keys are not ours', () => {
    expect(paginationKeyAction({ key: 'ArrowLeft' }, { dir: 'rtl' })).toEqual({ type: 'next' })
    expect(paginationKeyAction({ key: 'ArrowRight' }, { dir: 'rtl' })).toEqual({ type: 'prev' })
    expect(paginationKeyAction({ key: 'ArrowLeft' }, { dir: 'ltr' })).toEqual({ type: 'prev' })
    expect(paginationKeyAction({ key: 'ArrowRight' }, { dir: 'ltr' })).toEqual({ type: 'next' })
    for (const dir of ['ltr', 'rtl'] as const) {
      expect(paginationKeyAction({ key: 'Home' }, { dir })).toEqual({ type: 'first' })
      expect(paginationKeyAction({ key: 'End' }, { dir })).toEqual({ type: 'last' })
    }
    expect(paginationKeyAction({ key: 'ArrowLeft', alt: true }, { dir: 'rtl' })).toBeNull()
    expect(paginationKeyAction({ key: 'ArrowDown' }, { dir: 'rtl' })).toBeNull()
  })

  test('PGN-25 developer mistakes throw a typed error that carries a code and a fix', () => {
    const codeOf = (run: () => unknown): string => {
      try {
        run()
      } catch (error) {
        expect(error).toBeInstanceOf(PaginationUsageError)
        expect((error as PaginationUsageError).fix.length).toBeGreaterThan(0)
        return (error as PaginationUsageError).code
      }
      return 'no error'
    }
    expect(codeOf(() => paginate({ total: 10, pageSize: 0 }))).toBe('INVALID_PAGE_SIZE')
    expect(codeOf(() => paginate({ total: 10, pageSize: 2.5 }))).toBe('INVALID_PAGE_SIZE')
    expect(codeOf(() => paginate({ total: -1 }))).toBe('INVALID_TOTAL')
    expect(codeOf(() => paginate({ total: 10, siblings: -1 }))).toBe('INVALID_COUNT')
    expect(codeOf(() => paginationReducer({ page: 1, pageSize: 20 }, { type: 'setPageSize', pageSize: Number.NaN }))).toBe('INVALID_PAGE_SIZE')
  })

  test('PGN-26 budget: 20,000 models of a million-row table in well under two seconds', () => {
    const started = performance.now()
    let checksum = 0
    for (let page = 1; page <= 20000; page++) checksum += paginate({ total: 1_000_000, page, pageSize: 25 }).items.length
    expect(checksum).toBe(20000 * 7)
    expect(performance.now() - started).toBeLessThan(2000)
  })
})
