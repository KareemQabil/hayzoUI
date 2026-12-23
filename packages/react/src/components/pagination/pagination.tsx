/**
 * F3 molecule: Pagination — atomic.pagination@0.1.0. Contract: ./contract.ts (PAGINATION_CONTRACT).
 * A `<nav>` with the rows on screen, the page buttons (or links) and, on request, page size and a jump field.
 * Everything it does is `usePagination`; this file is markup.
 */
import { type ReactNode, type Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/pagination/pagination.css'
import { Chevron } from '../../internal/nav-kit'
import { usePagination, type PaginationControlProps, type UsePaginationOptions } from './use-pagination'

interface PaginationOwnProps extends Omit<UsePaginationOptions, 'locale' | 'numerals' | 'direction'> {
  /** Previous, «صفحة ٢ من ٥» and next, without page numbers. */
  compact?: boolean
  /** The row range («٢١ إلى ٤٠ من ٩٥»). Default true. */
  showRange?: boolean
  /** Shows a page-size choice with these sizes. The current size is added when it is not among them. */
  pageSizes?: readonly number[]
  /** Shows a field to go straight to a page. */
  showJump?: boolean
  /** Rows are being fetched. The controls stay usable. */
  loading?: boolean
  size?: 'sm' | 'md' | 'lg'
  ref?: Ref<HTMLElement>
}
export type PaginationProps = PaginationOwnProps & RootDomProps<'nav', PaginationOwnProps>

function Control({ control, slot, children }: { control: PaginationControlProps; slot: string; children: ReactNode }) {
  const { type, href, role, ...shared } = control
  if (type) return <button {...shared} type={type} data-slot={slot}>{children}</button>
  return <a {...shared} href={href} role={role} data-slot={slot}>{children}</a>
}

export function Pagination(props: PaginationProps) {
  const {
    page: _page, defaultPage: _defaultPage, onPageChange: _onPageChange, pageSize: _pageSize, defaultPageSize: _defaultPageSize, onPageSizeChange: _onPageSizeChange,
    total: _total, totalIsEstimate: _estimate, hasNext: _hasNext, rowsOnPage: _rows, siblings: _siblings, boundaries: _boundaries, getPageHref: _href, labels: _labels,
    disabled, compact = false, showRange = true, pageSizes, showJump = false, loading = false, size = 'md', ref, ...rest
  } = props
  useExperience()
  const state = usePagination(props)
  const { model, labels } = state
  const sizes = pageSizes ? [...new Set([...pageSizes, state.pageSize])].sort((a, b) => a - b) : []
  const jump = state.getJumpInputProps()
  const pageSizeProps = state.getPageSizeProps()

  return (
    <nav {...rest} ref={ref} data-hz="pagination" data-size={size} data-compact={compact ? '' : undefined} data-disabled={disabled ? '' : undefined} data-loading={loading ? '' : undefined} aria-busy={loading || undefined} aria-label={rest['aria-label'] ?? state.getNavigationProps()['aria-label']}>
      {showRange ? <p data-slot="range" role="status">{state.rangeText}</p> : null}
      <ul data-slot="list" role="list">
        <li>
          <Control control={state.getPreviousProps()} slot="previous"><Chevron slot="icon" point={state.chevrons.previous} /></Control>
        </li>
        {compact ? (
          <li data-slot="position">{state.positionText}</li>
        ) : (
          model.items.map((item) =>
            item.type === 'page' ? (
              // Keyed by page, so the button that was pressed keeps its focus when the window around it moves.
              <li key={item.page}><Control control={state.getPageProps(item.page)} slot="page">{state.formatPage(item.page)}</Control></li>
            ) : (
              <li key={`gap-${item.from}`} data-slot="ellipsis" aria-hidden="true">…</li>
            ),
          )
        )}
        <li>
          <Control control={state.getNextProps()} slot="next"><Chevron slot="icon" point={state.chevrons.next} /></Control>
        </li>
      </ul>
      {pageSizes ? (
        <span data-slot="page-size">
          <label data-slot="field-label" htmlFor={pageSizeProps.id}>{labels.pageSize}</label>
          <select {...pageSizeProps} data-slot="select">
            {sizes.map((n) => <option key={n} value={n}>{state.formatPage(n)}</option>)}
          </select>
        </span>
      ) : null}
      {showJump ? (
        <span data-slot="jump">
          <label data-slot="field-label" htmlFor={jump.id}>{labels.jump}</label>
          <input {...jump} data-slot="jump-input" />
          {state.jumpError ? <span {...state.getJumpErrorProps()} data-slot="error">{state.jumpError}</span> : null}
        </span>
      ) : null}
    </nav>
  )
}
