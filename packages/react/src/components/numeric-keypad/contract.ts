import type { AtomContract } from '../contracts'

export const NUMERIC_KEYPAD_CONTRACT: AtomContract = {
  id: 'atomic.numeric-keypad',
  version: '0.1.0',
  purpose: 'Enter a number by touch: into a numeric field, a plain input, or the keypad itself.',
  nonGoals: ['Entering a PIN or a code (leading zeros are not a quantity)', 'Arithmetic', 'Replacing the keyboard of a phone in an ordinary form'],
  element: 'div[role=group]',
  accessibleName: '`label`: shown when the keypad holds the number, read only when it drives a field',
  anatomy: ['root', 'label', 'display', 'value', 'unit', 'keys', 'quick', 'key', 'key-icon', 'message', 'status'],
  variants: { size: ['sm', 'md', 'lg'], layout: ['phone', 'calculator'] },
  states: ['empty', 'disabled', 'refused key'],
  keyboard: [
    { key: 'Tab', action: 'One stop: the last used key' },
    { key: 'Arrow keys', action: 'The key in that direction on screen, the same in RTL and LTR' },
    { key: 'Home / End', action: 'First / last key of the row; with Ctrl, of the keypad' },
    { key: 'Enter / Space', action: 'Presses the key (native)' },
    { key: '0-9, ٠-٩, ۰-۹, . and ٫', action: 'Type that key while the focus is on the keypad' },
    { key: 'Backspace / Delete', action: 'Removes the last digit / clears' },
  ],
  aria: [
    'The number held by the keypad is a role="status" element named by the label: a polite live region',
    'Driving a field: a role="status" element says the number after each key, because the field need not have the focus',
    'A refused key says why in a polite live region that is also visible',
    'Backspace and the decimal key are named; digits are named by the digit drawn on them',
  ],
  direction: 'The keys sit in dir="ltr": their order is never mirrored. The rest follows the scope.',
  recipe: 'components/numeric-keypad/numeric-keypad.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom) and looked at in headless Chromium; no screen reader, no other browser, no phone',
    'No press-and-hold on backspace',
    'It learns the decimals of the hayzo field it drives; a plain input or a field of another library needs `currency` or `maxFractionDigits`',
    'The minimum and maximum of the field are not known to the keypad: the field reports them',
    'Writing into a field that has the focus does not join the browser\'s undo history',
    'No plus/minus key',
  ],
  tests: ['KP-01', 'KP-02', 'KP-03', 'KP-04', 'KP-05', 'KP-06', 'KP-07', 'KP-08', 'KP-09', 'KP-10', 'KP-11', 'KP-12', 'KP-13', 'KP-14', 'KP-15', 'KP-16', 'KP-17', 'KP-18', 'KP-19', 'KP-20', 'KP-21', 'KP-22', 'KP-23', 'KP-24', 'KP-25', 'KP-26', 'KP-27', 'KP-28', 'KP-29', 'KP-30', 'KP-31', 'KP-32', 'KP-33', 'KP-34', 'KP-35'],
}
