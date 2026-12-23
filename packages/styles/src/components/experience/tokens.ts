/**
 * S2 component tokens of <Experience>. Pure aliases of semantic tokens: this is where the abstract treatment roles of
 * `@hayzo/experience/hierarchy` (size step, weight step, tone, containment) become values.
 *
 *   size step   -1 → text-small-size · 0 → text-size · 1 → text-large-size · 2 → a ratio of text-large-size (recipe)
 *   weight step  0 → normal · 1 → weight.medium · 2 → weight.strong
 *   tone         muted, subtle → color.muted · default, strong → color.text · accent → color.accent · danger → color.danger
 *   containment  surface → surface.sunken with radius and padding
 *
 * The semantic layer has one title size and nothing above it, so size step 2 is a ratio in the recipe, as in `text`.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

const alias = (path: string, type: TokenDefinition['type'], target: string): TokenDefinition => ({ path, type, value: { $ref: target }, overridableBy: [] }) as TokenDefinition

export const layer: TokenLayer = {
  id: 'hz-components-experience',
  type: 'component',
  tokens: [
    alias('component.experience.font-family', 'font-family', 'typography.family.ui'),
    alias('component.experience.text-small-size', 'dimension', 'control.help-size'),
    alias('component.experience.text-size', 'dimension', 'control.font-size'),
    alias('component.experience.text-large-size', 'dimension', 'control.title-size'),
    alias('component.experience.weight.medium', 'font-weight', 'typography.weight.label'),
    alias('component.experience.weight.strong', 'font-weight', 'typography.weight.action'),
    alias('component.experience.color.text', 'color', 'color.text.primary'),
    alias('component.experience.color.muted', 'color', 'color.text.secondary'),
    alias('component.experience.color.accent', 'color', 'color.action.primary'),
    alias('component.experience.color.danger', 'color', 'color.status.danger'),
    alias('component.experience.color.boundary', 'color', 'color.border.strong'),
    alias('component.experience.color.hairline', 'color', 'color.border.default'),
    alias('component.experience.surface.region', 'color', 'color.surface.raised'),
    alias('component.experience.surface.sunken', 'color', 'color.surface.sunken'),
    alias('component.experience.surface.hover', 'color', 'color.surface.hover'),
    alias('component.experience.radius', 'dimension', 'shape.radius.control'),
    alias('component.experience.line-width', 'dimension', 'shape.border.width'),
    alias('component.experience.gap', 'dimension', 'control.gap'),
    alias('component.experience.stack-gap', 'dimension', 'control.stack-gap'),
    alias('component.experience.padding', 'dimension', 'control.padding-inline'),
    alias('component.experience.target-min', 'dimension', 'control.target-min'),
    alias('component.experience.row-height', 'dimension', 'control.height.md'),
    alias('component.experience.focus.color', 'color', 'color.focus.ring'),
    alias('component.experience.focus.thickness', 'dimension', 'shape.focus.width'),
    alias('component.experience.focus.offset', 'dimension', 'shape.focus.offset'),
  ],
}
