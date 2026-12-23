import type { AtomContract } from '../contracts'

export const CALENDAR_CONTRACT: AtomContract = {
  id: 'atomic.calendar',
  version: '0.1.0',
  purpose: 'Pick one day, or a first and a last day, from a month grid in the Gregorian or the Umm al-Qura calendar.',
  nonGoals: ['Typing a date (DateField)', 'Events, agendas and week views', 'Time of day', 'Approximate Hijri conversion outside the Umm al-Qura table'],
  element: 'div[role=group] > table[role=grid]',
  accessibleName: 'The `label` names the group; the grid is named by the visible month; each day by its full date in the display calendar.',
  anatomy: ['root', 'switcher', 'switch', 'navigation', 'page', 'page-icon', 'heading', 'select', 'select-icon', 'secondary-heading', 'weeks', 'grid', 'weekday', 'day', 'day-number', 'secondary-day', 'hint', 'notice'],
  variants: { mode: ['single', 'range'] },
  states: ['empty', 'selected', 'range-pending', 'in-range', 'today', 'weekend', 'unavailable', 'outside-limits', 'disabled', 'readonly', 'value-out-of-range'],
  keyboard: [
    { key: 'ArrowLeft / ArrowRight', action: 'Next / previous day in RTL, previous / next day in LTR' },
    { key: 'ArrowUp / ArrowDown', action: 'Same weekday, previous / next week' },
    { key: 'Home / End', action: 'First / last day of the week' },
    { key: 'Ctrl or Meta + Home / End', action: 'First / last day of the month' },
    { key: 'PageUp / PageDown', action: 'Previous / next month of the display calendar; with Shift, year' },
    { key: 'Enter / Space', action: 'Select the focused day' },
    { key: 'Escape', action: 'Drop a half-picked range; otherwise left to the surrounding overlay' },
  ],
  aria: [
    'table role="grid", th scope="col" with the full weekday name, td role="gridcell" with a roving tabindex',
    'aria-selected on picked days, aria-current="date" on today, aria-disabled on days that cannot be picked',
    'aria-multiselectable in range mode; the hint says which end comes next',
    'A month change is announced by a status region',
  ],
  direction: 'Column 0 is the first day of the week at the inline start. Horizontal arrows and the chevrons follow the experience direction; «previous» always goes back in time.',
  recipe: 'components/calendar/calendar.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified (jsdom) and looked at in Chromium; not checked with a screen reader or on a device',
    'Unavailable days are skipped by the arrow keys, so a screen reader meets them only in browse mode',
    'Hijri grids cover Safar 1300 to Dhu al-Qi‘dah 1600; other dates are reported, not approximated',
    'Week facts exist for EG and SA only; elsewhere the week starts on Monday and no weekend is marked unless stated',
    'One month at a time',
  ],
  tests: Array.from({ length: 28 }, (_, i) => `CL-${String(i + 1).padStart(2, '0')}`),
}
