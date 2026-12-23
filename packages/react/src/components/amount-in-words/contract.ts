import type { AtomContract } from '../contracts'

export const AMOUNT_IN_WORDS_CONTRACT: AtomContract = {
  id: 'atomic.amount-in-words',
  version: '0.1.0',
  purpose: 'Write an amount out in words (التفقيط).',
  nonGoals: ['Editing', 'Declension: the phrase is nominative'],
  element: 'p',
  accessibleName: 'Its text',
  anatomy: ['root', 'label', 'words'],
  variants: {},
  states: ['unavailable'],
  keyboard: [],
  aria: [
    '`lang` on the words, so a second language on a bilingual page is read in its own voice',
  ],
  direction: 'The words carry their own direction: a phrase in English inside an Arabic page stays in order.',
  recipe: 'components/amount-in-words/amount-in-words.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom) and looked at in headless Chromium; no screen reader, no other browser, no phone',
    'Word forms exist for EGP and SAR; any other currency needs `nouns`',
    'The wording was not reviewed by a language specialist',
  ],
  tests: ['AW-01', 'AW-02', 'AW-03', 'AW-04', 'AW-05', 'AW-06', 'AW-07', 'AW-08', 'AW-09'],
}
