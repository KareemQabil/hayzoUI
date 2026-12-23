/**
 * S2 component tokens for Listbox: the framed field and the list of options (also shown in the popup of Select).
 * Pure aliases of semantic tokens (`overridableBy: []`): a brand changes colours, a visual system shapes and
 * typefaces, a context sizes — all through the semantic tokens.
 *
 * Interim aliases: there is no `space.*` scale yet, so insets use `control.gap` and `control.stack-gap`; there is no
 * soft selected surface of its own, so a chosen option uses `color.action.primary-soft`. The empty box of a multiple
 * list uses `color.text.secondary`: `color.border.strong` is 2.89:1 on the hover tint, below the 3:1 a control needs.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.listbox.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-listbox',
  type: 'component',
  tokens: [
    alias('gap', 'dimension', 'control.stack-gap'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('background', 'color', 'color.surface.raised'),
    alias('background-disabled', 'color', 'color.surface.sunken'),
    alias('border-color', 'color', 'color.border.strong'),
    alias('border-color-invalid', 'color', 'color.status.danger'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('radius', 'dimension', 'shape.radius.control'),
    alias('padding', 'dimension', 'control.stack-gap'),
    alias('focus.color', 'color', 'color.focus.ring'),
    alias('focus.width', 'dimension', 'shape.focus.width'),
    alias('label.size', 'dimension', 'control.label-size'),
    alias('label.weight', 'font-weight', 'typography.weight.label'),
    alias('label.color', 'color', 'color.text.primary'),
    alias('help.size', 'dimension', 'control.help-size'),
    alias('help.color', 'color', 'color.text.secondary'),
    alias('error.color', 'color', 'color.status.danger'),
    alias('disabled-opacity', 'opacity', 'opacity.disabled'),
    alias('option.height', 'dimension', 'control.height.sm'),
    alias('option.target-min', 'dimension', 'control.target-min'),
    alias('option.padding', 'dimension', 'control.gap'),
    alias('option.gap', 'dimension', 'control.gap'),
    alias('option.radius', 'dimension', 'shape.radius.indicator'),
    alias('option.background-active', 'color', 'color.surface.hover'),
    alias('option.background-selected', 'color', 'color.action.primary-soft'),
    alias('option.weight-selected', 'font-weight', 'typography.weight.label'),
    alias('indicator.size', 'dimension', 'control.indicator-size'),
    alias('indicator.radius', 'dimension', 'shape.radius.indicator'),
    alias('indicator.color', 'color', 'color.action.primary'),
    alias('indicator.on-color', 'color', 'color.action.on-primary'),
    alias('indicator.border-color', 'color', 'color.text.secondary'),
  ],
}
