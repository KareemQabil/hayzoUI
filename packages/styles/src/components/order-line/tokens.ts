/** S2 component tokens of OrderLine and OrderSummary, which share one recipe. Pure aliases of semantic tokens. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.order-line.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-order-line',
  type: 'component',
  tokens: [
    alias('gap', 'dimension', 'control.gap'),
    alias('row-gap', 'dimension', 'control.stack-gap'),
    alias('padding', 'dimension', 'control.gap'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('title-size', 'dimension', 'control.title-size'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('name-weight', 'font-weight', 'typography.weight.label'),
    alias('total-weight', 'font-weight', 'typography.weight.action'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('divider-color', 'color', 'color.border.default'),
    alias('divider-thickness', 'dimension', 'shape.border.width'),
  ],
}
