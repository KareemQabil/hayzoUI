import type { AtomContract } from '../contracts'

const TESTS = ['PG-01', 'PG-02', 'PG-03', 'PG-04', 'PG-05', 'PG-06', 'PG-07', 'PG-08', 'PG-09', 'PG-10', 'PG-11', 'PG-12', 'PG-13', 'PG-14']

export const PROGRESS_CONTRACT: AtomContract = {
  id: 'atomic.progress',
  version: '0.1.0',
  purpose: 'Show how much of a piece of work is done, or that its length is unknown.',
  nonGoals: ['A measurement that is not progress, such as disk space (meter)', 'Steps of a form (stepper)', 'A ring'],
  element: 'div[role=progressbar]',
  accessibleName: 'The label, through aria-labelledby.',
  anatomy: ['root', 'header', 'label', 'value', 'track', 'range', 'error', 'error-icon', 'description'],
  variants: { size: ['sm', 'md', 'lg'] },
  states: ['indeterminate', 'progressing', 'complete', 'invalid'],
  keyboard: [],
  aria: [
    'aria-valuenow / valuemin / valuemax only when the value is known',
    'aria-valuetext is the visible figure, or «جارٍ التنفيذ» when the length is unknown',
    'aria-describedby = error then description',
    'the error is role="alert"',
  ],
  direction: 'The fill is an inline size: it starts at the inline start. The figure and its percent sign are one left-to-right unit in both directions, like PercentField. Which side the sign belongs on in Arabic is a convention that needs a specialist.',
  recipe: 'components/progress/progress.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Changes of the value are not announced; a screen reader reports them by its own settings',
    'No segments, buffer or steps',
    'A browser without :dir() keeps the left-to-right movement of the indeterminate bar in Arabic',
    'Unit-verified (jsdom) and looked at once in Chromium; not verified with a screen reader or on a device',
  ],
  tests: TESTS,
}
