/**
 * S2 component tokens of Alert. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`).
 * Naming rule (AGENTS.md, Styling): what follows a context is named height / padding / font-size / gap / target-min /
 * …size; what a visual system changes carries none of those words.
 *
 * Interim aliases: there is no semantic colour for info, success or warning yet. Info uses the accent; success and
 * warning use the primary text colour, so they are told apart by icon and words, never by a colour we do not have.
 * When `color.status.{info,success,warning}` (and their soft surfaces) exist, only these aliases change.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.alert.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-alert',
  type: 'component',
  tokens: [
    alias('padding', 'dimension', 'control.padding-inline'),
    alias('gap', 'dimension', 'control.gap'),
    alias('stack-gap', 'dimension', 'control.stack-gap'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('inline-font-size', 'dimension', 'control.help-size'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('title-weight', 'font-weight', 'typography.weight.action'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('radius', 'dimension', 'shape.radius.control'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('info.color', 'color', 'color.action.primary'),
    alias('info.background', 'color', 'color.action.primary-soft'),
    alias('info.border', 'color', 'color.border.default'),
    alias('success.color', 'color', 'color.text.primary'),
    alias('success.background', 'color', 'color.surface.sunken'),
    alias('success.border', 'color', 'color.border.default'),
    alias('warning.color', 'color', 'color.text.primary'),
    alias('warning.background', 'color', 'color.surface.sunken'),
    alias('warning.border', 'color', 'color.border.strong'),
    alias('danger.color', 'color', 'color.status.danger'),
    alias('danger.background', 'color', 'color.surface.raised'),
    alias('danger.border', 'color', 'color.status.danger'),
    alias('dismiss.size', 'dimension', 'control.height.sm'),
    alias('dismiss.target-min', 'dimension', 'control.target-min'),
    alias('dismiss.radius', 'dimension', 'shape.radius.action'),
    alias('dismiss.background-hover', 'color', 'color.surface.hover'),
    alias('focus.color', 'color', 'color.focus.ring'),
    alias('focus.width', 'dimension', 'shape.focus.width'),
  ],
}
