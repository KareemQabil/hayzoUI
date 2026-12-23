/** S2 component tokens of what only PercentField has: the percent sign beside an empty or edited figure. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.percent-field.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-percent-field',
  type: 'component',
  tokens: [alias('sign-color', 'color', 'color.text.secondary'), alias('sign-font-size', 'dimension', 'control.font-size')],
}
