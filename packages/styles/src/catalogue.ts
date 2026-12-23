/**
 * The experience catalogue: which brands, visual systems and context presets exist, and their token layers.
 *
 * The built-in catalogue is closed and typed (`VISUAL_SYSTEMS`, `CONTEXTS`, `BRANDS`). An application opens it by
 * passing additions — never by editing it:
 *
 *   resolveExperienceStyle({ visual: 'quiet', context: 'saas', language: 'ar', brand: 'acme' }, { brands: [acme] })
 *
 * Additions are merged over the built-ins. An id that already exists is an error, not an override: two experiences
 * with the same key must never resolve to different tokens.
 */
import type { BrandThemeDefinition, ContextPresetDefinition, ExperienceContext, VisualSystemDefinition } from '@hayzo/tokens/foundations'
import type { TokenLayer } from '@hayzo/tokens'
import { BRAND_VERSION, RESERVED_BRAND_IDS, brandAsset, defineBrand, type BrandDefinition } from './brand'
import { COMPONENT_LAYERS, registerComponentLayers } from './component-layers'
import {
  brandNeutralBlueContrastLayer,
  brandNeutralBlueDarkContrastLayer,
  brandNeutralBlueDarkLayer,
  brandNeutralBlueLayer,
  contextErpLayer,
  contextPosLayer,
  contextSaasLayer,
  primitiveLayer,
  semanticLayer,
  visualEditorialLayer,
  visualQuietLayer,
  visualSoftContrastLayer,
  visualSoftLayer,
} from './tokens'

const V = BRAND_VERSION
/** The recipe collection every built-in visual system renders with: packages/styles/src/recipes/*.css. */
const RECIPES = [{ id: 'recipes.atomic-core', version: V }]
const ALL_DENSITIES: VisualSystemDefinition['supportedDensities'] = ['compact', 'default', 'touch']

export interface VisualSystemEntry {
  readonly asset: VisualSystemDefinition
  readonly layer: TokenLayer
  /** Optional `contrast: 'more'` variant, applied after `layer`. Only a visual system may change its own treatment. */
  readonly contrastLayer?: TokenLayer
}

export interface ContextEntry {
  readonly asset: ContextPresetDefinition
  readonly layer: TokenLayer
  readonly density: ExperienceContext['density']
  readonly modality: ExperienceContext['inputModality']
}

export interface VisualSystemInput {
  /** Lowercase kebab-case id; also the value of `selection.visual`. */
  readonly id: string
  readonly name: string
  readonly principles: readonly string[]
  /** A token layer of type `visual-system` whose id is `visual-<id>`. */
  readonly layer: TokenLayer
  readonly contrastLayer?: TokenLayer
  /** Defaults to light and dark: a visual system holds no colour values of its own. */
  readonly appearances?: VisualSystemDefinition['supportedAppearanceModes']
  readonly densities?: VisualSystemDefinition['supportedDensities']
}

/** Describes a visual system for a catalogue. The layer's own id must be `visual-<id>`. */
export function defineVisualSystem(input: VisualSystemInput): VisualSystemEntry {
  return {
    asset: {
      schemaVersion: 1,
      kind: 'visual-system',
      id: input.id,
      version: V,
      name: input.name,
      principles: [...input.principles],
      tokenLayers: [{ id: `visual.${input.id}`, version: V }],
      recipeLayers: RECIPES,
      supportedAppearanceModes: [...(input.appearances ?? ['light', 'dark'])],
      supportedDensities: [...(input.densities ?? ALL_DENSITIES)],
    },
    layer: input.layer,
    ...(input.contrastLayer ? { contrastLayer: input.contrastLayer } : {}),
  }
}

export interface ContextInput {
  /** Lowercase kebab-case id of the preset, e.g. `kiosk-touch`; also the value of `selection.context`. */
  readonly id: string
  readonly name: string
  /** Product context slug: pos, erp, saas, kiosk, … */
  readonly productContext: string
  readonly density: ExperienceContext['density']
  readonly requirements: ContextPresetDefinition['requirements']
  /** A token layer of type `context` whose id is `context-<id>`. */
  readonly layer: TokenLayer
}

/** Describes a context preset for a catalogue. The layer's own id must be `context-<id>`. */
export function defineContext(input: ContextInput): ContextEntry {
  return {
    asset: {
      schemaVersion: 1,
      kind: 'context-preset',
      id: input.id,
      version: V,
      name: input.name,
      productContext: input.productContext,
      tokenLayers: [{ id: `context.${input.id}`, version: V }],
      supportedDensities: [input.density],
      requirements: input.requirements,
    },
    layer: input.layer,
    density: input.density,
    modality: input.requirements.supportedInputModalities[0] ?? 'pointer',
  }
}

export const VISUAL_SYSTEMS = {
  quiet: defineVisualSystem({ id: 'quiet', name: 'Quiet', principles: ['Outlined fields and 8px corners', 'Sans typography', 'No elevation'], layer: visualQuietLayer }),
  editorial: defineVisualSystem({ id: 'editorial', name: 'Editorial', principles: ['Square corners', 'Underlined fields without inline padding', 'Naskh typography and heavier labels'], layer: visualEditorialLayer }),
  soft: defineVisualSystem({ id: 'soft', name: 'Soft', principles: ['Pill actions with soft elevation', 'Filled borderless fields', 'Geometric typography'], layer: visualSoftLayer, contrastLayer: visualSoftContrastLayer }),
} as const
export type VisualSystemId = keyof typeof VISUAL_SYSTEMS

export const CONTEXTS = {
  erp: defineContext({ id: 'erp-compact', name: 'ERP compact', productContext: 'erp', density: 'compact', requirements: { minimumTargetSize: 'standard', dataDensity: 'high', keyboardPriority: 'high', responsiveStrategy: 'desktop-first', supportedInputModalities: ['pointer', 'keyboard', 'assistive'] }, layer: contextErpLayer }),
  pos: defineContext({ id: 'pos-touch', name: 'POS touch', productContext: 'pos', density: 'touch', requirements: { minimumTargetSize: 'touch', dataDensity: 'medium', keyboardPriority: 'standard', responsiveStrategy: 'adaptive', supportedInputModalities: ['touch', 'keyboard', 'assistive'] }, layer: contextPosLayer }),
  saas: defineContext({ id: 'saas-responsive', name: 'SaaS responsive', productContext: 'saas', density: 'default', requirements: { minimumTargetSize: 'standard', dataDensity: 'medium', keyboardPriority: 'high', responsiveStrategy: 'mobile-first', supportedInputModalities: ['pointer', 'touch', 'keyboard', 'assistive'] }, layer: contextSaasLayer }),
} as const
export type ContextId = keyof typeof CONTEXTS

/** The default brand, hand-tuned. Its light layer is the layer the first 18 compositions have always resolved with. */
const neutralBlue: BrandDefinition = {
  id: 'neutral-blue',
  name: 'Neutral Blue',
  version: V,
  asset: brandAsset('neutral-blue', 'Neutral Blue', ['light', 'dark']),
  layers: { light: brandNeutralBlueLayer, dark: brandNeutralBlueDarkLayer },
  contrastLayers: { light: brandNeutralBlueContrastLayer, dark: brandNeutralBlueDarkContrastLayer },
}

export const DEFAULT_BRAND_ID = 'neutral-blue'

/**
 * Built-in brands. `nile-green` and `desert-amber` are produced by `defineBrand` from one accent colour each — the
 * same call an application makes — so they prove the bring-your-own path in every test the default brand passes.
 * Desert Amber is deliberately a light accent with a tinted neutral scale: in the light appearance the accent has to
 * be darkened to read as text, and in the dark appearance its on-colour is ink.
 */
export const BRANDS = {
  'neutral-blue': neutralBlue,
  'nile-green': defineBrand({ id: 'nile-green', name: 'Nile Green', accent: '#0B6E4F' }),
  'desert-amber': defineBrand({ id: 'desert-amber', name: 'Desert Amber', accent: '#D98E04', neutral: '#6B5330' }),
} as const satisfies Record<string, BrandDefinition>
export type BrandId = keyof typeof BRANDS

/** The default brand as `{ asset, layer }` (light) — the shape the first proof exported. */
export const BRAND: { asset: BrandThemeDefinition; layer: TokenLayer } = { asset: neutralBlue.asset, layer: brandNeutralBlueLayer }

/** Base token contracts shared by every experience (S0–S2): primitives, semantics and the component-layer registry. */
export const BASE_LAYERS: readonly TokenLayer[] = [primitiveLayer, semanticLayer, ...COMPONENT_LAYERS]

/** What an application adds to the built-in catalogue. Every field is optional and additive. */
export interface ExperienceCatalogue {
  readonly brands?: readonly BrandDefinition[]
  readonly visualSystems?: readonly VisualSystemEntry[]
  /** Selected by the preset's id (`selection.context: 'kiosk-touch'`). */
  readonly contexts?: readonly ContextEntry[]
  /** Extra component-token layers (type `component`), resolved after the registry. */
  readonly componentLayers?: readonly TokenLayer[]
}

export interface CatalogueIssue {
  readonly code: 'invalid-catalogue' | 'duplicate-catalogue-id' | 'invalid-catalogue-entry' | 'invalid-component-layer' | 'duplicate-component-layer'
  readonly path: string
  readonly message: string
  readonly fix: string
  readonly ar: string
  readonly received?: unknown
}

export interface ResolvedCatalogue {
  readonly brands: Readonly<Record<string, BrandDefinition>>
  readonly visualSystems: Readonly<Record<string, VisualSystemEntry>>
  readonly contexts: Readonly<Record<string, ContextEntry>>
  readonly baseLayers: readonly TokenLayer[]
}

export type CatalogueResolution = { readonly ok: true; readonly catalogue: ResolvedCatalogue } | { readonly ok: false; readonly issues: readonly CatalogueIssue[] }

const BUILT_IN: ResolvedCatalogue = {
  brands: BRANDS,
  visualSystems: VISUAL_SYSTEMS,
  contexts: CONTEXTS,
  baseLayers: BASE_LAYERS,
}

const ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const memo = new WeakMap<object, CatalogueResolution>()

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Merges additions over the built-in catalogue. Memoised per additions object; with no additions, the built-ins. */
export function resolveCatalogue(additions?: ExperienceCatalogue): CatalogueResolution {
  if (additions === undefined) return { ok: true, catalogue: BUILT_IN }
  if (!isRecord(additions)) {
    return { ok: false, issues: [{ code: 'invalid-catalogue', path: 'catalogue', message: 'A catalogue is an object of additions.', fix: 'Pass { brands?, visualSystems?, contexts?, componentLayers? } or leave it out.', ar: 'الكتالوج يجب أن يكون كائنًا من الإضافات: ‎{ brands?, visualSystems?, contexts?, componentLayers? }‎ أو لا يُمرَّر أصلًا.', received: additions }] }
  }
  const cached = memo.get(additions)
  if (cached) return cached

  const issues: CatalogueIssue[] = []
  for (const key of Object.keys(additions)) {
    if (!['brands', 'visualSystems', 'contexts', 'componentLayers'].includes(key)) {
      issues.push({ code: 'invalid-catalogue', path: `catalogue.${key}`, message: `"${key}" is not a catalogue field.`, fix: 'Use brands, visualSystems, contexts or componentLayers.', ar: `الحقل ‎${key}‎ ليس من حقول الكتالوج. الحقول المتاحة: ‎brands‎ و‎visualSystems‎ و‎contexts‎ و‎componentLayers‎.` })
    }
  }
  const list = (field: 'brands' | 'visualSystems' | 'contexts' | 'componentLayers'): readonly unknown[] => {
    const value: unknown = additions[field]
    if (value === undefined) return []
    if (Array.isArray(value)) return value
    issues.push({ code: 'invalid-catalogue', path: `catalogue.${field}`, message: `catalogue.${field} must be an array.`, fix: `Pass an array, for example { ${field}: [entry] }.`, ar: `الحقل ‎${field}‎ يجب أن يكون مصفوفة.`, received: value })
    return []
  }
  const add = <T>(target: Record<string, T>, field: string, index: number, id: unknown, entry: T, valid: boolean, expected: string) => {
    const path = `catalogue.${field}[${index}]`
    if (!valid || typeof id !== 'string' || !ID.test(id)) {
      issues.push({ code: 'invalid-catalogue-entry', path, message: `This is not a valid ${expected}.`, fix: `Build it with ${field === 'brands' ? 'defineBrand' : field === 'visualSystems' ? 'defineVisualSystem' : 'defineContext'}(…) so its asset and layers stay consistent.`, ar: 'هذا المدخل غير صالح. أنشئه بالدالة المخصّصة له ليبقى الأصل والطبقات متسقة.', received: id })
    } else if (Object.prototype.hasOwnProperty.call(target, id)) {
      issues.push({ code: 'duplicate-catalogue-id', path: `${path}.id`, message: `"${id}" already exists in the catalogue.`, fix: 'Choose another id. Built-in and earlier entries cannot be replaced: one key must always resolve to the same tokens.', ar: `المعرّف ‎${id}‎ موجود في الكتالوج. اختر معرّفًا آخر؛ لا يمكن استبدال مدخل موجود.`, received: id })
    } else target[id] = entry
  }

  const brands: Record<string, BrandDefinition> = { ...BUILT_IN.brands }
  list('brands').forEach((entry, index) => {
    const brand = entry as BrandDefinition
    const valid = isRecord(entry) && isRecord(brand.asset) && brand.asset.kind === 'brand-theme' && brand.asset.id === brand.id && isRecord(brand.layers) && isRecord(brand.contrastLayers)
    // A hand-written brand cannot take an id the style key uses for the appearance or the contrast level either.
    if (valid && RESERVED_BRAND_IDS.includes(brand.id)) {
      issues.push({ code: 'invalid-catalogue-entry', path: `catalogue.brands[${index}].id`, message: `"${brand.id}" is reserved: a style key uses that word for the appearance or the contrast level.`, fix: `Choose another brand id. Reserved: ${RESERVED_BRAND_IDS.join(', ')}.`, ar: `المعرّف ‎${brand.id}‎ محجوز لأن مفتاح النمط يستخدمه للمظهر أو لمستوى التباين. اختر معرّفًا آخر للعلامة.`, received: brand.id })
      return
    }
    add(brands, 'brands', index, isRecord(entry) ? brand.id : undefined, brand, valid, 'brand (the result of defineBrand)')
  })
  const visualSystems: Record<string, VisualSystemEntry> = { ...BUILT_IN.visualSystems }
  list('visualSystems').forEach((entry, index) => {
    const visual = entry as VisualSystemEntry
    const valid = isRecord(entry) && isRecord(visual.asset) && visual.asset.kind === 'visual-system' && isRecord(visual.layer) && visual.layer.type === 'visual-system'
    add(visualSystems, 'visualSystems', index, valid ? visual.asset.id : undefined, visual, valid, 'visual system (the result of defineVisualSystem)')
  })
  const contexts: Record<string, ContextEntry> = { ...BUILT_IN.contexts }
  const builtInContextIds = new Set(Object.values(BUILT_IN.contexts).map((context) => context.asset.id))
  list('contexts').forEach((entry, index) => {
    const context = entry as ContextEntry
    const valid = isRecord(entry) && isRecord(context.asset) && context.asset.kind === 'context-preset' && isRecord(context.layer) && context.layer.type === 'context'
    // Built-in presets are selected by a short key (erp) and identified by an asset id (erp-compact): both are taken.
    const id = valid && builtInContextIds.has(context.asset.id) ? Object.keys(BUILT_IN.contexts).find((key) => BUILT_IN.contexts[key]?.asset.id === context.asset.id) : valid ? context.asset.id : undefined
    add(contexts, 'contexts', index, id, context, valid, 'context preset (the result of defineContext)')
  })

  let baseLayers = BUILT_IN.baseLayers
  const extra = list('componentLayers') as readonly TokenLayer[]
  if (extra.length > 0) {
    const registered = registerComponentLayers(extra, COMPONENT_LAYERS)
    if (registered.ok) baseLayers = [primitiveLayer, semanticLayer, ...registered.layers]
    else issues.push(...registered.issues.map((issue) => ({ ...issue, path: `catalogue.${issue.path}` })))
  }

  const result: CatalogueResolution = issues.length > 0 ? { ok: false, issues } : { ok: true, catalogue: { brands, visualSystems, contexts, baseLayers } }
  memo.set(additions, result)
  return result
}
