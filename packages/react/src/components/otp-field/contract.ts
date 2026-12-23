import type { AtomContract } from '../contracts'

export const OTP_FIELD_CONTRACT: AtomContract = {
  id: 'atomic.otp-field',
  version: '0.1.0',
  purpose: 'Enter a one-time code, one character per cell, in any digit system.',
  nonGoals: ['Checking the code', 'Resending and expiry', 'Hiding the characters', 'Passwords and PINs that people remember'],
  element: 'div[role=group] of input[type=text]',
  accessibleName: 'The group is named by the visible label; each cell by its position («الخانة ٢ من ٦»).',
  anatomy: ['root', 'label', 'required', 'cells', 'cell', 'status', 'error', 'error-icon', 'description'],
  variants: {},
  states: ['empty', 'partial', 'complete', 'refused', 'invalid', 'hover', 'focus-visible', 'disabled', 'readonly'],
  keyboard: [
    { key: 'A digit of any system', action: 'Fills the cell and moves to the next; replaces what was there' },
    { key: 'ArrowRight / ArrowLeft', action: 'The next / previous cell on screen, in RTL and LTR interfaces alike' },
    { key: 'Backspace', action: 'Empties the cell; on an empty cell, steps back and empties that one' },
    { key: 'Delete', action: 'Empties the cell in place' },
    { key: 'Home / End', action: 'The first cell / the furthest one that can be filled' },
    { key: 'Paste', action: 'A whole code fills every cell wherever the focus is' },
    { key: 'Tab', action: 'One stop for the whole group' },
  ],
  aria: ['role="group", aria-labelledby → label, aria-describedby = error, then description', 'every cell: aria-label with its position, aria-invalid with an error', 'role="status" region, always mounted, says why a character or a paste was refused', 'autocomplete="one-time-code" on the first cell only'],
  direction: 'The cells are always dir="ltr": a code is read as it was sent. The label and the messages follow the interface.',
  recipe: 'components/otp-field/otp-field.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom; looked at in one Chromium build through the lab page; not checked with a screen reader, a phone keyboard, message autofill or other browsers',
    'Some Android keyboards send no key and no input event for Backspace on an empty cell: there it does not step back',
    'No WebOTP call: read the message yourself and set `value`',
    '`value` that is not a code (letters in a numeric field, too many characters) throws OtpUsageError, as @hayzo/headless/otp does',
  ],
  tests: Array.from({ length: 21 }, (_, i) => `OT-${String(i + 1).padStart(2, '0')}`),
}
