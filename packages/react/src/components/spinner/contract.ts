import type { AtomContract } from '../contracts'

const TESTS = ['SP2-01', 'SP2-02', 'SP2-03', 'SP2-04', 'SP2-05', 'SP2-06', 'SP2-07', 'SP2-08']

export const SPINNER_CONTRACT: AtomContract = {
  id: 'atomic.spinner',
  version: '0.1.0',
  purpose: 'Show that work of unknown length is running.',
  nonGoals: ['Work with a known length (Progress)', 'The shape of content that is coming (Skeleton)', 'A busy button (Button has loading)', 'Covering a region or the whole page'],
  element: 'span[role=status]',
  accessibleName: 'The label: «جارٍ التحميل» / "Loading" unless given.',
  anatomy: ['root', 'indicator', 'label'],
  variants: { size: ['sm', 'md', 'lg'] },
  states: ['waiting', 'visible'],
  keyboard: [],
  aria: [
    'role="status" is in the page before its text, so the text is an addition to an existing live region',
    'decorative → aria-hidden, no role',
  ],
  direction: 'Turns clockwise in both directions: a clock convention, not a reading direction.',
  recipe: 'components/spinner/spinner.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'No overlay or full-page form yet',
    'Unit-verified (jsdom) and looked at once in Chromium; not verified with a screen reader or on a device',
  ],
  tests: TESTS,
}
