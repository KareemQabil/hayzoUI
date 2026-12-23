import type { AtomContract } from '../contracts'

export const BREADCRUMB_CONTRACT: AtomContract = {
  id: 'atomic.breadcrumb',
  version: '0.1.0',
  purpose: 'Show where the current page is in the site and lead back up.',
  nonGoals: ['Steps of a process (use a stepper)', 'History of visited pages'],
  element: 'nav > ol > li > a',
  accessibleName: '«مسار التنقل» / “Breadcrumb”; `labels.navigation` or aria-label replaces it.',
  anatomy: ['root', 'list', 'item', 'link', 'text', 'current', 'icon', 'label', 'separator', 'separator-icon', 'expand'],
  variants: {},
  states: ['collapsed', 'expanded'],
  keyboard: [
    { key: 'Tab / Shift+Tab', action: 'Each link, and the button of the hidden levels' },
    { key: 'Enter', action: 'Follows the link; on the button shows the hidden levels and focuses the first of them' },
  ],
  aria: ['aria-current="page" on the last item', 'separators are aria-hidden', 'the button of the hidden levels has aria-expanded="false" and a name; it is replaced by the levels'],
  direction: 'The path starts at the inline start and the chevron points along it: to the left in RTL. A string label that mixes scripts is isolated.',
  recipe: 'components/breadcrumb/breadcrumb.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: ['Unit-verified in jsdom; looked at once in Chromium, no browser test is recorded in the repository', 'Not checked with a screen reader', 'No menu of siblings inside an item', 'The number of visible levels is stated (`maxItems`), not measured from the width; a long path wraps'],
  tests: ['BC-01', 'BC-02', 'BC-03', 'BC-04', 'BC-05', 'BC-06', 'BC-07', 'BC-08', 'BC-09', 'BC-10', 'BC-11'],
}
