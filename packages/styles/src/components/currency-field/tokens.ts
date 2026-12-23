/** S2 component tokens of what only CurrencyField has: the currency next to the amount. The frame is number-field's. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.currency-field.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-currency-field',
  type: 'component',
  tokens: [alias('mark-color', 'color', 'color.text.secondary'), alias('mark-font-size', 'dimension', 'control.label-size')],
}
