/** S2 component tokens for IconButton. Pure aliases of the semantic tokens Button uses, so the two stay a family. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-icon-button',
  type: 'component',
  tokens: [
    alias('component.icon-button.height.sm', 'dimension', 'control.height.sm'),
    alias('component.icon-button.height.md', 'dimension', 'control.height.md'),
    alias('component.icon-button.height.lg', 'dimension', 'control.height.lg'),
    alias('component.icon-button.target-min', 'dimension', 'control.target-min'),
    alias('component.icon-button.icon-size', 'dimension', 'control.title-size'),
    alias('component.icon-button.radius', 'dimension', 'shape.radius.action'),
    alias('component.icon-button.border-width', 'dimension', 'shape.border.width'),
    alias('component.icon-button.shadow', 'shadow', 'elevation.action'),
    alias('component.icon-button.accent.background', 'color', 'color.action.primary'),
    alias('component.icon-button.accent.background-hover', 'color', 'color.action.primary-hover'),
    alias('component.icon-button.accent.foreground', 'color', 'color.action.on-primary'),
    alias('component.icon-button.accent.tint', 'color', 'color.action.primary-soft'),
    alias('component.icon-button.neutral.foreground', 'color', 'color.text.primary'),
    alias('component.icon-button.neutral.background', 'color', 'color.surface.sunken'),
    alias('component.icon-button.neutral.border', 'color', 'color.border.strong'),
    alias('component.icon-button.neutral.tint', 'color', 'color.surface.hover'),
    alias('component.icon-button.danger.background', 'color', 'color.status.danger'),
    alias('component.icon-button.danger.background-hover', 'color', 'color.status.danger-hover'),
    alias('component.icon-button.danger.foreground', 'color', 'color.status.on-danger'),
    alias('component.icon-button.focus.color', 'color', 'color.focus.ring'),
    alias('component.icon-button.focus.width', 'dimension', 'shape.focus.width'),
    alias('component.icon-button.focus.offset', 'dimension', 'shape.focus.offset'),
    alias('component.icon-button.disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('component.icon-button.transition-duration', 'duration', 'motion.duration.fast'),
    alias('component.icon-button.transition-easing', 'easing', 'motion.easing.standard'),
  ],
}
