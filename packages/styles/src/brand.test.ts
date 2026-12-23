import { describe, expect, test } from 'vitest'
import { generateCssVariables, resolveTokens } from '@hayzo/tokens'
import { contrastRatio } from '@hayzo/tokens/color'
import {
  BASE_LAYERS,
  BRAND,
  BRANDS,
  BrandError,
  CONTRAST_MORE_LAYERS,
  appearanceDarkLayer,
  brandLayerId,
  checkContrast,
  contextSaasLayer,
  defineBrand,
  resolveExperienceStyle,
  validateBrand,
  visualQuietLayer,
  type Appearance,
  type BrandDefinition,
  type BrandInput,
} from './index'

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
const randomHex = (random: () => number) => `#${[0, 0, 0].map(() => Math.floor(random() * 256).toString(16).padStart(2, '0')).join('').toUpperCase()}`
const color = (brand: BrandDefinition, appearance: Appearance, path: string, more = false) =>
  (more ? brand.contrastLayers : brand.layers)[appearance]!.tokens.find((token) => token.path === path)?.value as string

/** Variables of quiet · SaaS for a brand, straight through the engine (no plan, one validation). */
function variables(brand: BrandDefinition, appearance: Appearance, more = false): Readonly<Record<string, string>> {
  const css = generateCssVariables(resolveTokens([
    ...BASE_LAYERS,
    ...(appearance === 'dark' ? [appearanceDarkLayer] : []),
    brand.layers[appearance]!,
    ...(more ? [CONTRAST_MORE_LAYERS[appearance], brand.contrastLayers[appearance]!] : []),
    visualQuietLayer,
    contextSaasLayer,
  ]))
  if (!css.isValid) throw new Error(JSON.stringify(css.issues).slice(0, 600))
  return css.variables
}

describe('defineBrand: bring your own brand', () => {
  test('BRD-01 README snippet: one accent colour defines a brand that resolves in light and dark through a catalogue', () => {
    const acme = defineBrand({ id: 'acme', accent: '#7A1FA2' })
    const light = resolveExperienceStyle({ visual: 'quiet', context: 'saas', language: 'ar', brand: 'acme' }, { brands: [acme] })
    const dark = resolveExperienceStyle({ visual: 'quiet', context: 'saas', language: 'ar', brand: 'acme', appearance: 'dark' }, { brands: [acme] })
    expect(light.ok && dark.ok).toBe(true)
    if (!light.ok || !dark.ok) return
    expect(light.style.variables['--hz-component-button-primary-background']).toBe('#7A1FA2')
    expect(light.style.variables['--hz-component-button-primary-foreground']).toBe('#FFFFFF')
    // Dark: the accent is lifted until it reads on dark surfaces, and its label turns to ink.
    expect(dark.style.variables['--hz-component-button-primary-background']).toBe(acme.report!.dark![0]!.value)
    expect(acme.report!.dark![0]).toMatchObject({ role: 'color.action.primary', requested: '#7A1FA2', adjusted: true })
    expect(dark.style.variables['--hz-component-button-primary-foreground']).toBe('#0F131C')
    expect(checkContrast(light.style.variables).failures).toEqual([])
    expect(checkContrast(dark.style.variables).failures).toEqual([])
  })

  test('BRD-02 a brand is four theme layers of colours only, with the documented ids, and an asset that declares both appearances', () => {
    const acme = defineBrand({ id: 'acme', name: 'Acme', accent: '#E4002B', danger: '#C2185B' })
    expect(acme).toMatchObject({ id: 'acme', name: 'Acme', version: '0.1.0' })
    expect(acme.asset).toEqual({ schemaVersion: 1, kind: 'brand-theme', id: 'acme', version: '0.1.0', name: 'Acme', tokenLayers: [{ id: 'brand.acme', version: '0.1.0' }], appearanceModes: ['light', 'dark'] })
    expect([acme.layers.light!.id, acme.layers.dark!.id, acme.contrastLayers.light!.id, acme.contrastLayers.dark!.id]).toEqual(['brand-acme', 'brand-acme-dark', 'brand-acme-contrast-more', 'brand-acme-dark-contrast-more'])
    expect(brandLayerId('acme', 'dark', 'more')).toBe('brand-acme-dark-contrast-more')
    for (const layer of [acme.layers.light!, acme.layers.dark!, acme.contrastLayers.light!, acme.contrastLayers.dark!]) {
      expect(layer.type).toBe('theme')
      expect(layer.tokens.map((token) => token.path)).toEqual(['color.action.on-primary', 'color.action.primary', 'color.action.primary-hover', 'color.action.primary-soft', 'color.focus.ring', 'color.status.danger', 'color.status.danger-hover', 'color.status.danger-soft', 'color.status.on-danger'])
      expect(layer.tokens.every((token) => token.type === 'color' && /^#[0-9A-F]{6}$/.test(String(token.value)))).toBe(true)
      expect(resolveTokens([...BASE_LAYERS, layer]).isValid).toBe(true)
    }
    expect(defineBrand({ id: 'acme', accent: '#E4002B' }).name).toBe('acme')
  })

  test('BRD-03 on-colours are computed, not assumed: white on a dark accent, ink on a light one, and always at least 4.5:1 on fill and hover', () => {
    const navy = defineBrand({ id: 'navy', accent: '#10254D' })
    expect(color(navy, 'light', 'color.action.on-primary')).toBe('#FFFFFF')
    expect(color(navy, 'dark', 'color.action.on-primary')).toBe('#0F131C')
    const lemon = defineBrand({ id: 'lemon', accent: '#FFE600', danger: '#FF8A80' })
    for (const appearance of ['light', 'dark'] as const) {
      for (const brand of [navy, lemon]) {
        const on = color(brand, appearance, 'color.action.on-primary')
        expect(contrastRatio(on, color(brand, appearance, 'color.action.primary'))).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(on, color(brand, appearance, 'color.action.primary-hover'))).toBeGreaterThanOrEqual(4.5)
      }
      const onDanger = color(lemon, appearance, 'color.status.on-danger')
      expect(contrastRatio(onDanger, color(lemon, appearance, 'color.status.danger'))).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(onDanger, color(lemon, appearance, 'color.status.danger-hover'))).toBeGreaterThanOrEqual(4.5)
    }
    // Lemon stays lemon where it can: dark keeps the requested colour, with ink on it.
    expect(color(lemon, 'dark', 'color.action.primary')).toBe('#FFE600')
    expect(color(lemon, 'dark', 'color.action.on-primary')).toBe('#0F131C')
  })

  test('BRD-04 the report says what was asked, what was produced and whether it moved; an accent that reads as text is kept exactly', () => {
    const amber = BRANDS['desert-amber']
    const light = amber.report!.light!.find((entry) => entry.role === 'color.action.primary')!
    expect(light).toMatchObject({ requested: '#D98E04', adjusted: true, minimum: 4.5 })
    expect(light.value).not.toBe('#D98E04')
    expect(light.ratio).toBeGreaterThanOrEqual(4.5)
    expect(amber.report!.dark!.find((entry) => entry.role === 'color.action.primary')).toMatchObject({ requested: '#D98E04', value: '#D98E04', adjusted: false })
    const green = BRANDS['nile-green']
    expect(green.report!.light!.find((entry) => entry.role === 'color.action.primary')).toMatchObject({ requested: '#0B6E4F', value: '#0B6E4F', adjusted: false })
    expect(green.report!.dark!.find((entry) => entry.role === 'color.action.primary')).toMatchObject({ requested: '#0B6E4F', adjusted: true })
    // Per-appearance accents are taken as given when they already pass.
    const split = defineBrand({ id: 'split', accent: { light: '#7A1FA2', dark: '#D7A8F0' } })
    expect([color(split, 'light', 'color.action.primary'), color(split, 'dark', 'color.action.primary')]).toEqual(['#7A1FA2', '#D7A8F0'])
  })

  test('BRD-05 seed 31337: 500 random brands (accent, optional danger, optional neutral tint) pass the component contrast gate in light and dark', () => {
    const random = mulberry32(31337)
    let adjusted = 0
    for (let index = 0; index < 500; index += 1) {
      const input: BrandInput = {
        id: `b${index}`,
        accent: random() < 0.2 ? { light: randomHex(random), dark: randomHex(random) } : randomHex(random),
        ...(random() < 0.4 ? { danger: randomHex(random) } : {}),
        ...(random() < 0.4 ? { neutral: randomHex(random) } : {}),
      }
      const result = validateBrand(input)
      expect(result.ok, JSON.stringify(input)).toBe(true)
      if (!result.ok) continue
      for (const appearance of ['light', 'dark'] as const) {
        const report = checkContrast(variables(result.brand, appearance))
        expect(report.failures, `${JSON.stringify(input)} ${appearance}`).toEqual([])
        expect(report.uncomputable).toEqual([])
        if (result.brand.report![appearance]!.some((entry) => entry.adjusted)) adjusted += 1
      }
    }
    // The generator really is exercised on colours that need moving, not only on easy ones.
    expect(adjusted).toBeGreaterThan(300)
  }, 120_000)

  test('BRD-06 seed 2718: 150 random brands pass the enhanced gate (7:1 text, 4.5:1 boundaries) with their contrast layers', () => {
    const random = mulberry32(2718)
    for (let index = 0; index < 150; index += 1) {
      const input: BrandInput = { id: `c${index}`, accent: randomHex(random), ...(random() < 0.5 ? { danger: randomHex(random) } : {}), ...(random() < 0.5 ? { neutral: randomHex(random) } : {}) }
      const brand = defineBrand(input)
      for (const appearance of ['light', 'dark'] as const) {
        expect(checkContrast(variables(brand, appearance, true), 'enhanced').failures, `${JSON.stringify(input)} ${appearance}`).toEqual([])
      }
    }
  }, 120_000)

  test('BRD-07 invalid input is reported with a code, a path, a fix and Arabic text; defineBrand throws them as one BrandError', () => {
    const codes = (input: unknown) => {
      const result = validateBrand(input as BrandInput)
      if (result.ok) return []
      for (const issue of result.issues) {
        expect(issue.fix.length, issue.code).toBeGreaterThan(10)
        expect(issue.ar, issue.code).toMatch(/[\u0600-\u06FF]/)
      }
      return result.issues.map((issue) => `${issue.code}@${issue.path}`)
    }
    expect(codes({ id: 'Acme', accent: '#E4002B' })).toEqual(['invalid-id@brand.id'])
    expect(codes({ id: 'acme--x', accent: '#E4002B' })).toEqual(['invalid-id@brand.id'])
    expect(codes({ id: 'a'.repeat(41), accent: '#E4002B' })).toEqual(['invalid-id@brand.id'])
    expect(codes({ id: 'acme', accent: 'red' })).toEqual(['invalid-color@brand.accent'])
    expect(codes({ id: 'acme', accent: '#E4002B80' })).toEqual(['invalid-color@brand.accent'])
    expect(codes({ id: 'acme', accent: 'rgb(228 0 43)' })).toEqual(['invalid-color@brand.accent'])
    expect(codes({ id: 'acme', accent: { light: '#E4002B' } })).toEqual(['invalid-color@brand.accent.dark'])
    expect(codes({ id: 'acme', accent: { light: '#E4002B', dark: '#FF8095', sepia: '#000000' } })).toEqual(['invalid-color@brand.accent.sepia'])
    expect(codes({ id: 'acme', accent: '#E4002B', danger: 'crimson', neutral: 12 })).toEqual(['invalid-color@brand.danger', 'invalid-color@brand.neutral'])
    expect(codes({ id: 'acme', accent: '#E4002B', name: '  ' })).toEqual(['invalid-brand@brand.name'])
    expect(codes({ id: 'acme', accent: '#E4002B', version: 'latest' })).toEqual(['invalid-brand@brand.version'])
    expect(codes({ id: 7 })).toEqual(['invalid-id@brand.id', 'invalid-color@brand.accent'])
    expect(codes(null)).toEqual(['invalid-brand@brand'])
    let error: unknown
    try { defineBrand({ id: 'Acme', accent: 'red' }) } catch (caught) { error = caught }
    expect(error).toBeInstanceOf(BrandError)
    expect(error).toMatchObject({ code: 'invalid-id' })
    expect((error as BrandError).issues.map((issue) => issue.code)).toEqual(['invalid-id', 'invalid-color'])
    expect((error as BrandError).message).toMatch(/#RRGGBB/)
  })

  test('BRD-08 strict rejects an accent that would have to move and names the nearest colour that passes; that colour is then accepted unchanged', () => {
    const result = validateBrand({ id: 'amber', accent: '#D98E04', strict: true })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.issues).toHaveLength(1)
    expect(result.issues[0]).toMatchObject({ code: 'accent-contrast', path: 'brand.accent.light', received: '#D98E04' })
    const suggested = /Use (#[0-9A-F]{6}) for the light appearance/.exec(result.issues[0]!.fix)?.[1]
    expect(suggested).toBeTruthy()
    const accepted = defineBrand({ id: 'amber', accent: { light: suggested!, dark: '#D98E04' }, strict: true })
    expect(color(accepted, 'light', 'color.action.primary')).toBe(suggested)
    expect(accepted.report!.light!.every((entry) => !entry.adjusted)).toBe(true)
  })

  test('BRD-09 a neutral tint reshapes text, surfaces and borders inside the brand layer and still clears every minimum', () => {
    const sand = defineBrand({ id: 'sand', accent: '#8A5A00', neutral: '#C9A227' })
    const paths = sand.layers.light!.tokens.map((token) => token.path)
    for (const path of ['color.surface.canvas', 'color.surface.raised', 'color.text.primary', 'color.text.secondary', 'color.text.placeholder', 'color.border.strong']) expect(paths).toContain(path)
    expect(color(sand, 'light', 'color.surface.canvas')).not.toBe('#FFFFFF')
    expect(BRAND.layer.tokens.map((token) => token.path)).not.toContain('color.surface.canvas')
    for (const appearance of ['light', 'dark'] as const) {
      expect(checkContrast(variables(sand, appearance)).failures).toEqual([])
      expect(checkContrast(variables(sand, appearance, true), 'enhanced').failures).toEqual([])
    }
    // Shadows and the scrim are not a brand's to tint.
    expect(paths.filter((path) => /shadow|backdrop/.test(path))).toEqual([])
  })

  test('BRD-10 defining a brand is deterministic and fast: same input, same layers; 50 brands well inside 1 s', () => {
    const input: BrandInput = { id: 'acme', accent: '#E4002B', danger: '#B00020', neutral: '#334455' }
    expect(defineBrand(input)).toEqual(defineBrand({ ...input }))
    const started = performance.now()
    for (let index = 0; index < 50; index += 1) defineBrand({ id: `p${index}`, accent: '#3366CC', neutral: '#445566' })
    expect(performance.now() - started).toBeLessThan(1000)
  })

  test('BRD-11 the three built-in brands: the default is hand-tuned, the other two come from the same defineBrand call an application makes', () => {
    expect(Object.keys(BRANDS)).toEqual(['neutral-blue', 'nile-green', 'desert-amber'])
    expect(BRANDS['neutral-blue'].layers.light).toBe(BRAND.layer)
    expect(BRANDS['neutral-blue'].report).toBeUndefined()
    expect(BRANDS['nile-green']).toEqual(defineBrand({ id: 'nile-green', name: 'Nile Green', accent: '#0B6E4F' }))
    expect(BRANDS['desert-amber']).toEqual(defineBrand({ id: 'desert-amber', name: 'Desert Amber', accent: '#D98E04', neutral: '#6B5330' }))
    for (const brand of Object.values(BRANDS)) {
      expect(brand.asset.appearanceModes).toEqual(['light', 'dark'])
      expect(Object.keys(brand.layers)).toEqual(['light', 'dark'])
      expect(Object.keys(brand.contrastLayers)).toEqual(['light', 'dark'])
    }
  })
})
