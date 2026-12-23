/**
 * Review regressions for the experience model: inputs a first pass tends to miss. Each test pins a behaviour that was
 * either wrong before the review (SFR-01, SFR-02, SFR-03, SFR-06) or was right and unguarded (the rest).
 */
import { describe, expect, test } from 'vitest'
import type { TokenLayer } from '@hayzo/tokens'
import {
  ALL_APPEARANCE_SELECTIONS,
  BRANDS,
  ExperienceError,
  RESERVED_BRAND_IDS,
  brandAsset,
  checkContrast,
  defineBrand,
  experienceCss,
  experienceForcedColorsCss,
  experienceSelector,
  mergeSelection,
  resolveCatalogue,
  resolveEnvironment,
  resolveExperienceStyle,
  selectionKey,
  validateBrand,
  type BrandDefinition,
  type ExperienceCatalogue,
  type OpenExperienceSelection,
} from './index'

const base: OpenExperienceSelection = { visual: 'quiet', context: 'saas', language: 'ar' }
const style = (selection?: OpenExperienceSelection, catalogue?: ExperienceCatalogue) => {
  const result = resolveExperienceStyle(selection, catalogue)
  if (!result.ok) throw new Error(`${JSON.stringify(selection)} → ${result.stage}: ${JSON.stringify(result.issues).slice(0, 600)}`)
  return result.style
}
const codes = (selection: unknown, catalogue?: ExperienceCatalogue): string[] => {
  const result = resolveExperienceStyle(selection as OpenExperienceSelection, catalogue)
  return result.ok ? ['(ok)'] : result.issues.map((issue) => issue.code)
}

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

describe('experience model — review regressions', () => {
  test('SFR-01 a brand cannot take an id the style key uses for the appearance or the contrast level', () => {
    expect(RESERVED_BRAND_IDS).toEqual(['light', 'dark', 'contrast-normal', 'contrast-more', 'contrast-forced'])
    for (const id of RESERVED_BRAND_IDS) {
      const result = validateBrand({ id, accent: '#7A1FA2' })
      expect(result.ok, id).toBe(false)
      if (result.ok) continue
      expect(result.issues).toHaveLength(1)
      expect(result.issues[0]).toMatchObject({ code: 'invalid-id', path: 'brand.id', received: id })
      expect(result.issues[0]!.fix).toContain(`${id}-brand`)
      expect(result.issues[0]!.ar).toMatch(/[\u0600-\u06FF]/)
      expect(() => defineBrand({ id, accent: '#7A1FA2' })).toThrow(/reserved/)
    }
    // A hand-written brand (not made by defineBrand) is held to the same rule by the catalogue.
    const real = defineBrand({ id: 'acme', accent: '#7A1FA2' })
    const handWritten: BrandDefinition = { ...real, id: 'dark', asset: brandAsset('dark', 'Dark', ['light', 'dark']) }
    const catalogue = resolveCatalogue({ brands: [handWritten] })
    expect(catalogue.ok).toBe(false)
    if (!catalogue.ok) expect(catalogue.issues).toEqual([expect.objectContaining({ code: 'invalid-catalogue-entry', path: 'catalogue.brands[0].id', received: 'dark' })])
    expect(codes({ ...base, brand: 'dark' }, { brands: [handWritten] })).toEqual(['invalid-catalogue-entry'])
    // Ids that merely contain the words are ordinary ids.
    for (const id of ['darker', 'dark-mode', 'lightning', 'contrast', 'contrast-more-2']) expect(validateBrand({ id, accent: '#7A1FA2' }).ok, id).toBe(true)
  })

  test('SFR-02 seed 4711: across 600 random styles one key never names two different sets of variables, and distinct (brand, appearance, contrast) never share a key', () => {
    const tricky = ['darker', 'dark-mode', 'contrast', 'contrast-more-2', 'ar-eg', 'ar-sa', 'quiet', 'saas-responsive', 'more', 'forced', 'normal', 'a']
    const palette = ['#7A1FA2', '#0B6E4F', '#D98E04', '#E4002B', '#1565C0', '#455A64']
    const brands = tricky.map((id, index) => defineBrand({ id, accent: palette[index % palette.length]! }))
    const catalogue: ExperienceCatalogue = { brands }
    const brandIds = [...Object.keys(BRANDS), ...tricky]
    const random = mulberry32(4711)
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!
    const byKey = new Map<string, { identity: string; variables: string }>()
    for (let index = 0; index < 600; index += 1) {
      const selection: OpenExperienceSelection = {
        visual: pick(['quiet', 'editorial', 'soft']),
        context: pick(['erp', 'pos', 'saas']),
        locale: pick(['ar-EG', 'ar-SA', 'en-US']),
        appearance: pick(['light', 'dark'] as const),
        contrast: pick(['normal', 'more', 'forced'] as const),
        brand: pick(brandIds),
      }
      const resolved = style(selection, catalogue)
      const identity = [selection.visual, selection.context, selection.locale, selection.appearance, selection.contrast, selection.brand].join('/')
      const variables = JSON.stringify(resolved.variables)
      const seen = byKey.get(resolved.key)
      if (seen) {
        expect(seen.identity, resolved.key).toBe(identity)
        expect(seen.variables, resolved.key).toBe(variables)
      } else byKey.set(resolved.key, { identity, variables })
    }
    expect(byKey.size).toBeGreaterThan(400)
  }, 60_000)

  test('SFR-03 a misspelt selection field survives the merge and is reported as unknown-field — a nested scope never renders the default in silence', () => {
    const merged = mergeSelection(base, { apearance: 'dark' } as never)
    expect(merged).toEqual({ ...base, apearance: 'dark' })
    const result = resolveExperienceStyle(merged)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.stage).toBe('selection')
      expect(result.issues).toEqual([expect.objectContaining({ code: 'unknown-field', path: 'selection.apearance', received: 'dark' })])
      expect(result.issues[0]!.fix).toContain('appearance')
    }
    // An unknown field stated as undefined is not stated at all.
    expect(mergeSelection(base, { apearance: undefined } as never)).toEqual(base)
    // An own "__proto__" key (parsed JSON) stays a plain field: reported, and nothing is polluted.
    const hostile = JSON.parse('{"__proto__": {"appearance": "dark"}, "context": "erp"}') as Partial<OpenExperienceSelection>
    const carried = mergeSelection(base, hostile)
    expect(Object.getPrototypeOf(carried)).toBe(Object.prototype)
    expect(carried.appearance).toBeUndefined()
    expect(({} as Record<string, unknown>).appearance).toBeUndefined()
    expect(codes(carried)).toEqual(['unknown-field'])
    // Merging is idempotent and never mutates its inputs.
    const parent: OpenExperienceSelection = { ...base, locale: 'ar-SA', numerals: 'arabext' }
    const frozenParent = Object.freeze({ ...parent })
    const override = Object.freeze({ language: 'en', appearance: 'dark' as const })
    const once = mergeSelection(frozenParent, override)
    expect(mergeSelection(once, override)).toEqual(once)
    expect(frozenParent).toEqual(parent)
    expect(once).toEqual({ visual: 'quiet', context: 'saas', language: 'en', numerals: 'arabext', appearance: 'dark' })
  })

  test('SFR-04 the selection key is typed: 6 and "6", null and unstated, and unknown fields never share a key; field order does not matter', () => {
    expect(selectionKey({ firstDayOfWeek: 6 })).not.toBe(selectionKey({ firstDayOfWeek: '6' as never }))
    expect(selectionKey({ appearance: null as never })).not.toBe(selectionKey({}))
    expect(selectionKey({ appearance: undefined })).toBe(selectionKey({}))
    expect(selectionKey({ ...base, apearance: 'dark' } as never)).not.toBe(selectionKey(base))
    expect(selectionKey({ ...base, apearance: 'dark' } as never)).not.toBe(selectionKey({ ...base, apearance: 'light' } as never))
    // A separator inside a value cannot forge a neighbouring field.
    expect(selectionKey({ visual: 'a|"b"', context: '' })).not.toBe(selectionKey({ visual: 'a', context: '"b"|' }))
    expect(selectionKey({ visual: 'quiet', context: 'saas', language: 'ar', appearance: 'dark' })).toBe(selectionKey({ appearance: 'dark', language: 'ar', context: 'saas', visual: 'quiet' }))
    // Values that cannot be printed do not throw.
    expect(() => selectionKey({ brand: Object.create(null) as never, timeZone: Symbol('x') as never, currency: 10n as never })).not.toThrow()
  })

  test('SFR-05 brand colours are hex colours only: keywords, Arabic-Indic and fullwidth digits, bidi controls, empty and whitespace-only input are invalid-color', () => {
    const rejected: unknown[] = [
      'white', 'black', 'WHITE', 'transparent', 'currentColor', 'Canvas', 'rgb(36, 87, 166)', '2457A6', '#2457A', '#2457A6FF00',
      '#١٢٣', '#۱۲۳۴۵۶', '#２４５７Ａ６', '\u200F#2457A6', '#2457A6\u200E', '\u2067#2457A6\u2069', '#24 57 A6', '', '   ', '\n', '#', '#GGGGGG',
      '#2457A680', '#2457A600', null, undefined, 0x2457a6, ['#2457A6'], { light: '#2457A6' }, { light: '#2457A6', dark: 'white' }, { light: '#2457A6', dark: '#7FA8F0', sepia: '#704214' },
      `#${'A'.repeat(100_000)}`, '#😀😀😀',
    ]
    for (const accent of rejected) {
      const result = validateBrand({ id: 'acme', accent: accent as never })
      expect(result.ok, JSON.stringify(accent)?.slice(0, 40)).toBe(false)
      if (!result.ok) {
        expect(result.issues.every((issue) => issue.code === 'invalid-color' && issue.path.startsWith('brand.accent') && issue.fix.includes('#RRGGBB'))).toBe(true)
      }
    }
    for (const field of ['danger', 'neutral'] as const) {
      const result = validateBrand({ id: 'acme', accent: '#2457A6', [field]: 'black' })
      expect(result.ok ? [] : result.issues.map((issue) => `${issue.code}@${issue.path}`)).toEqual([`invalid-color@brand.${field}`])
    }
    // Accepted forms are canonicalised, never "corrected" into another colour: padding, lower case, #RGB and an opaque #RRGGBBAA.
    for (const accent of [' #2457A6 ', '#2457a6', '#2457A6FF']) {
      expect(defineBrand({ id: 'acme', accent }).report?.light?.[0]).toMatchObject({ role: 'color.action.primary', requested: '#2457A6', value: '#2457A6', adjusted: false })
    }
    expect(defineBrand({ id: 'acme', accent: '#06C' }).report?.light?.[0]?.requested).toBe('#0066CC')
  })

  test('SFR-06 extreme brands (black, white, mid grey, pure primaries with clashing neutral and danger) pass both gates in every visual system and appearance', () => {
    const extremes: readonly (readonly [accent: string, neutral?: string, danger?: string])[] = [
      ['#000000'], ['#FFFFFF'], ['#808080'], ['#777777', '#777777', '#777777'], ['#FFFF00', '#FFFF00', '#FFFF00'], ['#0000FF', '#0000FF', '#0000FF'],
      ['#FF0000', '#000000', '#FFFFFF'], ['#00FF00', '#FFFFFF', '#000000'], ['#FF00FF', '#00FFFF', '#FF0000'],
    ]
    let checked = 0
    for (const [accent, neutral, danger] of extremes) {
      const brand = defineBrand({ id: 'extreme', accent, ...(neutral ? { neutral } : {}), ...(danger ? { danger } : {}) })
      for (const appearance of ['light', 'dark'] as const) {
        for (const contrast of ['normal', 'more'] as const) {
          for (const visual of ['quiet', 'editorial', 'soft']) {
            const resolved = style({ ...base, visual, appearance, contrast, brand: 'extreme' }, { brands: [brand] })
            const report = checkContrast(resolved.variables, contrast === 'more' ? 'enhanced' : 'minimum')
            expect(report.failures.map((finding) => `${finding.foreground} on ${finding.background} = ${finding.ratio?.toFixed(2)} < ${finding.required}`), `${accent} ${neutral} ${danger} ${appearance} ${contrast} ${visual}`).toEqual([])
            expect(report.uncomputable).toEqual([])
            checked += report.checked
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(9 * 12 * 140)
  }, 60_000)

  test('SFR-07 preferences are never corrected: Arabic-Indic digits, wrong case, underscores, prototype names, empty, whitespace-only and null each get their own code', () => {
    const cases: readonly (readonly [Record<string, unknown>, string])[] = [
      [{ language: 'ar', firstDayOfWeek: '٦' }, 'invalid-first-day-of-week'],
      [{ language: 'ar', firstDayOfWeek: '۶' }, 'invalid-first-day-of-week'],
      [{ language: 'ar', firstDayOfWeek: '6' }, 'invalid-first-day-of-week'],
      [{ language: 'ar', firstDayOfWeek: 0 }, 'invalid-first-day-of-week'],
      [{ language: 'ar', firstDayOfWeek: 8 }, 'invalid-first-day-of-week'],
      [{ language: 'ar', firstDayOfWeek: 6.5 }, 'invalid-first-day-of-week'],
      [{ language: 'ar', firstDayOfWeek: Number.NaN }, 'invalid-first-day-of-week'],
      [{ language: 'ar', firstDayOfWeek: null }, 'invalid-first-day-of-week'],
      [{ language: 'ar', currency: 'egp' }, 'invalid-currency'],
      [{ language: 'ar', currency: 'EGP ' }, 'invalid-currency'],
      [{ language: 'ar', currency: 'ج.م' }, 'invalid-currency'],
      [{ language: 'ar', currency: 'EG' }, 'invalid-currency'],
      [{ language: 'ar', currency: '' }, 'invalid-currency'],
      [{ language: 'ar', currency: null }, 'invalid-currency'],
      [{ language: 'ar', timeZone: '' }, 'invalid-time-zone'],
      [{ language: 'ar', timeZone: '   ' }, 'invalid-time-zone'],
      [{ language: 'ar', timeZone: 'Africa/Cairo\n' }, 'invalid-time-zone'],
      [{ language: 'ar', timeZone: 'Africa/القاهرة' }, 'invalid-time-zone'],
      [{ language: 'ar', timeZone: 'Etc/GMT+٣' }, 'invalid-time-zone'],
      [{ language: 'ar', timeZone: '\u200FAfrica/Cairo' }, 'invalid-time-zone'],
      [{ locale: 'ar-eg' }, 'unsupported-locale'],
      [{ locale: 'ar_EG' }, 'unsupported-locale'],
      [{ locale: ' ar-EG' }, 'unsupported-locale'],
      [{ locale: 'ar' }, 'unsupported-locale'],
      [{ locale: 'ar-AE' }, 'unsupported-locale'],
      [{ locale: '' }, 'unsupported-locale'],
      [{ locale: '__proto__' }, 'unsupported-locale'],
      [{ locale: 'constructor' }, 'unsupported-locale'],
      [{ language: 'AR' }, 'unknown-language'],
      [{ language: '' }, 'unknown-language'],
      [{ language: 'toString' }, 'unknown-language'],
      [{ language: null }, 'unknown-language'],
      [{}, 'unknown-language'],
      [{ language: 'ar', region: 'eg' }, 'unsupported-region'],
      [{ language: 'ar', region: 'AE' }, 'unsupported-region'],
      [{ language: 'ar', region: 'US' }, 'unsupported-region'],
      [{ language: 'ar', region: '' }, 'unsupported-region'],
      [{ language: 'ar', region: 'constructor' }, 'unsupported-region'],
      [{ language: 'ar', region: null }, 'unsupported-region'],
      [{ language: 'ar', numerals: 'ARAB' }, 'unsupported-numerals'],
      [{ language: 'ar', numerals: 'hanidec' }, 'unsupported-numerals'],
      [{ language: 'ar', calendar: 'islamic' }, 'unsupported-calendar'],
      [{ language: 'ar', calendar: 'gregorian' }, 'unsupported-calendar'],
      [{ language: 'ar', hourCycle: 'H12' }, 'unsupported-hour-cycle'],
      [{ language: 'ar', hourCycle: null }, 'unsupported-hour-cycle'],
      [{ language: 'ar', appearance: 'auto' }, 'unsupported-appearance'],
      [{ language: 'ar', contrast: 'high' }, 'unsupported-contrast'],
      [{ language: 'ar', motion: 'none' }, 'unsupported-motion'],
      [{ language: 'ar', mixedScriptAlignment: 'auto' }, 'unsupported-mixed-script-alignment'],
    ]
    for (const [selection, code] of cases) {
      const result = resolveEnvironment(selection as never)
      expect(result.ok, JSON.stringify(selection)).toBe(false)
      if (result.ok) continue
      expect(result.issues.map((issue) => issue.code), JSON.stringify(selection)).toEqual([code])
      const issue = result.issues[0]!
      expect(issue.path.startsWith('selection.')).toBe(true)
      expect(issue.fix.length).toBeGreaterThan(10)
      expect(issue.ar).toMatch(/[\u0600-\u06FF]/)
      // And the same input through the whole resolver is the same typed issue at the selection stage, never a throw.
      expect(codes({ visual: 'quiet', context: 'saas', ...selection })).toEqual([code])
    }
  })

  test('SFR-08 an unsupported region is never given a neighbour’s facts, whatever else the selection states', () => {
    const english = resolveEnvironment({ language: 'en' })
    expect(english.ok && english.environment.regional).toMatchObject({ status: 'unsupported', region: 'US', applied: {} })
    if (english.ok) {
      expect(english.environment.context).not.toHaveProperty('defaultCurrency')
      expect(english.environment.context).not.toHaveProperty('timeZone')
      expect(english.environment.context).not.toHaveProperty('firstDayOfWeek')
      expect(english.environment).not.toHaveProperty('hourCycle')
    }
    // Stating one fact does not unlock the others.
    const stated = resolveEnvironment({ language: 'en', currency: 'USD' })
    expect(stated.ok && stated.environment.context).toMatchObject({ defaultCurrency: 'USD', region: 'US' })
    if (stated.ok) {
      expect(stated.environment.context).not.toHaveProperty('timeZone')
      expect(stated.environment.regional.applied).toEqual({})
    }
    // A Saudi locale with the Egyptian region takes Egyptian facts and says where each came from; its numerals are the language's.
    const mixed = resolveEnvironment({ locale: 'ar-SA', region: 'EG' })
    expect(mixed.ok && mixed.environment.context).toMatchObject({ locale: 'ar-SA', region: 'EG', defaultCurrency: 'EGP', firstDayOfWeek: 6, timeZone: 'Africa/Cairo', numberingSystem: 'arab' })
    if (mixed.ok && mixed.environment.regional.status === 'supported') {
      expect(Object.keys(mixed.environment.regional.applied).sort()).toEqual(['currency', 'firstDayOfWeek', 'hourCycle', 'timeZone'])
      expect(mixed.environment.regional.fileConfidence).toBe('needs-review')
      expect(mixed.environment.regional.needsReview).toEqual(['dialectGroup'])
    }
  })

  test('SFR-09 direction and locale never reach a token: ar-EG, ar-SA and en-US resolve to identical variables in all 36 compositions', () => {
    for (const selection of ALL_APPEARANCE_SELECTIONS) {
      const { language: _language, ...rest } = selection
      const egypt = style({ ...rest, locale: 'ar-EG' })
      const saudi = style({ ...rest, locale: 'ar-SA', numerals: 'arabext', calendar: 'islamic-umalqura' })
      const english = style({ ...rest, locale: 'en-US' })
      expect(saudi.variables).toEqual(egypt.variables)
      expect(english.variables).toEqual(egypt.variables)
      expect([egypt.context.direction, saudi.context.direction, english.context.direction]).toEqual(['rtl', 'rtl', 'ltr'])
      expect(new Set([egypt.key, saudi.key, english.key]).size).toBe(3)
    }
  })

  test('SFR-10 experienceCss rejects an empty or whitespace-only selector with a coded error instead of writing a rule no browser applies', () => {
    for (const selector of ['', '   ', '\n\t', null, 7]) {
      for (const emit of [() => experienceCss(base, { selector: selector as never }), () => experienceForcedColorsCss(base, { selector: selector as never })]) {
        let thrown: unknown
        try { emit() } catch (error) { thrown = error }
        expect(thrown, JSON.stringify(selector)).toBeInstanceOf(ExperienceError)
        const error = thrown as ExperienceError
        expect([error.code, error.stage]).toEqual(['invalid-selector', 'css'])
        expect(error.issues[0]).toMatchObject({ path: 'options.selector' })
        expect(error.issues[0]!.fix).toContain(':root')
        expect(error.issues[0]!.ar).toMatch(/[\u0600-\u06FF]/)
      }
    }
    // A selection that is not an object is the same typed error from both emitters — never a TypeError.
    for (const emit of [() => experienceCss(null as never), () => experienceForcedColorsCss(null as never)]) {
      expect(emit).toThrow(ExperienceError)
      try { emit() } catch (error) { expect((error as ExperienceError).code).toBe('invalid-selection') }
    }
    expect(experienceCss(base, { selector: ':root' }).includes(':root {\n')).toBe(true)
  })

  test('SFR-11 emitting is idempotent, and every variable name and value is plain ASCII CSS: no bidi control, no stray brace or semicolon', () => {
    const acme = defineBrand({ id: 'a'.repeat(40), accent: '#7A1FA2', neutral: '#6B5330', danger: '#C2185B' })
    const catalogue: ExperienceCatalogue = { brands: [acme] }
    for (const appearance of ['light', 'dark'] as const) {
      for (const contrast of ['normal', 'more', 'forced'] as const) {
        const selection: OpenExperienceSelection = { ...base, visual: 'soft', appearance, contrast, brand: acme.id }
        const first = experienceCss(selection, { catalogue })
        expect(experienceCss(selection, { catalogue })).toBe(first)
        const resolved = style(selection, catalogue)
        expect(first).toContain(`${experienceSelector(resolved.key)} {\n`)
        for (const [name, value] of Object.entries(resolved.variables)) {
          expect(name).toMatch(/^--hz-[a-z0-9-]+$/)
          expect(value, name).toMatch(/^[\x20-\x7E]+$/)
          expect(value, name).not.toMatch(/[{};<>]|\/\*|!important/)
        }
        // The forced block exists exactly when the selection is not itself forced.
        expect(first.includes('@media (forced-colors: active)')).toBe(contrast !== 'forced')
        expect(experienceForcedColorsCss(selection, { catalogue }) === '').toBe(contrast === 'forced')
      }
    }
    expect(defineBrand({ id: 'a'.repeat(40), accent: '#7A1FA2' }).id).toHaveLength(40)
    expect(validateBrand({ id: 'a'.repeat(41), accent: '#7A1FA2' }).ok).toBe(false)
  })

  test('SFR-12 a selection that is not a plain selection object is a typed issue at the selection stage: arrays, strings, numbers, prototype-named ids', () => {
    expect(codes(null)).toEqual(['invalid-selection'])
    expect(codes('dark')).toEqual(['invalid-selection'])
    expect(codes(7)).toEqual(['invalid-selection'])
    expect(codes([])).toEqual(['unknown-visual-system', 'unknown-context', 'unknown-language'])
    expect(codes({})).toEqual(['unknown-visual-system', 'unknown-context', 'unknown-language'])
    expect(codes({ ...base, visual: 'constructor' })).toEqual(['unknown-visual-system'])
    expect(codes({ ...base, visual: '__proto__' })).toEqual(['unknown-visual-system'])
    expect(codes({ ...base, context: 'hasOwnProperty' })).toEqual(['unknown-context'])
    expect(codes({ ...base, brand: 'toString' })).toEqual(['unknown-brand'])
    expect(codes({ ...base, brand: '' })).toEqual(['unknown-brand'])
    expect(codes({ ...base, brand: '   ' })).toEqual(['unknown-brand'])
    expect(codes({ ...base, brand: null })).toEqual(['unknown-brand'])
    expect(codes({ ...base, visual: 'Quiet' })).toEqual(['unknown-visual-system'])
    expect(codes({ ...base, visual: 'هادئ' })).toEqual(['unknown-visual-system'])
    // Every problem is reported together, in one pass.
    expect(codes({ visual: 'nope', context: 'nope', language: 'fr', brand: 'nope', appearance: 'sepia', extra: 1 }).sort()).toEqual(['unknown-brand', 'unknown-context', 'unknown-field', 'unknown-language', 'unknown-visual-system', 'unsupported-appearance'])
  })

  test('SFR-14 a hand-written brand is taken at its word and no further: a missing dark layer, an undeclared appearance or a missing contrast layer is unsupported-combination, never the light layer in disguise', () => {
    const real = defineBrand({ id: 'acme', accent: '#7A1FA2' })
    const light = real.layers.light as TokenLayer
    const dark = real.layers.dark as TokenLayer
    const declaresDarkWithoutLayer: BrandDefinition = { ...real, id: 'half', asset: brandAsset('half', 'Half', ['light', 'dark']), layers: { light: { ...light, id: 'brand-half' } } }
    const hasDarkLayerUndeclared: BrandDefinition = { ...real, id: 'shy', asset: brandAsset('shy', 'Shy', ['light']), layers: { light: { ...light, id: 'brand-shy' }, dark: { ...dark, id: 'brand-shy-dark' } } }
    const noContrastLayers: BrandDefinition = { ...real, id: 'plain', asset: brandAsset('plain', 'Plain', ['light', 'dark']), layers: { light: { ...light, id: 'brand-plain' }, dark: { ...dark, id: 'brand-plain-dark' } }, contrastLayers: {} }
    const catalogue: ExperienceCatalogue = { brands: [declaresDarkWithoutLayer, hasDarkLayerUndeclared, noContrastLayers] }
    for (const brand of ['half', 'shy']) {
      expect(style({ ...base, brand }, catalogue).brand).toBe(brand)
      const result = resolveExperienceStyle({ ...base, brand, appearance: 'dark' }, catalogue)
      expect(result.ok, brand).toBe(false)
      if (!result.ok) {
        expect(result.stage).toBe('selection')
        expect(result.issues).toEqual([expect.objectContaining({ code: 'unsupported-combination', path: 'selection.appearance', received: 'dark' })])
        expect(result.issues[0]!.message).toContain(brand)
        expect(result.issues[0]!.ar).toMatch(/[\u0600-\u06FF]/)
      }
    }
    for (const appearance of ['light', 'dark'] as const) {
      expect(style({ ...base, brand: 'plain', appearance }, catalogue).appearance).toBe(appearance)
      const more = resolveExperienceStyle({ ...base, brand: 'plain', appearance, contrast: 'more' }, catalogue)
      expect(more.ok ? [] : more.issues.map((issue) => `${issue.code}@${issue.path}`)).toEqual(['unsupported-combination@selection.contrast'])
      // Forced colours need nothing from the brand.
      expect(style({ ...base, brand: 'plain', appearance, contrast: 'forced' }, catalogue).key.endsWith('plain · contrast-forced')).toBe(true)
    }
  })

  test('SFR-13 a catalogue entry of the wrong shape is a typed catalogue issue, never a crash: null, strings, a brand passed as a visual system, a theme layer as a component layer', () => {
    const acme = defineBrand({ id: 'acme', accent: '#7A1FA2' })
    const themeLayer = acme.layers.light as TokenLayer
    const attempts: readonly (readonly [unknown, string])[] = [
      [{ brands: [null] }, 'invalid-catalogue-entry'],
      [{ brands: ['acme'] }, 'invalid-catalogue-entry'],
      [{ brands: [{ id: 'acme' }] }, 'invalid-catalogue-entry'],
      [{ brands: [{ ...acme, id: 'other' }] }, 'invalid-catalogue-entry'],
      [{ brands: acme }, 'invalid-catalogue'],
      [{ brand: [acme] }, 'invalid-catalogue'],
      [{ visualSystems: [acme] }, 'invalid-catalogue-entry'],
      [{ contexts: [acme] }, 'invalid-catalogue-entry'],
      [{ componentLayers: [themeLayer] }, 'invalid-component-layer'],
      [{ componentLayers: [null] }, 'invalid-component-layer'],
      [{ brands: [acme, acme] }, 'duplicate-catalogue-id'],
      [{ brands: [defineBrand({ id: 'neutral-blue', accent: '#7A1FA2' })] }, 'duplicate-catalogue-id'],
      [[], 'invalid-catalogue'],
      ['catalogue', 'invalid-catalogue'],
      [null, 'invalid-catalogue'],
    ]
    for (const [catalogue, code] of attempts) {
      const result = resolveExperienceStyle(base, catalogue as ExperienceCatalogue)
      expect(result.ok, JSON.stringify(catalogue)?.slice(0, 60)).toBe(false)
      if (!result.ok) {
        expect(result.stage).toBe('catalogue')
        expect(result.issues.map((issue) => issue.code), JSON.stringify(catalogue)?.slice(0, 60)).toContain(code)
        expect(result.issues.every((issue) => typeof issue.fix === 'string' && /[\u0600-\u06FF]/.test(issue.ar ?? ''))).toBe(true)
      }
    }
  })
})
