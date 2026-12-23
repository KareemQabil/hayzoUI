/**
 * Adversarial tests added by the independent review of @hayzo/headless/pagination.
 * Same conventions as pagination.test.ts; IDs continue from PGN-26.
 */
import { describe, expect, test } from 'vitest'
import {
  PaginationUsageError,
  describePagination,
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

const picture = (items: readonly PageItem[]): string =>
  items.map((item) => (item.type === 'ellipsis' ? `…(${item.from}-${String(item.to)})` : item.current ? `[${item.page}]` : String(item.page))).join(' ')

const codeOf = (run: () => unknown): string | undefined => {
  try {
    run()
  } catch (error) {
    return error instanceof PaginationUsageError ? error.code : `not typed: ${String(error)}`
  }
  return undefined
}

describe('pagination — review: page numbers from the outside world', () => {
  test('PGN-27 a page number beyond exact integers (a URL parameter) is clamped and answered at once, total known or not', () => {
    const started = performance.now()
    for (const page of [1e17, 1e20, 1e300, Number.MAX_VALUE, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 2]) {
      const known = paginate({ page, total: 95 })
      expect(known.page).toBe(5)

      const unknown = paginate({ page })
      expect(Number.isSafeInteger(unknown.page), String(page)).toBe(true)
      expect(Number.isSafeInteger(unknown.offset + unknown.pageSize)).toBe(true)
      expect(unknown.items.length).toBeLessThanOrEqual(8)
      expect(unknown.items.filter((item) => item.type === 'page' && item.current)).toHaveLength(1)
      expect(unknown.label).toMatchObject({ kind: 'rows', from: unknown.offset + 1 })

      const last = paginate({ page, hasNext: false, rowsOnPage: 3 })
      expect(last.label).toEqual({ kind: 'rows', from: last.offset + 1, to: last.offset + 3, total: null, totalKind: 'unknown' })
    }
    expect(performance.now() - started).toBeLessThan(1000)
  })

  test('PGN-28 the reducer keeps an unknown-total page countable too: goTo and next stop at the last exact page', () => {
    const far = paginationReducer({ page: 1, pageSize: 20 }, { type: 'goTo', page: 1e300 })
    expect(Number.isSafeInteger(far.page * far.pageSize)).toBe(true)
    expect(paginationReducer(far, { type: 'next' })).toBe(far)
    expect(paginationReducer(far, { type: 'sync' })).toBe(far)
    expect(paginate(far).page).toBe(far.page)
    // Shrinking the page size keeps the first row; growing it back stays countable.
    const smaller = paginationReducer(far, { type: 'setPageSize', pageSize: 1 })
    expect(Number.isSafeInteger(smaller.page)).toBe(true)
    expect(paginate(smaller).offset).toBeLessThanOrEqual(Number.MAX_SAFE_INTEGER)
  })

  test('PGN-29 a total or page size beyond exact integers is a typed error, never a hang or a RangeError', () => {
    expect(codeOf(() => paginate({ total: 1e300 }))).toBe('INVALID_TOTAL')
    expect(codeOf(() => paginate({ total: Number.MAX_SAFE_INTEGER + 2 }))).toBe('INVALID_TOTAL')
    expect(codeOf(() => paginate({ total: Number.POSITIVE_INFINITY }))).toBe('INVALID_TOTAL')
    expect(codeOf(() => paginate({ total: 10, pageSize: 1e300 }))).toBe('INVALID_PAGE_SIZE')
    expect(codeOf(() => paginationReducer({ page: 1, pageSize: 20 }, { type: 'sync' }, { total: 2 ** 60 }))).toBe('INVALID_TOTAL')
    // The largest exact total works, one row a page, and its far end is reachable.
    const edge = paginate({ page: Number.MAX_SAFE_INTEGER, total: Number.MAX_SAFE_INTEGER, pageSize: 1 })
    expect(edge.page).toBe(Number.MAX_SAFE_INTEGER)
    expect(edge.label).toMatchObject({ from: Number.MAX_SAFE_INTEGER, to: Number.MAX_SAFE_INTEGER })
    expect(edge.canNext).toBe(false)
    expect(edge.items).toHaveLength(7)
  })

  test('PGN-30 rowsOnPage that is not a number counts as not given; more rows than the page size are cut to the page size', () => {
    expect(paginate({ page: 2, hasNext: false, rowsOnPage: Number.NaN }).label).toEqual({ kind: 'rows', from: 21, to: null, total: null, totalKind: 'unknown' })
    expect(paginate({ page: 2, hasNext: true, rowsOnPage: Number.POSITIVE_INFINITY }).label).toMatchObject({ from: 21, to: 40 })
    expect(paginate({ page: 2, hasNext: false, rowsOnPage: 500 }).label).toMatchObject({ from: 21, to: 40 })
    expect(paginate({ page: 2, hasNext: false, rowsOnPage: 7.9 }).label).toMatchObject({ from: 21, to: 27 })
    expect(paginate({ page: 2, hasNext: false, rowsOnPage: -4 }).label).toEqual({ kind: 'empty' })
    // With a known total the hint is ignored: the total decides.
    expect(paginate({ page: 5, total: 95, rowsOnPage: 3 }).label).toMatchObject({ from: 81, to: 95 })
  })
})

describe('pagination — review: wording and direction', () => {
  test('PGN-31 no label ever puts an ASCII space between two digit groups, in either numeral system or language', () => {
    const random = mulberry32(0x9a63)
    const digit = '[0-9\u0660-\u0669]'
    const risky = new RegExp(`${digit} ${digit}`)
    for (let i = 0; i < 300; i++) {
      const total = Math.floor(random() * 5_000_000_000)
      const pageSize = 1 + Math.floor(random() * 5000)
      const page = 1 + Math.floor(random() * Math.ceil(total / pageSize + 1))
      const model = paginate({ page, total, pageSize, totalIsEstimate: random() < 0.3 })
      for (const language of ['ar', 'en'] as const) {
        for (const numerals of ['arab', 'latn'] as const) {
          const text = describePagination(model, { language, numerals })
          for (const sentence of [text.range, text.page, text.pageButton(model.page, true), text.pageButton(model.pageCount ?? 1, false)]) {
            expect(risky.test(sentence), sentence).toBe(false)
            // Arabic-Indic output holds no ASCII digit and the other way round.
            expect(numerals === 'arab' ? /[0-9]/.test(sentence) : /[\u0660-\u0669]/.test(sentence), sentence).toBe(false)
          }
        }
      }
    }
  })

  test('PGN-32 the model has no direction: only the arrow shortcuts mirror, and they mirror exactly', () => {
    const swap: Record<string, string> = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'ArrowUp', 'PageDown', 'a', 'ا']) {
      expect(paginationKeyAction({ key }, { dir: 'rtl' }), key).toEqual(paginationKeyAction({ key: swap[key] ?? key }, { dir: 'ltr' }))
    }
    // RTL: the arrow pointing left (toward inline-end) is "next".
    let state: PaginationState = { page: 3, pageSize: 10 }
    state = paginationReducer(state, paginationKeyAction({ key: 'ArrowLeft' }, { dir: 'rtl' })!, { total: 95 })
    expect(state.page).toBe(4)
    state = paginationReducer(state, paginationKeyAction({ key: 'ArrowRight' }, { dir: 'rtl' })!, { total: 95 })
    expect(state.page).toBe(3)
  })
})

describe('pagination — review: unknown totals and repetition', () => {
  test('PGN-33 seed 0x9a64, 600 cases: with an unknown total the items cover 1…last known page once, in order, open-ended only when more may follow', () => {
    const random = mulberry32(0x9a64)
    for (let i = 0; i < 600; i++) {
      const page = 1 + Math.floor(random() * (random() < 0.5 ? 12 : 5000))
      const hasNext = random() < 0.7
      const siblings = Math.floor(random() * 4)
      const boundaries = Math.floor(random() * 4)
      const model = paginate({ page, hasNext, siblings, boundaries, pageSize: 1 + Math.floor(random() * 100) })
      const context = `${page} ${String(hasNext)} s${siblings} b${boundaries}: ${picture(model.items)}`
      const lastKnown = hasNext ? page + 1 : page

      let expected = 1
      model.items.forEach((item, index) => {
        if (item.type === 'page') {
          expect(item.page, context).toBe(expected)
          expect(item.current).toBe(item.page === page)
          expected += 1
          return
        }
        expect(item.from, context).toBe(expected)
        if (item.to === null) {
          // Only the final item may be open-ended.
          expect(index, context).toBe(model.items.length - 1)
          expect(hasNext).toBe(true)
          expected = Number.POSITIVE_INFINITY
          return
        }
        expect(item.to - item.from, context).toBeGreaterThanOrEqual(1) // a gap never hides a single page
        expected = item.to + 1
      })
      if (hasNext) expect(model.items.at(-1), context).toEqual({ type: 'ellipsis', from: lastKnown + 1, to: null })
      else expect(expected, context).toBe(lastKnown + 1)
      expect(model.items.filter((item) => item.type === 'page' && item.current), context).toHaveLength(1)
      expect([model.canNext, model.nextPage]).toEqual([hasNext, hasNext ? page + 1 : null])
      expect(model.pageCount).toBeNull()
    }
  })

  test('PGN-34 repeating an action that cannot move returns the same state object every time', () => {
    const ctx = { total: 95 }
    const first: PaginationState = { page: 1, pageSize: 20 }
    const last: PaginationState = { page: 5, pageSize: 20 }
    for (let i = 0; i < 3; i++) {
      expect(paginationReducer(first, { type: 'prev' }, ctx)).toBe(first)
      expect(paginationReducer(first, { type: 'first' }, ctx)).toBe(first)
      expect(paginationReducer(first, { type: 'goTo', page: -7 }, ctx)).toBe(first)
      expect(paginationReducer(first, { type: 'goTo', page: Number.NaN }, ctx)).toBe(first)
      expect(paginationReducer(last, { type: 'next' }, ctx)).toBe(last)
      expect(paginationReducer(last, { type: 'last' }, ctx)).toBe(last)
      expect(paginationReducer(last, { type: 'goTo', page: 99 }, ctx)).toBe(last)
      expect(paginationReducer(last, { type: 'setPageSize', pageSize: 20 }, ctx)).toBe(last)
      expect(paginationReducer(last, { type: 'sync' }, ctx)).toBe(last)
    }
    // A change of size and back returns to the page that holds the same first row.
    const wide = paginationReducer(last, { type: 'setPageSize', pageSize: 40 }, ctx)
    expect(wide).toEqual({ page: 3, pageSize: 40 })
    expect(paginationReducer(wide, { type: 'setPageSize', pageSize: 20 }, ctx)).toEqual(last)
  })
})
