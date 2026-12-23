/**
 * S2 component tokens of Progress. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`).
 * Naming rule (AGENTS.md, Styling): what follows a context is named height / padding / font-size / gap / target-min /
 * …size; what a visual system changes carries none of those words.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.progress.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-progress',
  type: 'component',
  tokens: [
    alias('track-height', 'dimension', 'control.gap'),
    alias('gap', 'dimension', 'control.gap'),
    alias('stack-gap', 'dimension', 'control.stack-gap'),
    alias('label-size', 'dimension', 'control.label-size'),
    alias('help-size', 'dimension', 'control.help-size'),
    alias('font-family', 'font-family', 'typography.family.ui'),
    alias('label-weight', 'font-weight', 'typography.weight.label'),
    alias('label-color', 'color', 'color.text.primary'),
    alias('help-color', 'color', 'color.text.secondary'),
    alias('error-color', 'color', 'color.status.danger'),
    alias('track', 'color', 'color.surface.sunken'),
    alias('range', 'color', 'color.action.primary'),
    alias('range-invalid', 'color', 'color.status.danger'),
    alias('radius', 'dimension', 'shape.radius.indicator'),
    alias('transition-duration', 'duration', 'motion.duration.fast'),
    alias('transition-easing', 'easing', 'motion.easing.standard'),
  ],
}
