/**
 * S2 component tokens of Toast. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`).
 * Naming rule (AGENTS.md, Styling): what follows a context is named height / padding / font-size / gap / target-min /
 * …size; what a visual system changes carries none of those words.
 *
 * Interim aliases: there is no semantic colour for info, success or warning yet. Info uses the accent; success and
 * warning use the primary text colour, so they are told apart by icon and words, never by a colour we do not have.
 * When `color.status.{info,success,warning}` (and their soft surfaces) exist, only these aliases change.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.toast.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-toast',
  type: 'component',
  tokens: [
    alias('padding', 'dimension', 'control.padding-inline'),
    alias('edge-gap', 'dimension', 'control.overlay-padding'),
    alias('gap', 'dimension', 'control.gap'),
    alias('stack-gap', 'dimension', 'control.stack-gap'),
    alias('font-size', 'dimension', 'control.font-size'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('title-weight', 'font-weight', 'typography.weight.action'),
    alias('foreground', 'color', 'color.text.primary'),
    alias('muted', 'color', 'color.text.secondary'),
    alias('background', 'color', 'color.surface.raised'),
    alias('border-color', 'color', 'color.border.default'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('radius', 'dimension', 'shape.radius.overlay'),
    alias('shadow', 'shadow', 'elevation.overlay'),
    alias('info.color', 'color', 'color.action.primary'),
    alias('success.color', 'color', 'color.text.primary'),
    alias('warning.color', 'color', 'color.text.primary'),
    alias('danger.color', 'color', 'color.status.danger'),
    alias('close.size', 'dimension', 'control.height.sm'),
    alias('close.target-min', 'dimension', 'control.target-min'),
    alias('close.radius', 'dimension', 'shape.radius.action'),
    alias('close.background-hover', 'color', 'color.surface.hover'),
    alias('focus.color', 'color', 'color.focus.ring'),
    alias('focus.width', 'dimension', 'shape.focus.width'),
    alias('transition-duration', 'duration', 'motion.duration.fast'),
    alias('transition-easing', 'easing', 'motion.easing.standard'),
  ],
}
