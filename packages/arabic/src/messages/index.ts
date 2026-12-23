/**
 * arabic.messages.v1 — error codes to sentences, in Arabic and English, with numbers in the reader's numerals
 * and every inserted value isolated. Pure: no DOM, no React, no ICU MessageFormat.
 */
import type { AmountError, CurrencyCode } from '../amount'
import type { PhoneErrorCode } from '../phone'
import { builtinMessages } from './catalogue'
import type { FormatOptions } from './engine'
import { MessageError } from './errors'

export { MessageError, type MessageErrorCode } from './errors'
export {
  defineMessages,
  type FormatArgs,
  type FormatOptions,
  type MessageCatalog,
  type MessageDefinitions,
  type MessageEntry,
  type MessageFunction,
  type MessageLocale,
  type MessagePart,
  type MessageParams,
  type MessageTemplate,
  type MessageTools,
  type MessageValue,
  type ParamsOf,
  type PluralTemplate,
  type TemplateParams,
} from './engine'
export { builtinMessages, type MessageCode } from './catalogue'
export { isolateValue, stripIsolates } from '../list/isolate'

/**
 * The sentence for an error code: `format('required')` → «هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.»
 * Arabic and Latin digits by default; `{ locale: 'en' }` and `{ numerals: 'arab' }` change that.
 */
export const format = builtinMessages.format
/** `format` under a name that stays unambiguous next to date and number formatters. */
export const formatMessage = builtinMessages.format
/** The same sentence as `text` and `value` parts, for renderers that isolate values with `<bdi>`. */
export const formatMessageParts = builtinMessages.parts

/** `result.error` is null for a valid or an empty field; asking for its sentence is a mistake worth a clear answer. */
function noError(helper: string, parser: string, got: unknown): MessageError {
  const shown = got === null ? 'null' : typeof got
  return new MessageError(
    'invalid-param',
    `${helper}() got ${shown} instead of an error.`,
    `${parser}() returns error: null when the input is valid or empty; call ${helper}() only when result.status is 'invalid'.`,
    `استُدعيت ${helper}() بالقيمة ${shown} بدل خطأ. تُرجع ${parser}() القيمة error: null حين يكون الإدخال صالحًا أو فارغًا، فتُستدعى ${helper}() فقط حين تكون result.status هي 'invalid'.`,
  )
}

export interface AmountMessageOptions extends FormatOptions {
  /** The currency of the field: it decides the fraction digits and how a bound is written. */
  currency: CurrencyCode
}

/** The sentence for a `parseAmount` error: `amountErrorMessage(result.error, { currency: 'EGP' })`. */
export function amountErrorMessage(error: AmountError, options: AmountMessageOptions): string {
  if (error === null || typeof error !== 'object') throw noError('amountErrorMessage', 'parseAmount', error)
  const { currency, ...rest } = options ?? ({} as Partial<AmountMessageOptions>)
  const params: Record<string, string | number> = { currency }
  if (error.char !== undefined) params.char = error.char
  if (error.bound !== undefined) params.bound = error.bound
  return builtinMessages.format(`amount.${error.code}` as string, params, rest)
}

/** The sentence for a `parsePhoneEG` error, or for an empty required field: `phoneErrorMessage(result.error)`. */
export function phoneErrorMessage(error: PhoneErrorCode | 'required' | { code: PhoneErrorCode | 'required'; char?: string }, options: FormatOptions = {}): string {
  if (typeof error !== 'string' && (error === null || typeof error !== 'object')) throw noError('phoneErrorMessage', 'parsePhoneEG', error)
  const { code, char } = typeof error === 'string' ? { code: error, char: undefined } : error
  return builtinMessages.format(`phone.${code}` as string, char === undefined ? {} : { char }, options)
}
