/**
 * S2 component tokens for PhoneField. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`): a brand changes
 * the colours, a visual system the shape of the field and the typeface, a context the sizes, all through the semantic
 * tokens and never here. Names that follow the context say so (`height`, `gap`, `padding`, `…size`).
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.phone-field.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-phone-field',
  type: 'component',
  tokens: [
    alias('gap', 'dimension', 'control.stack-gap'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('label.size', 'dimension', 'control.label-size'),
    alias('label.weight', 'font-weight', 'typography.weight.label'),
    alias('label.color', 'color', 'color.text.primary'),
    alias('help.size', 'dimension', 'control.help-size'),
    alias('help.color', 'color', 'color.text.secondary'),
    alias('error.color', 'color', 'color.status.danger'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('background', 'color', 'color.field.surface'),
    alias('background-disabled', 'color', 'color.surface.sunken'),
    alias('border-color', 'color', 'color.field.border'),
    alias('border-color-hover', 'color', 'color.text.secondary'),
    alias('border-color-invalid', 'color', 'color.status.danger'),
    alias('border-width-inline', 'dimension', 'shape.field.border-inline'),
    alias('border-width-block-start', 'dimension', 'shape.field.border-block-start'),
    alias('border-width-block-end', 'dimension', 'shape.field.border-block-end'),
    alias('radius', 'dimension', 'shape.radius.field'),
    alias('focus.color', 'color', 'color.focus.ring'),
    alias('focus.width', 'dimension', 'shape.focus.width'),
    alias('focus.offset', 'dimension', 'shape.focus.offset'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('placeholder', 'color', 'color.text.placeholder'),
    alias('padding-inline', 'dimension', 'shape.field.inset'),
    alias('height', 'dimension', 'control.height.md'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('affix-gap', 'dimension', 'control.gap'),
    alias('affix.color', 'color', 'color.text.secondary'),
  ],
}
