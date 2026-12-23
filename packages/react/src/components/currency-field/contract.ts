import type { AtomContract } from '../contracts'

export const CURRENCY_FIELD_CONTRACT: AtomContract = {
  id: 'atomic.currency-field',
  version: '0.1.0',
  purpose: 'Type one amount of money, stored as integer minor units and a currency code.',
  nonGoals: ['Choosing the currency', 'Converting between currencies', 'Rounding'],
  element: 'input[type=text][inputmode=decimal]',
  accessibleName: 'The visible <label for>, followed by the currency name («المبلغ (بعملة جنيه مصري)»).',
  anatomy: ['root', 'label', 'required', 'control', 'input', 'clear', 'currency', 'messages', 'error', 'error-icon', 'notice', 'suggestions', 'suggestions-label', 'suggestion', 'suggestion-meaning', 'description'],
  variants: { size: ['sm', 'md', 'lg'] },
  states: ['empty', 'valid', 'invalid', 'disabled', 'readonly', 'required'],
  keyboard: [
    { key: 'Escape', action: 'While the draft differs from the one at focus: puts it back, and a surrounding dialog stays open. Otherwise passes through' },
    { key: 'Enter', action: 'Shows the messages; the form is submitted by the browser' },
  ],
  aria: [
    'label for → input; the error, then the description, in aria-describedby',
    'aria-invalid when a message is shown or `invalid` is set; an unreadable draft also sets the native custom validity, so a native form does not submit it as empty',
    'messages: a live region (polite) that exists before the error or the notice',
    'suggestions: role="group" named by labels.suggestions',
    'the currency beside the amount is aria-hidden: its name is in the label',
  ],
  direction: 'The input is dir="ltr" (a number is written left to right) and aligned to the start of the interface. No dir prop. Digit groups are joined by U+202F, never an ASCII space. The currency follows the amount in Arabic and precedes it in English, by :lang().',
  recipe: 'components/number-field/number-field.css + components/currency-field/currency-field.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom). The lab was looked at in headless Chromium only; no screen reader, no phone, no other browser',
    'No mouse-wheel stepping, on purpose',
    'Text dropped into the field is not cleaned the way a paste is; it is read as typed',
    'A mixed-digit draft (١2٣) is accepted without a flag',
    'Without a currency in the props or the scope (an English scope with no currency) it uses EGP and warns once',
  ],
  tests: ['CF-01', 'CF-02', 'CF-03', 'CF-04', 'CF-05', 'CF-06', 'CF-07', 'CF-08', 'CF-09', 'CF-10', 'CF-11', 'CF-12', 'CF-13', 'CF-14', 'CF-15', 'CF-16', 'CF-17', 'CF-18', 'CF-19', 'CF-20'],
}
