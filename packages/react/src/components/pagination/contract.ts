import type { AtomContract } from '../contracts'

export const PAGINATION_CONTRACT: AtomContract = {
  id: 'atomic.pagination',
  version: '0.1.0',
  purpose: 'Move between the pages of a list and say which rows are on screen.',
  nonGoals: ['Fetching rows', 'Endless lists (use a «load more» button)', 'Switching views (use tabs)'],
  element: 'nav > ul > li > button — a[href] with getPageHref',
  accessibleName: '«التنقل بين الصفحات» / “Pagination”; `labels.navigation` or aria-label when a page has several.',
  anatomy: ['root', 'range', 'list', 'previous', 'page', 'ellipsis', 'position', 'next', 'icon', 'page-size', 'field-label', 'select', 'jump', 'jump-input', 'error'],
  variants: { size: ['sm', 'md', 'lg'] },
  states: ['current', 'unavailable', 'disabled', 'loading', 'invalid jump', 'unknown total', 'empty'],
  keyboard: [
    { key: 'Tab / Shift+Tab', action: 'Previous, pages, next, page size and jump field in reading order' },
    { key: 'Enter / Space', action: 'Activates the focused button (a link: Enter)' },
    { key: 'Enter in the jump field', action: 'Goes to the page; an impossible page is refused with the range that is possible' },
  ],
  aria: ['aria-current="page" on the current page', 'previous / next at an end: aria-disabled, still focusable', 'the range is role="status": a page change is announced', 'aria-busy while loading', 'jump error: role="alert", aria-describedby, aria-invalid'],
  direction: 'Previous and next are logical: in RTL previous is on the right with a chevron to the right. The range puts words between numbers, never a dash.',
  recipe: 'components/pagination/pagination.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom; looked at once in Chromium, no browser test is recorded in the repository',
    'Not checked with a screen reader',
    'Page size is a native <select>: its open list is drawn by the browser',
    'An estimated total is a hard upper bound (the engine clamps to it)',
    'No arrow-key shortcuts: APG defines none',
  ],
  tests: ['PGN2-01', 'PGN2-02', 'PGN2-03', 'PGN2-04', 'PGN2-05', 'PGN2-06', 'PGN2-07', 'PGN2-08', 'PGN2-09', 'PGN2-10', 'PGN2-11', 'PGN2-12', 'PGN2-13', 'PGN2-14', 'PGN2-15', 'PGN2-16', 'PGN2-17', 'PGN2-18', 'PGN2-19', 'PGN2-20'],
}
