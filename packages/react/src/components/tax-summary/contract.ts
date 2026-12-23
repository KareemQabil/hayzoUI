import type { AtomContract } from '../contracts'

export const TAX_SUMMARY_CONTRACT: AtomContract = {
  id: 'atomic.tax-summary',
  version: '0.1.0',
  purpose: 'Net, tax and gross, one row per rate, reconciled to the minor unit.',
  nonGoals: ['Deciding which rate applies', 'Tax advice of any kind'],
  element: 'dl',
  accessibleName: 'None; give it aria-label where it stands alone',
  anatomy: ['root', 'row', 'label', 'rate', 'taxable', 'amount'],
  variants: {},
  states: ['one rate', 'several rates', 'no tax'],
  keyboard: [],
  aria: [
    'A description list: each figure is the definition of its name',
  ],
  direction: 'Follows the scope. A rate and its sign are one left-to-right isolate.',
  recipe: 'components/tax-summary/tax-summary.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom) and looked at in headless Chromium; no screen reader, no other browser, no phone',
    'No rate, no category and no wording of any country is built in',
    'The tax is rounded once per rate; an authority that wants it per line needs its own totals through `totals`',
  ],
  tests: ['TXS-01', 'TXS-02', 'TXS-03', 'TXS-04', 'TXS-05', 'TXS-06', 'TXS-07', 'TXS-08', 'TXS-09', 'TXS-10', 'TXS-11'],
}
