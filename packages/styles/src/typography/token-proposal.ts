/**
 * A PROPOSAL for the styles foundation: script-aware typography tokens as engine layers. Nothing here is wired
 * into `packages/styles/src/tokens.ts`; the styles owner adopts, renames or rejects it (see README, "طلبات إلى
 * أساس الأنماط").
 *
 * Every line-height value is computed from the metrics table for one font family — no number is typed by hand —
 * and `TYPOGRAPHY_TOKEN_BASIS` says, per token, whether the value is derived, a rule of the script, or a
 * convention that needs the owner's sign-off.
 *
 * Naming. A line height depends on the font family, and the family belongs to the visual system. The foundation
 * test AT-ST-03 forbids the word `height` in a token a visual system changes (it is reserved for context sizes),
 * so these tokens are named `leading`, not `line-height`. Heading sizes follow a context and end in `-size`.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'
import { TypographyError } from './errors'
import { latinLeadingFor, leadingFor } from './line-height'
import type { FontRef } from './metrics'

/** The first family of `font.sans` in the foundation's primitive layer. A test checks the two stay in step. */
export const DEFAULT_TYPOGRAPHY_FAMILY = 'IBM Plex Sans Arabic'

const VISUAL = ['visual-system'] as const
const CONTEXT = ['context'] as const
const px = (value: number) => ({ value, unit: 'px' as const })
const em = (value: number) => ({ value, unit: 'em' as const })

/** Line spacing a user must be able to set without loss of content (WCAG 2.2 SC 1.4.12); used as the Latin paragraph value. */
const LATIN_BODY_CONVENTION = 1.5

export interface HeadingScale {
  readonly sm: number
  readonly md: number
  readonly lg: number
  readonly xl: number
}

/**
 * Heading sizes that continue the ratio a context already uses between its text size and its title size:
 * sm = title, then each step multiplies by title ÷ text, rounded to whole px.
 *
 *   headingScale(15, 18)   // { sm: 18, md: 22, lg: 26, xl: 31 }
 */
export function headingScale(fontSizePx: number, titleSizePx: number): HeadingScale {
  for (const [name, value] of [['fontSizePx', fontSizePx], ['titleSizePx', titleSizePx]] as const) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new TypographyError(
        'TYP_INVALID_OPTION',
        { ar: `قيمة ${name} غير صالحة: ${String(value)}.`, en: `The value of ${name} is not valid: ${String(value)}.` },
        { ar: 'المطلوب: عدد موجب بوحدة px (حجم نص السياق وحجم عنوانه).', en: 'Expected: a positive number of CSS px (the context\'s text size and its title size).' },
      )
    }
  }
  const ratio = titleSizePx / fontSizePx
  const step = (n: number): number => Math.round(titleSizePx * ratio ** n)
  return { sm: step(0), md: step(1), lg: step(2), xl: step(3) }
}

interface LeadingValues {
  readonly control: number
  readonly heading: number
  readonly body: number
  readonly vocalised: number
  readonly latinControl: number
  readonly latinBody: number
}

function leadingValues(font: FontRef): LeadingValues {
  const arabic = leadingFor(font)
  const latin = latinLeadingFor(font)
  return {
    ...arabic,
    // A family without Latin letters hands Latin text to an unknown fallback: keep the Arabic values.
    latinControl: latin === null ? arabic.control : latin.control,
    latinBody: latin === null ? arabic.body : Math.max(latin.body, LATIN_BODY_CONVENTION),
  }
}

const LEADING_PATHS = {
  control: 'typography.leading.control',
  heading: 'typography.leading.heading',
  body: 'typography.leading.body',
  vocalised: 'typography.leading.vocalised',
  latinControl: 'typography.leading.latin-control',
  latinBody: 'typography.leading.latin-body',
} as const satisfies Record<keyof LeadingValues, string>

function leadingTokens(font: FontRef, overridableBy: readonly 'visual-system'[]): TokenDefinition[] {
  const values = leadingValues(font)
  return (Object.keys(LEADING_PATHS) as (keyof LeadingValues)[]).map((key) => ({ path: LEADING_PATHS[key], type: 'number', value: values[key], overridableBy: [...overridableBy] }))
}

/**
 * The proposed semantic typography tokens, with line heights derived for `font` (default: the foundation's
 * default family). Compose it after the foundation's semantic layer: `typography.heading.sm-size` aliases
 * `control.title-size`.
 */
export function typographyTokenLayer(font: FontRef = DEFAULT_TYPOGRAPHY_FAMILY): TokenLayer<'semantic'> {
  const scale = headingScale(15, 18)
  return {
    id: 'hz-typography-proposal',
    type: 'semantic',
    tokens: [
      ...leadingTokens(font, VISUAL),
      // Arabic never takes letter spacing: no layer may override it.
      { path: 'typography.letter-spacing.arabic', type: 'dimension', value: em(0), overridableBy: [] },
      { path: 'typography.letter-spacing.latin', type: 'dimension', value: em(0), overridableBy: [...VISUAL] },
      { path: 'typography.word-spacing.arabic', type: 'dimension', value: em(0), overridableBy: [...VISUAL] },
      { path: 'typography.weight.body', type: 'font-weight', value: 400, overridableBy: [...VISUAL] },
      { path: 'typography.weight.heading', type: 'font-weight', value: 700, overridableBy: [...VISUAL] },
      { path: 'typography.heading.sm-size', type: 'dimension', value: { $ref: 'control.title-size' }, overridableBy: [...CONTEXT] },
      { path: 'typography.heading.md-size', type: 'dimension', value: px(scale.md), overridableBy: [...CONTEXT] },
      { path: 'typography.heading.lg-size', type: 'dimension', value: px(scale.lg), overridableBy: [...CONTEXT] },
      { path: 'typography.heading.xl-size', type: 'dimension', value: px(scale.xl), overridableBy: [...CONTEXT] },
    ],
  }
}

/** The proposal for the default family. */
export const typographyProposalLayer: TokenLayer<'semantic'> = typographyTokenLayer()

/**
 * What a visual-system layer must add when it changes `typography.family.ui` to another family: the six leading
 * tokens recomputed for that family. Without them the line heights of the default family stay in force and the
 * new family can clip.
 *
 *   { id: 'visual-editorial', type: 'visual-system', tokens: [...existing, ...typographyVisualSystemOverrides('Noto Naskh Arabic')] }
 */
export function typographyVisualSystemOverrides(font: FontRef): TokenDefinition[] {
  return leadingTokens(font, [])
}

/**
 * What a context layer must add when it changes `control.font-size` and `control.title-size`: the three literal
 * heading sizes recomputed from that context's own ratio (`sm` follows `control.title-size` by alias).
 */
export function typographyContextOverrides(fontSizePx: number, titleSizePx: number): TokenDefinition[] {
  const scale = headingScale(fontSizePx, titleSizePx)
  return [
    { path: 'typography.heading.md-size', type: 'dimension', value: px(scale.md), overridableBy: [] },
    { path: 'typography.heading.lg-size', type: 'dimension', value: px(scale.lg), overridableBy: [] },
    { path: 'typography.heading.xl-size', type: 'dimension', value: px(scale.xl), overridableBy: [] },
  ]
}

export interface TokenBasis {
  /**
   * derived     computed from the metrics table by the named function
   * rule        a property of the Arabic script; not open to design choice
   * convention  a choice that follows an existing value or an external reference and needs the owner's sign-off
   */
  readonly kind: 'derived' | 'rule' | 'convention'
  readonly from: string
}

/** Where each proposed token's value comes from. Every token of the proposal layer has an entry (checked by a test). */
export const TYPOGRAPHY_TOKEN_BASIS: Readonly<Record<string, TokenBasis>> = {
  'typography.leading.control': { kind: 'derived', from: "leadingFor(family).control = safeLineHeight(family, { lines: 'single' }): containment of unvocalised text and the family's Latin in one clipping line box" },
  'typography.leading.heading': { kind: 'derived', from: "leadingFor(family).heading = safeLineHeight(family, { lines: 'multi' }): stacking of unvocalised text over the measured weights" },
  'typography.leading.body': { kind: 'derived', from: "leadingFor(family).body = safeLineHeight(family, { lines: 'multi', tashkeel: 'sparse' }): one of two facing lines carries a single mark" },
  'typography.leading.vocalised': { kind: 'derived', from: "leadingFor(family).vocalised = safeLineHeight(family, { lines: 'multi', tashkeel: true }): stacking of fully vocalised text" },
  'typography.leading.latin-control': { kind: 'derived', from: "latinLeadingFor(family).control: containment of the family's own Basic Latin; only for blocks that hold no Arabic" },
  'typography.leading.latin-body': { kind: 'convention', from: 'max(latinLeadingFor(family).body, 1.5): the metric bound is a collision floor near 1.0; 1.5 is the line spacing of WCAG 2.2 SC 1.4.12' },
  'typography.letter-spacing.arabic': { kind: 'rule', from: 'Arabic letters join; letter spacing is zero and no layer may override it' },
  'typography.letter-spacing.latin': { kind: 'convention', from: 'zero by default; a visual system may track Latin capitals' },
  'typography.word-spacing.arabic': { kind: 'rule', from: 'zero by default and never negative: the word space is the only separator between Arabic words' },
  'typography.weight.body': { kind: 'convention', from: 'regular (400); must be a weight the family has, which a test checks for the three shipped families' },
  'typography.weight.heading': { kind: 'convention', from: 'bold (700); must be a weight the family has, which a test checks for the three shipped families' },
  'typography.heading.sm-size': { kind: 'convention', from: 'alias of control.title-size, so it follows every context' },
  'typography.heading.md-size': { kind: 'convention', from: 'headingScale(control.font-size, control.title-size).md: the ratio the context already uses, one step up' },
  'typography.heading.lg-size': { kind: 'convention', from: 'headingScale(...).lg: two steps up' },
  'typography.heading.xl-size': { kind: 'convention', from: 'headingScale(...).xl: three steps up' },
}
