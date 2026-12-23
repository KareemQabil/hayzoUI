/**
 * Error codes to sentences for plain numbers, percents and quantities. Bounds and "required" use the message
 * catalogue of @hayzo/arabic/messages; the parse errors use the wording @hayzo/arabic/number ships with its codes
 * (the catalogue has no `number.*` entries yet).
 */
import { format } from '@hayzo/arabic/messages'
import { describeNumericInputError, type NumericInputError } from '@hayzo/headless/numeric-input'
import type { NumericEnvironment } from './environment'

type Env = Pick<NumericEnvironment, 'language' | 'numerals' | 'messageNumerals'>

export function requiredMessage(env: Env): string {
  return format('required', null, { locale: env.language, numerals: env.messageNumerals })
}

export function numberMessage(error: NumericInputError, env: Env, display: (canonical: string) => string): string {
  const options = { locale: env.language, numerals: env.messageNumerals }
  if (error.code === 'below-min' && error.bound !== undefined) return format('min', { min: display(error.bound) }, options)
  if (error.code === 'above-max' && error.bound !== undefined) return format('max', { max: display(error.bound) }, options)
  const { message, fix } = describeNumericInputError(error, { language: env.language, numerals: env.numerals })
  return `${message} ${fix}`
}
