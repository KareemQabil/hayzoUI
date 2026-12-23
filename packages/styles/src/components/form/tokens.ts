/**
 * S2 component tokens for Form, FormField and FormSummary. Pure aliases of semantic tokens (`{ $ref }`,
 * `overridableBy: []`). Tokens that follow the context end in `gap`, `padding` or `size`, or are `target-min`.
 *
 * `gap` (between fields) borrows `control.overlay-padding`: it is the only semantic size of that magnitude
 * (14 / 20 / 24 px). A semantic `control.section-gap` would say what is meant.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (name: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.form.${name}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-form',
  type: 'component',
  tokens: [
    alias('gap', 'dimension', 'control.overlay-padding'),
    alias('field-gap', 'dimension', 'control.stack-gap'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('label-color', 'color', 'color.text.primary'),
    alias('label-size', 'dimension', 'control.label-size'),
    alias('label-weight', 'font-weight', 'typography.weight.label'),
    alias('help-color', 'color', 'color.text.secondary'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('error-color', 'color', 'color.status.danger'),
    alias('summary-background', 'color', 'color.surface.raised'),
    alias('summary-border-color', 'color', 'color.status.danger'),
    alias('summary-border-width', 'dimension', 'shape.border.width'),
    alias('summary-radius', 'dimension', 'shape.radius.control'),
    alias('summary-padding', 'dimension', 'control.padding-inline'),
    alias('summary-title-color', 'color', 'color.status.danger'),
    alias('summary-text-color', 'color', 'color.text.primary'),
    alias('summary-title-weight', 'font-weight', 'typography.weight.action'),
    alias('target-min', 'dimension', 'control.target-min'),
    alias('focus-color', 'color', 'color.focus.ring'),
    alias('focus-width', 'dimension', 'shape.focus.width'),
    alias('focus-offset', 'dimension', 'shape.focus.offset'),
  ],
}
