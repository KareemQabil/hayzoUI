// Direction of a piece of text from its content. Pure.
import { AL, bidiClassId, L, R } from '../bidi/data'
import { dominantDir } from '../bidi-runs'
import { invalidStrategy } from './errors'

export type TextDirection = 'rtl' | 'ltr'

/**
 * - `dominant` (default): every word votes with its script and a tie goes to RTL — the rule `scriptRuns` uses, so
 *   `detectDirection(text)` is always `scriptRuns(text).dir`. «Sara حداد» and «API هي واجهة» are RTL.
 * - `first-strong`: the first character with a strong direction decides, which is what `dir="auto"` does in a
 *   browser. «Sara حداد» is LTR. Use it when the answer must agree with the platform or cannot wait for the
 *   whole text (see `createStreamDirection`).
 */
export type DirectionStrategy = 'dominant' | 'first-strong'

export interface DetectDirectionOptions {
  strategy?: DirectionStrategy
}

/** 'rtl', 'ltr' or null for a code point: its strong bidi class (L, R, AL). Digits and punctuation are not strong. */
export function strongDirection(cp: number): TextDirection | null {
  if (cp < 0x80) return (cp >= 0x61 && cp <= 0x7a) || (cp >= 0x41 && cp <= 0x5a) ? 'ltr' : null
  const cls = bidiClassId(cp)
  if (cls === L) return 'ltr'
  if (cls === R || cls === AL) return 'rtl'
  return null
}

/** Direction of the first strong character, or null when there is none. */
export function firstStrongDirection(text: string): TextDirection | null {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code < 0x80) {
      if ((code >= 0x61 && code <= 0x7a) || (code >= 0x41 && code <= 0x5a)) return 'ltr'
      continue
    }
    const cp = code >= 0xd800 && code <= 0xdbff ? (text.codePointAt(i) as number) : code
    if (cp > 0xffff) i++
    const d = strongDirection(cp)
    if (d) return d
  }
  return null
}

/**
 * Direction of free text from its content: 'rtl', 'ltr', or null when it has no letters (digits, punctuation,
 * emoji), in which case the text should inherit its direction.
 */
export function detectDirection(text: string, options: DetectDirectionOptions = {}): TextDirection | null {
  const strategy = options.strategy ?? 'dominant'
  if (strategy === 'dominant') return dominantDir(text)
  if (strategy === 'first-strong') return firstStrongDirection(text)
  throw invalidStrategy('detectDirection', strategy)
}

/** The value for a `dir` attribute: the direction when it is known, 'auto' otherwise. */
export function dirAttribute(direction: TextDirection | 'undetermined' | null | undefined): 'rtl' | 'ltr' | 'auto' {
  return direction === 'rtl' || direction === 'ltr' ? direction : 'auto'
}
