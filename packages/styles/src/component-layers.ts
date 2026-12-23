/**
 * The component-token layer registry: the one list every experience's base layers are built from.
 *
 * A component token layer that is not in this list does not exist at runtime. The first four families are listed by
 * hand; every folder under `src/components/` is added by `pnpm gen` through `generated/component-layers.ts`. To add a
 * family, create its folder and run the generator.
 *
 * An application that needs extra component layers at runtime does not edit this list: it passes them in a
 * catalogue (`resolveExperienceStyle(selection, { componentLayers: [...] })`).
 */
import type { TokenLayer } from '@hayzo/tokens'
import { componentLayer } from './tokens'
import { componentChoiceLayer } from './tokens-choice'
import { componentOverlayLayer } from './tokens-overlay'
import { componentTableLayer } from './tokens-table'
import { GENERATED_COMPONENT_LAYERS } from './generated/component-layers'

export const COMPONENT_LAYERS: readonly TokenLayer[] = [
  componentLayer,
  componentChoiceLayer,
  componentOverlayLayer,
  componentTableLayer,
  ...GENERATED_COMPONENT_LAYERS,
]

export interface ComponentLayerIssue {
  readonly code: 'invalid-component-layer' | 'duplicate-component-layer'
  readonly path: string
  readonly message: string
  readonly fix: string
  readonly ar: string
}

export type ComponentLayerRegistration = { readonly ok: true; readonly layers: readonly TokenLayer[] } | { readonly ok: false; readonly issues: readonly ComponentLayerIssue[] }

/**
 * Adds component layers to a registry without mutating it: returns the combined list, or the reason it cannot be
 * built (a layer that is not of type `component`, or an id that is already registered).
 */
export function registerComponentLayers(extra: readonly TokenLayer[], registry: readonly TokenLayer[] = COMPONENT_LAYERS): ComponentLayerRegistration {
  const issues: ComponentLayerIssue[] = []
  const seen = new Set(registry.map((layer) => layer.id))
  extra.forEach((layer, index) => {
    const path = `componentLayers[${index}]`
    if (typeof layer !== 'object' || layer === null || typeof layer.id !== 'string' || layer.type !== 'component' || !Array.isArray(layer.tokens)) {
      issues.push({
        code: 'invalid-component-layer',
        path,
        message: 'A component layer is { id, type: "component", tokens }.',
        fix: 'Pass a token layer of type "component" whose tokens alias semantic tokens. Brand, visual-system and context layers belong in their own catalogue fields.',
        ar: 'طبقة المكوّنات يجب أن تكون بالشكل ‎{ id, type: "component", tokens }‎. طبقات العلامة والنظام البصري والسياق لها حقولها الخاصة في الكتالوج.',
      })
    } else if (seen.has(layer.id)) {
      issues.push({
        code: 'duplicate-component-layer',
        path: `${path}.id`,
        message: `A component layer with id "${layer.id}" is already registered.`,
        fix: 'Give the layer a new id; an existing component layer cannot be replaced.',
        ar: `توجد طبقة مكوّنات مسجّلة بالمعرّف ‎${layer.id}‎. اختر معرّفًا جديدًا؛ لا يمكن استبدال طبقة موجودة.`,
      })
    } else seen.add(layer.id)
  })
  return issues.length > 0 ? { ok: false, issues } : { ok: true, layers: [...registry, ...extra] }
}
