import type { AtomContract } from '../contracts'

export const SLIDER_CONTRACT: AtomContract = {
  id: 'atomic.slider',
  version: '0.1.0',
  purpose: 'Choose a number where the position matters more than the exact digits.',
  nonGoals: ['Entering an exact amount (use a number field)', 'Showing progress', 'Rating'],
  element: 'input[type=range] inside a drawn thumb',
  accessibleName: 'label for → input, also when the label is hidden.',
  anatomy: ['root', 'header', 'label', 'value', 'control', 'track', 'fill', 'thumb', 'input', 'mark', 'mark-label', 'error', 'description'],
  variants: { orientation: ['horizontal', 'vertical'] },
  states: ['focus-visible', 'dragging', 'disabled', 'readonly', 'invalid'],
  keyboard: [
    { key: 'ArrowLeft', action: 'RTL: one step up. LTR: one step down.' },
    { key: 'ArrowRight', action: 'RTL: one step down. LTR: one step up.' },
    { key: 'ArrowUp / ArrowDown', action: 'One step up / down in both directions' },
    { key: 'PageUp / PageDown / Shift+arrow', action: 'A large step (ten steps, or `largeStep`)' },
    { key: 'Home / End', action: 'Minimum / maximum, not mirrored' },
  ],
  aria: ['native slider semantics', 'aria-valuetext in the display numerals, or from `formatValue`', 'aria-invalid, aria-describedby, aria-readonly', 'aria-orientation="vertical" when vertical'],
  direction: 'The minimum is at the inline start: on the right in RTL. `contentDirection` pins a physical scale.',
  recipe: 'components/slider/slider.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: ['Unit-verified in jsdom; dragged with a mouse once by script in Chromium, no browser test is recorded in the repository', 'Not checked with a screen reader or on a touch device', 'Linear scale only', 'The value always exists: there is no empty state', 'Mark labels are not kept apart: choose few enough to fit'],
  tests: ['SLD-01', 'SLD-02', 'SLD-03', 'SLD-04', 'SLD-05', 'SLD-06', 'SLD-07', 'SLD-08', 'SLD-10', 'SLD-11', 'SLD-12', 'SLD-13', 'SLD-14', 'SLD-15', 'SLD-16', 'SLD-17', 'SLD-19', 'SLD-20', 'SLD-21', 'SLD-22'],
}

export const RANGE_SLIDER_CONTRACT: AtomContract = {
  ...SLIDER_CONTRACT,
  id: 'atomic.range-slider',
  purpose: 'Choose a lower and an upper bound on one scale.',
  element: 'div[role=group] with one input[type=range] per bound',
  accessibleName: 'The group by `label`; each input by the label and «الحد الأدنى» / «الحد الأعلى».',
  keyboard: [...SLIDER_CONTRACT.keyboard, { key: 'Tab', action: 'Lower bound, then upper bound, in both directions' }],
  aria: [...SLIDER_CONTRACT.aria, 'min and max of each input are narrowed by the other thumb'],
  limitations: [...SLIDER_CONTRACT.limitations, 'Two thumbs only; they stop at each other'],
  tests: ['SLD-05', 'SLD-06', 'SLD-07', 'SLD-09', 'SLD-10', 'SLD-13', 'SLD-14', 'SLD-15', 'SLD-16', 'SLD-18'],
}
