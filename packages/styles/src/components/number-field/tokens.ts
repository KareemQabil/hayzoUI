/**
 * S2 component tokens of the numeric fields' shared frame (NumberField, CurrencyField, PercentField and QuantityField
 * all render it). Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`).
 *
 * Naming rule (AGENTS.md, Styling): what follows a context is named height / padding / font-size / gap / target-min /
 * …size; what a visual system changes carries none of those words, except `padding-inline`, which is the field inset.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.number-field.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-number-field',
  type: 'component',
  tokens: [
    alias('height-sm', 'dimension', 'control.height.sm'),
    alias('height-md', 'dimension', 'control.height.md'),
    alias('height-lg', 'dimension', 'control.height.lg'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('padding-inline', 'dimension', 'shape.field.inset'),
    alias('gap', 'dimension', 'control.stack-gap'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('radius', 'dimension', 'shape.radius.field'),
    alias('background', 'color', 'color.field.surface'),
    alias('background-disabled', 'color', 'color.surface.sunken'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('placeholder', 'color', 'color.text.placeholder'),
    alias('border-color', 'color', 'color.field.border'),
    alias('border-color-hover', 'color', 'color.text.secondary'),
    alias('border-color-invalid', 'color', 'color.status.danger'),
    alias('border-inline', 'dimension', 'shape.field.border-inline'),
    alias('border-block-start', 'dimension', 'shape.field.border-block-start'),
    alias('border-block-end', 'dimension', 'shape.field.border-block-end'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
    alias('label-size', 'dimension', 'control.label-size'),
    alias('label-weight', 'font-weight', 'typography.weight.label'),
    alias('label-color', 'color', 'color.text.primary'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('help-color', 'color', 'color.text.secondary'),
    alias('error-color', 'color', 'color.status.danger'),
    alias('button-color', 'color', 'color.text.secondary'),
    alias('button-color-hover', 'color', 'color.text.primary'),
    alias('button-background-hover', 'color', 'color.surface.hover'),
    alias('button-radius', 'dimension', 'shape.radius.indicator'),
    alias('suggestion-color', 'color', 'color.text.primary'),
    alias('suggestion-background', 'color', 'color.surface.raised'),
    alias('suggestion-border', 'color', 'color.border.strong'),
    alias('suggestion-radius', 'dimension', 'shape.radius.action'),
    alias('suggestion-border-width', 'dimension', 'shape.border.width'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
  ],
}
