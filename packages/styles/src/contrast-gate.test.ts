import { describe, expect, test } from 'vitest'
import { contrastRatio, parseColor } from '@hayzo/tokens/color'
import {
  ALL_APPEARANCE_SELECTIONS,
  BASE_LAYERS,
  BRANDS,
  CONTRAST_EXEMPT,
  COMPONENT_LAYERS,
  CONTRAST_PAIRS,
  PAGE,
  checkContrast,
  resolveExperienceStyle,
  type ExperienceSelection,
} from './index'

const style = (selection: ExperienceSelection) => {
  const result = resolveExperienceStyle(selection)
  if (!result.ok) throw new Error(`${JSON.stringify(selection)} → ${result.stage}: ${JSON.stringify(result.issues).slice(0, 600)}`)
  return result.style
}
/** Every boundary that is the semantic `color.field.border`, in the order of the pair list. */
const BORDERLESS = ['field', 'phone-field', 'iban-field', 'search-field', 'text-area', 'otp-field', 'number-field', 'combobox', 'select', 'date-field']
  .map((name) => `component.${name}.border-color`).concat('component.numeric-keypad.display-border', 'component.chat.input.border-color')
const brandIds = Object.keys(BRANDS)
const describeFailure = (finding: { foreground: string; background: string; foregroundValue: string; backgroundValue: string; ratio: number | null; required: number }) =>
  `${finding.foreground} (${finding.foregroundValue}) on ${finding.background} (${finding.backgroundValue}) = ${finding.ratio?.toFixed(2)} < ${finding.required}`

describe('contrast gate: WCAG contrast of every text, action and boundary pair the component tokens use', () => {
  test('CG-01 the pair list names real tokens and covers every colour token of every component layer (or exempts it with a reason)', () => {
    const known = new Set(BASE_LAYERS.flatMap((layer) => layer.tokens.map((token) => token.path)))
    const named = new Set(CONTRAST_PAIRS.flatMap((pair) => [pair.foreground, ...pair.backgrounds]))
    expect([...named].filter((path) => !known.has(path))).toEqual([])
    const componentColors = COMPONENT_LAYERS.flatMap((layer) => layer.tokens.filter((token) => token.type === 'color').map((token) => token.path))
    expect(componentColors.length).toBeGreaterThan(400)
    expect(componentColors.filter((path) => !named.has(path) && !(path in CONTRAST_EXEMPT))).toEqual([])
    // Exemptions are exact: each one is a real colour token that no pair uses.
    expect(Object.keys(CONTRAST_EXEMPT).filter((path) => !componentColors.includes(path) || named.has(path))).toEqual([])
    expect(Object.keys(CONTRAST_EXEMPT)).toEqual(['component.dialog.backdrop', 'component.drawer.backdrop', 'component.select.popup.backdrop', 'component.skeleton.background', 'component.skeleton.highlight', 'component.radio.on-accent'])
    expect(PAGE).toEqual(['color.surface.canvas', 'color.surface.raised'])
    expect(CONTRAST_PAIRS.filter((pair) => pair.use === 'text').length).toBeGreaterThan(30)
    expect(CONTRAST_PAIRS.filter((pair) => pair.use === 'ui').length).toBeGreaterThan(30)
  })

  test('CG-02 all 36 appearance compositions, in every built-in brand: text is at least 4.5:1 and UI boundaries at least 3:1', () => {
    expect(ALL_APPEARANCE_SELECTIONS).toHaveLength(36)
    let checked = 0
    for (const brand of brandIds) {
      for (const selection of ALL_APPEARANCE_SELECTIONS) {
        const report = checkContrast(style({ ...selection, brand }).variables)
        expect(report.failures.map(describeFailure), `${JSON.stringify(selection)} ${brand}`).toEqual([])
        expect(report.uncomputable).toEqual([])
        // The one boundary that does not exist at normal contrast: Soft's filled, borderless field (a known limit), in every field.
        expect(report.absent.map((entry) => entry.foreground)).toEqual(selection.visual === 'soft' ? BORDERLESS : [])
        expect(report.checked).toBeGreaterThanOrEqual(140)
        checked += report.checked
      }
    }
    expect(checked).toBeGreaterThanOrEqual(36 * 3 * 140)
  }, 60_000)

  test('CG-03 with contrast more, all 36 in every brand reach 7:1 for text, 4.5:1 for boundaries and 3:1 for separators — and no boundary is absent', () => {
    for (const brand of brandIds) {
      for (const selection of ALL_APPEARANCE_SELECTIONS) {
        const report = checkContrast(style({ ...selection, brand, contrast: 'more' }).variables, 'enhanced')
        expect(report.failures.map(describeFailure), `${JSON.stringify(selection)} ${brand}`).toEqual([])
        expect(report.absent).toEqual([])
        expect(report.uncomputable).toEqual([])
      }
    }
  }, 60_000)

  test('CG-04 contrast more is a real layer: secondary text, placeholders, borders and separators all gain contrast in every composition', () => {
    for (const selection of ALL_APPEARANCE_SELECTIONS) {
      const normal = style(selection).variables
      const more = style({ ...selection, contrast: 'more' }).variables
      const canvas = normal['--hz-color-surface-canvas']!
      expect(more['--hz-color-surface-canvas']).toBe(canvas)
      for (const name of ['--hz-color-text-secondary', '--hz-color-text-placeholder', '--hz-color-border-default', '--hz-color-border-strong', '--hz-color-action-primary', '--hz-color-status-danger', '--hz-color-status-info', '--hz-color-status-success', '--hz-color-status-warning']) {
        expect(contrastRatio(more[name]!, canvas), `${name} ${JSON.stringify(selection)}`).toBeGreaterThan(contrastRatio(normal[name]!, canvas))
      }
      expect(contrastRatio(more['--hz-color-border-default']!, canvas)).toBeGreaterThanOrEqual(3)
      // Only colours change: sizes, shapes and fonts are not a contrast preference's to touch.
      const changed = Object.keys(normal).filter((name) => normal[name] !== more[name])
      expect(changed.filter((name) => parseColor(normal[name]) === null && parseColor(more[name]) === null)).toEqual([])
    }
    // Soft gets its field boundary back from its own high-contrast variant.
    const soft = style({ visual: 'soft', context: 'saas', language: 'ar', contrast: 'more' }).variables
    expect(soft['--hz-component-field-border-color']).toBe(soft['--hz-color-border-strong'])
    expect(style({ visual: 'soft', context: 'saas', language: 'ar' }).variables['--hz-component-field-border-color']).toBe('transparent')
  })

  test('CG-05 the gate bites: the first-proof placeholder grey fails as text, a weak boundary fails as UI, and a missing token is a failure', () => {
    const good = style({ visual: 'soft', context: 'saas', language: 'ar' }).variables
    expect(checkContrast(good).ok).toBe(true)
    const oldPlaceholder = checkContrast({ ...good, '--hz-component-field-placeholder': '#8A93A3' })
    expect(oldPlaceholder.ok).toBe(false)
    expect(oldPlaceholder.failures).toHaveLength(1)
    expect(oldPlaceholder.failures[0]).toMatchObject({ foreground: 'component.field.placeholder', background: 'component.field.background', use: 'text', required: 4.5, backgroundValue: '#EDEFF3' })
    expect(oldPlaceholder.failures[0]!.ratio).toBeCloseTo(2.69, 1)

    const weakBorder = checkContrast({ ...good, '--hz-component-checkbox-border-color': '#D9DDE5' })
    expect(weakBorder.failures.map((finding) => `${finding.foreground}@${finding.background}`)).toEqual([
      'component.checkbox.border-color@color.surface.canvas', 'component.checkbox.border-color@color.surface.raised', 'component.checkbox.border-color@component.checkbox.background',
    ])
    const { ['--hz-component-button-focus-color']: _removed, ...missing } = good
    expect(checkContrast(missing).failures).toEqual([expect.objectContaining({ foreground: 'component.button.focus.color', foregroundValue: '(missing)' })])
    // The same variables that pass the minimum do not pass the enhanced bar: the levels are really different.
    expect(checkContrast(good, 'enhanced').ok).toBe(false)
  })

  test('CG-06 a transparent fill is judged against the page behind it; a transparent boundary is reported as absent, never passed', () => {
    const editorial = style({ visual: 'editorial', context: 'saas', language: 'ar', appearance: 'dark' }).variables
    expect(editorial['--hz-component-field-background']).toBe('transparent')
    expect(checkContrast(editorial).ok).toBe(true)
    // Text that only reads on a light page fails on the dark page behind the transparent field.
    const report = checkContrast({ ...editorial, '--hz-component-field-foreground': '#161C2A' })
    expect(report.failures.map((finding) => finding.background).sort()).toEqual(['color.surface.canvas', 'color.surface.raised', 'component.field.background-disabled'])
    const borderless = checkContrast({ ...editorial, '--hz-component-radio-border-color': 'transparent' })
    expect(borderless.absent).toEqual([{ foreground: 'component.radio.border-color', use: 'ui' }])
  })

  test('CG-07 with forced colours nothing is computable — system colours are the user’s — and the gate says so instead of passing or failing', () => {
    const forced = checkContrast(style({ visual: 'quiet', context: 'saas', language: 'ar', contrast: 'forced' }).variables)
    expect(forced.failures).toEqual([])
    expect(forced.uncomputable.length).toBe(forced.checked)
    expect(forced.uncomputable.length).toBeGreaterThanOrEqual(140)
  })

  test('CG-08 the dark values are dark: page darker than raised surfaces, light text, and the accent flips its on-colour', () => {
    for (const brand of brandIds) {
      const light = style({ visual: 'quiet', context: 'saas', language: 'ar', brand }).variables
      const dark = style({ visual: 'quiet', context: 'saas', language: 'ar', brand, appearance: 'dark' }).variables
      const white = '#FFFFFF'
      expect(contrastRatio(dark['--hz-color-surface-canvas']!, white)).toBeGreaterThan(15)
      expect(contrastRatio(dark['--hz-color-surface-canvas']!, white)).toBeGreaterThan(contrastRatio(dark['--hz-color-surface-raised']!, white))
      expect(contrastRatio(light['--hz-color-surface-canvas']!, white)).toBeLessThan(1.2)
      expect(contrastRatio(dark['--hz-color-text-primary']!, white)).toBeLessThan(1.3)
      expect(dark['--hz-component-button-primary-foreground']).not.toBe(light['--hz-component-button-primary-foreground'])
      expect(dark['--hz-component-tooltip-background']).not.toBe(light['--hz-component-tooltip-background'])
      expect(parseColor(dark['--hz-component-dialog-backdrop'])!.a).toBeGreaterThan(parseColor(light['--hz-component-dialog-backdrop'])!.a)
    }
  })

  test('CG-09 each status has its own colour, soft surface and on-colour in light, dark and contrast more, and none is the accent or the text', () => {
    const statuses = ['info', 'success', 'warning', 'danger'] as const
    for (const appearance of ['light', 'dark'] as const) {
      for (const contrast of ['normal', 'more'] as const) {
        const [text, ui] = contrast === 'more' ? [7, 4.5] : [4.5, 3]
        for (const brand of brandIds) {
          const found = style({ visual: 'quiet', context: 'saas', language: 'ar', appearance, contrast, brand }).variables
          const role = (name: string) => found[`--hz-color-${name}`]!
          const colors = statuses.map((name) => role(`status-${name}`))
          expect(new Set([...colors, role('text-primary'), role('action-primary')]).size, `${appearance} ${contrast} ${brand}`).toBe(6)
          for (const name of statuses) {
            for (const surface of ['surface-canvas', 'surface-raised', 'surface-sunken', 'surface-hover', `status-${name}-soft`]) expect(contrastRatio(role(`status-${name}`), role(surface)), `${name} on ${surface}`).toBeGreaterThanOrEqual(text!)
            expect(contrastRatio(role(`status-on-${name}`), role(`status-${name}`)), `on ${name}`).toBeGreaterThanOrEqual(text!)
            for (const reader of ['text-primary', 'text-secondary']) expect(contrastRatio(role(reader), role(`status-${name}-soft`)), `${reader} on ${name}-soft`).toBeGreaterThanOrEqual(text!)
            expect(contrastRatio(role('focus-ring'), role(`status-${name}-soft`))).toBeGreaterThanOrEqual(ui!)
          }
        }
      }
    }
    const forced = style({ visual: 'quiet', context: 'saas', language: 'ar', contrast: 'forced' }).variables
    for (const name of statuses) expect([forced[`--hz-color-status-${name}`], forced[`--hz-color-status-${name}-soft`], forced[`--hz-color-status-on-${name}`]]).toEqual(['CanvasText', 'Canvas', 'Canvas'])
  })
})
