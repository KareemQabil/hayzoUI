import type { AtomContract } from '../contracts'

const KEYBOARD: AtomContract['keyboard'] = [
  { key: 'ArrowDown / ArrowUp', action: 'Next / previous item of the current menu, wrapping; disabled items are skipped' },
  { key: 'Home / End / PageUp / PageDown', action: 'First / last item; ten items up / down' },
  { key: 'Inline-end arrow (ArrowLeft in RTL, ArrowRight in LTR)', action: 'Opens the submenu of the active item on its first item' },
  { key: 'Inline-start arrow (ArrowRight in RTL, ArrowLeft in LTR)', action: 'Closes the current submenu and returns to its item' },
  { key: 'Enter', action: 'Chooses the item and closes; opens a submenu; changes a checkbox or radio item and closes' },
  { key: 'Space', action: 'Like Enter, but a checkbox or radio item changes and the menu stays open' },
  { key: 'Escape', action: 'Closes one level; at the root closes the menu and returns focus' },
  { key: 'Tab / Shift+Tab', action: 'Closes everything; focus moves on from the trigger, not from the portal' },
  { key: 'Text', action: 'Typeahead in the current menu, Arabic-aware (digits of any system, tashkeel ignored)' },
]
const SHARED_LIMITS = [
  'Unit-verified in jsdom; keyboard, hover and focus were tried once by script in Chromium, no browser test is recorded in the repository',
  'Not checked with screen readers or on touch devices',
  '`shortcut` is a hint only: the menu binds no key. An application that binds one must compare event.code too, because Ctrl+S under an Arabic layout reports key «س»',
  'No link items, no search field inside the menu, no menubar',
  'A screen reader that moves DOM focus onto an item without a key or a click does not move the active item',
]

export const MENU_CONTRACT: AtomContract = {
  id: 'atomic.menu',
  version: '0.1.0',
  purpose: 'A list of actions opened from a button, with groups, checkable items, submenus and shortcut hints.',
  nonGoals: ['Choosing a form value (use a select or combobox)', 'Site navigation (use links)', 'Arbitrary content (use a popover)'],
  element: 'div[role=menu] per open level, all in one portal',
  accessibleName: 'aria-label from `label`; a submenu is named by the item that opens it; an item by its label only, its description and shortcut are its description.',
  anatomy: ['root', 'item', 'indicator', 'icon', 'text', 'label', 'description', 'shortcut', 'submenu-icon', 'group', 'group-label', 'separator', 'empty'],
  variants: { tone: ['neutral', 'danger'] },
  states: ['open', 'active', 'checked', 'disabled', 'submenu open', 'empty'],
  keyboard: [{ key: 'Trigger: Enter / Space / ArrowDown', action: 'Opens on the first item' }, { key: 'Trigger: ArrowUp', action: 'Opens on the last item' }, ...KEYBOARD],
  aria: [
    'trigger: aria-haspopup="menu", aria-expanded, aria-controls while open',
    'menuitem | menuitemcheckbox | menuitemradio with aria-checked, aria-disabled',
    'submenu item: aria-haspopup="menu", aria-expanded, aria-controls while open',
    'role="group" named by its label; role="separator"',
  ],
  direction: 'Submenus open on the inline-end side and flip when there is no room; the arrow that opens one follows. Shortcuts are LTR-isolated. No dir prop on the component.',
  recipe: 'components/menu/menu.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: SHARED_LIMITS,
  tests: ['MN-01', 'MN-02', 'MN-03', 'MN-04', 'MN-05', 'MN-06', 'MN-07', 'MN-08', 'MN-09', 'MN-10', 'MN-11', 'MN-12', 'MN-13', 'MN-14', 'MN-15', 'MN-16', 'MN-22', 'MN-23', 'MN-24', 'MN-25', 'MN-26', 'MN-27', 'MN-28', 'MN-29', 'MN-30', 'MN-31', 'MN-32', 'MN-34', 'MN-38', 'MN-39', 'MN-40', 'MN-41', 'MN-42', 'MN-43', 'MN-44', 'MN-45', 'MN-46', 'MN-47', 'MN-48', 'MN-49', 'MN-50'],
}

export const CONTEXT_MENU_CONTRACT: AtomContract = {
  id: 'atomic.context-menu',
  version: '0.1.0',
  purpose: 'The same menu, opened for an area by right click, long press, Shift+F10 or the Menu key.',
  nonGoals: ['The only way to reach an action: offer the same actions in a visible place too'],
  element: 'div[role=group] around the content; the menu itself is atomic.menu',
  accessibleName: 'aria-label from `label`, on the area and on the menu.',
  anatomy: ['root', 'hint'],
  variants: {},
  states: ['closed', 'open', 'disabled'],
  keyboard: [{ key: 'Shift+F10 / ContextMenu', action: 'Opens at the focused element, on the first item' }, ...KEYBOARD],
  aria: ['role="group" named by `label`', 'aria-describedby → a hidden hint that states the key'],
  direction: 'At a pointer position the menu extends to the inline end (leftwards in RTL). The position itself is physical and never mirrored.',
  recipe: 'components/menu/menu.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [...SHARED_LIMITS, 'Long press is timed by the component (500 ms) and was exercised with simulated events only', 'Text fields inside the area keep the browser’s own menu'],
  tests: ['MN-17', 'MN-18', 'MN-19', 'MN-20', 'MN-21', 'MN-25', 'MN-26', 'MN-27', 'MN-29', 'MN-33', 'MN-35', 'MN-36', 'MN-37', 'MN-39'],
}
