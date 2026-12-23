/**
 * @hayzo/headless/pagination — the page model behind a pagination control.
 *
 * `paginate({ page, pageSize, total })` answers everything a control draws: which page buttons and where the
 * ellipses go, whether previous / next are available, which rows are on screen, and a label model made of
 * numbers (the binding formats them in the display numerals; `describePagination` is a ready formatter).
 *
 * Pure: no DOM, no state of its own. `paginationReducer` moves a `{ page, pageSize }` pair.
 * Previous / next are logical: "next" is the later page, whatever side of the screen it is drawn on.
 *
 * See README.md. Evidence level: unit-verified only.
 */
import { formatCount, type DisplayNumerals } from '@hayzo/arabic'
import type { KeyInput } from '../keyboard/index'
import type { Dir } from '../types'

export type { Dir, DisplayNumerals, KeyInput }

export const DEFAULT_PAGE_SIZE = 20
export const DEFAULT_SIBLING_COUNT = 1
export const DEFAULT_BOUNDARY_COUNT = 1

export type PaginationErrorCode = 'INVALID_PAGE_SIZE' | 'INVALID_TOTAL' | 'INVALID_COUNT'

/** Thrown for developer mistakes only (a page size of 0, a negative total). Never for navigation. */
export class PaginationUsageError extends Error {
  readonly code: PaginationErrorCode
  readonly fix: string
  constructor(code: PaginationErrorCode, problem: string, fix: string) {
    super(`[hayzo/pagination:${code}] ${problem} Fix: ${fix}`)
    this.name = 'PaginationUsageError'
    this.code = code
    this.fix = fix
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

export interface PaginationState {
  /** 1-based. */
  readonly page: number
  readonly pageSize: number
}

export interface PaginationInput {
  /** 1-based. Default 1. Out-of-range pages are clamped in the model (the state is not rewritten). */
  page?: number
  /** Default 20. */
  pageSize?: number
  /** Number of rows. `null` (or omitted) = unknown: the server did not say. */
  total?: number | null
  /** True when `total` is an estimate (a planner's row estimate, a capped count). */
  totalIsEstimate?: boolean
  /** Unknown totals only: whether a later page exists. Omitted = assume it does. */
  hasNext?: boolean
  /** Unknown totals only: how many rows the current page actually holds (for the row range label). */
  rowsOnPage?: number
  /** Pages shown on each side of the current page. Default 1. */
  siblings?: number
  /** Pages always shown at each end. Default 1. */
  boundaries?: number
}

export type PageItem =
  | { type: 'page'; page: number; current: boolean }
  /** A gap. `from`…`to` are the hidden pages; `to` is null for the open end of an unknown total. */
  | { type: 'ellipsis'; from: number; to: number | null }

export type TotalKind = 'exact' | 'estimated' | 'unknown'

/** Numbers only. The binding turns them into words and display numerals. */
export type PaginationLabel =
  | { kind: 'empty' }
  /**
   * Rows `from`…`to` (1-based, inclusive) of `total` (null when unknown). `to` is null only on the last page of
   * an unknown total when `rowsOnPage` was not given: the page starts at `from` and its end is not known.
   */
  | { kind: 'rows'; from: number; to: number | null; total: number | null; totalKind: TotalKind }

export interface PaginationModel {
  /** The effective page after clamping. */
  page: number
  pageSize: number
  /** null when the total is unknown. */
  pageCount: number | null
  total: number | null
  totalKind: TotalKind
  items: readonly PageItem[]
  canPrev: boolean
  canNext: boolean
  prevPage: number | null
  nextPage: number | null
  /** 0-based index of the first row of the page (the offset to ask the server for). */
  offset: number
  label: PaginationLabel
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function checkedPageSize(pageSize: number | undefined): number {
  if (pageSize === undefined) return DEFAULT_PAGE_SIZE
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) {
    throw new PaginationUsageError('INVALID_PAGE_SIZE', `pageSize must be a whole number ≥ 1, got ${String(pageSize)}.`, 'pass a positive integer such as 20.')
  }
  return pageSize
}

function checkedTotal(total: number | null | undefined): number | null {
  if (total === undefined || total === null) return null
  // Beyond 2^53 whole numbers are no longer exact: page arithmetic on them would loop or lie.
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new PaginationUsageError('INVALID_TOTAL', `total must be a whole number from 0 to Number.MAX_SAFE_INTEGER, or null, got ${String(total)}.`, 'pass the row count, or null when the server does not report one.')
  }
  return total
}

function checkedCount(name: 'siblings' | 'boundaries', value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback
  if (!Number.isInteger(value) || value < 0) {
    throw new PaginationUsageError('INVALID_COUNT', `${name} must be a whole number ≥ 0, got ${String(value)}.`, `pass ${name}: 0, 1 or 2.`)
  }
  return value
}

/**
 * A page number from loose input: NaN and non-finite become 1, fractions are truncated, minimum 1, and never
 * beyond what whole-number arithmetic can count exactly (a page number often arrives straight from a URL).
 */
function wholePage(page: number | undefined): number {
  if (page === undefined || !Number.isFinite(page)) return 1
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.trunc(page)))
}

/** Unknown totals: the last page whose rows (and the page after it) still have exact row numbers. */
function lastCountablePage(pageSize: number): number {
  return Math.max(1, Math.floor(Number.MAX_SAFE_INTEGER / pageSize) - 1)
}

// ---------------------------------------------------------------------------
// Page items
// ---------------------------------------------------------------------------

/**
 * The page numbers to show for `count` pages, with -1 standing for a gap.
 * Always first and last `boundaries` pages, the current page with `siblings` on each side, and a constant
 * number of slots (2·boundaries + 2·siblings + 3) once there are more pages than slots, so the control does
 * not change width while paging. A gap never hides a single page: that page is shown instead.
 */
function pageSlots(page: number, count: number, siblings: number, boundaries: number): number[] {
  const range = (from: number, to: number): number[] => {
    const out: number[] = []
    for (let p = from; p <= to; p++) out.push(p)
    return out
  }
  if (count <= 2 * boundaries + 2 * siblings + 3) return range(1, count)
  const start = range(1, Math.min(boundaries, count))
  const end = range(Math.max(count - boundaries + 1, boundaries + 1), count)
  const firstOfEnd = end[0] ?? count + 1
  const windowStart = Math.max(Math.min(page - siblings, count - boundaries - 2 * siblings - 1), boundaries + 2)
  const windowEnd = Math.min(Math.max(page + siblings, boundaries + 2 * siblings + 2), firstOfEnd - 2)
  const out = [...start]
  if (windowStart > boundaries + 2) out.push(-1)
  else if (boundaries + 1 < count - boundaries) out.push(boundaries + 1)
  out.push(...range(windowStart, windowEnd))
  if (windowEnd < count - boundaries - 1) out.push(-1)
  else if (count - boundaries > boundaries) out.push(count - boundaries)
  out.push(...end)
  return out
}

/** `lastPage` closes a gap that ends the list (boundaries = 0); null leaves it open (unknown total). */
function toItems(slots: readonly number[], page: number, lastPage: number | null): PageItem[] {
  const items: PageItem[] = []
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]!
    if (slot !== -1) {
      items.push({ type: 'page', page: slot, current: slot === page })
      continue
    }
    const before = slots[i - 1] ?? 0
    const after = slots[i + 1]
    items.push({ type: 'ellipsis', from: before + 1, to: after === undefined ? lastPage : after - 1 })
  }
  return items
}

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

/** Number of pages for a known total. An empty result still has one (empty) page. */
export function pageCountOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

/** Everything a pagination control draws. `paginate({ total: 95 })` is page 1 of 5 at 20 rows a page. */
export function paginate(input: PaginationInput = {}): PaginationModel {
  const pageSize = checkedPageSize(input.pageSize)
  const total = checkedTotal(input.total)
  const siblings = checkedCount('siblings', input.siblings, DEFAULT_SIBLING_COUNT)
  const boundaries = checkedCount('boundaries', input.boundaries, DEFAULT_BOUNDARY_COUNT)
  const requested = wholePage(input.page)

  if (total !== null) {
    const pageCount = pageCountOf(total, pageSize)
    const page = Math.min(requested, pageCount)
    const offset = (page - 1) * pageSize
    const totalKind: TotalKind = input.totalIsEstimate === true ? 'estimated' : 'exact'
    const from = offset + 1
    const to = Math.min(offset + pageSize, total)
    return {
      page,
      pageSize,
      pageCount,
      total,
      totalKind,
      items: toItems(pageSlots(page, pageCount, siblings, boundaries), page, pageCount),
      canPrev: page > 1,
      canNext: page < pageCount,
      prevPage: page > 1 ? page - 1 : null,
      nextPage: page < pageCount ? page + 1 : null,
      offset,
      label: total === 0 ? { kind: 'empty' } : { kind: 'rows', from, to, total, totalKind },
    }
  }

  // Unknown total: pages up to the current one are certain; beyond it only "there is more" is known.
  const page = Math.min(requested, lastCountablePage(pageSize))
  const more = input.hasNext !== false
  const known = more ? page + 1 : page
  const slots = pageSlots(page, known, siblings, boundaries)
  if (more) slots.push(-1)
  const offset = (page - 1) * pageSize
  // A row count that is not a number is treated as not given; a page never holds more rows than its size.
  const given = input.rowsOnPage !== undefined && Number.isFinite(input.rowsOnPage)
  const rows = given ? Math.min(pageSize, Math.max(0, Math.trunc(input.rowsOnPage as number))) : more ? pageSize : null
  let label: PaginationLabel
  if (rows === 0) label = { kind: 'empty' }
  else label = { kind: 'rows', from: offset + 1, to: rows === null ? null : offset + rows, total: null, totalKind: 'unknown' }
  return {
    page,
    pageSize,
    pageCount: null,
    total: null,
    totalKind: 'unknown',
    items: toItems(slots, page, more ? null : page),
    canPrev: page > 1,
    canNext: more,
    prevPage: page > 1 ? page - 1 : null,
    nextPage: more ? page + 1 : null,
    offset,
    label,
  }
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export type PaginationAction =
  | { type: 'goTo'; page: number }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'first' }
  /** Known totals only; with an unknown total there is no last page to go to. */
  | { type: 'last' }
  /** Keeps the first visible row on screen: the new page is the one that contains it. */
  | { type: 'setPageSize'; pageSize: number }
  /** The total changed (a filter, a deletion): clamp the page into range. */
  | { type: 'sync' }

export interface PaginationContext {
  total?: number | null
  hasNext?: boolean
}

export const INITIAL_PAGINATION: PaginationState = Object.freeze({ page: 1, pageSize: DEFAULT_PAGE_SIZE })

/** Moves a `{ page, pageSize }` pair. Returns the same object when nothing changes. */
export function paginationReducer(state: PaginationState, action: PaginationAction, ctx: PaginationContext = {}): PaginationState {
  const pageSize = checkedPageSize(state.pageSize)
  const total = checkedTotal(ctx.total)
  const pageCount = total === null ? null : pageCountOf(total, pageSize)
  const clamp = (page: number): number => {
    const whole = wholePage(page)
    return Math.min(whole, pageCount === null ? lastCountablePage(pageSize) : pageCount)
  }
  const current = clamp(state.page)
  const to = (page: number, size: number = pageSize): PaginationState =>
    page === state.page && size === state.pageSize ? state : { page, pageSize: size }

  switch (action.type) {
    case 'goTo': {
      const target = clamp(action.page)
      // Without a total, a page beyond the current one is only reachable when the server says there is more.
      if (pageCount === null && target > current && ctx.hasNext === false) return to(current)
      return to(target)
    }
    case 'next':
      if (pageCount === null) return to(ctx.hasNext === false ? current : clamp(current + 1))
      return to(Math.min(current + 1, pageCount))
    case 'prev':
      return to(Math.max(1, current - 1))
    case 'first':
      return to(1)
    case 'last':
      return to(pageCount === null ? current : pageCount)
    case 'setPageSize': {
      const size = checkedPageSize(action.pageSize)
      const firstRow = (current - 1) * pageSize
      const page = Math.floor(firstRow / size) + 1
      return to(Math.min(page, total === null ? lastCountablePage(size) : pageCountOf(total, size)), size)
    }
    case 'sync':
      return to(current)
    default: {
      const exhaustive: never = action
      void exhaustive
      return state
    }
  }
}

// ---------------------------------------------------------------------------
// Direction helpers
// ---------------------------------------------------------------------------

/**
 * Which way the chevron of a logical move points on screen. "Next" points toward inline-end: left in RTL.
 * The corpus pattern record for pagination (needs-review) says the same: in RTL "previous" sits on the right
 * with a right-pointing chevron.
 */
export function pageChevron(move: 'prev' | 'next', dir: Dir): 'left' | 'right' {
  return (move === 'next') === (dir === 'ltr') ? 'right' : 'left'
}

/**
 * Optional arrow shortcuts for a focused pagination control (not for the page: they would steal caret keys).
 * ArrowLeft / ArrowRight mirror with direction; Home / End are first / last. null = not ours.
 */
export function paginationKeyAction(e: KeyInput, o: { dir: Dir }): PaginationAction | null {
  if (e.alt || e.ctrl || e.meta || e.shift) return null
  switch (e.key) {
    case 'ArrowRight':
      return { type: o.dir === 'rtl' ? 'prev' : 'next' }
    case 'ArrowLeft':
      return { type: o.dir === 'rtl' ? 'next' : 'prev' }
    case 'Home':
      return { type: 'first' }
    case 'End':
      return { type: 'last' }
    default:
      return null
  }
}

// ---------------------------------------------------------------------------
// Default wording
// ---------------------------------------------------------------------------

export interface PaginationTextOptions {
  /** Default 'ar'. */
  language?: 'ar' | 'en'
  /** Default: 'arab' for Arabic, 'latn' for English. */
  numerals?: DisplayNumerals
}

export interface PaginationText {
  /** "١ إلى ٢٠ من ٩٥" — the visible range label. */
  range: string
  /** "صفحة ٢ من ٥" */
  page: string
  previous: string
  next: string
  /** aria-label for a page button. */
  pageButton: (page: number, current: boolean) => string
  /** aria-label for the nav landmark. */
  navigation: string
}

/**
 * Default Arabic and English wording for a model. Numbers are written between words, never around a dash, so the
 * range reads the same inside right-to-left and left-to-right text.
 */
export function describePagination(model: PaginationModel, options: PaginationTextOptions = {}): PaginationText {
  const language = options.language ?? 'ar'
  const numerals = options.numerals ?? (language === 'ar' ? 'arab' : 'latn')
  const n = (value: number): string => formatCount(value, numerals)
  const label = model.label
  if (language === 'ar') {
    let range = 'لا توجد نتائج'
    if (label.kind === 'rows') {
      const span = label.to === null ? `ابتداءً من ${n(label.from)}` : label.from === label.to ? n(label.from) : `${n(label.from)} إلى ${n(label.to)}`
      range = label.total === null ? span : label.totalKind === 'estimated' ? `${span} من نحو ${n(label.total)}` : `${span} من ${n(label.total)}`
    }
    return {
      range,
      page: model.pageCount === null ? `صفحة ${n(model.page)}` : `صفحة ${n(model.page)} من ${model.totalKind === 'estimated' ? 'نحو ' : ''}${n(model.pageCount)}`,
      previous: 'الصفحة السابقة',
      next: 'الصفحة التالية',
      pageButton: (page, current) => (current ? `صفحة ${n(page)}، الصفحة الحالية` : `صفحة ${n(page)}`),
      navigation: 'التنقل بين الصفحات',
    }
  }
  let range = 'No results'
  if (label.kind === 'rows') {
    const span = label.to === null ? `From ${n(label.from)}` : label.from === label.to ? n(label.from) : `${n(label.from)} to ${n(label.to)}`
    range = label.total === null ? span : label.totalKind === 'estimated' ? `${span} of about ${n(label.total)}` : `${span} of ${n(label.total)}`
  }
  return {
    range,
    page: model.pageCount === null ? `Page ${n(model.page)}` : `Page ${n(model.page)} of ${model.totalKind === 'estimated' ? 'about ' : ''}${n(model.pageCount)}`,
    previous: 'Previous page',
    next: 'Next page',
    pageButton: (page, current) => (current ? `Page ${n(page)}, current page` : `Page ${n(page)}`),
    navigation: 'Pagination',
  }
}
