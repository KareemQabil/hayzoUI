import type { AtomContract } from '../contracts'

export const PERCENT_FIELD_CONTRACT: AtomContract = {
  id: 'atomic.percent-field',
  version: '0.1.0',
  purpose: 'Type a percentage, stored as an exact ratio.',
  nonGoals: ['Showing progress (a meter or a progress bar)', 'Sliders'],
  element: 'input[type=text] — role="spinbutton" when `step` is set',
  accessibleName: 'The visible <label for>, followed by «نسبة مئوية» for assistive technology.',
  anatomy: ['root', 'label', 'required', 'control', 'input', 'clear', 'percent-sign', 'messages', 'error', 'error-icon', 'notice', 'suggestions', 'suggestions-label', 'suggestion', 'suggestion-meaning', 'description'],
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
  ],
  direction: 'The input is dir="ltr" (a number is written left to right) and aligned to the start of the interface. No dir prop. Digit groups are joined by U+202F, never an ASCII space. The sign is part of the displayed value, so number and sign share one direction.',
  recipe: 'components/number-field/number-field.css + components/percent-field/percent-field.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom). The lab was looked at in headless Chromium only; no screen reader, no phone, no other browser',
    'No mouse-wheel stepping, on purpose',
    'Text dropped into the field is not cleaned the way a paste is; it is read as typed',
    'A mixed-digit draft (١2٣) is accepted without a flag',
  ],
  tests: ['PF-01', 'PF-02', 'PF-03', 'PF-04', 'PF-05', 'PF-06', 'PF-07', 'PF-08', 'PF-09', 'PF-10', 'PF-11'],
}
