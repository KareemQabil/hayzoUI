import type { AtomContract } from '../contracts'

export const PHONE_FIELD_CONTRACT: AtomContract = {
  id: 'atomic.phone-field',
  version: '0.1.0',
  purpose: 'Enter one phone number of Egypt or Saudi Arabia, in any digit system, and store it as E.164.',
  nonGoals: ['Choosing a country from a list', 'Extensions, short codes and emergency numbers', 'Checking that the number is in service', 'Numbering plans of other regions (reported as unsupported)'],
  element: 'input[type=tel]',
  accessibleName: 'The visible <label for>; never the placeholder.',
  anatomy: ['root', 'label', 'required', 'control', 'input', 'affix', 'error', 'error-icon', 'notice', 'description'],
  variants: {},
  states: ['empty', 'typing', 'valid', 'invalid', 'unsupported', 'hover', 'focus-visible', 'disabled', 'readonly'],
  keyboard: [
    { key: 'Digits of any system', action: 'Grouped while typing; the caret stays after the same digit' },
    { key: 'Backspace / Delete beside a separator', action: 'Removes the digit on the other side, never just the separator' },
    { key: 'All others', action: 'Native text input' },
  ],
  aria: ['label for → control', 'aria-describedby = error or notice, then the country affix, then the description', 'aria-invalid for a wrong number or an `error`; not for an unsupported region', 'native required', 'native validity (setCustomValidity) carries the same sentence, so a form is not submitted with a half-typed number'],
  direction: 'The number is always dir="ltr"; groups are joined with U+00A0. Under mixedScriptAlignment "ui" it is put at the interface edge.',
  recipe: 'components/phone-field/phone-field.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom; looked at in one Chromium build through the lab page; not checked with a screen reader, a phone keyboard or other browsers',
    'Egypt and Saudi Arabia only, as @hayzo/arabic/phone',
    'Rewriting the text while typing ends the browser’s own undo history for the field',
    'A half-typed number that becomes valid because `region` changed is stored when the field is next left, not at once; `onStatusChange` reports it immediately',
    'A controlled value that is already null cannot clear a half-typed number (the value does not change); reset the form or change `key`',
  ],
  tests: ['PN-01', 'PN-02', 'PN-03', 'PN-04', 'PN-05', 'PN-06', 'PN-07', 'PN-08', 'PN-09', 'PN-10', 'PN-11', 'PN-12', 'PN-13', 'PN-14', 'PN-15', 'PN-16', 'PN-17', 'PN-18', 'PN-19', 'PN-20', 'PN-21', 'PN-22', 'PN-23', 'PN-24', 'PN-25', 'PN-26', 'PN-27', 'PN-28', 'PN-29'],
}
