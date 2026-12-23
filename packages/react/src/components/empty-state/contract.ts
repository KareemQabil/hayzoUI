import type { AtomContract } from '../contracts'

const TESTS = ['ES-01', 'ES-02', 'ES-03', 'ES-04', 'ES-05', 'ES-06', 'ES-07', 'ES-08']

export const EMPTY_STATE_CONTRACT: AtomContract = {
  id: 'atomic.empty-state',
  version: '0.1.0',
  purpose: 'Explain why a place is empty and offer the one next step.',
  nonGoals: ['A failure to load (Alert with a retry)', 'Marketing content'],
  element: 'div; div[role=status] when reason="no-results"',
  accessibleName: 'None: the title is text, or a heading with `headingLevel`.',
  anatomy: ['root', 'icon', 'title', 'description', 'action'],
  variants: { reason: ['empty', 'no-results'] },
  states: ['empty', 'no-results'],
  keyboard: [],
  aria: [
    'reason="no-results" → role="status", because it replaces results after an action of the person',
    'headingLevel → the title is that heading; without it a paragraph, so the page outline is never changed silently',
    'the drawing is aria-hidden',
  ],
  direction: 'Centred; string content is isolated and keeps the direction of the interface when it starts in its script. No dir prop.',
  recipe: 'components/empty-state/empty-state.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'One action only; a secondary way forward goes in the description',
    'Unit-verified (jsdom) and looked at once in Chromium; not verified with a screen reader or on a device',
  ],
  tests: TESTS,
}
