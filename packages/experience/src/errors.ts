/**
 * Errors and issues of `@hayzo/experience`.
 *
 * Everything that can go wrong carries a stable code, what is wrong and how to fix it, in English and Arabic.
 * The Arabic wording has not been reviewed by a native editor yet (see the package README).
 */

/** The same sentence in both languages. */
export interface Bilingual {
  readonly en: string
  readonly ar: string
}

/** What is wrong, then how to fix it. */
export interface Explained {
  readonly message: string
  readonly fix: string
}

/** One finding of a validator: where, what, and the fix. */
export interface Issue<Code extends string = string> {
  readonly code: Code
  /** Dot path into the checked value, for example `information[2].summarises[0]`. */
  readonly path: string
  /** What is wrong, in English. */
  readonly message: string
  /** How to fix it, in English. */
  readonly fix: string
  /** The same explanation in Arabic. */
  readonly ar: Explained
}

export type ExperienceErrorCode = 'invalid-task' | 'invalid-situation' | 'invalid-grammar' | 'unknown-grammar'

export class ExperienceError extends Error {
  readonly code: ExperienceErrorCode
  /** How to fix it, in English. `message` holds what is wrong followed by this fix. */
  readonly fix: string
  readonly en: Explained
  readonly ar: Explained
  /** Every finding behind this error; never empty. */
  readonly issues: readonly Issue[]

  constructor(code: ExperienceErrorCode, issues: readonly Issue[], en: Explained, ar: Explained) {
    super(`[@hayzo/experience:${code}] ${en.message} ${en.fix}`)
    this.name = 'ExperienceError'
    this.code = code
    this.fix = en.fix
    this.en = en
    this.ar = ar
    this.issues = issues
  }
}

/** Fills `{name}` placeholders. Values are shown as given; callers quote where it helps. */
export function fill(template: string, params: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : whole))
}

/** Wraps a Latin identifier so it cannot reorder the Arabic sentence around it (U+2068 FSI … U+2069 PDI). */
export function isolate(text: string | number): string {
  return `\u2068${text}\u2069`
}

/** Characters an author cannot see in a message: controls, soft hyphen, zero-width and bidi format characters. */
const INVISIBLE = /[\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g
const SHOWN_LENGTH = 120

/**
 * A value as an author can read it inside a message. Strings are quoted, their invisible and direction-changing
 * characters are spelled as `\uXXXX` escapes (so a zero-width space in an id shows up, and an override cannot
 * reorder the sentence), and very long text is cut with its length stated. The value itself is never changed.
 */
export function show(value: unknown): string {
  if (typeof value === 'string') {
    const cut = value.length > SHOWN_LENGTH
    const quoted = JSON.stringify(cut ? value.slice(0, SHOWN_LENGTH) : value).replace(INVISIBLE, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
    return cut ? `${quoted}… (${value.length} characters)` : quoted
  }
  if (Array.isArray(value)) return 'an array'
  if (typeof value === 'object' && value !== null) return 'an object'
  return String(value)
}

/** Deep-freezes plain data (objects and arrays) in place and returns it. */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key])
  }
  return value
}
