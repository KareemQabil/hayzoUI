import type { AtomContract } from '../contracts'

export const TEXT_AREA_CONTRACT: AtomContract = {
  id: 'atomic.text-area',
  version: '0.1.0',
  purpose: 'Enter several lines of free text, with a limit and a counter that count letters as a reader does.',
  nonGoals: ['Formatted text', 'Mentions and suggestions', 'Byte or SMS limits (a different count)'],
  element: 'textarea',
  accessibleName: 'The visible <label for>; never the placeholder.',
  anatomy: ['root', 'label', 'required', 'control', 'input', 'status', 'counter', 'error', 'error-icon', 'description'],
  variants: {},
  states: ['empty', 'filled', 'at the limit', 'over the limit', 'invalid', 'hover', 'focus-visible', 'disabled', 'readonly'],
  keyboard: [{ key: 'All', action: 'Native; Enter starts a new line' }],
  aria: ['label for → textarea', 'aria-describedby = error, then the counter, then the description', 'role="status" region that speaks at 20, 5 and 0 letters left and when an insertion was shortened, not on every letter', 'native required; native validity when the text is over the limit'],
  direction: 'dir="auto" once there is a letter, so every paragraph takes the direction of its own text; the interface direction while there is none. Under mixedScriptAlignment "ui" all of it is put at the interface edge.',
  recipe: 'components/text-area/text-area.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom, which has no layout: growth was tested with stand-in sizes and looked at in one Chromium build; not checked with a screen reader, a phone keyboard or other browsers',
    'Shortening an insertion rewrites the text, which ends the browser’s own undo history for the field',
    'The counter counts grapheme clusters: lam-alef is two, an emoji family is one. A database limit in bytes or UTF-16 units has to be checked separately',
    'The Arabic wording of the counter has not been reviewed by a language editor',
  ],
  tests: Array.from({ length: 22 }, (_, i) => `TA2-${String(i + 1).padStart(2, '0')}`),
}
