/**
 * S2 component tokens of TreeView. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`): what follows a
 * context is named height / padding / font-size / gap / target-min / …size, what a visual system changes is not.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.tree-view.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-tree-view',
  type: 'component',
  tokens: [
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('gap', 'dimension', 'control.gap'),
    alias('stack-gap', 'dimension', 'control.stack-gap'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('row-height', 'dimension', 'control.height.sm'),
    alias('row-padding', 'dimension', 'control.stack-gap'),
    alias('indent-size', 'dimension', 'control.indicator-size'),
    alias('icon-size', 'dimension', 'control.indicator-size'),
    alias('indicator-size', 'dimension', 'control.indicator-size'),
    alias('label-size', 'dimension', 'control.label-size'),
    alias('label-weight', 'font-weight', 'typography.weight.label'),
    alias('weight-selected', 'font-weight', 'typography.weight.action'),
    alias('radius', 'dimension', 'shape.radius.control'),
    alias('background-hover', 'color', 'color.surface.hover'),
    alias('background-selected', 'color', 'color.action.primary-soft'),
    alias('accent', 'color', 'color.action.primary'),
    alias('on-accent', 'color', 'color.action.on-primary'),
    alias('border-color', 'color', 'color.border.strong'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('indicator-radius', 'dimension', 'shape.radius.indicator'),
    alias('error-color', 'color', 'color.status.danger'),
  ],
}
