/**
 * S2 component tokens of Spinner. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`).
 * Naming rule (AGENTS.md, Styling): what follows a context is named height / padding / font-size / gap / target-min /
 * …size; what a visual system changes carries none of those words.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.spinner.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-spinner',
  type: 'component',
  tokens: [
    alias('size', 'dimension', 'control.indicator-size'),
    alias('gap', 'dimension', 'control.gap'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('color', 'color', 'color.action.primary'),
    alias('label-color', 'color', 'color.text.secondary'),
  ],
}
