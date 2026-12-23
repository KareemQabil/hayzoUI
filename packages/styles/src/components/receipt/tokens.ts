/** S2 component tokens of Receipt. Its sizes are not here: paper has one size whatever the screen around it is. Pure aliases of semantic tokens. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.receipt.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-receipt',
  type: 'component',
  tokens: [
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('text-weight', 'font-weight', 'typography.weight.label'),
    alias('strong-weight', 'font-weight', 'typography.weight.action'),
    alias('background', 'color', 'color.surface.raised'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('border-color', 'color', 'color.border.default'),
    alias('rule-color', 'color', 'color.border.strong'),
    alias('border-width', 'dimension', 'shape.border.width'),
  ],
}
