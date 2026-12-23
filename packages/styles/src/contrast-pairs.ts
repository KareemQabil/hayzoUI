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

/**
 * The pairs of one component family. `foregrounds` and `backgrounds` are lists of its own token names; `PAGE` is the
 * page, and `@name.token` is a token of another component (a sign drawn inside a number field).
 */
const on = (name: string, use: ContrastPairUse, foregrounds: string, backgrounds: string): ContrastPair[] => {
  const paths = backgrounds.split(' ').flatMap((one) => (one === 'PAGE' ? PAGE : [`component.${one.startsWith('@') ? one.slice(1) : `${name}.${one}`}`]))
  return foregrounds.split(' ').map((one) => pair(use, `component.${name}.${one}`, paths))
}

/** What every field draws: its texts on the page, the typed text and placeholder on the fill, and its boundary. */
const fieldLike = (name: string, dot: '.' | '-', typed = 'foreground placeholder'): ContrastPair[] => [
  ...on(name, 'text', `label${dot}color help${dot}color error${dot}color`, 'PAGE'),
  ...on(name, 'text', typed, 'background background-disabled'),
  ...on(name, 'ui', `border-color border-color-hover border-color-invalid focus${dot}color`, 'PAGE'),
]

const STATUSES = ['info', 'success', 'warning', 'danger'] as const

const FAMILIES: readonly ContrastPair[] = [
  // Fields.
  ...['phone-field', 'iban-field', 'search-field', 'text-area'].flatMap((name) => fieldLike(name, '.')),
  ...fieldLike('otp-field', '.', 'foreground'),
  ...on('phone-field', 'text', 'affix.color', 'background background-disabled'),
  ...on('search-field', 'ui', 'icon.color clear.color clear.color-hover', 'background background-disabled'),
  ...fieldLike('number-field', '-'),
  ...on('number-field', 'ui', 'button-color', 'background background-disabled button-background-hover'),
  ...on('number-field', 'ui', 'button-color-hover', 'button-background-hover'),
  ...on('number-field', 'text', 'suggestion-color help-color', 'suggestion-background button-background-hover'),
  ...on('number-field', 'ui', 'suggestion-border', 'suggestion-background PAGE'),
  ...on('currency-field', 'text', 'mark-color', '@number-field.background @number-field.background-disabled'),
  ...on('percent-field', 'text', 'sign-color', '@number-field.background @number-field.background-disabled'),
  ...on('quantity-field', 'decorative', 'divider-color', 'PAGE'),
  ...on('form', 'text', 'label-color help-color error-color', 'PAGE'),
  ...on('form', 'text', 'summary-title-color summary-text-color', 'summary-background'),
  ...on('form', 'ui', 'summary-border-color focus-color', 'PAGE summary-background'),

  // Lists of choices.
  ...fieldLike('combobox', '-'),
  ...on('combobox', 'ui', 'icon-color', 'background background-disabled'),
  ...on('combobox', 'text', 'foreground help-color mark-color', 'list-background option-background-active'),
  ...on('combobox', 'text', 'mark-color', 'mark-background'),
  ...on('combobox', 'text', 'error-color', 'list-background'),
  ...on('combobox', 'ui', 'option-accent', 'list-background option-background-active'),
  ...on('combobox', 'decorative', 'list-border-color', 'PAGE'),
  ...fieldLike('select', '.'),
  ...on('select', 'ui', 'icon-color', 'background background-disabled clear.background-hover'),
  ...on('select', 'text', 'foreground help.color', 'popup.background'),
  ...on('select', 'decorative', 'popup.border-color', 'PAGE'),
  ...on('listbox', 'text', 'label.color error.color', 'PAGE'),
  ...on('listbox', 'text', 'foreground', 'background background-disabled option.background-active option.background-selected'),
  ...on('listbox', 'text', 'help.color', 'background background-disabled option.background-active option.background-selected PAGE'),
  ...on('listbox', 'ui', 'border-color border-color-invalid', 'PAGE'),
  ...on('listbox', 'ui', 'focus.color', 'PAGE background option.background-active option.background-selected'),
  ...on('listbox', 'ui', 'indicator.color indicator.border-color', 'background option.background-active option.background-selected'),
  ...on('listbox', 'ui', 'indicator.on-color', 'indicator.color'),
  ...on('menu', 'text', 'foreground muted danger', 'background item.background-active'),
  ...on('menu', 'ui', 'focus.color', 'background item.background-active PAGE'),
  ...on('menu', 'decorative', 'border-color', 'PAGE background'),

  // Dates.
  ...on('calendar', 'text', 'foreground muted', 'PAGE background-hover range-background'),
  ...on('calendar', 'text', 'on-accent', 'accent'),
  ...on('calendar', 'ui', 'accent focus-color', 'PAGE background-hover range-background'),
  ...on('calendar', 'ui', 'border-color', 'PAGE'),
  ...fieldLike('date-field', '-'),
  ...on('date-field', 'text', 'help-color accent', 'background background-disabled'),
  ...on('date-field', 'text', 'part-foreground', 'part-background'),
  ...on('date-field', 'ui', 'part-background', 'background'),
  ...on('date-picker', 'ui', 'foreground foreground-hover focus-color', '@date-field.background @date-field.background-disabled'),
  ...on('date-picker', 'decorative', 'separator-color', 'panel-background'),
  ...on('date-range-picker', 'text', 'label-color help-color error-color', 'PAGE'),
  ...on('date-range-picker', 'text', 'preset-foreground', 'PAGE preset-background-hover'),
  ...on('date-range-picker', 'text', 'preset-on-accent', 'preset-accent'),
  ...on('date-range-picker', 'ui', 'preset-border-color preset-accent focus-color', 'PAGE'),

  // Text, links and small controls.
  ...on('text', 'text', 'color.neutral color.muted color.accent color.info color.success color.warning color.danger', 'PAGE'),
  ...on('text', 'text', 'mark.color', 'mark.background'),
  ...on('text', 'ui', 'mark.line-color', 'mark.background PAGE'),
  ...on('text', 'text', 'key.color', 'key.background'),
  ...on('text', 'ui', 'key.border-color', 'PAGE'),
  ...on('link', 'text', 'color.accent color.accent-hover color.neutral color.neutral-hover', 'PAGE'),
  ...on('link', 'ui', 'focus.color', 'PAGE'),
  ...on('icon-button', 'ui', 'neutral.foreground', 'PAGE neutral.background neutral.tint'),
  ...on('icon-button', 'ui', 'neutral.border focus.color', 'PAGE'),
  ...on('icon-button', 'ui', 'accent.foreground', 'accent.background accent.background-hover'),
  ...on('icon-button', 'ui', 'accent.background', 'PAGE accent.tint'),
  ...on('icon-button', 'ui', 'danger.foreground', 'danger.background danger.background-hover'),
  ...on('icon-button', 'ui', 'danger.background', 'PAGE neutral.tint'),
  ...on('separator', 'text', 'label-color', 'PAGE'),
  ...on('separator', 'decorative', 'color', 'PAGE'),
  ...on('amount-in-words', 'text', 'foreground label-color', 'PAGE'),

  // Messages and progress. A tone is read on its own soft surface, on the page and as a solid fill.
  ...STATUSES.flatMap((tone) => [
    ...on('alert', 'text', 'foreground muted', `${tone}.background`),
    ...on('alert', 'ui', `${tone}.color focus.color`, `${tone}.background PAGE`),
    ...on('toast', 'ui', `${tone}.color`, 'background'),
  ]),
  ...on('alert', 'text', 'foreground muted', 'PAGE'),
  ...on('alert', 'text', 'foreground', 'dismiss.background-hover'),
  ...on('alert', 'ui', 'warning.border danger.border', 'PAGE'),
  ...on('alert', 'decorative', 'info.border success.border', 'PAGE'),
  ...on('toast', 'text', 'foreground', 'background close.background-hover'),
  ...on('toast', 'text', 'muted', 'background'),
  ...on('toast', 'ui', 'focus.color', 'background PAGE'),
  ...on('toast', 'decorative', 'border-color', 'PAGE background'),
  ...['neutral', 'accent', ...STATUSES].flatMap((tone) => [
    ...on('badge', 'text', `${tone}.color`, `${tone}.background surface`),
    ...on('badge', 'text', `${tone}.on-solid`, `${tone}.color`),
    ...on('badge', 'ui', `${tone}.color`, 'PAGE'),
  ]),
  ...on('badge', 'ui', 'border-color', 'PAGE'),
  ...on('progress', 'text', 'label-color help-color error-color', 'PAGE'),
  ...on('progress', 'ui', 'range range-invalid', 'track PAGE'),
  ...on('spinner', 'ui', 'color', 'PAGE'),
  ...on('spinner', 'text', 'label-color', 'PAGE'),
  ...on('empty-state', 'text', 'foreground muted', 'PAGE'),

  // Navigation and structure.
  ...on('pagination', 'text', 'foreground', 'PAGE background-hover field-background'),
  ...on('pagination', 'text', 'muted error-color', 'PAGE'),
  ...on('pagination', 'text', 'on-accent', 'accent'),
  ...on('pagination', 'ui', 'accent field-border-color focus-color', 'PAGE'),
  ...on('breadcrumb', 'text', 'foreground muted link link-hover', 'PAGE'),
  ...on('breadcrumb', 'ui', 'focus-color', 'PAGE'),
  ...on('accordion', 'text', 'foreground muted', 'PAGE background background-hover'),
  ...on('accordion', 'ui', 'focus-color', 'PAGE background background-hover'),
  ...on('accordion', 'decorative', 'border-color', 'PAGE'),
  ...on('segmented-control', 'text', 'muted', 'track PAGE'),
  ...on('segmented-control', 'text', 'foreground', 'track background-selected PAGE'),
  ...on('segmented-control', 'text', 'error-color', 'PAGE'),
  ...on('segmented-control', 'ui', 'error-color focus-color', 'PAGE track'),
  ...on('segmented-control', 'ui', 'border-color-selected', 'track background-selected'),
  ...on('stepper', 'text', 'foreground muted error-color accent', 'PAGE marker-background'),
  ...on('stepper', 'text', 'on-accent', 'accent'),
  ...on('stepper', 'ui', 'marker-border-color line-color focus-color', 'PAGE'),
  ...on('slider', 'text', 'foreground muted error-color', 'PAGE'),
  ...on('slider', 'ui', 'track-color fill focus-color', 'PAGE thumb-background'),
  ...on('tree-view', 'text', 'foreground muted accent error-color', 'PAGE background-hover background-selected'),
  ...on('tree-view', 'ui', 'on-accent', 'accent'),
  ...on('tree-view', 'ui', 'border-color', 'PAGE'),
  ...on('tree-view', 'ui', 'focus-color', 'PAGE background-hover background-selected'),

  // Point of sale, data and conversation.
  ...on('numeric-keypad', 'text', 'foreground', 'key-background key-background-hover quick-background display-background'),
  ...on('numeric-keypad', 'text', 'muted placeholder', 'display-background'),
  ...on('numeric-keypad', 'text', 'label-color message-color', 'PAGE'),
  ...on('numeric-keypad', 'ui', 'quick-border key-border-hover focus-color', 'PAGE'),
  // The display shows a value and takes no input: its edge is not what says that it is there.
  ...on('numeric-keypad', 'decorative', 'display-border', 'PAGE'),
  ...on('order-line', 'text', 'foreground muted', 'PAGE'),
  ...on('order-line', 'decorative', 'divider-color', 'PAGE'),
  ...on('tax-summary', 'text', 'foreground muted', 'PAGE'),
  ...on('tax-summary', 'ui', 'divider-color', 'PAGE'),
  ...on('receipt', 'text', 'foreground', 'background'),
  ...on('receipt', 'ui', 'rule-color', 'background'),
  ...on('receipt', 'decorative', 'border-color', 'PAGE'),
  ...on('data-grid', 'text', 'foreground muted', 'background row-hover row-selected header.background group-background PAGE'),
  ...on('data-grid', 'text', 'header.color accent', 'header.background'),
  ...on('data-grid', 'text', 'danger', 'background row-hover row-selected group-background'),
  ...on('data-grid', 'ui', 'focus.color', 'background row-hover row-selected header.background group-background'),
  ...on('data-grid', 'ui', 'pin-edge-color', 'background'),
  ...on('data-grid', 'decorative', 'border-color', 'background'),
  ...on('chat', 'text', 'color.text', 'PAGE color.fill color.surface input.background input.background-disabled'),
  ...on('chat', 'text', 'color.muted color.link color.link-hover', 'PAGE color.fill color.surface'),
  ...on('chat', 'text', 'color.error', 'PAGE color.surface'),
  ...on('chat', 'text', 'avatar.color', 'avatar.background'),
  ...on('chat', 'text', 'input.placeholder', 'input.background input.background-disabled'),
  ...on('chat', 'ui', 'color.line-strong input.border-color input.border-color-hover input.border-color-invalid focus.color', 'PAGE'),
  ...on('chat', 'decorative', 'color.line', 'PAGE color.surface'),
  ...on('experience', 'text', 'color.text color.muted', 'surface.region surface.sunken surface.hover PAGE'),
  ...on('experience', 'text', 'color.accent color.danger', 'surface.region PAGE'),
  ...on('experience', 'ui', 'color.boundary focus.color', 'surface.region'),
  ...on('experience', 'decorative', 'color.hairline', 'surface.region'),
]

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
  pair('text', `${s}.error-color`, PAGE),
  pair('ui', `${s}.error-color`, PAGE),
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

  ...FAMILIES,
]

/** Colour tokens of the built-in component layers that take part in no pair, each with the reason. */
export const CONTRAST_EXEMPT: Readonly<Record<string, string>> = {
  'component.dialog.backdrop': 'A translucent scrim over the page; it carries no text and no boundary.',
  'component.drawer.backdrop': 'A translucent scrim over the page; it carries no text and no boundary.',
  'component.select.popup.backdrop': 'A translucent scrim over the page; it carries no text and no boundary.',
  'component.skeleton.background': 'A placeholder for content that is loading; the region says it in words (aria-busy and a status text).',
  'component.skeleton.highlight': 'The moving light on the placeholder. It says nothing the placeholder does not.',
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
