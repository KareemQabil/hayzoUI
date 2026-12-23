/** S2 component tokens of TaxSummary. Pure aliases of semantic tokens. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.tax-summary.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-tax-summary',
  type: 'component',
  tokens: [
    alias('gap', 'dimension', 'control.stack-gap'),
    alias('column-gap', 'dimension', 'control.gap'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('total-size', 'dimension', 'control.title-size'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('total-weight', 'font-weight', 'typography.weight.action'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('divider-color', 'color', 'color.border.strong'),
    alias('divider-thickness', 'dimension', 'shape.border.width'),
  ],
}
