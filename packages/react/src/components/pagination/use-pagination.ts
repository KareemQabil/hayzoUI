/**
 * usePagination — the page model of @hayzo/headless/pagination with prop-getters for any markup.
 *
 *   const pages = usePagination({ total: 95 })
 *   <button {...pages.getPreviousProps()}>›</button> … <input {...pages.getJumpInputProps()} />
 *
 * Works without an ExperienceScope: Arabic by default, or say `locale`, `numerals` and `direction`.
 */
import { useId, useState, type ChangeEvent, type KeyboardEvent, type MouseEvent } from 'react'
import type { DisplayNumerals } from '@hayzo/arabic'
import { parseNumber, toNumber } from '@hayzo/arabic/number'
import { DEFAULT_PAGE_SIZE, describePagination, pageChevron, paginate, paginationReducer, type PaginationAction, type PaginationInput, type PaginationModel } from '@hayzo/headless/pagination'
import { useControllableState } from '../../platform/controllable'
import { displayCount, PAGINATION_LABELS, type PaginationLabels } from './labels'
import { joinIds, useNavigationEnvironment, type NavigationEnvironmentOptions } from '../../internal/nav-kit'

export type PaginationChangeReason = 'page' | 'previous' | 'next' | 'jump' | 'page-size'

export interface PaginationChangeDetails {
  reason: PaginationChangeReason
  pageSize: number
  /** 0-based index of the first row: what to ask the server for. */
  offset: number
}

export interface UsePaginationOptions extends Pick<PaginationInput, 'total' | 'totalIsEstimate' | 'hasNext' | 'rowsOnPage' | 'siblings' | 'boundaries'>, NavigationEnvironmentOptions {
  /** 1-based. */
  page?: number
  defaultPage?: number
  onPageChange?: (page: number, details: PaginationChangeDetails) => void
  /** Default 20. */
  pageSize?: number
  defaultPageSize?: number
  /** Changing the size keeps the first visible row on screen, so `onPageChange` may follow with another page. */
  onPageSizeChange?: (pageSize: number, details: { page: number; offset: number }) => void
  /** Makes page, previous and next links. The address is yours; the page number arrives as a plain number. */
  getPageHref?: (page: number) => string
  disabled?: boolean
  labels?: Partial<PaginationLabels>
}

export interface PaginationControlProps {
  type?: 'button'
  href?: string
  role?: 'link'
  tabIndex?: number
  'aria-label': string
  'aria-current'?: 'page'
  'aria-disabled'?: true
  onClick: (event: MouseEvent<HTMLElement>) => void
}

export interface PaginationState {
  model: PaginationModel
  page: number
  pageSize: number
  numerals: DisplayNumerals
  labels: PaginationLabels
  /** «٢١ إلى ٤٠ من ٩٥». */
  rangeText: string
  /** «صفحة ٢ من ٥». */
  positionText: string
  /** The message under the jump field, or null. */
  jumpError: string | null
  goTo: (page: number) => void
  /** Any whole number in the display numerals. */
  formatPage: (page: number) => string
  /** Which way the previous and next chevrons point on screen. */
  chevrons: { previous: 'left' | 'right'; next: 'left' | 'right' }
  getNavigationProps: () => { 'aria-label': string }
  getPageProps: (page: number) => PaginationControlProps
  getPreviousProps: () => PaginationControlProps
  getNextProps: () => PaginationControlProps
  /** For a `<select>` whose option values are plain numbers. */
  getPageSizeProps: () => { id: string; value: number; disabled: boolean | undefined; onChange: (event: ChangeEvent<HTMLSelectElement>) => void }
  /** For any `<input>`: a page number in any digit system, taken on Enter. */
  getJumpInputProps: () => {
    id: string
    type: 'text'
    inputMode: 'numeric'
    enterKeyHint: 'go'
    autoComplete: 'off'
    value: string
    disabled: boolean | undefined
    'aria-invalid'?: true
    'aria-describedby'?: string
    onChange: (event: ChangeEvent<HTMLInputElement>) => void
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
  }
  getJumpErrorProps: () => { id: string; role: 'alert' }
}

/** A click that opens the link elsewhere leaves this page where it is. */
const opensElsewhere = (event: MouseEvent) => event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0

export function usePagination(options: UsePaginationOptions = {}): PaginationState {
  const { page: pageProp, defaultPage = 1, onPageChange, pageSize: sizeProp, defaultPageSize = DEFAULT_PAGE_SIZE, onPageSizeChange, getPageHref, disabled, labels: overrides, total, totalIsEstimate, hasNext, rowsOnPage, siblings, boundaries } = options
  const { language, numerals, drawn } = useNavigationEnvironment(options)
  const labels = { ...PAGINATION_LABELS[language], ...overrides }
  const base = `hz-${useId().replace(/:/g, '')}`
  const [requested, setPage] = useControllableState<number, PaginationChangeDetails>(pageProp, defaultPage, onPageChange)
  const [pageSize, setPageSize] = useControllableState<number, { page: number; offset: number }>(sizeProp, defaultPageSize, onPageSizeChange)
  const [jumpText, setJumpText] = useState('')
  const [refused, setRefused] = useState(false)

  const model = paginate({ page: requested, pageSize, total, totalIsEstimate, hasNext, rowsOnPage, siblings, boundaries })
  const text = describePagination(model, { language, numerals })
  const formatPage = (page: number) => displayCount(page, numerals)
  const rows = model.label.kind === 'rows' ? model.label : null

  const move = (action: PaginationAction, reason: PaginationChangeReason) => {
    if (disabled) return
    const next = paginationReducer({ page: model.page, pageSize }, action, { total, hasNext })
    const offset = (next.page - 1) * next.pageSize
    setPageSize(next.pageSize, { page: next.page, offset })
    setPage(next.page, { reason, pageSize: next.pageSize, offset })
  }

  const control = (label: string, target: number | null, reason: PaginationChangeReason, current = false): PaginationControlProps => {
    const off = disabled || target === null
    const href = !off && getPageHref ? getPageHref(target) : undefined
    return {
      // An unavailable link has no address; role and tab stop keep it discoverable, as the disabled buttons are.
      ...(getPageHref ? (off ? { role: 'link', tabIndex: 0 } : { href }) : { type: 'button' }),
      'aria-label': label,
      'aria-current': current ? 'page' : undefined,
      'aria-disabled': off ? true : undefined,
      onClick: (event) => {
        if (off || (href !== undefined && opensElsewhere(event))) return
        move({ type: 'goTo', page: target }, reason)
      },
    }
  }

  const jump = () => {
    const read = parseNumber(jumpText, { maxFractionDigits: 0, allowNegative: false, allowPercent: false })
    if (read.status === 'empty') return setRefused(false)
    const page = read.value === null ? Number.NaN : toNumber(read.value).value
    const last = model.pageCount ?? (model.canNext ? Number.MAX_SAFE_INTEGER : model.page)
    if (!(page >= 1 && page <= last)) return setRefused(true)
    setRefused(false)
    setJumpText('')
    move({ type: 'goTo', page }, 'jump')
  }

  const last = model.pageCount ?? (model.canNext ? null : model.page)
  return {
    model,
    page: model.page,
    pageSize,
    numerals,
    labels,
    rangeText: labels.range({ text: text.range, from: rows?.from ?? null, to: rows?.to ?? null, total: rows?.total ?? null }),
    positionText: text.page,
    jumpError: refused ? labels.jumpError(formatPage(1), last === null ? null : formatPage(last)) : null,
    goTo: (page) => move({ type: 'goTo', page }, 'page'),
    formatPage,
    chevrons: { previous: pageChevron('prev', drawn), next: pageChevron('next', drawn) },
    getNavigationProps: () => ({ 'aria-label': labels.navigation }),
    getPageProps: (page) => control(labels.page(formatPage(page)), page, 'page', page === model.page),
    getPreviousProps: () => control(labels.previous, model.prevPage, 'previous'),
    getNextProps: () => control(labels.next, model.nextPage, 'next'),
    getPageSizeProps: () => ({
      id: `${base}-size`,
      value: pageSize,
      disabled,
      onChange: (event) => move({ type: 'setPageSize', pageSize: Number(event.currentTarget.value) }, 'page-size'),
    }),
    getJumpInputProps: () => ({
      id: `${base}-jump`,
      type: 'text',
      inputMode: 'numeric',
      enterKeyHint: 'go',
      autoComplete: 'off',
      value: jumpText,
      disabled,
      'aria-invalid': refused ? true : undefined,
      'aria-describedby': joinIds(refused && `${base}-jump-error`),
      onChange: (event) => {
        setJumpText(event.currentTarget.value)
        setRefused(false)
      },
      onKeyDown: (event) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        event.preventDefault() // Enter here means «go», not «send the form around the table».
        jump()
      },
    }),
    getJumpErrorProps: () => ({ id: `${base}-jump-error`, role: 'alert' }),
  }
}
