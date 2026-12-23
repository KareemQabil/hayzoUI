/**
 * S2 component tokens of the calendar. Pure aliases of semantic tokens (`overridableBy: []`): sizes follow the
 * context, colours the theme, corners and borders the visual system.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string) => ({ path: `component.calendar.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-calendar',
  type: 'component',
  tokens: [
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('small-size', 'dimension', 'control.help-size'),
    alias('cell-size', 'dimension', 'control.height.sm'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('gap', 'dimension', 'control.gap'),
    alias('title-weight', 'font-weight', 'typography.weight.action'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('radius', 'dimension', 'shape.radius.control'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('border-color', 'color', 'color.border.strong'),
    alias('background-hover', 'color', 'color.surface.hover'),
    alias('accent', 'color', 'color.action.primary'),
    alias('on-accent', 'color', 'color.action.on-primary'),
    alias('range-background', 'color', 'color.action.primary-soft'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('transition-duration', 'duration', 'motion.duration.fast'),
    alias('transition-easing', 'easing', 'motion.easing.standard'),
  ],
}
