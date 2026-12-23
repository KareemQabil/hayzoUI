/**
 * S2 component tokens of Stepper. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`): what follows a
 * context is named height / padding / font-size / gap / target-min / …size, what a visual system changes is not.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.stepper.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-stepper',
  type: 'component',
  tokens: [
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('gap', 'dimension', 'control.gap'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
    alias('focus-offset', 'dimension', 'shape.focus.offset'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('transition-duration', 'duration', 'motion.duration.fast'),
    alias('transition-easing', 'easing', 'motion.easing.standard'),
    alias('marker-size', 'dimension', 'control.height.sm'),
    alias('icon-size', 'dimension', 'control.indicator-size'),
    alias('font-weight', 'font-weight', 'typography.weight.label'),
    alias('font-weight-current', 'font-weight', 'typography.weight.action'),
    alias('accent', 'color', 'color.action.primary'),
    alias('on-accent', 'color', 'color.action.on-primary'),
    alias('marker-background', 'color', 'color.surface.raised'),
    alias('marker-border-color', 'color', 'color.border.strong'),
    alias('line-color', 'color', 'color.border.strong'),
    alias('line-width', 'dimension', 'shape.focus.width'),
    alias('error-color', 'color', 'color.status.danger'),
    alias('radius', 'dimension', 'shape.radius.control'),
  ],
}
