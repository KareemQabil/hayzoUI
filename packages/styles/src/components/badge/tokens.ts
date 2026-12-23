/**
 * S2 component tokens of Badge. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`).
 * Naming rule (AGENTS.md, Styling): what follows a context is named height / padding / font-size / gap / target-min /
 * …size; what a visual system changes carries none of those words.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.badge.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-badge',
  type: 'component',
  tokens: [
    alias('font-size', 'dimension', 'control.help-size'),
    alias('padding', 'dimension', 'control.gap'),
    alias('gap', 'dimension', 'control.stack-gap'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('font-weight', 'font-weight', 'typography.weight.action'),
    alias('border-width', 'dimension', 'shape.border.width'),
    alias('radius', 'dimension', 'shape.radius.indicator'),
    alias('border-color', 'color', 'color.border.strong'),
    alias('surface', 'color', 'color.surface.raised'),
    alias('neutral.color', 'color', 'color.text.primary'),
    alias('neutral.background', 'color', 'color.surface.sunken'),
    alias('neutral.on-solid', 'color', 'color.surface.raised'),
    alias('accent.color', 'color', 'color.action.primary'),
    alias('accent.background', 'color', 'color.action.primary-soft'),
    alias('accent.on-solid', 'color', 'color.action.on-primary'),
    alias('info.color', 'color', 'color.status.info'),
    alias('info.background', 'color', 'color.status.info-soft'),
    alias('info.on-solid', 'color', 'color.status.on-info'),
    alias('success.color', 'color', 'color.status.success'),
    alias('success.background', 'color', 'color.status.success-soft'),
    alias('success.on-solid', 'color', 'color.status.on-success'),
    alias('warning.color', 'color', 'color.status.warning'),
    alias('warning.background', 'color', 'color.status.warning-soft'),
    alias('warning.on-solid', 'color', 'color.status.on-warning'),
    alias('danger.color', 'color', 'color.status.danger'),
    alias('danger.background', 'color', 'color.status.danger-soft'),
    alias('danger.on-solid', 'color', 'color.status.on-danger'),
  ],
}
