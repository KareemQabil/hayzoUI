import type { AtomContract } from '../contracts'

export const ACCORDION_CONTRACT: AtomContract = {
  id: 'atomic.accordion',
  version: '0.1.0',
  purpose: 'Sections that open and close under their own headings, one at a time or several.',
  nonGoals: ['Switching between views of equal weight (use tabs)', 'A hierarchy (use a tree view)', 'Steps in order (use a stepper)'],
  element: 'div > h3 > button[aria-expanded] + div',
  accessibleName: 'Each header button by its label and description; each panel by its header.',
  anatomy: ['root', 'item', 'header', 'heading', 'trigger', 'text', 'label', 'description', 'indicator', 'extra', 'panel'],
  variants: { variant: ['outline', 'plain'] },
  states: ['open', 'closed', 'disabled', 'locked (the open section of a group that must keep one)'],
  keyboard: [
    { key: 'Enter / Space', action: 'Opens or closes the section (native button)' },
    { key: 'ArrowDown / ArrowUp / Home / End', action: 'Between headers, wrapping, skipping disabled ones. Not mirrored.' },
    { key: 'Tab', action: 'Every header is a tab stop; the content of closed sections is not reachable' },
  ],
  aria: ['aria-expanded and aria-controls on the button', 'locked → aria-disabled="true", still focusable', 'role="region" named by the header, up to six sections'],
  direction: 'Text at the inline start, chevron and `extra` at the inline end. The chevron points down or up, so it needs no mirroring.',
  recipe: 'components/accordion/accordion.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: ['Unit-verified in jsdom; looked at once in Chromium, no browser test is recorded in the repository', 'Not checked with a screen reader', 'Closed sections are hidden from the browser’s find-in-page', 'Opening is not animated', 'Closed content stays mounted'],
  tests: ['AC-01', 'AC-02', 'AC-03', 'AC-04', 'AC-05', 'AC-06', 'AC-07', 'AC-08', 'AC-09', 'AC-10', 'AC-11', 'AC-12', 'AC-13', 'AC-14'],
}
