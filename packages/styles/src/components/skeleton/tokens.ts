/**
 * S2 component tokens of Skeleton. Pure aliases of semantic tokens (`{ $ref }`, `overridableBy: []`).
 * Naming rule (AGENTS.md, Styling): what follows a context is named height / padding / font-size / gap / target-min /
 * …size; what a visual system changes carries none of those words.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path: `component.skeleton.${path}`, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-skeleton',
  type: 'component',
  tokens: [
    alias('line-font-size', 'dimension', 'control.font-size'),
    alias('gap', 'dimension', 'control.gap'),
    alias('block-height', 'dimension', 'control.height.lg'),
    alias('circle-size', 'dimension', 'control.height.md'),
    alias('radius', 'dimension', 'shape.radius.indicator'),
    alias('background', 'color', 'color.surface.sunken'),
    alias('highlight', 'color', 'color.surface.hover'),
  ],
}
