import type { AtomContract } from '../contracts'

export const LINK_CONTRACT: AtomContract = {
  id: 'atomic.link',
  version: '0.1.0',
  purpose: 'Go to another page or place. Works as a plain <a> or through any router.',
  nonGoals: ['An action that changes data (use Button)', 'A link that looks like a button', 'Prefetching or route matching: the router does them'],
  element: 'a, or the element returned by `render`',
  accessibleName: 'Its text, followed by «(رابط خارجي)», «(يفتح في تبويب جديد)» or both when they apply.',
  anatomy: ['root', 'icon'],
  variants: { tone: ['accent', 'neutral'], underline: ['always', 'hover'] },
  states: ['idle', 'hover', 'focus-visible', 'current (aria-current)', 'disabled', 'external', 'new tab'],
  keyboard: [
    { key: 'Enter', action: 'Follow the link (native)' },
    { key: 'Space', action: 'Nothing: it scrolls the page, as for every link' },
  ],
  aria: ['disabled → role="link" + aria-disabled="true", no href', 'aria-current passes through and is styled', 'the icon is decorative; its meaning is text'],
  direction: 'The icon follows the text at the inline end and is flipped in RTL. String content is bidi-isolated.',
  recipe: 'components/link/link.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom; looked at in Chromium. Not checked with a screen reader',
    '`external` is stated by the caller: the component does not compare hosts, which a server render cannot do',
    '`render` relies on the caller spreading every prop; the component cannot check it',
    'No minimum target size: a link inside a sentence follows the line (WCAG 2.5.8 exempts it)',
  ],
  tests: ['LK-01', 'LK-02', 'LK-03', 'LK-04', 'LK-05', 'LK-06', 'LK-07', 'LK-08', 'LK-09', 'LK-10', 'LK-11'],
}
