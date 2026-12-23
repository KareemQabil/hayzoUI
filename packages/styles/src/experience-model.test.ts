import { describe, expect, test } from 'vitest'
import { resolveTokens, type TokenLayer } from '@hayzo/tokens'
import { parseColor } from '@hayzo/tokens/color'
import {
  ALL_APPEARANCE_SELECTIONS,
  ALL_SELECTIONS,
  BASE_LAYERS,
  BRANDS,
  COMPONENT_LAYERS,
  CONTEXTS,
  DEFAULT_SELECTION,
  EXPERIENCE_BASE_CSS,
  ExperienceError,
  NEUTRAL_ROLES,
  VISUAL_SYSTEMS,
  appearanceDarkLayer,
  defineBrand,
  defineContext,
  defineVisualSystem,
  experienceCss,
  experienceForcedColorsCss,
  experienceSelector,
  mergeSelection,
  registerComponentLayers,
  resolveCatalogue,
  resolveExperienceStyle,
  selectionKey,
  semanticLayer,
  primitiveLayer,
  type ExperienceCatalogue,
  type ExperienceSelection,
  type OpenExperienceSelection,
} from './index'

const style = (selection?: OpenExperienceSelection, catalogue?: ExperienceCatalogue) => {
  const result = resolveExperienceStyle(selection, catalogue)
  if (!result.ok) throw new Error(`${JSON.stringify(selection)} → ${result.stage}: ${JSON.stringify(result.issues).slice(0, 800)}`)
  return result.style
}
const issues = (selection: OpenExperienceSelection, catalogue?: ExperienceCatalogue) => {
  const result = resolveExperienceStyle(selection, catalogue)
  if (result.ok) throw new Error(`expected ${JSON.stringify(selection)} to be rejected`)
  return result
}
const base: ExperienceSelection = { visual: 'quiet', context: 'saas', language: 'ar' }
const px = (value: number) => ({ value, unit: 'px' as const })
/** A shadow geometry variable (elevation.* or a component's shadow), as opposed to a shadow colour. */
const isShadowVariable = (name: string) => /shadow|elevation/.test(name) && !name.startsWith('--hz-color-shadow')

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Parses the first `selector { … }` block of experienceCss output into a variable map. */
function parseBlock(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {\n`)
  if (start < 0) throw new Error(`selector ${selector} not found`)
  const body = css.slice(start + selector.length + 3, css.indexOf('\n}', start))
  return Object.fromEntries(body.split('\n').map((line) => {
    const text = line.trim().replace(/;$/, '')
    const colon = text.indexOf(':')
    return [text.slice(0, colon), text.slice(colon + 1).trim()]
  }))
}

describe('experience model: appearance, region, preferences, brand, catalogue', () => {
  test('XP-01 README snippet: one import, one call, zero configuration — Arabic (ar-EG), right-to-left, light, Egyptian defaults', () => {
    const result = resolveExperienceStyle()
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.style.key).toBe('quiet · saas-responsive · ar-EG')
    expect(result.style.context).toMatchObject({ locale: 'ar-EG', direction: 'rtl', numberingSystem: 'arab', calendar: 'gregory', defaultCurrency: 'EGP', firstDayOfWeek: 6, timeZone: 'Africa/Cairo' })
    expect(result.style).toMatchObject({ appearance: 'light', brand: 'neutral-blue', hourCycle: 'h12' })
    expect(result.style.variables['--hz-component-button-primary-background']).toBe('#2457A6')
    expect(DEFAULT_SELECTION).toEqual({ visual: 'quiet', context: 'saas', language: 'ar' })
  })

  test('XP-02 ALL_SELECTIONS is exactly the 18 of the first proof; ALL_APPEARANCE_SELECTIONS is the same 18 in light then dark (36)', () => {
    expect(ALL_SELECTIONS).toEqual(['quiet', 'editorial', 'soft'].flatMap((visual) => ['erp', 'pos', 'saas'].flatMap((context) => ['ar', 'en'].map((language) => ({ visual, context, language })))))
    expect(ALL_APPEARANCE_SELECTIONS).toHaveLength(36)
    expect(ALL_APPEARANCE_SELECTIONS.slice(0, 18)).toEqual(ALL_SELECTIONS.map((selection) => ({ ...selection, appearance: 'light' })))
    expect(ALL_APPEARANCE_SELECTIONS.slice(18)).toEqual(ALL_SELECTIONS.map((selection) => ({ ...selection, appearance: 'dark' })))
    expect(new Set(ALL_APPEARANCE_SELECTIONS.map((selection) => style(selection).key)).size).toBe(36)
  })

  test('XP-03 stating appearance light changes nothing; dark changes colour and shadow-colour variables only — never a size, shape, font or geometry', () => {
    for (const selection of ALL_SELECTIONS) {
      const light = style(selection)
      expect(style({ ...selection, appearance: 'light' }).variables).toEqual(light.variables)
      const dark = style({ ...selection, appearance: 'dark' })
      expect(Object.keys(dark.variables)).toEqual(Object.keys(light.variables))
      const changed = Object.keys(light.variables).filter((name) => light.variables[name] !== dark.variables[name])
      expect(changed.length).toBeGreaterThan(40)
      for (const name of changed) {
        const before = light.variables[name]!
        const after = dark.variables[name]!
        if (isShadowVariable(name)) {
          // Same geometry, different colour: strip the colours and compare.
          const geometry = (value: string) => value.replace(/#[0-9A-Fa-f]+/g, '#')
          expect(geometry(after), name).toBe(geometry(before))
        } else {
          expect(parseColor(before), `${name}: ${before}`).not.toBeNull()
          expect(parseColor(after), `${name}: ${after}`).not.toBeNull()
        }
      }
      expect(dark.context).toEqual(light.context)
    }
  })

  test('XP-04 the style key keeps its first-proof form for the defaults and names appearance, brand and contrast when they differ', () => {
    expect(style({ visual: 'soft', context: 'pos', language: 'ar' }).key).toBe('soft · pos-touch · ar-EG')
    expect(style({ visual: 'soft', context: 'pos', language: 'ar', appearance: 'dark' }).key).toBe('soft · pos-touch · ar-EG · dark')
    expect(style({ ...base, locale: 'ar-SA', brand: 'nile-green' }).key).toBe('quiet · saas-responsive · ar-SA · nile-green')
    expect(style({ ...base, appearance: 'dark', brand: 'desert-amber', contrast: 'more' }).key).toBe('quiet · saas-responsive · ar-EG · dark · desert-amber · contrast-more')
    expect(style({ ...base, contrast: 'forced' }).key).toBe('quiet · saas-responsive · ar-EG · contrast-forced')
    // Preferences that do not change the variables do not change the key.
    expect(style({ ...base, numerals: 'latn', calendar: 'islamic-umalqura', currency: 'USD', motion: 'reduced' }).key).toBe('quiet · saas-responsive · ar-EG')
  })

  test('XP-05 the layer record names what produced the variables: the appearance layer, the brand payload per appearance, the contrast layers in order', () => {
    const baseIds = BASE_LAYERS.map((layer) => layer.id)
    expect(style({ visual: 'soft', context: 'erp', language: 'en' }).layers).toEqual([...baseIds, 'brand.neutral-blue@0.1.0', 'visual.soft@0.1.0', 'context.erp-compact@0.1.0'])
    expect(style({ visual: 'soft', context: 'erp', language: 'en', appearance: 'dark' }).layers).toEqual([...baseIds, 'appearance-dark', 'brand.neutral-blue@0.1.0#dark', 'visual.soft@0.1.0', 'context.erp-compact@0.1.0'])
    expect(style({ visual: 'soft', context: 'erp', language: 'en', contrast: 'more' }).layers).toEqual([...baseIds, 'brand.neutral-blue@0.1.0', 'visual.soft@0.1.0', 'context.erp-compact@0.1.0', 'contrast-more-light', 'brand-neutral-blue-contrast-more', 'visual-soft-contrast-more'])
    expect(style({ visual: 'quiet', context: 'erp', language: 'en', appearance: 'dark', contrast: 'more', brand: 'nile-green' }).layers).toEqual([...baseIds, 'appearance-dark', 'brand.nile-green@0.1.0#dark', 'visual.quiet@0.1.0', 'context.erp-compact@0.1.0', 'contrast-more-dark', 'brand-nile-green-dark-contrast-more'])
    expect(style({ ...base, contrast: 'forced' }).layers.slice(-1)).toEqual(['contrast-forced'])
  })

  test('XP-06 shadows are split: light keeps the exact first-proof strings, dark keeps the geometry and changes the colour', () => {
    const light = style({ visual: 'soft', context: 'saas', language: 'ar' }).variables
    const dark = style({ visual: 'soft', context: 'saas', language: 'ar', appearance: 'dark' }).variables
    expect(light['--hz-elevation-overlay']).toBe('0px 4px 12px #161C2A1F, 0px 16px 40px #161C2A29')
    expect(light['--hz-component-button-shadow']).toBe('0px 1px 2px #161C2A14, 0px 4px 12px #161C2A14')
    expect(dark['--hz-elevation-overlay']).toBe('0px 4px 12px #00000066, 0px 16px 40px #00000080')
    expect(dark['--hz-component-button-shadow']).toBe('0px 1px 2px #0000004D, 0px 4px 12px #0000004D')
    expect(dark['--hz-component-dialog-shadow']).toBe(dark['--hz-elevation-overlay'])
    expect(style({ ...base, appearance: 'dark' }).variables['--hz-component-button-shadow']).toBe('none')
  })

  test('XP-07 an appearance or brand layer cannot change geometry, shape, sizes, primitives or component tokens: the engine rejects it', () => {
    const rogue = (path: string, type: string, value: unknown): TokenLayer => ({ id: 'rogue', type: 'theme', tokens: [{ path, type, value, overridableBy: [] } as never] })
    const attempts: TokenLayer[] = [
      rogue('elevation.overlay', 'shadow', 'none'),
      rogue('shape.radius.control', 'dimension', px(99)),
      rogue('control.height.md', 'dimension', px(99)),
      rogue('color.palette.neutral.0', 'color', '#000000'),
      rogue('component.button.primary.background', 'color', '#FF0000'),
      rogue('typography.family.ui', 'font-family', ['Comic Sans MS']),
    ]
    for (const layer of attempts) {
      const result = resolveTokens([...BASE_LAYERS, appearanceDarkLayer, layer])
      expect(result.issues.map((issue) => issue.code), layer.tokens[0]!.path).toEqual(['UNAUTHORIZED_OVERRIDE'])
    }
    // …and the dark layer itself is nothing but colours the semantic layer opens to themes.
    expect(appearanceDarkLayer.tokens.every((token) => token.type === 'color' && token.path.startsWith('color.'))).toBe(true)
    expect(resolveTokens([...BASE_LAYERS, appearanceDarkLayer]).isValid).toBe(true)
  })

  test('XP-08 each preference is independent: it reaches the context alone and leaves the variables and every other field untouched', () => {
    const reference = style(base)
    const cases: [Partial<ExperienceSelection>, Record<string, unknown>][] = [
      [{ numerals: 'arabext' }, { numberingSystem: 'arabext' }],
      [{ numerals: 'latn' }, { numberingSystem: 'latn' }],
      [{ calendar: 'islamic-umalqura' }, { calendar: 'islamic-umalqura' }],
      [{ currency: 'SAR' }, { defaultCurrency: 'SAR' }],
      [{ timeZone: 'Asia/Riyadh' }, { timeZone: 'Asia/Riyadh' }],
      [{ firstDayOfWeek: 1 }, { firstDayOfWeek: 1 }],
      [{ motion: 'reduced' }, { motion: 'reduced' }],
      [{ mixedScriptAlignment: 'content' }, { mixedScriptAlignment: 'content' }],
    ]
    for (const [preference, expected] of cases) {
      const result = style({ ...base, ...preference })
      expect(result.context, JSON.stringify(preference)).toEqual({ ...reference.context, ...expected })
      expect(result.variables).toEqual(reference.variables)
      expect(result.key).toBe(reference.key)
    }
    expect(style({ ...base, hourCycle: 'h23' }).hourCycle).toBe('h23')
    expect(style({ ...base, contrast: 'more' }).context.contrast).toBe('more')
    expect(style({ ...base, locale: 'ar-SA' }).context).toMatchObject({ locale: 'ar-SA', region: 'SA', defaultCurrency: 'SAR', firstDayOfWeek: 7, timeZone: 'Asia/Riyadh' })
    expect(style({ ...base, locale: 'ar-SA' }).variables).toEqual(reference.variables)
    expect(style({ visual: 'quiet', context: 'saas', language: 'en' }).regional).toMatchObject({ status: 'unsupported', region: 'US' })
  })

  test('XP-09 an unsupported selection is rejected at the selection stage with a typed issue and a fix — it is never defaulted', () => {
    const one = (selection: OpenExperienceSelection, catalogue?: ExperienceCatalogue) => {
      const result = issues(selection, catalogue)
      expect(result.stage).toBe('selection')
      for (const issue of result.issues) {
        expect(issue.fix, issue.code).toBeTruthy()
        expect(issue.ar, issue.code).toMatch(/[\u0600-\u06FF]/)
      }
      return result.issues.map((issue) => issue.code)
    }
    expect(one({ ...base, visual: 'brutal' })).toEqual(['unknown-visual-system'])
    expect(one({ ...base, context: 'kiosk' })).toEqual(['unknown-context'])
    expect(one({ ...base, brand: 'acme' })).toEqual(['unknown-brand'])
    expect(one({ ...base, locale: 'ar-AE' })).toEqual(['unsupported-locale'])
    expect(one({ ...base, region: 'AE' })).toEqual(['unsupported-region'])
    expect(one({ ...base, appearance: 'sepia' as never })).toEqual(['unsupported-appearance'])
    expect(one({ ...base, theme: 'dark' } as never)).toEqual(['unknown-field'])
    expect(one({ visual: 'toString', context: 'constructor', language: 'ar', brand: '__proto__' })).toEqual(['unknown-visual-system', 'unknown-context', 'unknown-brand'])
    expect(one({ visual: 'brutal', context: 'kiosk', language: 'fr', brand: 'acme' })).toEqual(['unknown-visual-system', 'unknown-context', 'unknown-brand', 'unknown-language'])

    // A brand that ships only light, and a visual system that declares only light.
    const lightOnly = { ...BRANDS['nile-green'], id: 'light-only', asset: { ...BRANDS['nile-green'].asset, id: 'light-only', appearanceModes: ['light' as const], tokenLayers: [{ id: 'brand.light-only', version: '0.1.0' }] }, layers: { light: { ...BRANDS['nile-green'].layers.light!, id: 'brand-light-only' } }, contrastLayers: {} }
    const paper = defineVisualSystem({ id: 'paper', name: 'Paper', principles: ['Light only'], layer: { id: 'visual-paper', type: 'visual-system', tokens: [] }, appearances: ['light'] })
    const catalogue: ExperienceCatalogue = { brands: [lightOnly], visualSystems: [paper] }
    expect(style({ ...base, brand: 'light-only' }, catalogue).brand).toBe('light-only')
    expect(one({ ...base, brand: 'light-only', appearance: 'dark' }, catalogue)).toEqual(['unsupported-combination'])
    expect(one({ ...base, brand: 'light-only', contrast: 'more' }, catalogue)).toEqual(['unsupported-combination'])
    expect(one({ ...base, visual: 'paper', appearance: 'dark' }, catalogue)).toEqual(['unsupported-combination'])
    const touchless = defineVisualSystem({ id: 'desk', name: 'Desk', principles: ['No touch density'], layer: { id: 'visual-desk', type: 'visual-system', tokens: [] }, densities: ['compact', 'default'] })
    expect(one({ ...base, visual: 'desk', context: 'pos' }, { visualSystems: [touchless] })).toEqual(['unsupported-combination'])
    expect(issues({ ...base, brand: 'light-only', appearance: 'dark' }, catalogue).issues[0]!.message).toBe("Brand 'light-only' has no dark layer.")
  })

  test('XP-10 an application catalogue adds a brand, a visual system, a context preset and a component layer without touching the built-ins', () => {
    const acme = defineBrand({ id: 'acme', accent: '#E4002B' })
    const brutal = defineVisualSystem({
      id: 'brutal', name: 'Brutal', principles: ['Thick borders', 'No radius'],
      layer: { id: 'visual-brutal', type: 'visual-system', tokens: [{ path: 'shape.radius.control', type: 'dimension', value: px(0), overridableBy: [] }, { path: 'shape.border.width', type: 'dimension', value: px(3), overridableBy: [] }] },
    })
    const kiosk = defineContext({
      id: 'kiosk-touch', name: 'Kiosk', productContext: 'kiosk', density: 'touch',
      requirements: { minimumTargetSize: 'touch', dataDensity: 'low', keyboardPriority: 'standard', responsiveStrategy: 'adaptive', supportedInputModalities: ['touch', 'assistive'] },
      layer: { id: 'context-kiosk-touch', type: 'context', tokens: [{ path: 'control.height.md', type: 'dimension', value: px(64), overridableBy: [] }, { path: 'control.target-min', type: 'dimension', value: px(56), overridableBy: [] }] },
    })
    const seal: TokenLayer = { id: 'app-components-seal', type: 'component', tokens: [{ path: 'component.app-seal.background', type: 'color', value: { $ref: 'color.action.primary-soft' }, overridableBy: [] }, { path: 'component.app-seal.height', type: 'dimension', value: { $ref: 'control.height.sm' }, overridableBy: [] }] }
    const catalogue: ExperienceCatalogue = { brands: [acme], visualSystems: [brutal], contexts: [kiosk], componentLayers: [seal] }

    const result = style({ visual: 'brutal', context: 'kiosk-touch', locale: 'ar-SA', brand: 'acme', appearance: 'dark' }, catalogue)
    expect(result.key).toBe('brutal · kiosk-touch · ar-SA · dark · acme')
    expect(result.context).toMatchObject({ density: 'touch', inputModality: 'touch', locale: 'ar-SA' })
    expect(result.variables['--hz-component-button-radius']).toBe('0px')
    expect(result.variables['--hz-component-button-border-width']).toBe('3px')
    expect(result.variables['--hz-component-button-height-md']).toBe('64px')
    expect(result.variables['--hz-component-app-seal-background']).toBe(result.variables['--hz-color-action-primary-soft'])
    expect(result.variables['--hz-component-button-primary-background']).toBe(acme.layers.dark!.tokens.find((token) => token.path === 'color.action.primary')!.value)
    expect(result.layers).toEqual([...BASE_LAYERS.map((layer) => layer.id), 'app-components-seal', 'appearance-dark', 'brand.acme@0.1.0#dark', 'visual.brutal@0.1.0', 'context.kiosk-touch@0.1.0'])
    // Built-ins still resolve with the catalogue, and identically to resolving without it (plus the new component tokens).
    const withCatalogue = style(base, catalogue).variables
    const without = style(base).variables
    expect(Object.fromEntries(Object.entries(withCatalogue).filter(([name]) => !name.startsWith('--hz-component-app-seal')))).toEqual(without)
    // The built-in catalogue is not mutated.
    expect(Object.keys(VISUAL_SYSTEMS)).toEqual(['quiet', 'editorial', 'soft'])
    expect(Object.keys(CONTEXTS)).toEqual(['erp', 'pos', 'saas'])
    expect(Object.keys(BRANDS)).toEqual(['neutral-blue', 'nile-green', 'desert-amber'])
    expect(issues({ ...base, brand: 'acme' }).issues[0]!.code).toBe('unknown-brand')
    expect(resolveCatalogue(catalogue)).toBe(resolveCatalogue(catalogue))
  })

  test('XP-11 a catalogue cannot replace what exists or smuggle the wrong kind of layer: typed catalogue issues', () => {
    const codes = (catalogue: ExperienceCatalogue) => {
      const result = issues(base, catalogue)
      expect(result.stage).toBe('catalogue')
      for (const issue of result.issues) expect(issue.fix && issue.ar).toBeTruthy()
      return result.issues.map((issue) => issue.code)
    }
    expect(codes({ brands: [defineBrand({ id: 'neutral-blue', accent: '#112233' })] })).toEqual(['duplicate-catalogue-id'])
    expect(codes({ brands: [defineBrand({ id: 'acme', accent: '#112233' }), defineBrand({ id: 'acme', accent: '#332211' })] })).toEqual(['duplicate-catalogue-id'])
    expect(codes({ visualSystems: [VISUAL_SYSTEMS.soft] })).toEqual(['duplicate-catalogue-id'])
    expect(codes({ contexts: [CONTEXTS.pos] })).toEqual(['duplicate-catalogue-id'])
    expect(codes({ brands: [{ id: 'x' } as never] })).toEqual(['invalid-catalogue-entry'])
    expect(codes({ visualSystems: [{ asset: VISUAL_SYSTEMS.soft.asset, layer: CONTEXTS.pos.layer } as never] })).toEqual(['invalid-catalogue-entry'])
    expect(codes({ componentLayers: [COMPONENT_LAYERS[0]!] })).toEqual(['duplicate-component-layer'])
    expect(codes({ componentLayers: [{ id: 'sneaky', type: 'theme', tokens: [] }] })).toEqual(['invalid-component-layer'])
    expect(codes({ themes: [] } as never)).toEqual(['invalid-catalogue'])
    expect(codes({ brands: 'acme' } as never)).toEqual(['invalid-catalogue'])
    // A component layer that tries to override a semantic colour is stopped by the engine, with the engine's code.
    const overriding = issues(base, { componentLayers: [{ id: 'app-rogue', type: 'component', tokens: [{ path: 'color.action.primary', type: 'color', value: '#FF0000', overridableBy: [] }] }] })
    expect(overriding.stage).toBe('engine-validation')
    expect(overriding.issues.map((issue) => issue.code)).toEqual(['UNAUTHORIZED_OVERRIDE'])
    expect(overriding.issues[0]).toMatchObject({ path: 'color.action.primary' })
  })

  test('XP-12 the light neutral table repeats the semantic defaults exactly, so brand tooling and the resolved tokens cannot drift', () => {
    const light = style(base).variables
    for (const [path, value] of Object.entries(NEUTRAL_ROLES.light)) expect(light[`--hz-${path.replace(/\./g, '-')}`], path).toBe(value)
    const dark = style({ ...base, appearance: 'dark' }).variables
    for (const [path, value] of Object.entries(NEUTRAL_ROLES.dark)) expect(dark[`--hz-${path.replace(/\./g, '-')}`], path).toBe(value)
    expect(Object.keys(NEUTRAL_ROLES.dark)).toEqual(Object.keys(NEUTRAL_ROLES.light))
    // Without a brand the dark layer is still coherent: it carries its own action colours.
    const brandless = resolveTokens([primitiveLayer, semanticLayer, appearanceDarkLayer])
    expect(brandless.tokens['color.action.primary']?.value).toBe('#F2F4F8')
    expect(brandless.tokens['color.action.on-primary']?.value).toBe('#0F131C')
  })

  test('XP-13 nested selections inherit: only stated fields change, and language/locale move together', () => {
    const parent: OpenExperienceSelection = { visual: 'soft', context: 'pos', locale: 'ar-SA', numerals: 'latn', brand: 'nile-green' }
    expect(mergeSelection(parent, undefined)).toBe(parent)
    expect(mergeSelection(parent, {})).toEqual(parent)
    expect(mergeSelection(parent, { appearance: 'dark' })).toEqual({ ...parent, appearance: 'dark' })
    expect(mergeSelection(parent, { language: 'en' })).toEqual({ visual: 'soft', context: 'pos', language: 'en', numerals: 'latn', brand: 'nile-green' })
    expect(mergeSelection({ ...base }, { locale: 'ar-SA' })).toEqual({ visual: 'quiet', context: 'saas', locale: 'ar-SA' })
    expect(mergeSelection(parent, { visual: undefined, context: 'erp' })).toEqual({ ...parent, context: 'erp' })
    expect(style(mergeSelection(parent, { language: 'en' })).context).toMatchObject({ locale: 'en-US', direction: 'ltr', numberingSystem: 'latn' })
    expect(selectionKey(parent)).toBe(selectionKey({ ...parent }))
    expect(selectionKey(parent)).not.toBe(selectionKey({ ...parent, appearance: 'dark' }))
  })

  test('XP-14 stylesheet delivery defines exactly the variables the resolver returns, for all 36 compositions and every brand', { timeout: 60_000 }, () => {
    for (const brand of Object.keys(BRANDS)) {
      for (const selection of ALL_APPEARANCE_SELECTIONS) {
        const resolved = style({ ...selection, brand })
        const css = experienceCss({ ...selection, brand })
        const selector = experienceSelector(resolved.key)
        expect(parseBlock(css, selector)).toEqual(resolved.variables)
        expect(css.startsWith(EXPERIENCE_BASE_CSS)).toBe(true)
      }
    }
  })

  test('XP-15 experienceCss: default selector is the style key, a custom selector and no base are honoured, and a bad selection throws a coded error', () => {
    const css = experienceCss({ visual: 'soft', context: 'pos', language: 'ar', appearance: 'dark' })
    expect(css).toContain("[data-hz-experience='soft · pos-touch · ar-EG · dark'] {\n")
    expect(css).toContain("[data-hz-experience][data-appearance='dark'] { color-scheme: dark; }")
    expect(css).toContain('[data-hz-experience][data-hz-paint] { background-color: var(--hz-color-surface-canvas); color: var(--hz-color-text-primary); }')
    expect(css.endsWith('}\n')).toBe(true)
    const root = experienceCss(base, { selector: ':root', base: false, forcedColors: false })
    expect(root.startsWith(':root {\n  --hz-')).toBe(true)
    expect(root).not.toContain('@media')
    expect(root).not.toContain('color-scheme')
    // No output ever opens a cascade layer: a layer's position is fixed where its name first appears, and that is the host's to decide.
    expect(css).not.toContain('@layer')
    expect(experienceCss()).toBe(experienceCss(DEFAULT_SELECTION))
    expect(experienceSelector("a'b\\c")).toBe("[data-hz-experience='a\\'b\\\\c']")
    let error: unknown
    try { experienceCss({ ...base, brand: 'acme' }) } catch (caught) { error = caught }
    expect(error).toBeInstanceOf(ExperienceError)
    expect(error).toMatchObject({ code: 'unknown-brand', stage: 'selection' })
    expect((error as ExperienceError).message).toMatch(/defineBrand/)
    // The same catalogue that resolves it makes the stylesheet.
    const acme = defineBrand({ id: 'acme', accent: '#E4002B' })
    expect(experienceCss({ ...base, brand: 'acme' }, { catalogue: { brands: [acme] } })).toContain("[data-hz-experience='quiet · saas-responsive · ar-EG · acme']")
  })

  test('XP-16 forced colours: with contrast forced every colour a recipe can read is a system colour or transparent, and shadows are gone', () => {
    const system = /^(Canvas|CanvasText|Field|FieldText|GrayText|Highlight|HighlightText)$/
    for (const selection of ALL_APPEARANCE_SELECTIONS) {
      const forced = style({ ...selection, contrast: 'forced' })
      const normal = style(selection)
      for (const [name, value] of Object.entries(forced.variables)) {
        if (name.startsWith('--hz-color-palette-') || /backdrop$/.test(name)) continue // primitives are raw data; the scrim keeps its alpha
        if (isShadowVariable(name)) {
          expect(value === 'none' || value.split(', ').every((layer) => layer.endsWith(' transparent')), `${name}: ${value}`).toBe(true)
          continue
        }
        if (parseColor(normal.variables[name]) === null) continue // not a colour
        expect(value === 'transparent' || system.test(value), `${name}: ${value}`).toBe(true)
      }
      expect(forced.variables['--hz-component-button-primary-background']).toBe('Highlight')
      expect(forced.variables['--hz-component-button-primary-foreground']).toBe('HighlightText')
      expect(forced.variables['--hz-component-field-placeholder']).toBe('GrayText')
    }
  })

  test('XP-17 experienceCss carries a forced-colors block that overrides exactly the variables that differ, with !important so it beats inline delivery', () => {
    const selection: ExperienceSelection = { visual: 'soft', context: 'saas', language: 'ar', appearance: 'dark' }
    const css = experienceCss(selection)
    const normal = style(selection).variables
    const forced = style({ ...selection, contrast: 'forced' }).variables
    const media = css.slice(css.indexOf('@media (forced-colors: active) {'))
    const lines = media.split('\n').filter((line) => line.includes('--hz-'))
    const changed = Object.keys(normal).filter((name) => normal[name] !== forced[name]).sort()
    expect(lines.map((line) => line.trim())).toEqual(changed.map((name) => `${name}: ${forced[name]} !important;`))
    expect(changed.length).toBeGreaterThan(100)
    expect(media).toContain("  [data-hz-experience='soft · saas-responsive · ar-EG · dark'] {")
    // The block is also available on its own, for hosts that deliver the variables inline.
    expect(experienceForcedColorsCss(selection)).toBe(media.trimEnd())
    expect(experienceForcedColorsCss(selection, { selector: ':root' })).toContain('  :root {\n    --hz-')
    // Asking for the forced style itself needs no media block.
    expect(experienceCss({ ...selection, contrast: 'forced' })).not.toContain('@media')
    expect(experienceForcedColorsCss({ ...selection, contrast: 'forced' })).toBe('')
  })

  test('XP-18 the component-layer registry is the single list base layers are built from; registering is pure and typed', () => {
    expect(BASE_LAYERS).toEqual([primitiveLayer, semanticLayer, ...COMPONENT_LAYERS])
    expect(COMPONENT_LAYERS.every((layer) => layer.type === 'component')).toBe(true)
    expect(new Set(COMPONENT_LAYERS.map((layer) => layer.id)).size).toBe(COMPONENT_LAYERS.length)
    const extra: TokenLayer = { id: 'hz-components-extra', type: 'component', tokens: [] }
    const before = [...COMPONENT_LAYERS]
    const registered = registerComponentLayers([extra])
    expect(registered).toEqual({ ok: true, layers: [...before, extra] })
    expect(COMPONENT_LAYERS).toEqual(before)
    expect(registerComponentLayers([extra, extra])).toMatchObject({ ok: false, issues: [{ code: 'duplicate-component-layer', path: 'componentLayers[1].id' }] })
    expect(registerComponentLayers([{ id: 'x', type: 'semantic', tokens: [] }])).toMatchObject({ ok: false, issues: [{ code: 'invalid-component-layer' }] })
    expect(registerComponentLayers([extra], [])).toEqual({ ok: true, layers: [extra] })
  })

  test('XP-19 seed 5150: 500 random selections across every axis resolve; the key and context match a naive model and the variables depend only on the style axes', () => {
    const random = mulberry32(5150)
    const pick = <T>(values: readonly T[]): T => values[Math.floor(random() * values.length)]!
    const maybe = <T>(values: readonly T[]): T | undefined => (random() < 0.5 ? undefined : pick(values))
    const byKey = new Map<string, Readonly<Record<string, string>>>()
    const contextIds = { erp: 'erp-compact', pos: 'pos-touch', saas: 'saas-responsive' } as const
    for (let index = 0; index < 500; index += 1) {
      const visual = pick(['quiet', 'editorial', 'soft'] as const)
      const context = pick(['erp', 'pos', 'saas'] as const)
      const locale = pick(['ar-EG', 'ar-SA', 'en-US'] as const)
      const stated = {
        appearance: maybe(['light', 'dark'] as const),
        brand: maybe(['neutral-blue', 'nile-green', 'desert-amber'] as const),
        contrast: maybe(['normal', 'more'] as const),
        numerals: maybe(['arab', 'latn', 'arabext'] as const),
        calendar: maybe(['gregory', 'islamic-umalqura'] as const),
        motion: maybe(['full', 'reduced'] as const),
        currency: maybe(['EGP', 'SAR', 'KWD']),
      }
      const selection = Object.fromEntries(Object.entries({ visual, context, locale, ...stated }).filter(([, value]) => value !== undefined)) as unknown as OpenExperienceSelection
      const result = style(selection)
      const key = [visual, contextIds[context], locale, ...(stated.appearance === 'dark' ? ['dark'] : []), ...(stated.brand && stated.brand !== 'neutral-blue' ? [stated.brand] : []), ...(stated.contrast === 'more' ? ['contrast-more'] : [])].join(' · ')
      expect(result.key).toBe(key)
      expect(result.context).toMatchObject({
        locale,
        direction: locale === 'en-US' ? 'ltr' : 'rtl',
        density: { erp: 'compact', pos: 'touch', saas: 'default' }[context],
        numberingSystem: stated.numerals ?? (locale === 'en-US' ? 'latn' : 'arab'),
        calendar: stated.calendar ?? 'gregory',
        motion: stated.motion ?? 'full',
        contrast: stated.contrast ?? 'normal',
      })
      expect(result.context.defaultCurrency).toBe(stated.currency ?? { 'ar-EG': 'EGP', 'ar-SA': 'SAR', 'en-US': undefined }[locale])
      expect(result.appearance).toBe(stated.appearance ?? 'light')
      // Locale and preferences never change a variable: same style axes → same variables.
      const styleAxes = key.replace(` · ${locale}`, '')
      const previous = byKey.get(styleAxes)
      if (previous) expect(result.variables).toEqual(previous)
      else byKey.set(styleAxes, result.variables)
    }
    expect(byKey.size).toBeGreaterThan(60)
  }, 60_000)

  test('XP-20 resolution is deterministic and one composition resolves well inside 250 ms', () => {
    const selection: ExperienceSelection = { visual: 'editorial', context: 'erp', language: 'en', appearance: 'dark', contrast: 'more', brand: 'desert-amber' }
    const first = style(selection)
    const started = performance.now()
    const second = style(selection)
    expect(performance.now() - started).toBeLessThan(250)
    expect(second).toEqual(first)
  })
})
