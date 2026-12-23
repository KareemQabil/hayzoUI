/**
 * useCurrencyField — an exact amount of money on any `<input>`.
 *
 *   const price = useCurrencyField({ currency: 'EGP', onValueChange: (money) => save(money) })
 *   <input {...price.getInputProps()} />
 *
 * The value is `{ minor, currency }` — integer minor units and an ISO 4217 code — or `null` when empty. It is never
 * a float and never rounded: more decimals than the currency has is an error that says so.
 */
import { useMemo, useState } from 'react'
import { MAX_INTEGER_DIGITS } from '@hayzo/arabic'
import { requireCurrency, toDecimalString, type CurrencyCodeInput, type CurrencyRecord, type Money } from '@hayzo/arabic/money'
import { isolateValue } from '@hayzo/arabic/messages'
import { useNumericEnvironment } from '../number-field/environment'
import { NUMERIC_LABELS, type NumericFieldLabels } from '../number-field/numeric-labels'
import { useNumericCore, type NumericField, type NumericFieldDetails, type NumericFieldOptions } from '../number-field/use-numeric-core'
import { amountMessage, foreignCurrencyIn, minorOf, requiredAmountMessage, symbolOf } from './currency-data'

export interface CurrencyFieldLabels extends NumericFieldLabels {
  /** Said after the label to assistive technology («المبلغ (بعملة جنيه مصري)»). */
  currency: (name: string) => string
  /** After a paste in another currency, which is refused. `text` is that currency as written, isolated. */
  otherCurrency: (text: string, name: string) => string
}

const LABELS: { readonly ar: CurrencyFieldLabels; readonly en: CurrencyFieldLabels } = {
  ar: { ...NUMERIC_LABELS.ar, currency: (name) => `بعملة ${name}`, otherCurrency: (text, name) => `النص الملصوق بعملة أخرى «${text}»، وعملة هذا الحقل ${name}. لم يتغير الحقل.` },
  en: { ...NUMERIC_LABELS.en, currency: (name) => `in ${name}`, otherCurrency: (text, name) => `The pasted text is in another currency, “${text}”, and this field is in ${name}. The field did not change.` },
}

export interface CurrencyFieldDetails extends NumericFieldDetails {
  currency: string
}

export interface UseCurrencyFieldOptions extends NumericFieldOptions {
  /** `null` is empty and is controlled. */
  value?: Money<number> | null
  defaultValue?: Money<number> | null
  onValueChange?: (value: Money<number> | null, details: CurrencyFieldDetails) => void
  /** ISO 4217 code. Default: the value's, then the scope's currency. A value always shows in its own currency. */
  currency?: CurrencyCodeInput
  /** Inclusive bounds in minor units, like `value.minor` (100 is one pound). */
  min?: number | null
  max?: number | null
  /** Default false. */
  allowNegative?: boolean
  labels?: Partial<CurrencyFieldLabels>
}

export interface CurrencyFieldState extends NumericField {
  value: Money<number> | null
  /** The currency of the field, with its names, symbols and minor digits. */
  currency: CurrencyRecord
  /** Its symbol («ج.م») and name («جنيه مصري») in the language of the field. */
  currencySymbol: string
  currencyName: string
  labels: CurrencyFieldLabels
}

const warned = new Set<string>()
function warnOnce(message: string): void {
  if (warned.has(message)) return
  warned.add(message)
  console.warn(`[hayzo CurrencyField] ${message}`)
}

const LAST_RESORT = 'EGP'

export function useCurrencyField(options: UseCurrencyFieldOptions = {}): CurrencyFieldState {
  const { value, defaultValue = null, onValueChange, currency, min, max, allowNegative = false, decimalSeparator, transliterate, labels: ownLabels, locale, numerals, direction, ...rest } = options
  const env = useNumericEnvironment({ locale, numerals, direction })
  if (value && currency && value.currency !== currency) {
    warnOnce(`value is in ${value.currency} but currency is ${currency}. The field shows the value's own currency. Change both together, for example value={{ ...value, currency }}.`)
  }
  const code = value?.currency ?? currency ?? (value === undefined ? defaultValue?.currency : undefined) ?? env.currency
  if (code === undefined) {
    warnOnce(`no currency: ${env.inScope ? 'the region of this ExperienceScope has no known currency' : 'there is no ExperienceScope'}. Using ${LAST_RESORT}. Pass currency="…", or selection={{ currency: '…' }} on the scope.`)
  }
  const record = requireCurrency(code ?? LAST_RESORT)
  const { minorDigits } = record
  useState(() => {
    if (value === undefined && defaultValue && defaultValue.currency !== record.code) warnOnce(`defaultValue is in ${defaultValue.currency} but currency is ${record.code}, so the field starts empty: an amount is never relabelled in another currency.`)
  })
  const labels = { ...LABELS[env.language], ...ownLabels }
  const figure = (minor: number | null | undefined) => (minor === null || minor === undefined ? null : toDecimalString({ minor, currency: record.code }))
  const name = record.name[env.language]

  const { canonical, display: _display, ...state } = useNumericCore({
    ...rest,
    env,
    labels,
    config: { kind: 'decimal', numerals: env.numerals, transliterate, allowNegative, min: figure(min), max: figure(max), maxFractionDigits: minorDigits, minFractionDigits: minorDigits, maxIntegerDigits: MAX_INTEGER_DIGITS, decimalSeparator },
    value: value === undefined ? undefined : figure(value?.minor),
    defaultValue: defaultValue && defaultValue.currency === record.code ? figure(defaultValue.minor) : null,
    unit: record.code,
    onChange: (next, details) => onValueChange?.(next === null ? null : { minor: minorOf(next, record), currency: record.code }, { ...details, currency: record.code }),
    steppable: false,
    inputMode: allowNegative ? 'text' : minorDigits === 0 ? 'numeric' : 'decimal',
    describeError: (error) => amountMessage(error, record, env),
    requiredMessage: requiredAmountMessage(env),
    refusePaste: (report) => {
      const other = foreignCurrencyIn(report, record)
      return other === null ? null : labels.otherCurrency(isolateValue(other), name)
    },
  })
  const minor = canonical === null ? null : minorOf(canonical, record)
  return {
    ...state,
    labels,
    value: useMemo(() => (minor === null ? null : { minor, currency: record.code }), [minor, record.code]),
    currency: record,
    currencySymbol: symbolOf(record, env.language),
    currencyName: name,
  }
}
