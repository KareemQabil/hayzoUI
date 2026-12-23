/**
 * S2 component tokens of Accordion. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`): what follows a
 * context is named height / padding / font-size / gap / target-min / …size, what a visual system changes is not.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.accordion.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-accordion',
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
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('transition-duration', 'duration', 'motion.duration.fast'),
    alias('transition-easing', 'easing', 'motion.easing.standard'),
    alias('height', 'dimension', 'control.height.md'),
    alias('padding-inline', 'dimension', 'control.padding-inline'),
    alias('panel-padding', 'dimension', 'control.overlay-padding'),
    alias('icon-size', 'dimension', 'control.indicator-size'),
    alias('font-weight', 'font-weight', 'typography.weight.action'),
    alias('border-color', 'color', 'color.border.default'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('radius', 'dimension', 'shape.radius.control'),
    alias('background', 'color', 'color.surface.raised'),
    alias('background-hover', 'color', 'color.surface.hover'),
  ],
}
