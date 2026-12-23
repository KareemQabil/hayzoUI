/**
 * S2 component tokens for Select: the trigger (a field, so it takes the visual system's field treatment) and the popup
 * panel. The options inside the popup are the Listbox recipe's. Pure aliases (`overridableBy: []`).
 *
 * `field-padding` is the visual system's field inset (0 for an underlined field), hence its name: see the naming rule
 * in AGENTS.md, Styling.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.select.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-select',
  type: 'component',
  tokens: [
    alias('gap', 'dimension', 'control.stack-gap'),
    alias('height.sm', 'dimension', 'control.height.sm'),
    alias('height.md', 'dimension', 'control.height.md'),
    alias('height.lg', 'dimension', 'control.height.lg'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('field-padding', 'dimension', 'shape.field.inset'),
    alias('inner-gap', 'dimension', 'control.gap'),
    alias('icon-size', 'dimension', 'control.indicator-size'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('radius', 'dimension', 'shape.radius.field'),
    alias('background', 'color', 'color.field.surface'),
    alias('background-disabled', 'color', 'color.surface.sunken'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('placeholder', 'color', 'color.text.placeholder'),
    alias('icon-color', 'color', 'color.text.secondary'),
    alias('border-color', 'color', 'color.field.border'),
    alias('border-color-hover', 'color', 'color.text.secondary'),
    alias('border-color-invalid', 'color', 'color.status.danger'),
    alias('border-width-inline', 'dimension', 'shape.field.border-inline'),
    alias('border-width-block-start', 'dimension', 'shape.field.border-block-start'),
    alias('border-width-block-end', 'dimension', 'shape.field.border-block-end'),
    alias('focus.color', 'color', 'color.focus.ring'),
    alias('focus.width', 'dimension', 'shape.focus.width'),
    alias('label.size', 'dimension', 'control.label-size'),
    alias('label.weight', 'font-weight', 'typography.weight.label'),
    alias('label.color', 'color', 'color.text.primary'),
    alias('help.size', 'dimension', 'control.help-size'),
    alias('help.color', 'color', 'color.text.secondary'),
    alias('error.color', 'color', 'color.status.danger'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('clear.background-hover', 'color', 'color.surface.hover'),
    alias('clear.radius', 'dimension', 'shape.radius.indicator'),
    alias('popup.background', 'color', 'color.surface.raised'),
    alias('popup.border-color', 'color', 'color.border.default'),
    alias('popup.border-width', 'dimension', 'shape.border.width'),
    alias('popup.radius', 'dimension', 'shape.radius.control'),
    alias('popup.sheet-radius', 'dimension', 'shape.radius.overlay'),
    alias('popup.shadow', 'shadow', 'elevation.overlay'),
    alias('popup.backdrop', 'color', 'color.overlay.backdrop'),
    alias('transition-duration', 'duration', 'motion.duration.fast'),
    alias('transition-easing', 'easing', 'motion.easing.standard'),
  ],
}
