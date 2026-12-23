import type { AtomContract } from '../contracts'

export const SEARCH_FIELD_CONTRACT: AtomContract = {
  id: 'atomic.search-field',
  version: '0.1.0',
  purpose: 'Enter a search query, clear it in one step, and hear how many results it has.',
  nonGoals: ['Matching (use @hayzo/arabic/search)', 'A list of suggestions (use a combobox)', 'Showing the results'],
  element: 'input[type=search]',
  accessibleName: 'The <label for>, visible or kept for assistive technology with `hideLabel`; never the placeholder.',
  anatomy: ['root', 'label', 'required', 'control', 'icon', 'input', 'clear', 'status', 'error', 'error-icon', 'description'],
  variants: {},
  states: ['empty', 'filled', 'loading', 'invalid', 'hover', 'focus-visible', 'disabled', 'readonly'],
  keyboard: [
    { key: 'Escape', action: 'With text: clears it and goes no further. Empty: left to whatever is around the field (a dialog closes)' },
    { key: 'Enter', action: 'Searches at once; a surrounding form still submits' },
    { key: 'Tab', action: 'Input, then the clear button while there is text' },
  ],
  aria: ['role searchbox (native)', 'label for → input', 'role="status" region, always mounted, with the result count or «جارٍ البحث»', 'clear button named «مسح البحث» / "Clear search", aria-controls → input', 'aria-describedby = error, then description'],
  direction: 'Follows the interface while empty; dir="auto" as soon as there is a letter. Digits alone do not turn the field left-to-right.',
  recipe: 'components/search-field/search-field.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom; looked at in one Chromium build through the lab page; not checked with a screen reader, a phone keyboard or other browsers',
    'The result count is for assistive technology only; showing it to everyone is the page’s decision (`useSearchField().status` has the text)',
    'The Arabic wording of the status has not been reviewed by a language editor',
  ],
  tests: Array.from({ length: 19 }, (_, i) => `SF-${String(i + 1).padStart(2, '0')}`),
}
