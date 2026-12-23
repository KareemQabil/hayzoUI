import type { AtomContract } from '../contracts'

export const ICON_CONTRACT: AtomContract = {
  id: 'atomic.icon',
  version: '0.1.0',
  purpose: 'A small drawing beside or instead of a word, flipped in RTL only when its meaning is directional.',
  nonGoals: ['A button (use IconButton)', 'Illustrations, logos and flags', 'Currency signs: they are text and belong to the amount', 'Icon fonts'],
  element: 'svg > g',
  accessibleName: 'None by default (aria-hidden). With `label` (or `aria-label`, `aria-labelledby`): role="img" and that name.',
  anatomy: ['root'],
  variants: { size: ['sm', 'md', 'lg'], mirror: ['auto', 'never'] },
  states: ['decorative', 'labelled'],
  keyboard: [],
  aria: ['no label → aria-hidden="true"', 'label → role="img" + aria-label', 'focusable="false"'],
  direction: 'Drawn for LTR. An `auto` icon is flipped by a transform attribute on the inner <g> when the scope is RTL; every icon states its rule and reason in ICONS.',
  recipe: 'components/icon/icon.css',
  supportedContexts: ['erp-compact', 'pos-touch', 'saas-responsive'],
  limitations: [
    'Unit-verified in jsdom; the set was looked at in Chromium in both directions, in light and dark',
    'Outline style only; one stroke width at every size',
    'The whole set is one table, so importing Icon brings every glyph',
    'The mirroring rules come from a corpus entry marked needs-review',
  ],
  tests: ['IC-01', 'IC-02', 'IC-03', 'IC-04', 'IC-05', 'IC-06', 'IC-07', 'IC-08', 'IC-09', 'IC-10', 'IC-11'],
}
