import type { AtomContract } from '../contracts'

export const QUANTITY_FIELD_CONTRACT: AtomContract = {
  id: 'atomic.quantity-field',
  version: '0.1.0',
  purpose: 'Type or step a whole count.',
  nonGoals: ['Decimal quantities (NumberField with step and stepButtons)', 'Choosing from a few options'],
  element: 'input[type=text][role=spinbutton][inputmode=numeric]',
  accessibleName: 'The visible <label for>.',
  anatomy: ['root', 'label', 'required', 'control', 'input', 'clear', 'decrement', 'increment', 'messages', 'error', 'error-icon', 'notice', 'suggestions', 'suggestions-label', 'suggestion', 'suggestion-meaning', 'description'],
  variants: { size: ['sm', 'md', 'lg'] },
  states: ['empty', 'valid', 'invalid', 'disabled', 'readonly', 'required', 'at-minimum', 'at-maximum'],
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
  direction: 'Minus at the inline start, plus at the inline end: right and left in an Arabic interface. The number is dir="ltr", centred.',
  recipe: 'components/number-field/number-field.css + components/quantity-field/quantity-field.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom). The lab was looked at in headless Chromium only; no screen reader, no phone, no other browser',
    'No mouse-wheel stepping, on purpose',
    'Text dropped into the field is not cleaned the way a paste is; it is read as typed',
    'A mixed-digit draft (١2٣) is accepted without a flag',
    'Press-and-hold repeats at a fixed rate; it does not accelerate',
  ],
  tests: ['QF-01', 'QF-02', 'QF-03', 'QF-04', 'QF-05', 'QF-06', 'QF-07', 'QF-08', 'QF-09', 'QF-10', 'QF-11', 'QF-12', 'QF-13', 'QF-14', 'QF-15', 'QF-16'],
}
