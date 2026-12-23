/**
 * The contrast contract of the component tokens: which colour is painted on which, and what it is for.
 *
 * Each pair names COMPONENT tokens (the variables recipes read), so the gate checks what is actually rendered, in
 * every composition. Pairs are read off the recipes: a foreground token and the backgrounds it can sit on.
 *
 *   text        body text — WCAG 2.2 SC 1.4.3, 4.5:1 (7:1 with `contrast: 'more'`)
 *   ui          a boundary, indicator, glyph or focus ring that is needed to find or read a control — SC 1.4.11,
 *               3:1 (4.5:1 with `contrast: 'more'`)
 *   decorative  separators that repeat information carried elsewhere (panel and table hairlines). No minimum at
 *               normal contrast; 3:1 with `contrast: 'more'`.
 *
 * A background of `PAGE` means "wherever the component is placed": the canvas or a raised surface (card, dialog).
 * A token that resolves to `transparent` as a background stands for the page; as a foreground it means the
 * boundary is absent, which is reported (`absent`) rather than passed.
 *
 * Disabled states are not listed: WCAG exempts inactive components, and they are rendered with reduced opacity.
 */
import { CONTRAST_ENHANCED, CONTRAST_MINIMUM, contrastRatio, parseColor } from '@hayzo/tokens/color'

export type ContrastPairUse = 'text' | 'ui' | 'decorative'

export interface ContrastPair {
  /** Token path of the colour that is painted. */
  readonly foreground: string
  /** Token paths it is painted on. */
  readonly backgrounds: readonly string[]
  readonly use: ContrastPairUse
}

/** The surfaces a component can be placed on. */
export const PAGE = ['color.surface.canvas', 'color.surface.raised'] as const

const pair = (use: ContrastPairUse, foreground: string, ...backgrounds: (string | readonly string[])[]): ContrastPair => ({ foreground, backgrounds: backgrounds.flat(), use })
const b = 'component.button'
const f = 'component.field'
const t = 'component.tabs'
const s = 'component.switch'
const tb = 'component.table'

const indicator = (name: 'checkbox' | 'radio'): ContrastPair[] => {
  const k = `component.${name}`
  return [
    pair('text', `${k}.label-color`, PAGE),
    pair('text', `${k}.help-color`, PAGE),
    pair('text', `${k}.error-color`, PAGE),
    pair('ui', `${k}.border-color`, PAGE, `${k}.background`),
    pair('ui', `${k}.border-color-hover`, PAGE, `${k}.background`),
    pair('ui', `${k}.border-color-invalid`, PAGE, `${k}.background`),
    pair('ui', `${k}.accent`, PAGE),
    pair('ui', `${k}.accent-hover`, PAGE),
    // Checkbox: the check glyph on the filled box. Radio: the inner dot is the box background inside the accent ring.
    pair('ui', name === 'checkbox' ? `${k}.on-accent` : `${k}.background`, `${k}.accent`, `${k}.accent-hover`),
    pair('ui', `${k}.focus-color`, PAGE),
  ]
}

const panel = (kind: 'popover' | 'dialog' | 'drawer'): ContrastPair[] => {
  const p = `component.${kind}`
  return [
    pair('text', `${p}.foreground`, `${p}.background`),
    pair('text', `${p}.description.color`, `${p}.background`),
    pair('ui', `${p}.focus.color`, `${p}.background`),
    pair('decorative', `${p}.border-color`, PAGE, `${p}.background`),
  ]
}

const modal = (kind: 'dialog' | 'drawer'): ContrastPair[] => {
  const p = `component.${kind}`
  return [pair('ui', `${p}.close.color`, `${p}.background`, `${p}.close.background-hover`)]
}

export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  // Button — solid fills with their labels; outline and ghost labels on the page and on their hover tint.
  pair('text', `${b}.primary.foreground`, `${b}.primary.background`, `${b}.primary.background-hover`),
  pair('text', `${b}.danger.foreground`, `${b}.danger.background`, `${b}.danger.background-hover`),
  pair('text', `${b}.neutral.foreground`, `${b}.neutral.background`, `${b}.neutral.background-hover`, PAGE),
  pair('text', `${b}.primary.background`, PAGE, `${b}.primary.soft`),
  pair('text', `${b}.danger.background`, PAGE, `${b}.neutral.background-hover`),
  pair('ui', `${b}.neutral.border`, PAGE),
  pair('ui', `${b}.focus.color`, PAGE),

  // Field — typed text and placeholder on the field fill (read-only uses the disabled fill at full opacity).
  pair('text', `${f}.foreground`, `${f}.background`, `${f}.background-disabled`),
  pair('text', `${f}.placeholder`, `${f}.background`),
  pair('text', `${f}.label.color`, PAGE),
  pair('text', `${f}.help.color`, PAGE),
  pair('text', `${f}.error.color`, PAGE),
  pair('ui', `${f}.border-color`, PAGE),
  pair('ui', `${f}.border-color-hover`, PAGE),
  pair('ui', `${f}.border-color-invalid`, PAGE),
  pair('ui', `${f}.focus.color`, PAGE),

  ...indicator('checkbox'),
  ...indicator('radio'),

  // Switch — both track states against the page, and the thumb against every track state.
  pair('text', `${s}.label-color`, PAGE),
  pair('text', `${s}.help-color`, PAGE),
  pair('ui', `${s}.track-off`, PAGE),
  pair('ui', `${s}.track-off-hover`, PAGE),
  pair('ui', `${s}.track-on`, PAGE),
  pair('ui', `${s}.track-on-hover`, PAGE),
  pair('ui', `${s}.thumb-color`, `${s}.track-off`, `${s}.track-off-hover`, `${s}.track-on`, `${s}.track-on-hover`),
  pair('ui', `${s}.focus-color`, PAGE),

  // Tabs.
  pair('text', `${t}.foreground`, PAGE),
  pair('text', `${t}.foreground-selected`, PAGE, `${t}.background-hover`),
  pair('ui', `${t}.indicator-color`, PAGE),
  pair('ui', `${t}.focus-color`, PAGE),
  pair('decorative', `${t}.border-color`, PAGE),

  // Overlays.
  ...panel('popover'),
  ...panel('dialog'),
  ...modal('dialog'),
  ...panel('drawer'),
  ...modal('drawer'),
  pair('text', 'component.tooltip.foreground', 'component.tooltip.background'),

  // Table — cell text on every row state; header text and sort marks on the header fill.
  pair('text', `${tb}.foreground`, `${tb}.background`, `${tb}.row-hover`, `${tb}.row-selected`, `${tb}.group-background`),
  pair('text', `${tb}.header-color`, `${tb}.header-background`),
  pair('text', `${tb}.muted`, `${tb}.background`, `${tb}.group-background`),
  pair('text', `${tb}.accent`, `${tb}.header-background`),
  pair('ui', `${tb}.focus-color`, `${tb}.background`, `${tb}.header-background`),
  pair('decorative', `${tb}.border-color`, `${tb}.background`),
]

/** Colour tokens of the built-in component layers that take part in no pair, each with the reason. */
export const CONTRAST_EXEMPT: Readonly<Record<string, string>> = {
  'component.dialog.backdrop': 'A translucent scrim over the page; it carries no text and no boundary.',
  'component.drawer.backdrop': 'A translucent scrim over the page; it carries no text and no boundary.',
  'component.radio.on-accent': 'Not read by the radio recipe: the checked dot is the box background inside the accent ring.',
}

export interface ContrastFinding {
  readonly foreground: string
  readonly background: string
  readonly use: ContrastPairUse
  /** Resolved colours (hex or keyword). */
  readonly foregroundValue: string
  readonly backgroundValue: string
  /** Null when a value is not computable (a system colour). */
  readonly ratio: number | null
  readonly required: number
}

export interface ContrastReport {
  readonly ok: boolean
  readonly checked: number
  /** Pairs below their minimum. */
  readonly failures: readonly ContrastFinding[]
  /** Boundaries whose colour resolves to `transparent`: the control has no boundary in this composition. */
  readonly absent: readonly { readonly foreground: string; readonly use: ContrastPairUse }[]
  /** Pairs that could not be computed because a value is a system colour (expected with `contrast: 'forced'`). */
  readonly uncomputable: readonly ContrastFinding[]
}

const variableName = (path: string) => `--hz-${path.replace(/\./g, '-')}`

/**
 * Checks a resolved style's variables against the pair list. `level` is `minimum` (4.5 text / 3 UI) or `enhanced`
 * (7 text / 4.5 UI / 3 decorative), the bar for `contrast: 'more'`.
 *
 *   const { style } = resolveExperienceStyle(selection)           // ok branch
 *   checkContrast(style.variables).failures                        // [] when every pair passes
 */
export function checkContrast(
  variables: Readonly<Record<string, string>>,
  level: 'minimum' | 'enhanced' = 'minimum',
  pairs: readonly ContrastPair[] = CONTRAST_PAIRS,
): ContrastReport {
  const required: Readonly<Record<ContrastPairUse, number>> = level === 'enhanced'
    ? { text: CONTRAST_ENHANCED.text, ui: CONTRAST_ENHANCED.ui, decorative: CONTRAST_MINIMUM.ui }
    : { text: CONTRAST_MINIMUM.text, ui: CONTRAST_MINIMUM.ui, decorative: 0 }
  const value = (path: string) => variables[variableName(path)]
  const page = PAGE.map((path) => ({ path: path as string, value: value(path) }))
  const failures: ContrastFinding[] = []
  const uncomputable: ContrastFinding[] = []
  const absent: { foreground: string; use: ContrastPairUse }[] = []
  let checked = 0

  for (const entry of pairs) {
    const foregroundValue = value(entry.foreground)
    const minimum = required[entry.use]
    if (foregroundValue === undefined) {
      failures.push({ foreground: entry.foreground, background: '(unresolved)', use: entry.use, foregroundValue: '(missing)', backgroundValue: '', ratio: null, required: minimum })
      continue
    }
    const foreground = parseColor(foregroundValue)
    if (foreground && foreground.a === 0) {
      absent.push({ foreground: entry.foreground, use: entry.use })
      continue
    }
    // A transparent background shows the page behind it.
    const backgrounds = entry.backgrounds.flatMap((path) => {
      const resolved = value(path)
      const parsed = parseColor(resolved)
      return parsed && parsed.a === 0 ? page : [{ path, value: resolved }]
    })
    const seen = new Set<string>()
    for (const background of backgrounds) {
      if (seen.has(background.path)) continue
      seen.add(background.path)
      checked += 1
      const backgroundColor = parseColor(background.value)
      const finding = { foreground: entry.foreground, background: background.path, use: entry.use, foregroundValue, backgroundValue: background.value ?? '(missing)', required: minimum }
      if (background.value === undefined) failures.push({ ...finding, ratio: null })
      else if (!foreground || !backgroundColor || backgroundColor.a < 1) uncomputable.push({ ...finding, ratio: null })
      else {
        const ratio = contrastRatio(foreground, backgroundColor)
        if (ratio < minimum) failures.push({ ...finding, ratio })
      }
    }
  }
  return { ok: failures.length === 0, checked, failures, absent, uncomputable }
}
