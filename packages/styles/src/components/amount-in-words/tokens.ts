/** S2 component tokens of AmountInWords. Pure aliases of semantic tokens. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.amount-in-words.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-amount-in-words',
  type: 'component',
  tokens: [
    alias('font-size', 'dimension', 'control.font-size'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('label-color', 'color', 'color.text.secondary'),
  ],
}
