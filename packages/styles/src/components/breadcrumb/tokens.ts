/**
 * S2 component tokens of Breadcrumb. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`): what follows a
 * context is named height / padding / font-size / gap / target-min / …size, what a visual system changes is not.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.breadcrumb.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-breadcrumb',
  type: 'component',
  tokens: [
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('gap', 'dimension', 'control.gap'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
    alias('focus-offset', 'dimension', 'shape.focus.offset'),
    alias('icon-size', 'dimension', 'control.indicator-size'),
    alias('link', 'color', 'color.action.primary'),
    alias('link-hover', 'color', 'color.action.primary-hover'),
    alias('radius', 'dimension', 'shape.radius.indicator'),
  ],
}
