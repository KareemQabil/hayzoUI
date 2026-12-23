import type { AtomContract } from '../contracts'

const TESTS = ['TS-01', 'TS-02', 'TS-03', 'TS-04', 'TS-05', 'TS-06', 'TS-07', 'TS-08', 'TS-09', 'TS-10', 'TS-11', 'TS-12', 'TS-13', 'TS-14', 'TS-15', 'TS-16', 'TS-17', 'TS-18', 'TS-19', 'TS-20', 'TS-21', 'TS-22', 'TS-23', 'TS-24', 'TS-25', 'TS-26', 'TS-27', 'TS-28', 'TS-29', 'TS-30', 'TS-31', 'TS-32', 'TS-33', 'TS-34', 'TS-35', 'TS-36', 'TS-37', 'TS-38', 'TS-39', 'TS-40']

export const TOAST_CONTRACT: AtomContract = {
  id: 'atomic.toast',
  version: '0.1.0',
  purpose: 'Report briefly on something that happened, without taking the person away from what they do.',
  nonGoals: ['A message that must be acted on before going on (Dialog)', 'A state of the page (Alert)', 'The only place an action exists'],
  element: 'li',
  accessibleName: 'None: the message is text. The close and action buttons are described by the title.',
  anatomy: ['root', 'icon', 'content', 'heading', 'tone', 'title', 'count', 'repeated', 'description', 'action', 'close'],
  variants: { tone: ['info', 'success', 'warning', 'danger'] },
  states: ['loading', 'swiping', 'repeated'],
  keyboard: [
    { key: 'Escape', action: 'With focus in a toast, or the pointer over it: close it' },
    { key: 'Enter / Space', action: 'Activate the focused button' },
  ],
  aria: [
    'never a live region itself: its text is written once into the provider’s regions',
    'the icon is aria-hidden; success, warning and danger are also written as hidden text',
  ],
  direction: 'A swipe goes toward the nearest inline edge: left for the end in Arabic, right in English. Touch and pen only.',
  recipe: 'components/toast/toast.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'No bar for the remaining time',
    'No leaving animation',
    'Swiping is horizontal only and was tested with synthetic pointer events, not on a device',
    'No semantic colour exists for success and warning: both use the primary text colour and are told apart by icon and text',
    'Unit-verified (jsdom) and looked at once in Chromium; not verified with a screen reader or on a device',
  ],
  tests: TESTS,
}

export const TOAST_REGION_CONTRACT: AtomContract = {
  id: 'atomic.toast-region',
  version: '0.1.0',
  purpose: 'Hold the visible toasts at one logical corner and make them reachable by keyboard.',
  nonGoals: ['A history of past notifications'],
  element: 'section[aria-label], in a portal, only while a toast is shown',
  accessibleName: '«الإشعارات (F8)» / "Notifications (F8)".',
  anatomy: ['root', 'list', 'queued'],
  variants: { side: ['block-start', 'block-end'], align: ['start', 'center', 'end'] },
  states: ['paused while hovered, focused, or while nobody is looking at the page'],
  keyboard: [
    { key: 'F8', action: 'Move focus to the notifications from anywhere, dialogs included (`hotkey` changes it)' },
    { key: 'Tab / Shift+Tab', action: 'Through the toasts, newest first' },
    { key: 'Escape', action: 'On the region itself: back to where focus was' },
  ],
  aria: [
    '[data-hz=toast-announcer] holds role="status" and role="alert", both in the page before the first toast',
    'announced text is removed after 7 seconds',
    'the portal is never left inert by an open dialog',
  ],
  direction: 'Placement names are logical: block-end-end is bottom-left in Arabic and bottom-right in English.',
  recipe: 'components/toast/toast.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'A stack taller than the screen is not scrollable; keep maxVisible small',
    'One provider per page: two would both answer the hotkey',
    'A dialog from another library that hides the page with aria-hidden may silence the announcements',
    'Unit-verified (jsdom) and looked at once in Chromium; not verified with a screen reader or on a device',
  ],
  tests: TESTS,
}
