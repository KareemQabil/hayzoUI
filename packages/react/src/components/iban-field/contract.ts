import type { AtomContract } from '../contracts'

export const IBAN_FIELD_CONTRACT: AtomContract = {
  id: 'atomic.iban-field',
  version: '0.1.0',
  purpose: 'Enter one IBAN, in any digit system and letter case, check that it is well-formed and store its electronic format.',
  nonGoals: ['Saying that the account exists or whose it is', 'Bank names and BIC lookup', 'Account numbers that are not an IBAN'],
  element: 'input[type=text]',
  accessibleName: 'The visible <label for>; never the placeholder.',
  anatomy: ['root', 'label', 'required', 'control', 'input', 'error', 'error-icon', 'notice', 'description'],
  variants: {},
  states: ['empty', 'typing', 'valid', 'invalid', 'unsupported', 'hover', 'focus-visible', 'disabled', 'readonly'],
  keyboard: [
    { key: 'Letters and digits of any system', action: 'Shown as upper-case ASCII in groups of four; the caret stays after the same character' },
    { key: 'Backspace / Delete beside a separator', action: 'Removes the character on the other side, never just the separator' },
    { key: 'All others', action: 'Native text input' },
  ],
  aria: ['label for → control', 'aria-describedby = error or notice, then the description', 'aria-invalid for a malformed IBAN or an `error`; not for a country without a known structure', 'native required', 'native validity (setCustomValidity) carries the same sentence'],
  direction: 'Always dir="ltr"; groups are joined with U+00A0. Under mixedScriptAlignment "ui" it is put at the interface edge.',
  recipe: 'components/iban-field/iban-field.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom; looked at in one Chromium build through the lab page; not checked with a screen reader, a phone keyboard or other browsers',
    '`valid` means well-formed, as @hayzo/arabic/iban defines it; Egypt and Saudi Arabia are the supported, tested countries',
    'The IBAN is shown in Latin letters and digits whatever the numerals of the scope',
    'Rewriting the text while typing ends the browser’s own undo history for the field',
    'A controlled value that is already null cannot clear a half-typed IBAN (the value does not change); reset the form or change `key`',
  ],
  tests: Array.from({ length: 16 }, (_, i) => `IB-${String(i + 1).padStart(2, '0')}`),
}
