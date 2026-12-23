import type { AtomContract } from '../contracts'

const TESTS = ['BG-01', 'BG-02', 'BG-03', 'BG-04', 'BG-05', 'BG-06', 'BG-07', 'BG-08', 'BG-09', 'BG-10', 'BG-11', 'BG-12']

export const BADGE_CONTRACT: AtomContract = {
  id: 'atomic.badge',
  version: '0.1.0',
  purpose: 'Label something with a short status, or show how many of something there are.',
  nonGoals: ['Something to press or remove (tag)', 'A message (Alert)'],
  element: 'span',
  accessibleName: 'Its text. A count is read as the exact number, with its noun when one is given.',
  anatomy: ['root', 'icon', 'label', 'count', 'spoken'],
  variants: { tone: ['neutral', 'accent', 'info', 'success', 'warning', 'danger'], variant: ['solid', 'soft', 'outline'], kind: ['text', 'count'] },
  states: ['shown', 'absent (count 0, null or invalid)'],
  keyboard: [],
  aria: [
    'the short figure is aria-hidden; the exact count is hidden text',
    'the icon is aria-hidden',
  ],
  direction: 'The figure and its plus sign are one left-to-right unit, so «٩٩+» keeps the plus on the right of the digits in both directions. BadgeAnchor puts the badge on the inline-end corner.',
  recipe: 'components/badge/badge.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'A changing count is not announced',
    'A status word has to agree with its noun in Arabic («مدفوع» / «مدفوعة»); the component cannot know the noun',
    'No semantic colour exists for success and warning: both use the primary text colour and are told apart by icon and text',
    'BadgeAnchor is a layout helper without a contract of its own',
    'Unit-verified (jsdom) and looked at once in Chromium; not verified with a screen reader or on a device',
  ],
  tests: TESTS,
}
