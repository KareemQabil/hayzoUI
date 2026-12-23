import type { AtomContract } from '../contracts'

export const ICON_BUTTON_CONTRACT: AtomContract = {
  id: 'atomic.icon-button',
  version: '0.1.0',
  purpose: 'One action shown as an icon, where the place makes a visible word unnecessary (a toolbar, a table row).',
  nonGoals: ['An action nobody would recognise from the picture (use Button with a word)', 'Navigation (use Link)', 'A decorative icon (use Icon)'],
  element: 'button',
  accessibleName: 'aria-label from `label` (required). While loading the state is appended: «حذف، جارٍ التنفيذ».',
  anatomy: ['root', 'icon', 'spinner'],
  variants: { variant: ['ghost', 'outline', 'solid'], tone: ['neutral', 'accent', 'danger'], size: ['sm', 'md', 'lg'] },
  states: ['idle', 'hover', 'pressed', 'focus-visible', 'disabled', 'loading', 'with tooltip'],
  keyboard: [
    { key: 'Enter / Space', action: 'Activate (native)' },
    { key: 'Enter / Space while loading', action: 'Ignored; never acts twice' },
    { key: 'Escape', action: 'Hides the tooltip, when there is one' },
  ],
  aria: ['disabled → native disabled', 'loading → aria-busy + aria-disabled, stays focusable', 'a tooltip that repeats the label adds no description; any other tooltip is aria-describedby while shown'],
  direction: 'Square, so nothing moves. A directional icon flips by its own rule.',
  recipe: 'components/icon-button/icon-button.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom; looked at in Chromium. Not checked with a screen reader or on a touch device',
    'A tooltip never appears on touch, so the picture alone has to be clear there',
    'No `soft` variant, for the reason given in the package README',
    'No toggle state of its own: `aria-pressed` passes through and is not styled',
  ],
  tests: ['IBT-01', 'IBT-02', 'IBT-03', 'IBT-04', 'IBT-05', 'IBT-06', 'IBT-07', 'IBT-08', 'IBT-09', 'IBT-10', 'IBT-11'],
}
