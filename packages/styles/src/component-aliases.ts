/**
 * Component tokens as one shared rule.
 *
 * A component token is a pure alias of a semantic token, the same in every experience, so its CSS form does not have
 * to be repeated on each scope: `--hz-component-button-radius: var(--hz-shape-radius-control)` is true everywhere. A
 * scope writes only what differs between experiences (semantic and primitive values, and a component token that a
 * theme was allowed to override); this rule supplies the rest, once per page.
 *
 * The selector has no specificity, so an inline value, a host stylesheet or `experienceCss` always wins over it.
 */
import { toCssVariableName, type TokenDefinition } from '@hayzo/tokens'
import { COMPONENT_LAYERS } from './component-layers'

const target = (definition: TokenDefinition): string | null => {
  const value: unknown = definition.value
  if (typeof value !== 'object' || value === null) return null
  const ref = (value as { $ref?: unknown }).$ref
  return typeof ref === 'string' && Object.keys(value).length === 1 ? ref : null
}

/** Custom property → the custom property it stands for, for every token of the built-in component layers. */
export const COMPONENT_ALIASES: ReadonlyMap<string, string> = new Map(
  COMPONENT_LAYERS.flatMap((layer) => layer.tokens).flatMap((token): Array<[string, string]> => {
    const ref = target(token)
    return ref === null ? [] : [[toCssVariableName(token.path), toCssVariableName(ref)]]
  }),
)

/** Matches an experience scope and the portal wrapper that copies its attributes. */
const SELECTOR = ':where([data-hz-experience])'

let css: string | undefined

/** The shared rule. `ExperienceScope` renders it once per page as a hoisted `<style>`; `experienceCss` does not need it. */
export function componentAliasCss(): string {
  css ??= `${SELECTOR}{${[...COMPONENT_ALIASES].map(([name, to]) => `${name}:var(${to})`).join(';')}}`
  return css
}
