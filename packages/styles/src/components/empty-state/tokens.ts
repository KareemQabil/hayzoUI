/**
 * S2 component tokens of EmptyState. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`).
 * Naming rule (AGENTS.md, Styling): what follows a context is named height / padding / font-size / gap / target-min /
 * …size; what a visual system changes carries none of those words.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.empty-state.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-empty-state',
  type: 'component',
  tokens: [
    alias('padding', 'dimension', 'control.overlay-padding'),
    alias('gap', 'dimension', 'control.gap'),
    alias('stack-gap', 'dimension', 'control.stack-gap'),
    alias('title-size', 'dimension', 'control.title-size'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('icon-size', 'dimension', 'control.height.lg'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('title-weight', 'font-weight', 'typography.weight.action'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
  ],
}
