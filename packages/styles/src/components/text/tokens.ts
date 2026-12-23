/**
 * S2 component tokens of the text primitives (Text, Heading, Highlight, Kbd and the value texts). Pure aliases of
 * semantic tokens. Sizes follow the context; family, weights and corners follow the visual system; colours follow the
 * brand and the appearance.
 *
 * The semantic layer has one title size and no type scale above it, so the two larger heading sizes are ratios of
 * `heading-size` in the recipe. There is no regular weight token either: regular is the CSS keyword `normal`.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-text',
  type: 'component',
  tokens: [
    alias('component.text.font-family', 'font-family', 'typography.family.ui'),
    alias('component.text.font-size.sm', 'dimension', 'control.help-size'),
    alias('component.text.font-size.md', 'dimension', 'control.font-size'),
    alias('component.text.font-size.lg', 'dimension', 'control.title-size'),
    alias('component.text.heading-size', 'dimension', 'control.title-size'),
    alias('component.text.weight.medium', 'font-weight', 'typography.weight.label'),
    alias('component.text.weight.strong', 'font-weight', 'typography.weight.action'),
    alias('component.text.color.neutral', 'color', 'color.text.primary'),
    alias('component.text.color.muted', 'color', 'color.text.secondary'),
    alias('component.text.color.accent', 'color', 'color.action.primary'),
    alias('component.text.color.info', 'color', 'color.status.info'),
    alias('component.text.color.success', 'color', 'color.status.success'),
    alias('component.text.color.warning', 'color', 'color.status.warning'),
    alias('component.text.color.danger', 'color', 'color.status.danger'),
    alias('component.text.mark.color', 'color', 'color.text.primary'),
    alias('component.text.mark.background', 'color', 'color.action.primary-soft'),
    alias('component.text.mark.line-color', 'color', 'color.action.primary'),
    alias('component.text.mark.line-width', 'dimension', 'shape.border.width'),
    alias('component.text.key.color', 'color', 'color.text.primary'),
    alias('component.text.key.background', 'color', 'color.surface.sunken'),
    alias('component.text.key.border-color', 'color', 'color.border.strong'),
    alias('component.text.key.border-width', 'dimension', 'shape.border.width'),
    alias('component.text.key.radius', 'dimension', 'shape.radius.indicator'),
    alias('component.text.key.padding-inline', 'dimension', 'control.stack-gap'),
  ],
}
