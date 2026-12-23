/** S2 component tokens of the range picker's own frame: label, messages and presets. Pure aliases. */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string) => ({ path: `component.date-range-picker.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-date-range-picker',
  type: 'component',
  tokens: [
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('gap', 'dimension', 'control.stack-gap'),
    alias('fields-gap', 'dimension', 'control.gap'),
    alias('label-size', 'dimension', 'control.label-size'),
    alias('label-weight', 'font-weight', 'typography.weight.label'),
    alias('label-color', 'color', 'color.text.primary'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('help-color', 'color', 'color.text.secondary'),
    alias('error-color', 'color', 'color.status.danger'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('preset-height', 'dimension', 'control.height.sm'),
    alias('preset-padding', 'dimension', 'control.gap'),
    alias('preset-radius', 'dimension', 'shape.radius.control'),
    alias('preset-foreground', 'color', 'color.text.primary'),
    alias('preset-border-color', 'color', 'color.border.strong'),
    alias('preset-border-width', 'dimension', 'shape.border.width'),
    alias('preset-background-hover', 'color', 'color.surface.hover'),
    alias('preset-accent', 'color', 'color.action.primary'),
    alias('preset-on-accent', 'color', 'color.action.on-primary'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
  ],
}
