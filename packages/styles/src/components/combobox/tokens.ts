/**
 * S2 component tokens for Combobox. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`): the control
 * reads the same semantics as the text field, the list the same surface as the popover, so a brand, a visual system or
 * a context changes them together.
 *
 * Naming rule (AGENTS.md, Styling): tokens that follow a context are named `height`, `padding`, `font-size`, `gap`,
 * `target-min` or `…-size`. `field-padding-inline` is the one that follows both a context and a visual system.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.combobox.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-combobox',
  type: 'component',
  tokens: [
    // Field
    alias('height.sm', 'dimension', 'control.height.sm'),
    alias('height.md', 'dimension', 'control.height.md'),
    alias('height.lg', 'dimension', 'control.height.lg'),
    alias('field-padding-inline', 'dimension', 'shape.field.inset'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('label-size', 'dimension', 'control.label-size'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('icon-size', 'dimension', 'control.indicator-size'),
    alias('gap', 'dimension', 'control.gap'),
    alias('stack-gap', 'dimension', 'control.stack-gap'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('label-weight', 'font-weight', 'typography.weight.label'),
    alias('radius', 'dimension', 'shape.radius.field'),
    alias('border-width-inline', 'dimension', 'shape.field.border-inline'),
    alias('border-width-block-start', 'dimension', 'shape.field.border-block-start'),
    alias('border-width-block-end', 'dimension', 'shape.field.border-block-end'),
    alias('background', 'color', 'color.field.surface'),
    alias('background-disabled', 'color', 'color.surface.sunken'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('placeholder', 'color', 'color.text.placeholder'),
    alias('icon-color', 'color', 'color.text.secondary'),
    alias('border-color', 'color', 'color.field.border'),
    alias('border-color-hover', 'color', 'color.text.secondary'),
    alias('border-color-invalid', 'color', 'color.status.danger'),
    alias('label-color', 'color', 'color.text.primary'),
    alias('help-color', 'color', 'color.text.secondary'),
    alias('error-color', 'color', 'color.status.danger'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    // List
    alias('list-background', 'color', 'color.surface.raised'),
    alias('list-border-color', 'color', 'color.border.default'),
    alias('list-border-width', 'dimension', 'shape.border.width'),
    alias('list-radius', 'dimension', 'shape.radius.overlay'),
    alias('list-shadow', 'shadow', 'elevation.overlay'),
    alias('option-padding-inline', 'dimension', 'control.padding-inline'),
    alias('option-background-active', 'color', 'color.surface.sunken'),
    alias('option-accent', 'color', 'color.action.primary'),
    alias('mark-background', 'color', 'color.action.primary-soft'),
    alias('mark-color', 'color', 'color.action.primary'),
    alias('transition-duration', 'duration', 'motion.duration.fast'),
    alias('transition-easing', 'easing', 'motion.easing.standard'),
  ],
}
