/**
 * S2 component tokens for the menus (DropdownMenu and ContextMenu share them). Pure aliases of semantic tokens:
 * a brand changes the colours, a visual system the shape, typeface and elevation, a context the sizes.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.menu.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-menu',
  type: 'component',
  tokens: [
    // Panel
    alias('background', 'color', 'color.surface.raised'),
    alias('border-color', 'color', 'color.border.default'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('radius', 'dimension', 'shape.radius.overlay'),
    alias('shadow', 'shadow', 'elevation.overlay'),
    alias('padding', 'dimension', 'control.stack-gap'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    // Items
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('danger', 'color', 'color.status.danger'),
    alias('item.background-active', 'color', 'color.surface.sunken'),
    alias('item.radius', 'dimension', 'shape.radius.indicator'),
    alias('item.height', 'dimension', 'control.height.sm'),
    alias('item.target-min', 'dimension', 'control.target-min'),
    alias('item.padding-inline', 'dimension', 'control.gap'),
    alias('item.gap', 'dimension', 'control.gap'),
    alias('item.icon-size', 'dimension', 'control.indicator-size'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('group.font-weight', 'font-weight', 'typography.weight.action'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    // Focus and motion
    alias('focus.color', 'color', 'color.focus.ring'),
    alias('focus.width', 'dimension', 'shape.focus.width'),
    alias('focus.offset', 'dimension', 'shape.focus.offset'),
    alias('transition-duration', 'duration', 'motion.duration.fast'),
    alias('transition-easing', 'easing', 'motion.easing.standard'),
  ],
}
