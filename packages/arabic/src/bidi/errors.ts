// Errors of @hayzo/arabic/bidi: a typed code, what is wrong and how to fix it, in Arabic and English.

export type BidiErrorCode = 'bidi/invalid-direction' | 'bidi/levels-length-mismatch' | 'bidi/invalid-level'

export interface BilingualText {
  ar: string
  en: string
}

export class BidiError extends Error {
  readonly code: BidiErrorCode
  /** What is wrong, in Arabic and English. `message` is the English text followed by the fix. */
  readonly messages: BilingualText
  /** How to fix it, in Arabic and English. */
  readonly fix: BilingualText

  constructor(code: BidiErrorCode, messages: BilingualText, fix: BilingualText) {
    super(`[${code}] ${messages.en} ${fix.en}`)
    this.name = 'BidiError'
    this.code = code
    this.messages = messages
    this.fix = fix
  }
}

export type ParagraphDirection = 'ltr' | 'rtl' | 'auto'

export function assertDirection(value: unknown, parameter: string): asserts value is ParagraphDirection {
  if (value === 'ltr' || value === 'rtl' || value === 'auto') return
  throw new BidiError(
    'bidi/invalid-direction',
    {
      ar: `قيمة ${parameter} غير مقبولة: ${String(value)}.`,
      en: `${parameter} is not a direction: ${String(value)}.`,
    },
    {
      ar: "استخدم 'rtl' أو 'ltr' أو 'auto' (أول حرف قوي الاتجاه في النص، وفق UAX #9 ‏P2–P3).",
      en: "Pass 'rtl', 'ltr' or 'auto' (the first strong character decides, UAX #9 P2–P3).",
    },
  )
}
