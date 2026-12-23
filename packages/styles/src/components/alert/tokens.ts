/**
 * S2 component tokens of Alert. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`).
 * Naming rule (AGENTS.md, Styling): what follows a context is named height / padding / font-size / gap / target-min /
 * …size; what a visual system changes carries none of those words.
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
    alias('info.color', 'color', 'color.status.info'),
    alias('info.background', 'color', 'color.status.info-soft'),
    alias('info.border', 'color', 'color.border.default'),
    alias('success.color', 'color', 'color.status.success'),
    alias('success.background', 'color', 'color.status.success-soft'),
    alias('success.border', 'color', 'color.border.default'),
    alias('warning.color', 'color', 'color.status.warning'),
    alias('warning.background', 'color', 'color.status.warning-soft'),
    alias('warning.border', 'color', 'color.status.warning'),
    alias('danger.color', 'color', 'color.status.danger'),
    alias('danger.background', 'color', 'color.status.danger-soft'),
    alias('danger.border', 'color', 'color.status.danger'),
    alias('dismiss.size', 'dimension', 'control.height.sm'),
    alias('dismiss.target-min', 'dimension', 'control.target-min'),
    alias('dismiss.radius', 'dimension', 'shape.radius.action'),
    alias('dismiss.background-hover', 'color', 'color.surface.hover'),
    alias('focus.color', 'color', 'color.focus.ring'),
    alias('focus.width', 'dimension', 'shape.focus.width'),
  ],
}
