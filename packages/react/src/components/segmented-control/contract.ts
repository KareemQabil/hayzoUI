import type { AtomContract } from '../contracts'

export const SEGMENTED_CONTROL_CONTRACT: AtomContract = {
  id: 'atomic.segmented-control',
  version: '0.1.0',
  purpose: 'One choice from two to five short options that are all in view.',
  nonGoals: ['Switching panels of content (use tabs)', 'Several choices (use checkboxes)', 'Many or long options (use a radio group or a select)'],
  element: 'div[role=radiogroup] > label > input[type=radio]',
  accessibleName: 'aria-labelledby → `label`, also when it is hidden. Each radio by its own label, also when only its icon shows.',
  anatomy: ['root', 'label', 'required', 'control', 'segment', 'input', 'icon', 'segment-label', 'error', 'description'],
  variants: { size: ['sm', 'md', 'lg'] },
  states: ['selected', 'none selected', 'focus-visible', 'disabled', 'readonly', 'invalid'],
  keyboard: [
    { key: 'Tab', action: 'Enters at the chosen segment (or the first enabled one) and leaves' },
    { key: 'ArrowLeft', action: 'RTL: next segment. LTR: previous. Chooses it.' },
    { key: 'ArrowRight', action: 'RTL: previous segment. LTR: next. Chooses it.' },
    { key: 'ArrowDown / ArrowUp', action: 'Next / previous, not mirrored' },
    { key: 'Home / End', action: 'First / last enabled segment' },
    { key: 'Space', action: 'Chooses the focused segment (native)' },
  ],
  aria: ['native radio semantics', 'error then description in aria-describedby', 'aria-invalid, aria-required, aria-readonly, aria-disabled on the group'],
  direction: 'The first segment is at the inline start (right in RTL). Arrows follow what is on screen.',
  recipe: 'components/segmented-control/segmented-control.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: ['Unit-verified in jsdom; looked at once in Chromium, no browser test is recorded in the repository', 'Not checked with a screen reader', 'The selection does not slide between segments', 'Horizontal only; a narrow container wraps the segments'],
  tests: ['SG-01', 'SG-02', 'SG-03', 'SG-04', 'SG-05', 'SG-06', 'SG-07', 'SG-08', 'SG-09', 'SG-10', 'SG-11', 'SG-12', 'SG-13', 'SG-14'],
}
