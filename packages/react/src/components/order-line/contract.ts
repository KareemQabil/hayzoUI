import type { AtomContract } from '../contracts'

export const ORDER_LINE_CONTRACT: AtomContract = {
  id: 'atomic.order-line',
  version: '0.1.0',
  purpose: 'One item of an order: quantity, name, unit price and what they come to.',
  nonGoals: ['Editing: pass controls through `actions`', 'Tax per line'],
  element: 'li',
  accessibleName: 'Its text',
  anatomy: ['root', 'quantity', 'name', 'unit-price', 'total', 'note', 'discount', 'actions'],
  variants: {},
  states: ['discounted'],
  keyboard: [],
  aria: [
    'Each figure is preceded by its name as hidden text; the × is not read',
  ],
  direction: 'Follows the scope. The name isolates its runs; each amount is one isolate.',
  recipe: 'components/order-line/order-line.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom) and looked at in headless Chromium; no screen reader, no other browser, no phone',
    'Must be inside a list',
    'A line on its own is a size container: its width comes from its parent, not from its content',
    'Money display covers Arabic and English',
  ],
  tests: ['OL-01', 'OL-02', 'OL-03', 'OL-04', 'OL-08', 'OL-09', 'OL-10', 'OL-11', 'OL-12', 'OL-13', 'OL-15'],
}

export const ORDER_SUMMARY_CONTRACT: AtomContract = {
  id: 'atomic.order-summary',
  version: '0.1.0',
  purpose: 'The lines of an order and their totals.',
  nonGoals: ['Payment', 'Editing the order'],
  element: 'section',
  accessibleName: 'Its heading',
  anatomy: ['root', 'heading', 'lines', 'empty', 'totals'],
  variants: {},
  states: ['empty'],
  keyboard: [],
  aria: [
    'section labelled by its heading; a list of lines; a description list of totals',
  ],
  direction: 'Follows the scope.',
  recipe: 'components/order-line/order-line.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom) and looked at in headless Chromium; no screen reader, no other browser, no phone',
    'The total is not announced when it changes',
    'A long order is not virtualised',
  ],
  tests: ['OL-05', 'OL-06', 'OL-07', 'OL-08', 'OL-09', 'OL-10', 'OL-11', 'OL-14'],
}
