/** S2 component tokens for Icon. Pure aliases: an icon has a size (from the context) and no colour of its own. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-icon',
  type: 'component',
  tokens: [
    alias('component.icon.size', 'dimension', 'control.indicator-size'),
    alias('component.icon.title-size', 'dimension', 'control.title-size'),
  ],
}
