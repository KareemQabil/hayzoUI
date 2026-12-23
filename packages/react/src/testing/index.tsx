/**
 * @hayzo/react/testing — the four component gates as functions, so every component test states them the same way.
 * Test-only: imports vitest and @testing-library/react. Never import it from runtime code.
 *
 *   1. behaviour            → inScope(ui) + your own assertions
 *   2. identical behaviour DOM in every experience selection → expectIdenticalBehaviorDom(ui) / behaviorShape(root)
 *   3. recipe reads only its own tokens and they resolve everywhere → expectRecipeReadsOnlyOwnTokens(css, prefix, layer)
 *   4. contract anatomy matches the rendered slots → expectContractMatchesDom(contract, root)
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { cleanup, render, type RenderResult } from '@testing-library/react'
import type { ComponentProps, ReactNode } from 'react'
import { expect } from 'vitest'
import { ALL_APPEARANCE_SELECTIONS, ALL_SELECTIONS, BASE_LAYERS, COMPONENT_ALIASES, DEFAULT_SELECTION, resolveExperienceStyle, type ExperienceCatalogue, type ExperienceSelection } from '@hayzo/styles'
import type { TokenLayer } from '@hayzo/tokens'
import type { AtomContract } from '../components/contracts'
import { ExperienceScope } from '../platform/experience'

/**
 * `ALL_SELECTIONS`: 3 visual systems × 3 contexts × ar/en in the light appearance (18).
 * `ALL_APPEARANCE_SELECTIONS`: the same in light and dark (36) — what the gates below mean by "every selection".
 * `DEFAULT_SELECTION`: what a test renders in unless it says otherwise — quiet · SaaS · Arabic (ar-EG, RTL).
 */
export { ALL_APPEARANCE_SELECTIONS, ALL_SELECTIONS, DEFAULT_SELECTION, type ExperienceSelection }

/** Whatever <ExperienceScope selection> accepts: a full selection, or only the fields a test wants to state. */
export type ScopeSelection = NonNullable<ComponentProps<typeof ExperienceScope>['selection']>

/** Renders `ui` inside an <ExperienceScope>. Returns the Testing Library result. */
export function inScope(ui: ReactNode, selection: ScopeSelection = DEFAULT_SELECTION): RenderResult {
  return render(<ExperienceScope selection={selection}>{ui}</ExperienceScope>)
}

/** The scope element of a render made with inScope. */
export function scopeElement(container: Element): HTMLElement {
  const scope = container.querySelector<HTMLElement>('[data-hz-experience]')
  if (!scope) throw new Error('No experience scope in this render: use inScope(ui), and check that the selection resolves.')
  return scope
}

/**
 * The value a custom property has on a scope or portal element: what the element states itself, else the shared rule
 * for component tokens (`componentAliasCss`), followed to a stated value. `''` when neither knows the name.
 */
export function tokenOn(element: Element, name: string): string {
  const { style } = element as HTMLElement
  const stated = style.getPropertyValue(name).trim()
  const alias = COMPONENT_ALIASES.get(name)
  return stated !== '' || alias === undefined ? stated : tokenOn(element, alias)
}

/** Reads a stylesheet through the package exports (`@hayzo/styles/recipes/button.css`), so any cwd works. */
export function readStyles(specifier: string): string {
  return fs.readFileSync(createRequire(import.meta.url).resolve(specifier), 'utf8')
}

// ---------------------------------------------------------------------------------------------------------------
// Gate 2 — identical behaviour DOM
// ---------------------------------------------------------------------------------------------------------------

/** Attributes whose value is an id list: generated, so only how many ids they hold is compared. */
const ID_REFS = /^aria-(describedby|labelledby|controls|activedescendant|owns|details|errormessage|flowto)$/
/** Attributes whose value is copy: it follows the language, like text content, so only presence is compared. */
const COPY = /^aria-(label|roledescription|valuetext|placeholder|description|braillelabel)$/
/** Derived from direction: presentation, not behaviour. (Scope carriers are skipped as a whole, see below.) */
const NOT_BEHAVIOR = /^data-align$/
const NATIVE = /^(role|type|disabled|required|readonly|tabindex|hidden|checked|multiple|scope|colspan|rowspan|inert)$/

/**
 * The behaviour-relevant DOM under `root` as one string: element names, roles, every `aria-*`, every `data-*`
 * hook (root, slot, axis and state attributes), native state attributes, and the checked / indeterminate state of
 * inputs. Not style, class, `dir`, `lang`, ids or copy — those may differ between experiences.
 * An element that carries an experience scope (the scope itself, a portal wrapper) contributes only its tag and
 * `data-hz-portal`: everything else on it describes the experience, not the component.
 * `extraAttributes` adds attribute names (exact strings or patterns) a component wants compared as well.
 */
export function behaviorShape(root: Element, extraAttributes: ReadonlyArray<string | RegExp> = []): string {
  const extra = (name: string) => extraAttributes.some((rule) => (typeof rule === 'string' ? rule === name : rule.test(name)))
  const keep = (name: string) => extra(name) || name.startsWith('aria-') || NATIVE.test(name) || (name.startsWith('data-') && !NOT_BEHAVIOR.test(name))
  const walk = (el: Element): string => {
    const carrier = el.hasAttribute('data-hz-experience')
    const attrs = [...el.attributes]
      .filter((a) => (carrier ? a.name === 'data-hz-portal' : keep(a.name)))
      .map((a) => `${a.name}=${ID_REFS.test(a.name) ? a.value.trim().split(/\s+/).map(() => '#').join(' ') : COPY.test(a.name) ? '$' : a.value}`)
      .sort()
    const state = el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') ? ` checked=${el.checked} indeterminate=${el.indeterminate}` : ''
    return `<${el.tagName.toLowerCase()} ${attrs.join(' ')}${state}>${[...el.children].map(walk).join('')}</>`
  }
  return walk(root)
}

/**
 * Timeout for a test that renders every experience selection: `test(title, { timeout: EVERY_SELECTION_TIMEOUT }, fn)`.
 * One scope render writes every resolved token into jsdom (about 0.1 s, several times that on a busy machine), and
 * gate 2 does it 36 times per call, so the suite's default per-test timeout is too tight when workers share a CPU.
 */
export const EVERY_SELECTION_TIMEOUT = 120_000

export interface IdenticalBehaviorOptions {
  /** Which elements to compare. Default: the experience scope's children, plus every portal in document.body. */
  roots?: (container: HTMLElement) => Element[]
  extraAttributes?: ReadonlyArray<string | RegExp>
  /** Default: ALL_APPEARANCE_SELECTIONS (every visual system × context × language × appearance). */
  selections?: readonly ScopeSelection[]
}

/**
 * Gate 2 in one call: renders `ui` in every experience selection and expects one single behaviour shape.
 * Cleans up after each render. Returns that shape.
 */
export function expectIdenticalBehaviorDom(ui: ReactNode, { roots, extraAttributes, selections = ALL_APPEARANCE_SELECTIONS }: IdenticalBehaviorOptions = {}): string {
  const pick = roots ?? ((container: HTMLElement) => [...[...scopeElement(container).children].filter((el) => !/^(STYLE|LINK|SCRIPT)$/.test(el.tagName)), ...document.body.querySelectorAll(':scope > [data-hz-portal]')])
  const shapes = new Map<string, ScopeSelection>()
  for (const selection of selections) {
    const { container } = inScope(ui, selection)
    const elements = pick(container)
    expect(elements.length, `nothing to compare in ${JSON.stringify(selection)}`).toBeGreaterThan(0)
    const shape = elements.map((el) => behaviorShape(el, extraAttributes)).join('\n')
    if (!shapes.has(shape)) shapes.set(shape, selection)
    cleanup()
  }
  expect(selections.length).toBeGreaterThan(0)
  expect([...shapes.values()], 'behaviour DOM differs between these experience selections').toHaveLength(1)
  return [...shapes.keys()][0]!
}

// ---------------------------------------------------------------------------------------------------------------
// Gate 3 — tokens and recipe
// ---------------------------------------------------------------------------------------------------------------

export interface ComponentLayerResolution {
  selection: ExperienceSelection
  /** Every resolved token as a CSS custom property, as the experience scope would write it. */
  variables: Readonly<Record<string, string>>
  /** Engine and CSS-variable issues; empty when the layer is valid in this selection. */
  issues: readonly unknown[]
}

const resolutionCache = new WeakMap<TokenLayer, ComponentLayerResolution[]>()

/**
 * Resolves every experience selection (ALL_APPEARANCE_SELECTIONS) through the real pipeline —
 * `resolveExperienceStyle` — with one extra component layer passed as a catalogue addition, so a new component can
 * test its recipe before its layer is registered. Once the layer is in BASE_LAYERS the same call resolves it from
 * the registry. A selection that does not resolve is returned with its issues and no variables, never thrown.
 */
export function resolveWithComponentLayer(layer: TokenLayer): ComponentLayerResolution[] {
  const cached = resolutionCache.get(layer)
  if (cached) return cached
  // One catalogue object per layer: the catalogue is memoized by identity in @hayzo/styles.
  const catalogue: ExperienceCatalogue | undefined = BASE_LAYERS.includes(layer) ? undefined : { componentLayers: [layer] }
  const out = ALL_APPEARANCE_SELECTIONS.map((selection): ComponentLayerResolution => {
    const result = resolveExperienceStyle(selection, catalogue)
    return result.ok ? { selection, variables: result.style.variables, issues: [] } : { selection, variables: {}, issues: result.issues.length > 0 ? result.issues : [{ stage: result.stage }] }
  })
  resolutionCache.set(layer, out)
  return out
}

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Every custom property a stylesheet reads through `var(…)`, sorted and unique. */
export function recipeVariables(cssText: string): string[] {
  return [...new Set([...withoutComments(cssText).matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)].map((m) => m[1]!))].sort()
}

/**
 * The top-level statements of a stylesheet: the prelude of every top-level block (`@layer hayzo`, a selector…) and
 * every top-level `…;` statement. Quoted strings are skipped, so a brace inside `content: '{'` is not a block.
 */
function topLevelStatements(css: string): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  let quote: string | null = null
  for (let i = 0; i < css.length; i++) {
    const c = css[i]!
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '{') {
      if (depth === 0) out.push(css.slice(start, i).trim().replace(/\s+/g, ' '))
      depth++
    } else if (c === '}') {
      depth--
      if (depth === 0) start = i + 1
    } else if (c === ';' && depth === 0) {
      out.push(`${css.slice(start, i).trim().replace(/\s+/g, ' ')};`)
      start = i + 1
    }
  }
  const tail = css.slice(start).trim()
  if (tail) out.push(tail)
  return out
}

/**
 * Gate 3: the recipe
 *   - is inside `@layer hayzo` — every rule of it, nothing beside the block,
 *   - declares no custom property except its own recipe-private `--_name` variables,
 *   - contains no colour literal (hex, rgb(), hsl(), oklch()…),
 *   - reads only `--hz-component-<prefix>-*` tokens (plus its own recipe-private `--_name` variables),
 *   - and every token it reads resolves, with no issues, in every experience selection (light and dark) with
 *     `layer` added.
 * `layer` must be a component layer of pure aliases. `prefix` is the component name; pass several for a family
 * recipe. Returns the public variables the recipe reads.
 */
export function expectRecipeReadsOnlyOwnTokens(cssText: string, prefix: string | readonly string[], layer: TokenLayer): string[] {
  const prefixes = typeof prefix === 'string' ? [prefix] : [...prefix]
  const css = withoutComments(cssText)
  expect(/@layer\s+hayzo\s*\{/.test(css), 'the recipe must be wrapped in `@layer hayzo { … }`').toBe(true)
  expect(topLevelStatements(css).filter((statement) => !/^@layer\s+hayzo$|^@(layer|import|charset)\b.*;$/.test(statement)), 'rules outside `@layer hayzo { … }`').toEqual([])
  expect([...css.matchAll(/(?:^|[;{\s])(--[A-Za-z0-9_-]+)\s*:/g)].map((m) => m[1]!).filter((name) => !name.startsWith('--_')), 'a recipe declares only recipe-private variables (--_name), never a token').toEqual([])
  expect(css.match(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/g) ?? [], 'colour literals in a recipe').toEqual([])

  const read = recipeVariables(cssText)
  const used = read.filter((name) => !name.startsWith('--_'))
  expect(used.length, 'the recipe reads no component token').toBeGreaterThan(0)
  const own = (name: string) => prefixes.some((p) => name.startsWith(`--hz-component-${p}-`))
  expect(used.filter((name) => !own(name)), `variables outside --hz-component-{${prefixes.join(',')}}-*`).toEqual([])

  expect(layer.type, `${layer.id} must be a component layer`).toBe('component')
  for (const token of layer.tokens) {
    expect(token.overridableBy, `${token.path} must not be overridable`).toEqual([])
    expect(typeof token.value === 'object' && token.value !== null && '$ref' in token.value, `${token.path} must be an alias ({ $ref })`).toBe(true)
  }
  const resolutions = resolveWithComponentLayer(layer)
  expect(resolutions).toHaveLength(ALL_APPEARANCE_SELECTIONS.length)
  for (const { selection, variables, issues } of resolutions) {
    expect(issues, JSON.stringify(selection)).toEqual([])
    expect(used.filter((name) => !(name in variables)), `unresolved in ${JSON.stringify(selection)}`).toEqual([])
  }
  return used
}

/** A context may change only tokens named as sizes (AT-ST-03). */
const CONTEXT_OWNED = /height|padding|font-size|gap|target-min|label-size|help-size|size$/
/** A visual system must not change tokens named as these sizes (AT-ST-03); `field-padding` is the one exception. */
const NOT_VISUAL_OWNED = /height|font-size|padding-inline$|gap/

/**
 * The naming rule a component layer must meet before it can be registered (AT-ST-03 checks it for registered
 * layers): a token whose value differs between two contexts is named as a size, and a token whose value differs
 * between two visual systems is not. Returns the variables that change with the context and with the visual system.
 */
export function expectTokenNamesFollowOwnership(layer: TokenLayer): { byContext: string[]; byVisualSystem: string[] } {
  const names = layer.tokens.map((token) => `--hz-${token.path.replace(/\./g, '-')}`)
  const resolutions = resolveWithComponentLayer(layer)
  const byContext = new Set<string>()
  const byVisualSystem = new Set<string>()
  for (const a of resolutions) {
    for (const b of resolutions) {
      if (a.selection.appearance !== b.selection.appearance) continue
      const sameVisual = a.selection.visual === b.selection.visual
      const sameContext = a.selection.context === b.selection.context
      if (sameVisual === sameContext) continue
      for (const name of names) if (a.variables[name] !== b.variables[name]) (sameVisual ? byContext : byVisualSystem).add(name)
    }
  }
  expect([...byContext].filter((name) => !CONTEXT_OWNED.test(name)), `${layer.id}: tokens that change with the context must be named height | padding | font-size | gap | target-min | …size`).toEqual([])
  expect([...byVisualSystem].filter((name) => NOT_VISUAL_OWNED.test(name) && !name.includes('field-padding')), `${layer.id}: tokens that change with the visual system must not be named as sizes`).toEqual([])
  return { byContext: [...byContext].sort(), byVisualSystem: [...byVisualSystem].sort() }
}

// ---------------------------------------------------------------------------------------------------------------
// Gate 4 — contract anatomy
// ---------------------------------------------------------------------------------------------------------------

export interface ContractDomOptions {
  /**
   * Slots of the anatomy that this render is not expected to show (for example parts that exist only in another
   * state). Without it every slot of the anatomy must be rendered, so render a sample that shows them all.
   */
  notRendered?: readonly string[]
}

/** The `data-slot` values under `root` that belong to it (slots inside a nested `[data-hz]` component are that component's). */
export function renderedSlots(root: Element): string[] {
  const slots = new Set<string>()
  for (const el of root.querySelectorAll('[data-slot]')) {
    if (el.parentElement?.closest('[data-hz]') === root) slots.add(el.getAttribute('data-slot')!)
  }
  return [...slots].sort()
}

/**
 * Gate 4: the slots rendered under the component root(s) are exactly the contract's anatomy (minus `root`).
 * `root` is the element carrying `data-hz`, or several instances whose slots are combined (one with icons, one
 * loading…). Returns the rendered slot names.
 */
export function expectContractMatchesDom(contract: AtomContract, root: Element | Iterable<Element> | null | undefined, { notRendered = [] }: ContractDomOptions = {}): string[] {
  const roots = !root ? [] : root instanceof Element ? [root] : [...root]
  expect(roots.length, `${contract.id}: no root element to check`).toBeGreaterThan(0)
  expect(contract.anatomy, `${contract.id}: anatomy must list "root"`).toContain('root')
  for (const el of roots) expect(el.hasAttribute('data-hz'), `${contract.id}: a root must carry data-hz (got <${el.tagName.toLowerCase()}>)`).toBe(true)
  const rendered = [...new Set(roots.flatMap(renderedSlots))].sort()
  const anatomy = contract.anatomy.filter((slot) => slot !== 'root')
  expect(rendered.filter((slot) => !anatomy.includes(slot)), `${contract.id}: rendered slots missing from the contract anatomy`).toEqual([])
  expect(notRendered.filter((slot) => !anatomy.includes(slot)), `${contract.id}: notRendered names a slot that is not in the anatomy`).toEqual([])
  expect(anatomy.filter((slot) => !rendered.includes(slot) && !notRendered.includes(slot)), `${contract.id}: anatomy slots that were not rendered`).toEqual([])
  return rendered
}
