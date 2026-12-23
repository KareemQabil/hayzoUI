/**
 * Experience style resolution — pure, deterministic, no DOM.
 *
 *   selection (visual system · context · language, plus optional appearance, brand, locale and preferences)
 *     → environment: locale, region defaults (generated corpus table), preferences        (./environment.ts)
 *     → catalogue:   built-in brands / visual systems / contexts plus the caller's additions (./catalogue.ts)
 *     → foundations: validated, compatible experience plan (exact asset versions)
 *     → integration: bind the plan's token layers to their payloads for the selected appearance
 *     → token engine: resolve, then emit CSS custom properties
 *
 * The result is a set of CSS variables a scope element applies (inline, or as a stylesheet from `experienceCss`);
 * recipes (plain CSS) read only component tokens. A selection that cannot be composed is an error with typed
 * issues — it is never styled by a fallback.
 */
import { resolveExperienceTokens, type VersionedTokenAsset } from '@hayzo/tokens/integration'
import type { ExperienceContext, ExperienceProfileDefinition } from '@hayzo/tokens/foundations'
import { generateCssVariables, resolveTokens, toCssVariableName, validateTokenLayers, type TokenLayer } from '@hayzo/tokens'
import { CONTRAST_MORE_LAYERS, appearanceDarkLayer, contrastForcedLayer, type Appearance, type ContrastLevel } from './appearance'
import { BRAND_VERSION } from './brand'
import { COMPONENT_ALIASES } from './component-aliases'
import { CONTEXTS, DEFAULT_BRAND_ID, VISUAL_SYSTEMS, resolveCatalogue, type CatalogueIssue, type ContextId, type ExperienceCatalogue, type VisualSystemId } from './catalogue'
import { LANGUAGES, resolveEnvironment, type EnvironmentIssue, type ExperiencePreferences, type HourCycle, type LanguageId, type RegionalDefaults } from './environment'

const V = BRAND_VERSION

/**
 * One composition from the built-in catalogue. `visual`, `context` and `language` are the three axes of the first
 * proof; everything in `ExperiencePreferences` is optional and independent.
 */
export interface ExperienceSelection extends ExperiencePreferences {
  visual: VisualSystemId
  context: ContextId
  language: LanguageId
}

/**
 * The same selection with open ids, for catalogues that add visual systems, contexts or brands. `language` may be
 * left out when `locale` is given. Every `ExperienceSelection` is an `OpenExperienceSelection`.
 */
export interface OpenExperienceSelection extends ExperiencePreferences {
  visual: string
  context: string
  language?: string
}

/** What a scope uses when nothing is stated: the quiet visual system, SaaS sizes, Arabic (ar-EG). */
export const DEFAULT_SELECTION: ExperienceSelection = { visual: 'quiet', context: 'saas', language: 'ar' }

const SELECTION_FIELDS = [
  'visual', 'context', 'language', 'appearance', 'brand', 'locale', 'region', 'numerals', 'calendar', 'currency',
  'timeZone', 'firstDayOfWeek', 'hourCycle', 'motion', 'contrast', 'mixedScriptAlignment',
] as const

/**
 * Applies `override` on top of `parent`: a field the override does not state keeps the parent's value. Language and
 * locale are one axis — an override that states either replaces both, so `{ language: 'en' }` inside an `ar-SA`
 * scope is English, not a mismatch. This is how a nested scope inherits.
 *
 * A field that is not a selection field (a misspelt `apearance`) is carried over as it is, so resolution reports it
 * as `unknown-field` instead of the scope quietly rendering the default.
 */
export function mergeSelection(parent: OpenExperienceSelection, override: Partial<OpenExperienceSelection> | undefined): OpenExperienceSelection {
  if (!override) return parent
  const merged: Record<string, unknown> = { ...parent }
  if (override.language !== undefined || override.locale !== undefined) {
    delete merged.language
    delete merged.locale
  }
  for (const field of Object.keys(override)) {
    const value = (override as Record<string, unknown>)[field]
    // defineProperty, not assignment: an own `__proto__` key (parsed JSON) must stay a plain, reportable field.
    if (value !== undefined) Object.defineProperty(merged, field, { value, enumerable: true, writable: true, configurable: true })
  }
  return merged as unknown as OpenExperienceSelection
}

/** One field of a selection key. Typed, so `6` and `'6'`, or `null` and "not stated", never share a key. */
function keyPart(value: unknown): string {
  if (value === undefined) return ''
  if (typeof value === 'string') return JSON.stringify(value)
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return `${typeof value}:${String(value)}`
  return `${typeof value}:?`
}

/**
 * A stable string for memoisation: two selections with the same key resolve to the same result. Fields that are not
 * selection fields take part too (sorted), because they change the result: they are reported as `unknown-field`.
 */
export function selectionKey(selection: Partial<OpenExperienceSelection>): string {
  const record = selection as Record<string, unknown>
  const known = SELECTION_FIELDS.map((field) => keyPart(record[field]))
  const unknown = Object.keys(record)
    .filter((field) => record[field] !== undefined && !SELECTION_FIELDS.some((name) => name === field))
    .sort()
    .map((field) => `${JSON.stringify(field)}=${keyPart(record[field])}`)
  return [...known, ...unknown].join('|')
}

export interface ExperienceStyle {
  /**
   * Stable identity of the composition's STYLE, e.g. "soft · pos-touch · ar-EG", with " · dark", the brand id and
   * " · contrast-more" appended when they are not the defaults. Two styles with the same key have the same variables.
   */
  key: string
  context: ExperienceContext
  appearance: Appearance
  /** Brand id. */
  brand: string
  /** The region's hour cycle, or the selection's; unset when the region is unsupported and nothing was stated. */
  hourCycle?: HourCycle
  /** Which defaults came from the corpus region table, with their confidence — or that the region is unsupported. */
  regional: RegionalDefaults
  /** CSS custom properties to apply on the scope element (component, semantic and primitive tokens). */
  variables: Readonly<Record<string, string>>
  /**
   * The part of `variables` that `ExperienceScope` writes on its element. Left out: component tokens that are plain
   * aliases of a semantic token, which `componentAliasCss()` supplies once for the whole page.
   */
  scopeVariables: Readonly<Record<string, string>>
  /** Exact asset versions and engine layers that produced the variables — what a visual baseline must identify. */
  layers: readonly string[]
  recipes: readonly string[]
}

export type ExperienceStage = 'selection' | 'catalogue' | 'plan' | 'binding' | 'adapter' | 'engine-validation' | 'engine-resolution' | 'css'

/** One reason a selection could not be composed. `code` is stable; `fix` says what to change; `ar` repeats both in Arabic. */
export interface ExperienceIssue {
  readonly code: string
  readonly path: string
  readonly message: string
  readonly fix?: string
  readonly ar?: string
  readonly received?: unknown
}

export type ExperienceStyleResult = { ok: true; style: ExperienceStyle } | { ok: false; stage: ExperienceStage; issues: readonly ExperienceIssue[] }

/** Thrown by the throwing short forms (`experienceCss`). Carries the stage and every issue. */
export class ExperienceError extends Error {
  readonly code: string
  readonly stage: ExperienceStage
  readonly issues: readonly ExperienceIssue[]
  constructor(stage: ExperienceStage, issues: readonly ExperienceIssue[]) {
    super(`Experience could not be composed (${stage}): ${issues.map((issue) => `[${issue.code}] ${issue.path}: ${issue.message}${issue.fix ? ` ${issue.fix}` : ''}`).join(' | ')}`)
    this.name = 'ExperienceError'
    this.stage = stage
    this.issues = issues
    this.code = issues[0]?.code ?? 'experience-error'
  }
}

/** Engine and plan diagnostics in the one issue shape (their own codes are kept). */
function normalise(raw: readonly unknown[]): ExperienceIssue[] {
  return raw.map((entry) => {
    const issue = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>
    const text = (value: unknown) => (typeof value === 'string' ? value : undefined)
    return {
      code: text(issue.code) ?? 'unknown',
      path: text(issue.path) ?? text(issue.affectedToken) ?? text(issue.sourceLayer) ?? '',
      message: text(issue.message) ?? text(issue.explanation) ?? 'No message.',
      ...(issue.received !== undefined ? { received: issue.received } : {}),
    }
  })
}

const selectionIssue = (code: string, path: string, message: string, fix: string, ar: string, received?: unknown): ExperienceIssue => ({ code, path, message, fix, ar, ...(received !== undefined ? { received } : {}) })
const own = (table: object, key: string) => Object.prototype.hasOwnProperty.call(table, key)
const quote = (values: readonly string[]) => values.map((value) => `'${value}'`).join(', ')

/** The profile the foundations validate for a built-in selection (kept for tooling that inspects profiles). */
export function experienceProfile(selection: ExperienceSelection): ExperienceProfileDefinition {
  const composed = compose(selection, undefined)
  if (!composed.ok) throw new ExperienceError(composed.stage, composed.issues)
  return composed.profile
}

interface Composition {
  ok: true
  profile: ExperienceProfileDefinition
  key: string
  appearance: Appearance
  contrast: ContrastLevel
  brand: string
  hourCycle: HourCycle | undefined
  regional: RegionalDefaults
  styleAssets: unknown[]
  tokenAssets: VersionedTokenAsset[]
  baseLayers: readonly TokenLayer[]
  preferenceLayers: TokenLayer[]
  brandRef: string
}

function compose(selection: OpenExperienceSelection, additions: ExperienceCatalogue | undefined): Composition | { ok: false; stage: ExperienceStage; issues: readonly ExperienceIssue[] } {
  if (typeof selection !== 'object' || selection === null) {
    return { ok: false, stage: 'selection', issues: [selectionIssue('invalid-selection', 'selection', 'A selection is an object.', "Pass { visual: 'quiet', context: 'saas', language: 'ar' } or leave it out for that default.", 'الاختيار يجب أن يكون كائنًا، أو اتركه لتُستخدم القيم الافتراضية.', selection)] }
  }
  const resolved = resolveCatalogue(additions)
  if (!resolved.ok) return { ok: false, stage: 'catalogue', issues: resolved.issues satisfies readonly CatalogueIssue[] }
  const catalogue = resolved.catalogue

  const issues: ExperienceIssue[] = []
  for (const field of Object.keys(selection)) {
    if (!SELECTION_FIELDS.some((known) => known === field)) {
      issues.push(selectionIssue('unknown-field', `selection.${field}`, `"${field}" is not a selection field.`, `Use ${SELECTION_FIELDS.join(', ')}.`, `الحقل ‎${field}‎ ليس من حقول الاختيار.`, (selection as unknown as Record<string, unknown>)[field]))
    }
  }
  const visual = typeof selection.visual === 'string' && own(catalogue.visualSystems, selection.visual) ? catalogue.visualSystems[selection.visual] : undefined
  if (!visual) issues.push(selectionIssue('unknown-visual-system', 'selection.visual', `${JSON.stringify(selection.visual)} is not a visual system in the catalogue.`, `Use one of ${quote(Object.keys(catalogue.visualSystems))}, or add yours with catalogue.visualSystems (defineVisualSystem).`, 'النظام البصري غير موجود في الكتالوج. اختر نظامًا موجودًا أو أضِف نظامك عبر ‎catalogue.visualSystems‎.', selection.visual))
  const context = typeof selection.context === 'string' && own(catalogue.contexts, selection.context) ? catalogue.contexts[selection.context] : undefined
  if (!context) issues.push(selectionIssue('unknown-context', 'selection.context', `${JSON.stringify(selection.context)} is not a context preset in the catalogue.`, `Use one of ${quote(Object.keys(catalogue.contexts))}, or add yours with catalogue.contexts (defineContext).`, 'السياق غير موجود في الكتالوج. اختر سياقًا موجودًا أو أضِف سياقك عبر ‎catalogue.contexts‎.', selection.context))
  // Only an unstated brand is the default; `null` is a stated value like any other and is reported.
  const brandId: unknown = selection.brand === undefined ? DEFAULT_BRAND_ID : selection.brand
  const brand = typeof brandId === 'string' && own(catalogue.brands, brandId) ? catalogue.brands[brandId] : undefined
  if (!brand) issues.push(selectionIssue('unknown-brand', 'selection.brand', `${JSON.stringify(brandId)} is not a brand in the catalogue.`, `Use one of ${quote(Object.keys(catalogue.brands))}, or add yours: catalogue.brands = [defineBrand({ id: 'acme', accent: '#E4002B' })].`, 'العلامة غير موجودة في الكتالوج. اختر علامة موجودة أو أضِف علامتك عبر ‎defineBrand‎ ثم ‎catalogue.brands‎.', brandId))

  const environment = resolveEnvironment(selection)
  if (!environment.ok) issues.push(...(environment.issues satisfies readonly EnvironmentIssue[]))
  if (issues.length > 0 || !visual || !context || !brand || !environment.ok) return { ok: false, stage: 'selection', issues }

  const { appearance, contrast, locale, language } = environment.environment
  const appearanceAr = appearance === 'dark' ? 'الداكن' : 'الفاتح'

  // Combinations the catalogue does not support are rejected here, by name, before anything is resolved.
  const brandLayer = brand.layers[appearance]
  if (!brandLayer || !brand.asset.appearanceModes.includes(appearance)) {
    issues.push(selectionIssue('unsupported-combination', 'selection.appearance', `Brand '${brand.id}' has no ${appearance} layer.`, `Use appearance '${brand.asset.appearanceModes.join("' or '")}' with this brand, or define the brand with defineBrand, which always produces light and dark.`, `العلامة ‎${brand.id}‎ لا تدعم المظهر ${appearanceAr}. استخدم مظهرًا مدعومًا أو عرِّف العلامة عبر ‎defineBrand‎.`, appearance))
  }
  if (!visual.asset.supportedAppearanceModes.includes(appearance)) {
    issues.push(selectionIssue('unsupported-combination', 'selection.appearance', `Visual system '${visual.asset.id}' does not support the ${appearance} appearance.`, `Use appearance '${visual.asset.supportedAppearanceModes.join("' or '")}' with this visual system.`, `النظام البصري ‎${visual.asset.id}‎ لا يدعم المظهر ${appearanceAr}.`, appearance))
  }
  if (!visual.asset.supportedDensities.includes(context.density)) {
    issues.push(selectionIssue('unsupported-combination', 'selection.context', `Visual system '${visual.asset.id}' does not support the ${context.density} density of context '${context.asset.id}'.`, `Use a context whose density is one of ${quote(visual.asset.supportedDensities)}.`, `النظام البصري ‎${visual.asset.id}‎ لا يدعم كثافة السياق ‎${context.asset.id}‎.`, context.density))
  }
  const preferenceLayers: TokenLayer[] = []
  if (contrast === 'more') {
    const brandContrast = brand.contrastLayers[appearance]
    if (!brandContrast) {
      issues.push(selectionIssue('unsupported-combination', 'selection.contrast', `Brand '${brand.id}' has no high-contrast layer for the ${appearance} appearance.`, "Use contrast 'normal' with this brand, or define the brand with defineBrand, which produces the high-contrast layers.", `العلامة ‎${brand.id}‎ لا تملك طبقة تباين مرتفع للمظهر ${appearanceAr}.`, contrast))
    } else preferenceLayers.push(CONTRAST_MORE_LAYERS[appearance], brandContrast)
    if (visual.contrastLayer) preferenceLayers.push(visual.contrastLayer)
  } else if (contrast === 'forced') preferenceLayers.push(contrastForcedLayer)
  if (issues.length > 0 || !brandLayer) return { ok: false, stage: 'selection', issues }

  const visualKey = String(selection.visual)
  const isDefaultLocale = LANGUAGES[language].locale === locale
  const profile: ExperienceProfileDefinition = {
    schemaVersion: 1,
    id: `${visualKey}-${context.asset.id}-${isDefaultLocale ? language : locale.toLowerCase()}`,
    version: V,
    name: `${visual.asset.name} · ${context.asset.name} · ${locale}`,
    visualSystem: { id: visual.asset.id, version: visual.asset.version },
    brandTheme: { id: brand.asset.id, version: brand.asset.version },
    contextPreset: { id: context.asset.id, version: context.asset.version },
    context: { ...environment.environment.context, density: context.density, inputModality: context.modality },
  }

  const bind = (ref: { id: string; version: string } | undefined, layer: TokenLayer): VersionedTokenAsset[] =>
    ref ? [{ schemaVersion: 1, kind: 'token-layer', id: ref.id, version: ref.version, layerId: layer.id, payload: layer }] : []
  const brandRef = brand.asset.tokenLayers[0]

  return {
    ok: true,
    profile,
    key: [visualKey, context.asset.id, locale, ...(appearance === 'dark' ? ['dark'] : []), ...(brand.id === DEFAULT_BRAND_ID ? [] : [brand.id]), ...(contrast === 'normal' ? [] : [`contrast-${contrast}`])].join(' · '),
    appearance,
    contrast,
    brand: brand.id,
    hourCycle: environment.environment.hourCycle,
    regional: environment.environment.regional,
    styleAssets: [brand.asset, visual.asset, context.asset],
    tokenAssets: [...bind(brandRef, brandLayer), ...bind(visual.asset.tokenLayers[0], visual.layer), ...bind(context.asset.tokenLayers[0], context.layer)],
    // The appearance layer precedes the brand inside the engine's theme rank; preference layers follow it.
    baseLayers: appearance === 'dark' ? [...catalogue.baseLayers, appearanceDarkLayer] : catalogue.baseLayers,
    preferenceLayers,
    brandRef: brandRef ? `${brandRef.id}@${brandRef.version}` : '',
  }
}

/**
 * Resolves one composition. Same selection and catalogue → same variables (the engine is deterministic and
 * snapshot-based). With no arguments it resolves `DEFAULT_SELECTION`.
 *
 *   const result = resolveExperienceStyle({ visual: 'soft', context: 'pos', language: 'ar', appearance: 'dark' })
 *   if (result.ok) result.style.variables['--hz-component-button-primary-background']
 */
export function resolveExperienceStyle(selection: OpenExperienceSelection = DEFAULT_SELECTION, catalogue?: ExperienceCatalogue): ExperienceStyleResult {
  const composed = compose(selection, catalogue)
  if (!composed.ok) return composed
  const result = resolveExperienceTokens(
    {
      experience: { profile: composed.profile, styleAssets: composed.styleAssets, appearanceMode: composed.appearance },
      tokenAssets: composed.tokenAssets,
      baseLayers: composed.baseLayers,
      ...(composed.preferenceLayers.length > 0 ? { preferenceTokenLayers: composed.preferenceLayers } : {}),
    },
    { validateTokenLayers, resolveTokens },
  )
  if (!result.ok) return { ok: false, stage: result.stage, issues: normalise(result.issues) }
  const css = generateCssVariables(result.resolution)
  if (!css.isValid) return { ok: false, stage: 'css', issues: normalise(css.issues) }
  const { plan } = result
  // An alias stays out only while the component layer still owns it: a theme's authorised override is written.
  const shared = new Set(Object.values(result.resolution.tokens).filter((token) => token.sourceLayer.type === 'component').map((token) => toCssVariableName(token.path)))
  const scopeVariables = Object.fromEntries(Object.entries(css.variables).filter(([name]) => !(shared.has(name) && COMPONENT_ALIASES.has(name))))
  const dark = composed.appearance === 'dark'
  return {
    ok: true,
    style: {
      key: composed.key,
      context: plan.context,
      appearance: composed.appearance,
      brand: composed.brand,
      ...(composed.hourCycle !== undefined ? { hourCycle: composed.hourCycle } : {}),
      regional: composed.regional,
      variables: css.variables,
      scopeVariables,
      layers: [
        ...composed.baseLayers.map((layer) => layer.id),
        ...plan.tokenLayers.map((request) => `${request.id}@${request.version}${dark && `${request.id}@${request.version}` === composed.brandRef ? '#dark' : ''}`),
        ...composed.preferenceLayers.map((layer) => layer.id),
      ],
      recipes: plan.recipeLayers.map((request) => `${request.id}@${request.version}`),
    },
  }
}

/** The first proof: 3 visual systems × 3 contexts × ar/en, light, default brand. */
export const ALL_SELECTIONS: readonly ExperienceSelection[] = (Object.keys(VISUAL_SYSTEMS) as VisualSystemId[]).flatMap((visual) =>
  (Object.keys(CONTEXTS) as ContextId[]).flatMap((context) => (Object.keys(LANGUAGES) as LanguageId[]).map((language) => ({ visual, context, language }))),
)

/** The same 18 in both appearances: 36 compositions. Light first, in `ALL_SELECTIONS` order, then dark. */
export const ALL_APPEARANCE_SELECTIONS: readonly ExperienceSelection[] = (['light', 'dark'] as const).flatMap((appearance) =>
  ALL_SELECTIONS.map((selection) => ({ ...selection, appearance })),
)

// ---------------------------------------------------------------------------------------------------------------
// Static delivery
// ---------------------------------------------------------------------------------------------------------------

/** The attribute selector a scope with this style key answers to: `[data-hz-experience='soft · pos-touch · ar-EG']`. */
export function experienceSelector(key: string): string {
  return `[data-hz-experience='${key.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}']`
}

/**
 * The rules every scope needs besides its variables, keyed on attributes so portals (which copy the scope's
 * attributes) get them too: `color-scheme` follows `data-appearance`, and `data-hz-paint` paints the scope with its
 * canvas and text colour.
 *
 * Deliberately NOT inside `@layer hayzo`: `ExperienceScope` renders this text as a hoisted `<style>`, which lands
 * before the host's stylesheets, and a layer's position is fixed by the first place its name appears — opening the
 * layer here would put `hayzo` below the host's reset. Both rules are the scope's own contract (the appearance is
 * chosen on the scope; painting is switched off with `paint={false}`), not something a utility class restyles.
 */
export const EXPERIENCE_BASE_CSS = `[data-hz-experience][data-appearance='light'] { color-scheme: light; }
[data-hz-experience][data-appearance='dark'] { color-scheme: dark; }
[data-hz-experience][data-hz-paint] { background-color: var(--hz-color-surface-canvas); color: var(--hz-color-text-primary); }`

export interface ExperienceCssOptions {
  /** CSS selector the variables are set under. Default: `experienceSelector(style.key)`. Use `:root` for a single-experience page. */
  selector?: string
  catalogue?: ExperienceCatalogue
  /** Prepend `EXPERIENCE_BASE_CSS` (color-scheme and paint rules). Default true; pass false when emitting several experiences into one file after the first. */
  base?: boolean
  /**
   * Append an `@media (forced-colors: active)` block that switches every colour variable to its system colour
   * (`!important`, so it also wins over inline delivery). Default true.
   */
  forcedColors?: boolean
}

/** A selector option must be a non-empty string; an empty one would emit a rule that no browser applies. */
function checkSelector(selector: unknown): void {
  if (selector === undefined || (typeof selector === 'string' && selector.trim().length > 0)) return
  throw new ExperienceError('css', [selectionIssue('invalid-selector', 'options.selector', `${JSON.stringify(selector)} is not a CSS selector.`, "Pass a selector such as ':root' or '.app', or leave it out to use the style key: experienceSelector(style.key).", 'المحدِّد فارغ أو ليس نصًّا. مرِّر محدِّدًا مثل ‎:root‎ أو اتركه ليُستخدم مفتاح النمط.', selector)])
}

const block = (selector: string, declarations: readonly string[], indent = ''): string =>
  `${indent}${selector} {\n${declarations.map((declaration) => `${indent}  ${declaration}`).join('\n')}\n${indent}}`

/**
 * Only the `@media (forced-colors: active)` block of an experience: every colour variable switched to its CSS system
 * colour, `!important` so it also wins over variables written inline. Hosts that use inline delivery add this (once
 * per style key) to be safe in forced-colours mode; `experienceCss` already contains it. Empty when the selection
 * is itself `contrast: 'forced'`.
 */
export function experienceForcedColorsCss(selection: OpenExperienceSelection = DEFAULT_SELECTION, options: Pick<ExperienceCssOptions, 'selector' | 'catalogue'> = {}): string {
  checkSelector(options.selector)
  if (selection?.contrast === 'forced') return ''
  const normal = resolveExperienceStyle(selection, options.catalogue)
  if (!normal.ok) throw new ExperienceError(normal.stage, normal.issues)
  const forced = resolveExperienceStyle({ ...selection, contrast: 'forced' }, options.catalogue)
  if (!forced.ok) throw new ExperienceError(forced.stage, forced.issues)
  const selector = options.selector ?? experienceSelector(normal.style.key)
  const changed = Object.keys(forced.style.variables).sort().filter((name) => forced.style.variables[name] !== normal.style.variables[name])
  if (changed.length === 0) return ''
  return `@media (forced-colors: active) {\n${block(selector, changed.map((name) => `${name}: ${forced.style.variables[name]} !important;`), '  ')}\n}`
}

/**
 * The stylesheet form of an experience, for SSR and non-React hosts: the same custom properties `ExperienceScope`
 * writes inline, under a selector, preceded by the attribute rules every scope needs (`EXPERIENCE_BASE_CSS`) and
 * followed by the forced-colours block. Put the returned text in a `<style>` or a `.css` file, then render
 * `<ExperienceScope delivery="stylesheet">` — or, without React, mark the element with `data-hz-experience="<key>"`
 * and `data-appearance`.
 *
 *   const css = experienceCss({ visual: 'quiet', context: 'saas', language: 'ar', appearance: 'dark' })
 *
 * Throws an `ExperienceError` (with `code`, `stage` and `issues`) for a selection that cannot be composed.
 */
export function experienceCss(selection: OpenExperienceSelection = DEFAULT_SELECTION, options: ExperienceCssOptions = {}): string {
  checkSelector(options.selector)
  const result = resolveExperienceStyle(selection, options.catalogue)
  if (!result.ok) throw new ExperienceError(result.stage, result.issues)
  const { style } = result
  const selector = options.selector ?? experienceSelector(style.key)
  const forced = options.forcedColors === false ? '' : experienceForcedColorsCss(selection, { selector, catalogue: options.catalogue })
  const blocks = [
    ...(options.base === false ? [] : [EXPERIENCE_BASE_CSS]),
    block(selector, Object.keys(style.variables).sort().map((name) => `${name}: ${style.variables[name]};`)),
    ...(forced ? [forced] : []),
  ]
  return `${blocks.join('\n\n')}\n`
}
