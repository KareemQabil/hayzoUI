/**
 * Pure colour maths for the token engine: parsing, WCAG 2.x relative luminance and contrast, alpha compositing,
 * mixing, and the two helpers a theme needs — pick a readable on-colour, and move a colour until it is readable.
 *
 * No DOM, no `Intl`, no dependencies. Colours are the engine's own subset: hex (#RGB, #RGBA, #RRGGBB, #RRGGBBAA),
 * `black`, `white` and `transparent`. Anything else (system colours, `currentColor`) has no computable value and is
 * reported as `null` / a coded error — it is never guessed.
 */

export interface Rgba {
  /** 0–255 */
  readonly r: number
  /** 0–255 */
  readonly g: number
  /** 0–255 */
  readonly b: number
  /** 0–1 */
  readonly a: number
}

export type ColorErrorCode = 'INVALID_COLOR' | 'TRANSLUCENT_BACKGROUND' | 'INVALID_RATIO' | 'NO_CANDIDATES'

/** A colour problem with a stable code and a message that says how to fix it. */
export class ColorError extends Error {
  readonly code: ColorErrorCode
  readonly received: unknown
  constructor(code: ColorErrorCode, message: string, received?: unknown) {
    super(message)
    this.name = 'ColorError'
    this.code = code
    this.received = received
  }
}

/** WCAG 2.2 minimum ratios. `text` = SC 1.4.3 body text, `large` = 1.4.3 large text, `ui` = 1.4.11 non-text. */
export const CONTRAST_MINIMUM = Object.freeze({ text: 4.5, large: 3, ui: 3 } as const)
/** The stricter targets used by `contrast: 'more'` (SC 1.4.6 for text; 4.5 for large text and boundaries). */
export const CONTRAST_ENHANCED = Object.freeze({ text: 7, large: 4.5, ui: 4.5 } as const)
export type ContrastUse = keyof typeof CONTRAST_MINIMUM

const HEX = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i
const KEYWORDS: Readonly<Record<string, Rgba>> = Object.freeze({
  black: { r: 0, g: 0, b: 0, a: 1 },
  white: { r: 255, g: 255, b: 255, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 },
})

/** Parses a colour of the engine's subset. Returns `null` for anything without a computable value. */
export function parseColor(input: unknown): Rgba | null {
  if (typeof input !== 'string') return null
  const text = input.trim().toLowerCase()
  const keyword = KEYWORDS[text]
  if (keyword) return keyword
  if (!HEX.test(text)) return null
  const digits = text.slice(1)
  const full = digits.length <= 4 ? [...digits].map((d) => d + d).join('') : digits
  const channel = (index: number) => parseInt(full.slice(index, index + 2), 16)
  return { r: channel(0), g: channel(2), b: channel(4), a: full.length === 8 ? channel(6) / 255 : 1 }
}

function need(input: string | Rgba): Rgba {
  if (typeof input !== 'string') return input
  const parsed = parseColor(input)
  if (!parsed) {
    throw new ColorError('INVALID_COLOR', `"${String(input)}" is not a computable colour. Use a hex colour (#RGB, #RRGGBB, #RRGGBBAA), black, white or transparent.`, input)
  }
  return parsed
}

const hex2 = (value: number) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, '0').toUpperCase()

/** Serialises to upper-case hex; the alpha pair is written only when the colour is not opaque. */
export function toHex(color: string | Rgba): string {
  const c = need(color)
  const alpha = Math.round(c.a * 255)
  return `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}${alpha >= 255 ? '' : hex2(alpha)}`
}

/** Source-over compositing of `foreground` on an opaque `background`. The result is opaque. */
export function compositeOver(foreground: string | Rgba, background: string | Rgba): Rgba {
  const f = need(foreground)
  const b = need(background)
  if (b.a < 1) {
    throw new ColorError('TRANSLUCENT_BACKGROUND', 'The background of a composite must be opaque. Composite it over the surface behind it first.', background)
  }
  const mix = (top: number, under: number) => top * f.a + under * (1 - f.a)
  return { r: mix(f.r, b.r), g: mix(f.g, b.g), b: mix(f.b, b.b), a: 1 }
}

/** WCAG 2.x relative luminance of an opaque sRGB colour (0 = black, 1 = white). Alpha is ignored. */
export function relativeLuminance(color: string | Rgba): number {
  const c = need(color)
  const linear = (channel: number) => {
    const s = channel / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b)
}

/**
 * WCAG 2.x contrast ratio between a foreground and the opaque background it is painted on (1–21).
 * A translucent foreground is composited over the background first; a translucent background is an error.
 *
 *   contrastRatio('#FFFFFF', '#2457A6')  // 7.02…
 */
export function contrastRatio(foreground: string | Rgba, background: string | Rgba): number {
  const b = need(background)
  if (b.a < 1) {
    throw new ColorError('TRANSLUCENT_BACKGROUND', 'Contrast needs an opaque background. Composite the background over the surface behind it first (compositeOver).', background)
  }
  const f = compositeOver(foreground, b)
  const lf = relativeLuminance(f)
  const lb = relativeLuminance(b)
  return (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05)
}

/** True when the pair meets the WCAG 2.2 minimum for its use (`text` 4.5, `large` 3, `ui` 3) or the given ratio. */
export function meetsContrast(foreground: string | Rgba, background: string | Rgba, use: ContrastUse | number = 'text'): boolean {
  const minimum = typeof use === 'number' ? use : CONTRAST_MINIMUM[use]
  return contrastRatio(foreground, background) >= minimum
}

/** Linear sRGB-channel mix: `weight` 0 returns `from`, 1 returns `to`. Alpha is mixed too. */
export function mixColors(from: string | Rgba, to: string | Rgba, weight: number): Rgba {
  const a = need(from)
  const b = need(to)
  const w = Math.min(1, Math.max(0, Number.isFinite(weight) ? weight : 0))
  const mix = (x: number, y: number) => x + (y - x) * w
  return { r: mix(a.r, b.r), g: mix(a.g, b.g), b: mix(a.b, b.b), a: mix(a.a, b.a) }
}

export interface OnColorChoice {
  /** Upper-case hex of the chosen candidate. */
  readonly color: string
  /** The lowest ratio of the candidate across all backgrounds. */
  readonly ratio: number
  /** False when no candidate reached `minimum` on every background; `color` is then the best available. */
  readonly meets: boolean
}

/**
 * Picks the candidate that reads best on every given background (highest worst-case ratio).
 * With the default candidates (white and near-black ink) one of them always reaches 4.5:1 on a single background.
 */
export function pickOnColor(
  backgrounds: string | Rgba | readonly (string | Rgba)[],
  options: { candidates?: readonly string[]; minimum?: number } = {},
): OnColorChoice {
  const list = (Array.isArray(backgrounds) ? backgrounds : [backgrounds]) as readonly (string | Rgba)[]
  const candidates = options.candidates ?? ['#FFFFFF', '#000000']
  const minimum = options.minimum ?? CONTRAST_MINIMUM.text
  if (list.length === 0 || candidates.length === 0) {
    throw new ColorError('NO_CANDIDATES', 'pickOnColor needs at least one background and one candidate colour.')
  }
  let best: OnColorChoice | undefined
  for (const candidate of candidates) {
    const ratio = Math.min(...list.map((background) => contrastRatio(candidate, background)))
    if (!best || ratio > best.ratio) best = { color: toHex(candidate), ratio, meets: ratio >= minimum }
  }
  return best as OnColorChoice
}

export interface ContrastAdjustment {
  /** Upper-case hex of the adjusted colour (equal to the input when it already met the minimum). */
  readonly color: string
  /** The lowest ratio of the adjusted colour across all backgrounds. */
  readonly ratio: number
  readonly adjusted: boolean
  /** False when even pure black / white cannot reach the minimum on every background. */
  readonly meets: boolean
}

/**
 * Moves `color` towards black or white — whichever direction can work — by the smallest mix that reaches `minimum`
 * on every background. Hue is kept as far as a straight sRGB mix keeps it. Deterministic (40-step bisection).
 */
export function adjustToContrast(
  color: string | Rgba,
  backgrounds: string | Rgba | readonly (string | Rgba)[],
  minimum: number = CONTRAST_MINIMUM.text,
): ContrastAdjustment {
  if (!Number.isFinite(minimum) || minimum < 1 || minimum > 21) {
    throw new ColorError('INVALID_RATIO', 'A contrast ratio is a number from 1 to 21.', minimum)
  }
  const list = ((Array.isArray(backgrounds) ? backgrounds : [backgrounds]) as readonly (string | Rgba)[]).map(need)
  if (list.length === 0) throw new ColorError('NO_CANDIDATES', 'adjustToContrast needs at least one background.')
  const start = { ...need(color), a: 1 }
  const worst = (candidate: Rgba) => Math.min(...list.map((background) => contrastRatio(candidate, background)))
  const current = worst(start)
  if (current >= minimum) return { color: toHex(start), ratio: current, adjusted: false, meets: true }

  const ends = [KEYWORDS.black as Rgba, KEYWORDS.white as Rgba]
    .map((end) => ({ end, ratio: worst(end) }))
    .sort((left, right) => right.ratio - left.ratio)
  const target = ends[0]
  if (!target) throw new ColorError('NO_CANDIDATES', 'adjustToContrast needs at least one background.')
  if (target.ratio < minimum) return { color: toHex(target.end), ratio: target.ratio, adjusted: true, meets: false }

  // Invariant: `high` always satisfies the minimum (the end itself does), so the result is valid even where the
  // worst-case ratio is not monotonic along the mix (backgrounds on both sides of the colour).
  let low = 0
  let high = 1
  for (let step = 0; step < 40; step += 1) {
    const middle = (low + high) / 2
    if (worst(mixColors(start, target.end, middle)) >= minimum) high = middle
    else low = middle
  }
  // Round to an 8-bit colour, then step further if rounding lost the last fraction.
  let weight = high
  let result = need(toHex(mixColors(start, target.end, weight)))
  for (let guard = 0; guard < 16 && worst(result) < minimum; guard += 1) {
    weight = Math.min(1, weight + 1 / 255)
    result = need(toHex(mixColors(start, target.end, weight)))
  }
  const ratio = worst(result)
  return { color: toHex(result), ratio, adjusted: true, meets: ratio >= minimum }
}
