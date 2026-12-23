import type { AtomContract } from '../contracts'

export const NUMBER_FIELD_CONTRACT: AtomContract = {
  id: 'atomic.number-field',
  version: '0.1.0',
  purpose: 'Type one exact decimal number, in any of the three digit systems.',
  nonGoals: ['Money (CurrencyField)', 'Percentages (PercentField)', 'Counts with plus and minus (QuantityField)', 'Codes and phone numbers: digits that are not a quantity'],
  element: 'input[type=text] — role="spinbutton" when `step` is set',
  accessibleName: 'The visible <label for>.',
  anatomy: ['root', 'label', 'required', 'control', 'input', 'clear', 'decrement', 'increment', 'messages', 'error', 'error-icon', 'notice', 'suggestions', 'suggestions-label', 'suggestion', 'suggestion-meaning', 'description'],
  variants: { size: ['sm', 'md', 'lg'] },
  states: ['empty', 'valid', 'invalid', 'disabled', 'readonly', 'required'],
  keyboard: [
    { key: 'ArrowUp / ArrowDown', action: 'One step up / down, the same in both directions' },
    { key: 'PageUp / PageDown', action: 'Ten steps up / down' },
    { key: 'Home / End', action: 'Left to the browser: they move the caret' },
    { key: 'Escape', action: 'While the draft differs from the one at focus: puts it back, and a surrounding dialog stays open. Otherwise passes through' },
    { key: 'Enter', action: 'Shows the messages; the form is submitted by the browser' },
  ],
  aria: [
    'label for → input; the error, then the description, in aria-describedby',
    'aria-invalid when a message is shown or `invalid` is set; an unreadable draft also sets the native custom validity, so a native form does not submit it as empty',
    'messages: a live region (polite) that exists before the error or the notice',
    'suggestions: role="group" named by labels.suggestions',
    'step set → role="spinbutton" with aria-valuenow (ASCII), aria-valuetext (as displayed), aria-valuemin, aria-valuemax',
    'minus and plus: named «زيادة» / «إنقاص» plus the label, tabindex -1, aria-disabled at a bound',
  ],
  direction: 'The input is dir="ltr" (a number is written left to right) and aligned to the start of the interface. No dir prop. Digit groups are joined by U+202F, never an ASCII space.',
  recipe: 'components/number-field/number-field.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom). The lab was looked at in headless Chromium only; no screen reader, no phone, no other browser',
    'No mouse-wheel stepping, on purpose',
    'Text dropped into the field is not cleaned the way a paste is; it is read as typed',
    'A mixed-digit draft (١2٣) is accepted without a flag',
    'Two components in one form are not compared: no "from is above to" rule',
  ],
  tests: ['NF-01', 'NF-02', 'NF-03', 'NF-04', 'NF-05', 'NF-06', 'NF-07', 'NF-08', 'NF-09', 'NF-10', 'NF-11', 'NF-12', 'NF-13', 'NF-14', 'NF-15', 'NF-16', 'NF-17', 'NF-18', 'NF-19', 'NF-20', 'NF-21', 'NF-22', 'NF-23', 'NF-24', 'NF-25', 'NF-26', 'NF-27', 'NF-28', 'NF-29', 'NF-30', 'NF-31', 'NF-32', 'NF-33', 'NF-34', 'NF-35', 'NF-36', 'NF-37', 'NF-38', 'NF-39', 'NF-40'],
}
