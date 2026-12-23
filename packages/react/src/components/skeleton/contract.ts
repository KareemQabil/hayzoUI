import type { AtomContract } from '../contracts'

const TESTS = ['SK-01', 'SK-02', 'SK-03', 'SK-04', 'SK-05', 'SK-06', 'SK-07', 'SK-08', 'SK-09']

export const SKELETON_CONTRACT: AtomContract = {
  id: 'atomic.skeleton',
  version: '0.1.0',
  purpose: 'Hold the place and the shape of content that is loading.',
  nonGoals: ['Work the person started and waits for (Spinner or Progress)', 'Measuring the real content'],
  element: 'div[aria-hidden]; div[role=status] when it has a label',
  accessibleName: 'None, or the label as text: «جارٍ التحميل».',
  anatomy: ['root', 'label', 'bone'],
  variants: { shape: ['text', 'block', 'circle'] },
  states: ['still', 'moving'],
  keyboard: [],
  aria: [
    'aria-hidden unless `label` is set',
    'label → role="status" with the text; the shapes stay hidden',
    'aria-busy belongs to the area being loaded, which the caller owns',
  ],
  direction: 'The highlight crosses in the reading direction (:dir) and the short last line starts at the inline start.',
  recipe: 'components/skeleton/skeleton.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'A browser without :dir() keeps the left-to-right highlight in Arabic',
    'Unit-verified (jsdom) and looked at once in Chromium; not verified with a screen reader or on a device',
  ],
  tests: TESTS,
}
