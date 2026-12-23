/**
 * S2 component tokens of the date field. Pure aliases of the semantic tokens the text field uses, so a date in a
 * form looks like the fields around it in every visual system and context.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string) => ({ path: `component.date-field.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-date-field',
  type: 'component',
  tokens: [
    alias('height', 'dimension', 'control.height.md'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('field-padding', 'dimension', 'shape.field.inset'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('gap', 'dimension', 'control.stack-gap'),
    alias('radius', 'dimension', 'shape.radius.field'),
    alias('part-radius', 'dimension', 'shape.radius.indicator'),
    alias('background', 'color', 'color.field.surface'),
    alias('background-disabled', 'color', 'color.surface.sunken'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('placeholder', 'color', 'color.text.placeholder'),
    alias('border-color', 'color', 'color.field.border'),
    alias('border-color-hover', 'color', 'color.text.secondary'),
    alias('border-color-invalid', 'color', 'color.status.danger'),
    alias('border-width-inline', 'dimension', 'shape.field.border-inline'),
    alias('border-width-block-start', 'dimension', 'shape.field.border-block-start'),
    alias('border-width-block-end', 'dimension', 'shape.field.border-block-end'),
    alias('part-background', 'color', 'color.action.primary'),
    alias('part-foreground', 'color', 'color.action.on-primary'),
    alias('accent', 'color', 'color.action.primary'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
    alias('label-size', 'dimension', 'control.label-size'),
    alias('label-weight', 'font-weight', 'typography.weight.label'),
    alias('label-color', 'color', 'color.text.primary'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('help-color', 'color', 'color.text.secondary'),
    alias('error-color', 'color', 'color.status.danger'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
  ],
}
