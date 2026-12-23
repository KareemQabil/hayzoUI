import type { AtomContract } from '../components/contracts'

export const EXPERIENCE_CONTRACT: AtomContract = {
  id: 'atomic.experience',
  version: '0.1.0',
  purpose: 'Draw the layout tree that a composition grammar makes of a task: the same task becomes a keyboard till or a touch board without a second screen.',
  nonGoals: ['Choosing the grammar for you', 'Domain logic (totals, tax, availability of stock)', 'Multi-step flows: each step is a task', 'Application shell and routing'],
  element: 'div[role=group] holding one labelled <section> per persistent region',
  accessibleName: '`label`, or the goal of the task. Regions are named by role; with `label` its text is added, so two experiences on a page keep unique landmarks.',
  anatomy: ['root', 'stack', 'split', 'pane', 'region', 'state', 'values', 'item', 'label', 'value', 'stale', 'none', 'details', 'details-label', 'entries', 'entry', 'entry-main', 'entry-field', 'entry-label', 'empty', 'openers', 'actions', 'action', 'menu', 'trigger', 'gap'],
  variants: { grammar: ['operator-dense', 'touch-guided', 'balanced-responsive', 'your own'], viewport: ['narrow', 'medium', 'wide'], containment: ['none', 'outlined', 'tinted', 'filled', 'surface'] },
  states: ['the states of the task: unavailable actions are disabled, hidden information is not drawn, stale information says so'],
  keyboard: [
    { key: 'The accelerator of an action (F8, Ctrl+Enter…)', action: 'Takes the action, from anywhere inside the experience. A Backspace shortcut stays with a field that has text' },
    { key: 'Enter in a search field whose collection is on demand', action: 'Opens the collection with what was found' },
    { key: 'Escape', action: 'Closes the open drawer, menu or question; withdraws a button that waits for a second press' },
    { key: 'Tab', action: 'Follows the tree: regions from the logical start to the logical end, the primary action last in the command bar' },
  ],
  aria: ['region → <section aria-label>', 'state of the task → role="status", role="alert" for an error', 'accelerator → aria-keyshortcuts', 'on-demand region → button aria-haspopup="dialog" aria-expanded', 'loading → aria-busy on the root'],
  direction: 'Logical properties only. The tree of a right-to-left interface is the tree of a left-to-right one; nothing here reads the direction except to pass it to the grammar.',
  recipe: 'components/experience/experience.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom. The labs were looked at in Chromium; no browser test is kept, and no screen reader or touch device was used',
    'A renderer for an action that the grammar puts in a menu is not called: a menu item is a label',
    'Shortcuts show Ctrl on every platform; Command works too. They were not checked against every browser’s reserved keys',
    'Switching the grammar or the viewport class remounts the regions: keep typed values in `values`',
    'The tinted emphasis of actions is an outline in the accent tone until a soft button exists',
    'An input of type `choice` or `datetime` is a plain text field: a task lists no options, and there is no date and time field yet',
    'A tooltip that is showing anywhere on the page counts as an open layer, so shortcuts rest until it closes',
    'A datetime is shown as recorded, in its own offset',
  ],
  tests: Array.from({ length: 46 }, (_, i) => `XR-${String(i + 1).padStart(2, '0')}`),
}
