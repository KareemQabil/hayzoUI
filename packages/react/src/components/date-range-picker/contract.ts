import type { AtomContract } from '../contracts'

export const DATE_RANGE_PICKER_CONTRACT: AtomContract = {
  id: 'atomic.date-range-picker',
  version: '0.1.0',
  purpose: 'Give a first and a last day, typed or picked, as one { start, end } value in Gregorian ISO.',
  nonGoals: ['Times', 'Open-ended ranges', 'Two months side by side', 'Swapping dates typed in the wrong order'],
  element: 'div[role=group] > DateField × 2 + a panel with a RangeCalendar',
  accessibleName: 'The visible label names the group; the two fields inside it are «من» and «إلى».',
  anatomy: ['root', 'label', 'fields', 'preset', 'error', 'error-icon', 'description'],
  variants: { part: ['presets'] },
  states: ['empty', 'half-filled', 'filled', 'end-before-start', 'open', 'range-pending', 'invalid', 'disabled', 'readonly'],
  keyboard: [
    { key: 'All keys of DateField and Calendar', action: 'In their own part' },
    { key: 'Alt + ArrowDown', action: 'Open the calendar from any part' },
    { key: 'Enter / Space on a day', action: 'First press: start. Second: end, then close and return focus' },
    { key: 'Escape', action: 'Drop a half-picked range; a second press closes' },
  ],
  aria: ['group: aria-labelledby → label; aria-describedby → error then description', 'the picker’s own reason is role="alert"', 'presets: a named group of buttons with aria-pressed'],
  direction: 'The start field is at the inline start: on the right in RTL.',
  recipe: 'components/date-range-picker/date-range-picker.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom) and looked at in Chromium; not checked with a screen reader or on a device',
    'One month in the panel',
    'No minimum or maximum length of the range',
    'A typed range longer than ten years is searched for unavailable days only in its first ten years',
    'Limits of DateField, Calendar and DatePicker apply',
  ],
  tests: Array.from({ length: 14 }, (_, i) => `DR-${i + 11}`),
}
