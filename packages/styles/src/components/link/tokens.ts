/** S2 component tokens for Link. Pure aliases. The size and the family come from the text around the link. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-link',
  type: 'component',
  tokens: [
    alias('component.link.color.accent', 'color', 'color.action.primary'),
    alias('component.link.color.accent-hover', 'color', 'color.action.primary-hover'),
    alias('component.link.color.neutral', 'color', 'color.text.primary'),
    alias('component.link.color.neutral-hover', 'color', 'color.text.secondary'),
    alias('component.link.weight-current', 'font-weight', 'typography.weight.action'),
    alias('component.link.underline-width', 'dimension', 'shape.border.width'),
    alias('component.link.radius', 'dimension', 'shape.radius.indicator'),
    alias('component.link.focus.color', 'color', 'color.focus.ring'),
    alias('component.link.focus.width', 'dimension', 'shape.focus.width'),
    alias('component.link.focus.offset', 'dimension', 'shape.focus.offset'),
    alias('component.link.disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('component.link.transition-duration', 'duration', 'motion.duration.fast'),
    alias('component.link.transition-easing', 'easing', 'motion.easing.standard'),
  ],
}
