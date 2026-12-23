/**
 * useIbanField — an IBAN in any `<input>`: groups of four, upper case, digits of any system, electronic format or null.
 *
 *   const iban = useIbanField({ onValueChange: save })
 *   <label {...iban.getLabelProps()}>الآيبان</label>
 *   <input {...iban.getInputProps()} />
 *   {iban.errorMessage && <p {...iban.getErrorProps()}>{iban.errorMessage}</p>}
 *
 * It checks that the IBAN is well-formed (country, length, characters, check digits). It never says that the account
 * exists. The rules, the formatting and the wording are `@hayzo/arabic/iban`; this is only the wiring.
 */
import type { ComponentPropsWithRef, HTMLAttributes, ReactNode } from 'react'
import { formatIban, formatIbanPartial, validateIban, type IbanResult } from '@hayzo/arabic/iban'
import { controlProps, useFieldChrome, useFieldSettings, useMergedRef, useParsedMessages, useParsedText, type FieldChromeOptions, type FieldSettingsOptions, type FieldValidation } from '../phone-field/field-kit'

export const IBAN_FIELD_LABELS = { ar: { required: 'مطلوب' }, en: { required: 'required' } } as const

export interface IbanFieldLabels {
  required: string
}

export type IbanFieldValidation = FieldValidation
/** The full reading of the text: `status`, `iban`, `country`, `bankCode`, … and `error`. `valid` means well-formed only. */
export type IbanFieldDetails = IbanResult

export interface UseIbanFieldOptions extends FieldChromeOptions, FieldSettingsOptions {
  /** Electronic format (`SA0380000000608010167519`) or null. Controlled when it is not undefined. */
  value?: string | null
  defaultValue?: string | null
  /** The IBAN in electronic format, or null while it is empty, incomplete, wrong or of a country without a known structure. */
  onValueChange?: (value: string | null, details: IbanFieldDetails) => void
  /** Called when the text becomes empty, valid, invalid or unsupported: what `value` alone cannot tell (all but one are null). */
  onStatusChange?: (status: IbanFieldDetails['status'], details: IbanFieldDetails) => void
  /** When the built-in message appears. Default `blur`. */
  validateOn?: IbanFieldValidation
  /** Submits the electronic format, not the displayed groups, through `getHiddenInputProps`. */
  name?: string
  placeholder?: string
}

export interface UseIbanFieldResult {
  value: string | null
  details: IbanFieldDetails
  errorMessage: ReactNode
  /** Said when the country is not in the table, so nothing was checked. Not an error. */
  notice: string | null
  invalid: boolean
  getInputProps: (props?: ComponentPropsWithRef<'input'>) => ComponentPropsWithRef<'input'>
  getLabelProps: (props?: ComponentPropsWithRef<'label'>) => ComponentPropsWithRef<'label'>
  getDescriptionProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getErrorProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getNoticeProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  /** For native form submission: `<input {...iban.getHiddenInputProps()} />`, only useful with `name`. */
  getHiddenInputProps: () => ComponentPropsWithRef<'input'>
}

const ENGINE = {
  parse: validateIban,
  valueOf: (result: IbanResult) => result.iban,
  format: (text: string, caret: number) => formatIbanPartial(text, { caret }),
  // The input is `dir="ltr"`, so its value carries no isolate characters.
  display: (value: string) => formatIban(value, { isolate: false }),
  typed: (text: string) => text.replace(/\s/g, ''),
}

export function useIbanField(options: UseIbanFieldOptions = {}): UseIbanFieldResult {
  const settings = useFieldSettings(options)
  const state = useParsedText<IbanResult>(options, ENGINE)
  // The IBAN is shown in Latin letters and digits always, so what a message quotes from it stays as it is shown.
  const messages = useParsedMessages(state, options, settings, true)
  const chrome = useFieldChrome(options, messages)
  const refs = useMergedRef(state.controlRef)
  return {
    value: state.value,
    details: state.result,
    errorMessage: chrome.errorMessage,
    notice: messages.notice,
    invalid: chrome.invalid,
    getInputProps: (props) =>
      controlProps(props, { ...chrome.control, type: 'text', dir: 'ltr', 'data-align': settings.align, ...state.input }, refs, {
        inputMode: 'text',
        autoComplete: 'off',
        autoCapitalize: 'characters',
        autoCorrect: 'off',
        spellCheck: false,
        placeholder: options.placeholder,
      }),
    getLabelProps: chrome.getLabelProps,
    getDescriptionProps: chrome.getDescriptionProps,
    getErrorProps: chrome.getErrorProps,
    getNoticeProps: chrome.getNoticeProps,
    getHiddenInputProps: () => ({ type: 'hidden', name: options.name, value: state.value ?? '', disabled: options.disabled }),
  }
}
