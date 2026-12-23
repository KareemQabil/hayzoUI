/**
 * S2 component tokens for DataGrid. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`): a brand changes
 * the colours, a visual system the shape and typeface, a context the sizes. The grid reads its row height back from
 * the page to know which rows are on screen, so a context changes the density and nothing else has to know.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.data-grid.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-data-grid',
  type: 'component',
  tokens: [
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('header.font-size', 'dimension', 'control.label-size'),
    alias('header.weight', 'font-weight', 'typography.weight.label'),
    alias('header.color', 'color', 'color.text.primary'),
    alias('header.background', 'color', 'color.surface.sunken'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('gap', 'dimension', 'control.gap'),
    alias('row-height', 'dimension', 'control.height.md'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('cell-padding-inline', 'dimension', 'control.padding-inline'),
    alias('icon-size', 'dimension', 'control.indicator-size'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('background', 'color', 'color.surface.raised'),
    alias('row-hover', 'color', 'color.surface.hover'),
    alias('row-selected', 'color', 'color.action.primary-soft'),
    alias('group-background', 'color', 'color.surface.sunken'),
    alias('border-color', 'color', 'color.border.default'),
    alias('pin-edge-color', 'color', 'color.border.strong'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('radius', 'dimension', 'shape.radius.field'),
    alias('accent', 'color', 'color.action.primary'),
    alias('danger', 'color', 'color.status.danger'),
    alias('focus.color', 'color', 'color.focus.ring'),
    alias('focus.width', 'dimension', 'shape.focus.width'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
  ],
}
