// Errors of @hayzo/arabic/text: a typed code, what is wrong and how to fix it, in Arabic and English.

export type TextErrorCode = 'text/invalid-max' | 'text/invalid-strategy' | 'text/invalid-count' | 'text/stream-ended'

export interface BilingualText {
  ar: string
  en: string
}

export class TextError extends Error {
  readonly code: TextErrorCode
  /** What is wrong, in Arabic and English. `message` is the English text followed by the fix. */
  readonly messages: BilingualText
  /** How to fix it, in Arabic and English. */
  readonly fix: BilingualText

  constructor(code: TextErrorCode, messages: BilingualText, fix: BilingualText) {
    super(`[${code}] ${messages.en} ${fix.en}`)
    this.name = 'TextError'
    this.code = code
    this.messages = messages
    this.fix = fix
  }
}

export function invalidMax(fn: string, value: unknown): TextError {
  return new TextError(
    'text/invalid-max',
    { ar: `${fn}: الحد الأقصى ليس عددًا صحيحًا غير سالب: ${String(value)}.`, en: `${fn}: max is not a non-negative integer: ${String(value)}.` },
    { ar: 'مرّر عدد العناقيد الحرفية (graphemes) المسموح بها، مثل truncate(text, 24).', en: 'Pass the number of grapheme clusters allowed, as in truncate(text, 24).' },
  )
}

export function invalidCount(fn: string, value: unknown): TextError {
  return new TextError(
    'text/invalid-count',
    { ar: `${fn}: العدد ليس عددًا صحيحًا غير سالب: ${String(value)}.`, en: `${fn}: count is not a non-negative integer: ${String(value)}.` },
    { ar: 'مرّر عدد محارف التطويل المطلوب إدراجها، مثل insertKashida(text, 3).', en: 'Pass how many tatweel characters to insert, as in insertKashida(text, 3).' },
  )
}

export function invalidStrategy(fn: string, value: unknown): TextError {
  return new TextError(
    'text/invalid-strategy',
    { ar: `${fn}: استراتيجية غير معروفة: ${String(value)}.`, en: `${fn}: unknown strategy: ${String(value)}.` },
    {
      ar: "استخدم 'dominant' (تصويت الكلمات، وهو الافتراضي للنص المكتمل) أو 'first-strong' (ما يعطيه dir=\"auto\").",
      en: "Use 'dominant' (words vote; the default for complete text) or 'first-strong' (what dir=\"auto\" gives).",
    },
  )
}

export function streamEnded(): TextError {
  return new TextError(
    'text/stream-ended',
    { ar: 'createStreamDirection: استُدعي push بعد end.', en: 'createStreamDirection: push was called after end.' },
    { ar: 'استدعِ reset() لبدء رسالة جديدة، أو أنشئ كاشفًا جديدًا لكل رسالة.', en: 'Call reset() to start a new message, or create one detector per message.' },
  )
}
