/**
 * S2 component tokens for Separator. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`): a brand
 * changes the colours, a visual system the line weight and the typeface, a context the gap and the label size —
 * all through the semantic tokens, never here.
 *
 * Naming rule (AGENTS.md, Styling): the tokens that follow a context are named `gap` and `label-size`; the ones a
 * visual system changes (`thickness`, `font-family`) carry none of the size words.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-separator',
  type: 'component',
  tokens: [
    alias('component.separator.color', 'color', 'color.border.default'),
    alias('component.separator.thickness', 'dimension', 'shape.border.width'),
    alias('component.separator.gap', 'dimension', 'control.gap'),
    alias('component.separator.label-color', 'color', 'color.text.secondary'),
    alias('component.separator.label-size', 'dimension', 'control.help-size'),
    alias('component.separator.font-family', 'font-family', 'typography.family.ui'),
  ],
}
