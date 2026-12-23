/** S2 component tokens of what only QuantityField has: the lines between the number and its two buttons. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.quantity-field.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-quantity-field',
  type: 'component',
  tokens: [
    alias('divider-color', 'color', 'color.border.default'),
    alias('divider-thickness', 'dimension', 'shape.border.width'),
    alias('button-md-size', 'dimension', 'control.height.md'),
    alias('button-sm-size', 'dimension', 'control.height.sm'),
    alias('button-lg-size', 'dimension', 'control.height.lg'),
    alias('padding', 'dimension', 'control.gap'),
  ],
}
