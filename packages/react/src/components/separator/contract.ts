import type { AtomContract } from '../contracts'

export const SEPARATOR_CONTRACT: AtomContract = {
  id: 'atomic.separator',
  version: '0.1.0',
  purpose: 'Divide two groups of content with a line, optionally carrying a short label («أو»).',
  nonGoals: ['Resizable split panes (a focusable separator with a value)', 'Spacing without a line (use layout gaps)', 'Section headings (use a heading)'],
  element: 'div[role=separator] — div[role=none] when decorative',
  accessibleName: 'None for a plain line. With a label: aria-labelledby → the label (children of a separator are presentational, so the text must name it).',
  anatomy: ['root', 'label'],
  variants: { orientation: ['horizontal', 'vertical'] },
  states: ['plain', 'labelled', 'decorative'],
  keyboard: [],
  aria: ['role="separator"; aria-orientation="vertical" only when vertical (horizontal is the role default)', 'labelled → aria-labelledby → label; without a label a caller’s own aria-labelledby or aria-label is kept', 'decorative → role="none", no aria-orientation; a label stays readable as plain text'],
  direction: 'Logical borders only: a vertical separator is an inline-start border, a labelled one flows in the experience direction. No dir prop. A string label is rendered through MixedText, so a foreign-script word is isolated.',
  recipe: 'components/separator/separator.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified only (jsdom): not browser-, screen-reader- or device-verified',
    'Its token layer hz-components-separator is not registered in BASE_LAYERS yet, so it is unstyled inside an ExperienceScope until the lead registers it',
    'Dark appearance: its tokens resolve in unit tests; it was never checked visually',
    'No inset / spacing variants: spacing around it belongs to the layout',
  ],
  tests: ['SEP-01', 'SEP-02', 'SEP-03', 'SEP-04', 'SEP-05', 'SEP-06', 'SEP-07', 'SEP-08'],
}
