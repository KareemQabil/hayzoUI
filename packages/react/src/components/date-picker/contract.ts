import type { AtomContract } from '../contracts'

export const DATE_PICKER_CONTRACT: AtomContract = {
  id: 'atomic.date-picker',
  version: '0.1.0',
  purpose: 'Type a date or pick it from a calendar; both edit one Gregorian ISO value.',
  nonGoals: ['Time of day', 'Week, month and quarter pickers', 'Two dates (DateRangePicker)'],
  element: 'DateField + button[aria-haspopup=dialog] + div[role=dialog] with a Calendar',
  accessibleName: 'The field’s visible label names the group of parts; the button is «فتح التقويم» followed by a text label; the dialog has its own name.',
  anatomy: ['root', 'trigger-icon', 'footer'],
  variants: { part: ['trigger', 'panel'] },
  states: ['closed', 'open', 'empty', 'filled', 'invalid', 'disabled', 'readonly'],
  keyboard: [
    { key: 'All keys of DateField and Calendar', action: 'In their own part' },
    { key: 'Alt + ArrowDown', action: 'Open the calendar from any part' },
    { key: 'Enter / Space on a day', action: 'Pick it, close, and return focus' },
    { key: 'Escape', action: 'Close without a change and return focus' },
    { key: 'Tab past the end of the panel', action: 'Close and go on after the button' },
  ],
  aria: ['button: aria-haspopup="dialog", aria-expanded, aria-controls while open', 'panel: role="dialog", opens on the focused day'],
  direction: 'The panel is aligned with the inline end of the field, under the button, and flips to stay in the viewport.',
  recipe: 'components/date-picker/date-picker.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom) and looked at in Chromium; not checked with a screen reader or on a device',
    'The root is the DateField root (data-hz="date-field"); data-hz="date-picker" marks the button and the panel',
    'On a narrow screen the panel is still a popover, not a full-screen sheet',
    'The panel has no height limit of its own: with touch sizes on a short screen its last row can fall below the fold until the page is scrolled',
    'Limits of DateField and Calendar apply',
  ],
  tests: Array.from({ length: 16 }, (_, i) => `DP-${i + 11}`),
}
