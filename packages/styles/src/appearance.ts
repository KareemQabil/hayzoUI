/**
 * Appearance and contrast: engine `theme` layers that carry colour VALUES for a viewing condition.
 *
 * Order inside the engine's theme rank (later wins):
 *   1. appearance   — `appearanceDarkLayer` when dark. Light has no layer: the semantic defaults are the light values.
 *   2. brand        — the brand's layer for that appearance (identity: accent, focus, optionally danger and neutrals).
 *   3. contrast     — `contrast: 'more'`: the neutral layer below, then the brand's own high-contrast layer.
 *                     `contrast: 'forced'`: `contrastForcedLayer` alone — every colour becomes a CSS system colour.
 *
 * A theme layer may override only what the semantic layer opens to `theme`: every `color.*` token. It cannot touch
 * primitives, component tokens, sizes, shape or shadow geometry — the engine rejects it (UNAUTHORIZED_OVERRIDE).
 * Every value below is checked by the contrast gate (experience.test.ts) in all 36 appearance compositions.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'

export const APPEARANCES = ['light', 'dark'] as const
export type Appearance = (typeof APPEARANCES)[number]
export const CONTRASTS = ['normal', 'more', 'forced'] as const
export type ContrastLevel = (typeof CONTRASTS)[number]

const theme = (id: string, colors: Readonly<Record<string, string>>): TokenLayer => ({
  id,
  type: 'theme',
  tokens: Object.entries(colors).map(([path, value]): TokenDefinition => ({ path, type: 'color', value, overridableBy: [] })),
})

/**
 * The neutral roles of each appearance as plain data. Light repeats the semantic defaults (kept in sync by XP-12) so
 * brand tooling can compute against the surfaces of either appearance without resolving a token stack.
 */
export const NEUTRAL_ROLES: Readonly<Record<Appearance, Readonly<Record<string, string>>>> = {
  light: {
    'color.text.primary': '#161C2A',
    'color.text.secondary': '#4E5869',
    'color.text.placeholder': '#5F697D',
    'color.text.inverse': '#FFFFFF',
    'color.surface.canvas': '#FFFFFF',
    'color.surface.raised': '#FFFFFF',
    'color.surface.sunken': '#EDEFF3',
    'color.surface.hover': '#F6F7F9',
    'color.surface.inverse': '#161C2A',
    'color.border.default': '#D9DDE5',
    'color.border.strong': '#8A93A3',
    'color.status.danger': '#B42332',
    'color.status.danger-hover': '#951B28',
    'color.status.on-danger': '#FFFFFF',
    'color.status.danger-soft': '#FCEBEC',
    'color.status.info': '#0B5A85',
    'color.status.info-soft': '#E2F1F9',
    'color.status.on-info': '#FFFFFF',
    'color.status.success': '#1A693B',
    'color.status.success-soft': '#E3F4E9',
    'color.status.on-success': '#FFFFFF',
    'color.status.warning': '#874700',
    'color.status.warning-soft': '#FDF0DB',
    'color.status.on-warning': '#FFFFFF',
    'color.overlay.backdrop': '#161C2A73',
    'color.shadow.ambient': '#161C2A1F',
    'color.shadow.key': '#161C2A29',
    'color.shadow.action': '#161C2A14',
  },
  dark: {
    'color.text.primary': '#F2F4F8',
    'color.text.secondary': '#B4BCCB',
    'color.text.placeholder': '#98A2B5',
    'color.text.inverse': '#161C2A',
    // Elevation by lightness: the page is the darkest surface, raised surfaces (cards, dialogs, fields) sit above it.
    'color.surface.canvas': '#0F131C',
    'color.surface.raised': '#171C28',
    'color.surface.sunken': '#232A3A',
    'color.surface.hover': '#1D2331',
    'color.surface.inverse': '#E6E9F0',
    'color.border.default': '#2E3648',
    'color.border.strong': '#7C879B',
    'color.status.danger': '#F28B94',
    'color.status.danger-hover': '#F6A6AD',
    'color.status.on-danger': '#0F131C',
    'color.status.danger-soft': '#3F1A20',
    'color.status.info': '#7CC4EA',
    'color.status.info-soft': '#11303F',
    'color.status.on-info': '#0F131C',
    'color.status.success': '#7DD39C',
    'color.status.success-soft': '#14331F',
    'color.status.on-success': '#0F131C',
    'color.status.warning': '#F0BC6A',
    'color.status.warning-soft': '#3A2A10',
    'color.status.on-warning': '#0F131C',
    'color.overlay.backdrop': '#05070BB3',
    // Shadows barely read on dark surfaces; they are kept (stronger) for the cases where a raised panel overlaps one.
    'color.shadow.ambient': '#00000066',
    'color.shadow.key': '#00000080',
    'color.shadow.action': '#0000004D',
  },
}

/**
 * Dark appearance, without a brand: the neutral roles plus a neutral action colour, so the layer is coherent on its
 * own. A brand's dark layer follows it and replaces the action colours.
 */
export const appearanceDarkLayer: TokenLayer = theme('appearance-dark', {
  ...NEUTRAL_ROLES.dark,
  'color.action.primary': '#F2F4F8',
  'color.action.primary-hover': '#D5DAE3',
  'color.action.on-primary': '#0F131C',
  'color.action.primary-soft': '#232A3A',
  'color.focus.ring': '#F2F4F8',
})

/** What `contrast: 'more'` changes in the neutral roles: secondary text and placeholders reach 7:1, boundaries 4.5:1, separators 3:1. */
export const CONTRAST_MORE_ROLES: Readonly<Record<Appearance, Readonly<Record<string, string>>>> = {
  light: {
    'color.text.secondary': '#333B4B',
    'color.text.placeholder': '#3D4657',
    'color.border.default': '#8A93A3',
    'color.border.strong': '#4E5869',
    'color.status.danger': '#951B28',
    'color.status.danger-hover': '#7A1420',
    'color.status.info': '#08435F',
    'color.status.success': '#11492A',
    'color.status.warning': '#5F3200',
    'color.overlay.backdrop': '#161C2A99',
  },
  dark: {
    'color.text.secondary': '#D5DAE3',
    'color.text.placeholder': '#C3CAD6',
    'color.border.default': '#7C879B',
    'color.border.strong': '#B4BCCB',
    'color.status.danger': '#F6A6AD',
    'color.status.danger-hover': '#FAC5CA',
    'color.status.info': '#ABDAF4',
    'color.status.success': '#A9E5BE',
    'color.status.warning': '#F7D59B',
    'color.overlay.backdrop': '#05070BCC',
  },
}

export const contrastMoreLightLayer: TokenLayer = theme('contrast-more-light', CONTRAST_MORE_ROLES.light)
export const contrastMoreDarkLayer: TokenLayer = theme('contrast-more-dark', CONTRAST_MORE_ROLES.dark)
export const CONTRAST_MORE_LAYERS: Readonly<Record<Appearance, TokenLayer>> = { light: contrastMoreLightLayer, dark: contrastMoreDarkLayer }

/**
 * Forced colours (Windows High Contrast and similar): every colour role maps to a CSS system colour, so anything a
 * recipe paints with our variables — including parts that opt out with `forced-color-adjust: none` — uses the
 * user's own palette. Shadows are removed. The backdrop keeps its value: user agents force its colour but keep its
 * alpha, and a system colour cannot carry one.
 *
 * There is no system colour for a status; each becomes CanvasText, so a status must also be carried by its icon and
 * its words (it already is: every tone has both, and every error has a message).
 */
export const FORCED_ROLES: Readonly<Record<string, string>> = {
  'color.text.primary': 'CanvasText',
  'color.text.secondary': 'CanvasText',
  'color.text.placeholder': 'GrayText',
  'color.text.inverse': 'Canvas',
  'color.surface.canvas': 'Canvas',
  'color.surface.raised': 'Canvas',
  'color.surface.sunken': 'Canvas',
  'color.surface.hover': 'Canvas',
  'color.surface.inverse': 'CanvasText',
  'color.border.default': 'CanvasText',
  'color.border.strong': 'CanvasText',
  'color.field.surface': 'Field',
  'color.field.border': 'FieldText',
  'color.action.primary': 'Highlight',
  'color.action.primary-hover': 'Highlight',
  'color.action.on-primary': 'HighlightText',
  'color.action.primary-soft': 'Canvas',
  'color.status.danger': 'CanvasText',
  'color.status.danger-hover': 'CanvasText',
  'color.status.on-danger': 'Canvas',
  'color.status.danger-soft': 'Canvas',
  'color.status.info': 'CanvasText',
  'color.status.info-soft': 'Canvas',
  'color.status.on-info': 'Canvas',
  'color.status.success': 'CanvasText',
  'color.status.success-soft': 'Canvas',
  'color.status.on-success': 'Canvas',
  'color.status.warning': 'CanvasText',
  'color.status.warning-soft': 'Canvas',
  'color.status.on-warning': 'Canvas',
  'color.focus.ring': 'Highlight',
  'color.shadow.ambient': 'transparent',
  'color.shadow.key': 'transparent',
  'color.shadow.action': 'transparent',
}
export const contrastForcedLayer: TokenLayer = theme('contrast-forced', FORCED_ROLES)
