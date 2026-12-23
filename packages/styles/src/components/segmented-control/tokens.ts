/**
 * S2 component tokens of SegmentedControl. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`): what follows a
 * context is named height / padding / font-size / gap / target-min / …size, what a visual system changes is not.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.segmented-control.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-segmented-control',
  type: 'component',
  tokens: [
    alias('height-sm', 'dimension', 'control.height.sm'),
    alias('height-md', 'dimension', 'control.height.md'),
    alias('height-lg', 'dimension', 'control.height.lg'),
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
    alias('focus-offset', 'dimension', 'shape.focus.offset'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('transition-duration', 'duration', 'motion.duration.fast'),
    alias('transition-easing', 'easing', 'motion.easing.standard'),
    alias('padding-inline', 'dimension', 'control.padding-inline'),
    alias('icon-size', 'dimension', 'control.indicator-size'),
    alias('label-size', 'dimension', 'control.label-size'),
    alias('label-weight', 'font-weight', 'typography.weight.label'),
    alias('font-weight', 'font-weight', 'typography.weight.label'),
    alias('track', 'color', 'color.surface.sunken'),
    alias('track-radius', 'dimension', 'shape.radius.control'),
    alias('background-selected', 'color', 'color.surface.raised'),
    alias('border-color-selected', 'color', 'color.action.primary'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('radius', 'dimension', 'shape.radius.indicator'),
    alias('error-color', 'color', 'color.status.danger'),
  ],
}
