import type { AtomContract } from '../contracts'

export const STEPPER_CONTRACT: AtomContract = {
  id: 'atomic.stepper',
  version: '0.1.0',
  purpose: 'Show progress through an ordered sequence, and run it: content of the current step, moving on, and why not.',
  nonGoals: ['Equal views without an order (use tabs)', 'Branching flows', 'Saving progress between visits'],
  element: 'div > ol[aria-label] > li > button',
  accessibleName: 'The list by `label`; each step by its label, description and state in words; the content by the label of its step.',
  anatomy: ['root', 'list', 'item', 'step', 'marker', 'mark', 'text', 'label', 'optional', 'description', 'message', 'panel', 'actions'],
  variants: { orientation: ['horizontal', 'vertical'] },
  states: ['current', 'complete', 'error', 'upcoming', 'disabled', 'completed', 'readonly'],
  keyboard: [
    { key: 'Tab', action: 'Every step is a button in reading order, then the content, then previous and next' },
    { key: 'Enter / Space', action: 'Opens the step; one that is not open yet says what is missing' },
    { key: 'Previous / Next / Finish', action: 'After a move focus goes to the content of the new step' },
  ],
  aria: ['aria-current="step"', 'a step that cannot be opened yet: aria-disabled, still focusable', 'state in words for complete, error and upcoming', 'a refused move: role="alert"', 'content: role="group" named by its step'],
  direction: 'The first step is at the inline start (right in RTL); next is at the inline end with a chevron that points there. Step numbers in the display numerals.',
  recipe: 'components/stepper/stepper.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: ['Unit-verified in jsdom; looked at once in Chromium, no browser test is recorded in the repository', 'Not checked with a screen reader', 'Only the content of the current step is mounted: keep what is typed in your own state', 'No arrow keys: the steps are ordinary buttons', '`canAdvance` is synchronous'],
  tests: ['STP2-01', 'STP2-02', 'STP2-03', 'STP2-04', 'STP2-05', 'STP2-06', 'STP2-07', 'STP2-08', 'STP2-09', 'STP2-10', 'STP2-11', 'STP2-12', 'STP2-13', 'STP2-14', 'STP2-15', 'STP2-16', 'STP2-17'],
}
