/**
 * Bring-your-own brand.
 *
 *   const acme = defineBrand({ id: 'acme', accent: '#E4002B' })
 *
 * One accent colour in, four validated theme layers out: light, dark, and the `contrast: 'more'` variant of each.
 * Everything a brand may change is a colour; everything it does not state is derived:
 *
 *   action.primary        the accent, moved towards black (light) or white (dark) only as far as needed to read as
 *                         TEXT on every surface of that appearance (4.5:1; 7:1 for `contrast: 'more'`). The accent
 *                         is also a label colour (outline buttons, sort marks), so a fill-only contrast is not enough.
 *   action.primary-hover  one step further from the surface.
 *   action.on-primary     white or ink, whichever reads on both the accent and its hover — computed, never assumed.
 *   action.primary-soft   the accent washed into the canvas (selected rows, hover tints).
 *   focus.ring            the accent.
 *   status.* (optional)   the same derivation for a brand's own danger colour.
 *   neutrals (optional)   the neutral roles tinted towards `neutral`, then re-checked against the same minimums.
 *
 * `report` states, per appearance, what was asked, what was produced and whether it had to move. `strict: true`
 * turns a moved accent into an error instead (with the nearest passing colour in the fix).
 *
 * Pure and deterministic: same input, same layers. No DOM, no clock.
 */
import type { TokenDefinition, TokenLayer } from '@hayzo/tokens'
import type { BrandThemeDefinition } from '@hayzo/tokens/foundations'
import { CONTRAST_ENHANCED, CONTRAST_MINIMUM, adjustToContrast, contrastRatio, mixColors, parseColor, pickOnColor, toHex } from '@hayzo/tokens/color'
import { APPEARANCES, CONTRASTS, CONTRAST_MORE_ROLES, NEUTRAL_ROLES, type Appearance } from './appearance'

export const BRAND_VERSION = '0.1.0'
/** Lowercase kebab-case, at most 40 characters: it becomes part of engine layer ids (`brand-<id>-dark-contrast-more`). */
const BRAND_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
/**
 * Ids a brand cannot take. A style key appends the appearance, the brand id and the contrast level as plain words
 * (`… · dark`, `… · acme`, `… · contrast-more`), so a brand called `dark` in the light appearance would get the key
 * of the default brand in the dark appearance — one key, two sets of variables, and one stylesheet selector for both.
 */
export const RESERVED_BRAND_IDS: readonly string[] = [...APPEARANCES, ...CONTRASTS.map((level) => `contrast-${level}`)]

export type BrandIssueCode = 'invalid-brand' | 'invalid-id' | 'invalid-color' | 'accent-contrast' | 'contrast-unreachable'

export interface BrandIssue {
  readonly code: BrandIssueCode
  readonly path: string
  /** What is wrong. */
  readonly message: string
  /** How to fix it. */
  readonly fix: string
  /** The same, in Arabic. */
  readonly ar: string
  readonly received?: unknown
}

/** Thrown by `defineBrand` for an invalid brand. `issues` lists every problem; `code` is the first one. */
export class BrandError extends Error {
  readonly code: BrandIssueCode
  readonly issues: readonly BrandIssue[]
  constructor(issues: readonly BrandIssue[]) {
    const first = issues[0]
    super(`Invalid brand: ${issues.map((issue) => `[${issue.code}] ${issue.path}: ${issue.message} ${issue.fix}`).join(' | ')}`)
    this.name = 'BrandError'
    this.code = first ? first.code : 'invalid-brand'
    this.issues = issues
  }
}

/** A colour for both appearances, or one per appearance. */
export type BrandColor = string | { readonly light: string; readonly dark: string }

export interface BrandInput {
  /** Lowercase kebab-case id, e.g. `acme` or `nile-green`. */
  readonly id: string
  /** Display name. Defaults to the id. */
  readonly name?: string
  /** The brand's primary colour. */
  readonly accent: BrandColor
  /** Optional: the brand's own error colour. Defaults to the system red. */
  readonly danger?: BrandColor
  /** Optional: a colour the neutrals (text, surfaces, borders) are tinted towards. */
  readonly neutral?: string
  /** Reject an accent or danger colour that would have to be moved to meet contrast, instead of moving it. */
  readonly strict?: boolean
  /** Exact asset version. Defaults to the catalogue version. */
  readonly version?: string
}

export interface BrandColorReport {
  /** Semantic token path, e.g. `color.action.primary`. */
  readonly role: string
  /** The colour the brand asked for, or null when the role is derived. */
  readonly requested: string | null
  readonly value: string
  /** True when `value` differs from `requested` because the requested colour did not meet `minimum`. */
  readonly adjusted: boolean
  /** Worst-case contrast of `value` in the use the role was checked for. */
  readonly ratio: number
  readonly minimum: number
}

export interface BrandDefinition {
  readonly id: string
  readonly name: string
  readonly version: string
  /** The style asset the experience plan selects (`brand-theme`, exact version). */
  readonly asset: BrandThemeDefinition
  /** One theme layer per supported appearance. A brand without a `dark` layer is rejected for dark selections. */
  readonly layers: Readonly<Partial<Record<Appearance, TokenLayer>>>
  /** The `contrast: 'more'` layer per appearance, applied after the neutral high-contrast layer. */
  readonly contrastLayers: Readonly<Partial<Record<Appearance, TokenLayer>>>
  /** What was asked and what was produced. Absent on hand-written brands. */
  readonly report?: Readonly<Partial<Record<Appearance, readonly BrandColorReport[]>>>
}

export type BrandValidation = { readonly ok: true; readonly brand: BrandDefinition } | { readonly ok: false; readonly issues: readonly BrandIssue[] }

const INK: Readonly<Record<Appearance, string>> = { light: '#161C2A', dark: '#0F131C' }
const TEXT_SURFACES = ['color.surface.canvas', 'color.surface.raised', 'color.surface.sunken', 'color.surface.hover'] as const
const STATUS_SURFACES = ['color.status.danger-soft', 'color.status.info-soft', 'color.status.success-soft', 'color.status.warning-soft'] as const
const PAGE = ['color.surface.canvas', 'color.surface.raised'] as const

type Roles = Record<string, string>
type Level = 'normal' | 'more'

const pick = (roles: Readonly<Roles>, paths: readonly string[]): string[] => paths.map((path) => roles[path]).filter((value): value is string => value !== undefined)

function colorOf(value: BrandColor, appearance: Appearance): string {
  return typeof value === 'string' ? value : value[appearance]
}

function validateColor(value: unknown, path: string, issues: BrandIssue[]): void {
  const check = (candidate: unknown, at: string) => {
    const parsed = parseColor(candidate)
    // `parseColor` also reads the keywords black / white / transparent; a brand colour is a hex colour, as the fix says.
    if (!parsed || parsed.a < 1 || typeof candidate !== 'string' || !candidate.trim().startsWith('#')) {
      issues.push({
        code: 'invalid-color',
        path: at,
        message: `${JSON.stringify(candidate)} is not an opaque hex colour.`,
        fix: 'Use #RRGGBB (or #RGB), for example "#2457A6". Transparency, named colours and rgb() are not accepted for brand colours.',
        ar: 'اللون ليس بصيغة ست عشرية معتمة. استخدم ‎#RRGGBB‎ مثل ‎#2457A6‎؛ الشفافية وأسماء الألوان و‎rgb()‎ غير مقبولة لألوان العلامة.',
        received: candidate,
      })
    }
  }
  if (typeof value === 'string') check(value, path)
  else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>
    for (const appearance of APPEARANCES) check(record[appearance], `${path}.${appearance}`)
    for (const key of Object.keys(record)) {
      if (!APPEARANCES.some((appearance) => appearance === key)) check(undefined, `${path}.${key}`)
    }
  } else check(value, path)
}

/** Neutral roles for one appearance and contrast level, optionally tinted, with text and boundaries re-checked. */
function neutralRoles(appearance: Appearance, level: Level, tint: string | undefined): Roles {
  const roles: Roles = { ...NEUTRAL_ROLES[appearance], ...(level === 'more' ? CONTRAST_MORE_ROLES[appearance] : {}) }
  if (tint === undefined) return roles
  const minimum = level === 'more' ? CONTRAST_ENHANCED : CONTRAST_MINIMUM
  const tinted = (path: string, weight: number) => {
    const current = roles[path]
    if (current !== undefined) roles[path] = toHex(mixColors(current, tint, weight))
  }
  for (const path of ['color.surface.canvas', 'color.surface.raised', 'color.surface.sunken', 'color.surface.hover']) tinted(path, 0.04)
  for (const path of ['color.surface.inverse', 'color.text.inverse']) tinted(path, 0.04)
  for (const path of ['color.text.primary', 'color.text.secondary', 'color.text.placeholder']) tinted(path, 0.08)
  for (const path of ['color.border.default', 'color.border.strong']) tinted(path, 0.1)
  // Tinting moves contrast; put every role back above its minimum against the tinted surfaces.
  const surfaces = pick(roles, TEXT_SURFACES)
  const fix = (path: string, backgrounds: readonly string[], ratio: number) => {
    const current = roles[path]
    if (current !== undefined && backgrounds.length > 0) roles[path] = adjustToContrast(current, backgrounds, ratio).color
  }
  for (const path of ['color.text.primary', 'color.text.secondary']) fix(path, [...surfaces, ...pick(roles, STATUS_SURFACES)], minimum.text)
  fix('color.text.placeholder', surfaces, minimum.text)
  // The status colours are not tinted, but the surfaces under them are.
  for (const path of ['color.status.danger', 'color.status.info', 'color.status.success', 'color.status.warning']) fix(path, surfaces, minimum.text)
  fix('color.border.strong', pick(roles, PAGE), minimum.ui)
  if (level === 'more') fix('color.border.default', pick(roles, PAGE), CONTRAST_MINIMUM.ui)
  fix('color.text.inverse', pick(roles, ['color.surface.inverse']), minimum.text)
  return roles
}

interface Derived {
  readonly colors: Roles
  readonly report: BrandColorReport[]
  readonly unreachable: string[]
}

/** The accent-like derivation shared by `accent` and `danger`. */
function deriveFill(
  requested: string,
  appearance: Appearance,
  surfaces: readonly string[],
  textMinimum: number,
  paths: { fill: string; hover: string; on: string; soft?: string },
  canvas: string,
  /** What is written on the soft tint. */
  readers: readonly string[],
): Derived {
  const colors: Roles = {}
  const report: BrandColorReport[] = []
  const unreachable: string[] = []
  const base = toHex(requested)

  // The soft tint is fixed from the requested hue first, so the fill is adjusted against a known set of surfaces.
  let soft: string | undefined
  if (paths.soft) {
    let weight = appearance === 'light' ? 0.9 : 0.8
    soft = toHex(mixColors(base, canvas, weight))
    for (let step = 0; step < 10 && readers.some((reader) => contrastRatio(reader, soft!) < textMinimum); step += 1) {
      weight = Math.min(1, weight + 0.02)
      soft = toHex(mixColors(base, canvas, weight))
    }
  }
  const against = soft ? [...surfaces, soft] : [...surfaces]
  const fill = adjustToContrast(base, against, textMinimum)
  if (!fill.meets) unreachable.push(paths.fill)
  colors[paths.fill] = fill.color
  report.push({ role: paths.fill, requested: base, value: fill.color, adjusted: fill.adjusted, ratio: fill.ratio, minimum: textMinimum })

  const hover = toHex(mixColors(fill.color, appearance === 'light' ? '#000000' : '#FFFFFF', appearance === 'light' ? 0.18 : 0.22))
  colors[paths.hover] = hover
  report.push({ role: paths.hover, requested: null, value: hover, adjusted: false, ratio: Math.min(...surfaces.map((surface) => contrastRatio(hover, surface))), minimum: CONTRAST_MINIMUM.ui })

  const on = pickOnColor([fill.color, hover], { candidates: ['#FFFFFF', INK[appearance]], minimum: textMinimum })
  if (!on.meets) unreachable.push(paths.on)
  colors[paths.on] = on.color
  report.push({ role: paths.on, requested: null, value: on.color, adjusted: false, ratio: on.ratio, minimum: textMinimum })

  if (paths.soft && soft) {
    colors[paths.soft] = soft
    report.push({ role: paths.soft, requested: null, value: soft, adjusted: false, ratio: Math.min(...readers.map((reader) => contrastRatio(reader, soft!))), minimum: textMinimum })
  }
  return { colors, report, unreachable }
}

function buildTheme(input: BrandInput, appearance: Appearance, level: Level): Derived {
  const minimum = level === 'more' ? CONTRAST_ENHANCED : CONTRAST_MINIMUM
  const neutrals = neutralRoles(appearance, level, input.neutral)
  const surfaces = pick(neutrals, TEXT_SURFACES)
  const canvas = neutrals['color.surface.canvas'] ?? '#FFFFFF'
  const text = pick(neutrals, ['color.text.primary', 'color.text.secondary'])
  const colors: Roles = {}
  const report: BrandColorReport[] = []
  const unreachable: string[] = []

  // A tinted neutral scale is part of the brand layer; an untinted one already comes from the appearance layers.
  if (input.neutral !== undefined) {
    const untinted = neutralRoles(appearance, level, undefined)
    for (const [path, value] of Object.entries(neutrals)) {
      if (/^color\.(text|surface|border)\./.test(path) || (path.startsWith('color.status.') && value !== untinted[path])) colors[path] = value
    }
  }

  const danger = input.danger === undefined ? null : deriveFill(colorOf(input.danger, appearance), appearance, surfaces, minimum.text, {
    fill: 'color.status.danger', hover: 'color.status.danger-hover', on: 'color.status.on-danger', soft: 'color.status.danger-soft',
  }, canvas, text)
  // A selected row is the accent's tint, and an error can be written in it.
  const accent = deriveFill(colorOf(input.accent, appearance), appearance, surfaces, minimum.text, {
    fill: 'color.action.primary', hover: 'color.action.primary-hover', on: 'color.action.on-primary', soft: 'color.action.primary-soft',
  }, canvas, [...text, ...pick({ ...neutrals, ...danger?.colors }, ['color.status.danger'])])
  colors['color.focus.ring'] = accent.colors['color.action.primary'] ?? canvas
  for (const derived of [accent, ...(danger ? [danger] : [])]) {
    Object.assign(colors, derived.colors)
    report.push(...derived.report)
    unreachable.push(...derived.unreachable)
  }
  return { colors, report, unreachable }
}

const layer = (id: string, colors: Readonly<Roles>): TokenLayer => ({
  id,
  type: 'theme',
  tokens: Object.keys(colors).sort().map((path): TokenDefinition => ({ path, type: 'color', value: colors[path] as string, overridableBy: [] })),
})

/** Engine layer ids of a brand: `brand-<id>`, `brand-<id>-dark`, and the `-contrast-more` variant of each. */
export function brandLayerId(id: string, appearance: Appearance, level: Level = 'normal'): string {
  return `brand-${id}${appearance === 'dark' ? '-dark' : ''}${level === 'more' ? '-contrast-more' : ''}`
}

/** The style asset for a brand with the given layers. Hand-written brands use this to stay consistent with `defineBrand`. */
export function brandAsset(id: string, name: string, appearances: readonly Appearance[], version: string = BRAND_VERSION): BrandThemeDefinition {
  return { schemaVersion: 1, kind: 'brand-theme', id, version, name, tokenLayers: [{ id: `brand.${id}`, version }], appearanceModes: [...appearances] }
}

/** Validates a brand and builds its layers without throwing. `defineBrand` is the short form. */
export function validateBrand(input: BrandInput): BrandValidation {
  const issues: BrandIssue[] = []
  if (typeof input !== 'object' || input === null) {
    return { ok: false, issues: [{ code: 'invalid-brand', path: 'brand', message: 'A brand is an object.', fix: 'Call defineBrand({ id: "acme", accent: "#E4002B" }).', ar: 'العلامة يجب أن تكون كائنًا: ‎defineBrand({ id: "acme", accent: "#E4002B" })‎.', received: input }] }
  }
  if (typeof input.id !== 'string' || !BRAND_ID.test(input.id) || input.id.length > 40) {
    issues.push({
      code: 'invalid-id',
      path: 'brand.id',
      message: `${JSON.stringify(input.id)} is not a valid brand id.`,
      fix: 'Use lowercase letters, digits and single hyphens, starting with a letter, at most 40 characters — for example "acme" or "nile-green".',
      ar: 'معرّف العلامة غير صالح. استخدم حروفًا لاتينية صغيرة وأرقامًا وشرطات مفردة، يبدأ بحرف ولا يزيد على ٤٠ حرفًا، مثل ‎acme‎.',
      received: input.id,
    })
  } else if (RESERVED_BRAND_IDS.includes(input.id)) {
    issues.push({
      code: 'invalid-id',
      path: 'brand.id',
      message: `"${input.id}" is reserved: a style key uses that word for the appearance or the contrast level, so a brand with this id would share a key with another style.`,
      fix: `Choose another id, for example "${input.id}-brand". Reserved: ${RESERVED_BRAND_IDS.join(', ')}.`,
      ar: `المعرّف ‎${input.id}‎ محجوز لأن مفتاح النمط يستخدم الكلمة نفسها للمظهر أو لمستوى التباين. اختر معرّفًا آخر مثل ‎${input.id}-brand‎.`,
      received: input.id,
    })
  }
  if (input.name !== undefined && (typeof input.name !== 'string' || input.name.trim().length === 0)) {
    issues.push({ code: 'invalid-brand', path: 'brand.name', message: 'The brand name is empty.', fix: 'Give a non-empty name or leave it out to use the id.', ar: 'اسم العلامة فارغ. اكتب اسمًا أو احذف الحقل ليُستخدم المعرّف.', received: input.name })
  }
  if (input.version !== undefined && !/^\d+\.\d+\.\d+$/.test(String(input.version))) {
    issues.push({ code: 'invalid-brand', path: 'brand.version', message: `${JSON.stringify(input.version)} is not an exact version.`, fix: 'Use x.y.z, for example "1.0.0".', ar: 'رقم الإصدار يجب أن يكون بصيغة ‎x.y.z‎ مثل ‎1.0.0‎.', received: input.version })
  }
  validateColor(input.accent, 'brand.accent', issues)
  if (input.danger !== undefined) validateColor(input.danger, 'brand.danger', issues)
  if (input.neutral !== undefined) validateColor(typeof input.neutral === 'string' ? input.neutral : null, 'brand.neutral', issues)
  if (issues.length > 0) return { ok: false, issues }

  const version = input.version ?? BRAND_VERSION
  const layers: Partial<Record<Appearance, TokenLayer>> = {}
  const contrastLayers: Partial<Record<Appearance, TokenLayer>> = {}
  const report: Partial<Record<Appearance, readonly BrandColorReport[]>> = {}
  for (const appearance of APPEARANCES) {
    const normal = buildTheme(input, appearance, 'normal')
    const more = buildTheme(input, appearance, 'more')
    for (const [level, derived] of [['normal', normal], ['more', more]] as const) {
      for (const role of derived.unreachable) {
        issues.push({
          code: 'contrast-unreachable',
          path: `brand.${appearance}.${role}`,
          message: `No colour on the line from the requested colour to black or white meets the ${level === 'more' ? 'enhanced' : 'minimum'} contrast for ${role} in the ${appearance} appearance.`,
          fix: 'Choose a different neutral tint (it changes the surfaces the accent is checked against) or remove it.',
          ar: 'تعذّر الوصول إلى التباين المطلوب لهذا اللون. غيّر لون تلوين المحايدات أو احذفه.',
        })
      }
    }
    if (input.strict === true) {
      for (const entry of normal.report) {
        if (!entry.adjusted) continue
        issues.push({
          code: 'accent-contrast',
          path: `brand.${entry.role === 'color.status.danger' ? 'danger' : 'accent'}.${appearance}`,
          message: `${entry.requested} does not reach ${entry.minimum}:1 as text on the ${appearance} surfaces.`,
          fix: `Use ${entry.value} for the ${appearance} appearance (the nearest colour that passes), or remove strict to let the brand adjust it.`,
          ar: `اللون ${entry.requested} لا يحقق تباين ${entry.minimum}:1 كنص على أسطح المظهر ${appearance === 'light' ? 'الفاتح' : 'الداكن'}. استخدم ${entry.value} أو احذف ‎strict‎ ليُضبط تلقائيًا.`,
          received: entry.requested,
        })
      }
    }
    layers[appearance] = layer(brandLayerId(input.id, appearance), normal.colors)
    contrastLayers[appearance] = layer(brandLayerId(input.id, appearance, 'more'), more.colors)
    report[appearance] = normal.report
  }
  if (issues.length > 0) return { ok: false, issues }

  const name = input.name ?? input.id
  return { ok: true, brand: { id: input.id, name, version, asset: brandAsset(input.id, name, APPEARANCES, version), layers, contrastLayers, report } }
}

/**
 * Defines a brand from its colours. Throws a `BrandError` (with `code`, and `issues` that each carry a fix) when the
 * input is not a valid brand; use `validateBrand` for a result object instead.
 */
export function defineBrand(input: BrandInput): BrandDefinition {
  const result = validateBrand(input)
  if (!result.ok) throw new BrandError(result.issues)
  return result.brand
}
