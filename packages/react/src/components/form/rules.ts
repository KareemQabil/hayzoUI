/**
 * Ready validators. Each returns a message code of @hayzo/arabic/messages, never a sentence, and leaves an empty
 * value alone: emptiness is what `required` is for.
 */
import { normalizeDigits, stripBidiControls } from '@hayzo/arabic'
import { graphemeLength } from '@hayzo/arabic/text'
import type { FormValidator } from './form-api'
import type { FormIssue } from './messages'

/** Empty for a form: null, undefined, text with nothing visible in it, an empty list, an unticked box. */
export function isEmptyFormValue(value: unknown): boolean {
  if (value === null || value === undefined || value === false) return true
  if (typeof value === 'string') return stripBidiControls(value).text.trim() === ''
  return Array.isArray(value) && value.length === 0
}

/** Marks that arrive with pasted text and that nobody sees are not characters of the value. */
const visible = (value: unknown): string => stripBidiControls(String(value)).text

const filled =
  (check: (value: unknown) => FormIssue | null): FormValidator =>
  (value) =>
    isEmptyFormValue(value) ? null : check(value)

const bound = (code: 'min' | 'max', limit: number, passes: (value: number) => boolean) =>
  filled((value) => (typeof value !== 'number' || !Number.isFinite(value) ? 'invalid-number' : passes(value) ? null : { code, params: { [code]: limit } }))

export const formRules = {
  /** At least `count` characters as a person counts them: a letter with its tashkeel is one, an invisible mark is none. */
  minLength: (count: number): FormValidator => filled((value) => (graphemeLength(visible(value)) < count ? { code: 'too-short', params: { min: count } } : null)),
  maxLength: (count: number): FormValidator => filled((value) => (graphemeLength(visible(value)) > count ? { code: 'too-long', params: { max: count } } : null)),
  /** For number values. Money fields take their own bounds. */
  min: (limit: number): FormValidator => bound('min', limit, (value) => value >= limit),
  max: (limit: number): FormValidator => bound('max', limit, (value) => value <= limit),
  /** Digits are compared as 0–9 whichever numerals were typed, so `/^\d+$/` accepts «١٢٣». The value is not changed. */
  pattern: (expression: RegExp): FormValidator => {
    const stateless = new RegExp(expression.source, expression.flags.replace(/[gy]/g, ''))
    return filled((value) => (stateless.test(normalizeDigits(visible(value)).text) ? null : 'pattern'))
  },
} as const
