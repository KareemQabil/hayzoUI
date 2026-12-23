/**
 * usePhoneField — a phone number in any `<input>`: digits of any system, grouping while typing, an E.164 value or null.
 *
 *   const phone = usePhoneField({ onValueChange: save })
 *   <label {...phone.getLabelProps()}>الهاتف</label>
 *   <input {...phone.getInputProps()} />
 *   {phone.errorMessage && <p {...phone.getErrorProps()}>{phone.errorMessage}</p>}
 *
 * Works inside an ExperienceScope (region, language, numerals come from it) and without one (pass them, or take the
 * library defaults). Parsing, plans, formatting and wording are `@hayzo/arabic/phone`; this is only the wiring.
 */
import { useMemo, type ComponentPropsWithRef, type HTMLAttributes, type ReactNode } from 'react'
import { formatPhone, formatPhonePartial, parsePhone, PHONE_PLANS, toPhoneNumerals, type ParsedPhone, type ParsePhoneOptions, type PhoneNumberType, type PhoneRegion } from '@hayzo/arabic/phone'
import { pickLabels } from '../../internal/locale'
import { warnOnce } from '../../internal/warn-once'
import { controlProps, useFieldChrome, useFieldSettings, useMergedRef, useParsedMessages, useParsedText, type FieldChromeOptions, type FieldSettingsOptions, type FieldValidation } from '../../internal/field-kit'

export const PHONE_FIELD_LABELS = {
  ar: { required: 'مطلوب', region: 'الدولة', regions: { EG: 'مصر', SA: 'السعودية' } },
  en: { required: 'required', region: 'Country', regions: { EG: 'Egypt', SA: 'Saudi Arabia' } },
} as const

export interface PhoneFieldLabels {
  required: string
  /** Spoken before the country affix. */
  region: string
  /** The country affix, by region code. A region without a name shows its code. */
  regions: Readonly<Record<string, string>>
}

export type PhoneFieldValidation = FieldValidation
/** The full reading of the text: `status`, `e164`, `region`, `type`, `callingCode`, and `error` with `suggestions`. */
export type PhoneFieldDetails = ParsedPhone

export interface UsePhoneFieldOptions extends FieldChromeOptions, FieldSettingsOptions {
  /** E.164 (`+201012345678`) or null. Controlled when it is not undefined. */
  value?: string | null
  defaultValue?: string | null
  /** The E.164 value, or null while the number is empty, incomplete, wrong or of an unsupported region. */
  onValueChange?: (value: string | null, details: PhoneFieldDetails) => void
  /** Called when the text becomes empty, valid, invalid or unsupported: what `value` alone cannot tell (all but one are null). */
  onStatusChange?: (status: PhoneFieldDetails['status'], details: PhoneFieldDetails) => void
  /** Region a number without a country code is read in. Default: the scope's region. */
  region?: PhoneRegion | (string & {})
  /** Accept numbers of these regions only. */
  regions?: readonly PhoneRegion[]
  /** Accept these kinds of number only, e.g. `['mobile']`. */
  types?: readonly PhoneNumberType[]
  /** When the built-in message appears. Default `blur`. */
  validateOn?: PhoneFieldValidation
  /** Submits the E.164 value, not the displayed text, through `getHiddenInputProps`. */
  name?: string
  placeholder?: string
  labels?: Partial<PhoneFieldLabels>
}

export interface UsePhoneFieldResult {
  value: string | null
  details: PhoneFieldDetails
  /** The country the number is being read in, for an affix beside the input; null when the typed code is unknown. */
  affix: string | null
  errorMessage: ReactNode
  /** Said when the number belongs to a region without a numbering plan. Not an error. */
  notice: string | null
  invalid: boolean
  getInputProps: (props?: ComponentPropsWithRef<'input'>) => ComponentPropsWithRef<'input'>
  getLabelProps: (props?: ComponentPropsWithRef<'label'>) => ComponentPropsWithRef<'label'>
  getDescriptionProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getErrorProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getNoticeProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  /** Render the affix with these props and the input is described by it. */
  getAffixProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  /** For native form submission: `<input {...phone.getHiddenInputProps()} />`, only useful with `name`. */
  getHiddenInputProps: () => ComponentPropsWithRef<'input'>
}

const NOT_TYPED = /[^0-9\u0660-\u0669\u06f0-\u06f9+]/g

const planOf = (region: string | undefined) => (region === undefined ? undefined : PHONE_PLANS[region.toUpperCase() as PhoneRegion])

/** The region to read national numbers in when there is no scope: stated, else the locale's, else Egypt (the library default). */
function regionOutsideScope(locale: string | undefined): string | undefined {
  if (locale !== undefined) return /[-_]([A-Za-z]{2})(?:[-_]|$)/.exec(locale)?.[1]?.toUpperCase()
  warnOnce('[hayzo/phone-field] No ExperienceScope and no `region`: numbers without a country code are read as Egyptian. Fix: pass { region: "EG" } or { region: "SA" }, or render inside an <ExperienceScope>.')
  return 'EG'
}

export function usePhoneField(options: UsePhoneFieldOptions = {}): UsePhoneFieldResult {
  const settings = useFieldSettings(options)
  const { numerals, locale } = settings
  const region = options.region ?? (settings.inScope ? settings.region : regionOutsideScope(options.locale))
  const text = { ...pickLabels<PhoneFieldLabels>(locale, PHONE_FIELD_LABELS), ...options.labels }

  const read = useMemo<ParsePhoneOptions>(
    () => ({ region, regions: options.regions, types: options.types }),
    // Lists are written inline by callers: compared by content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [region, options.regions?.join(), options.types?.join()],
  )
  const state = useParsedText<ParsedPhone>(options, {
    parse: (input) => parsePhone(input, read),
    valueOf: (result) => result.e164,
    format: (input, caret) => formatPhonePartial(input, region, { caret }),
    display: (value) => {
      const own = parsePhone(value).region === region?.toUpperCase()
      const shown = formatPhone(value, { style: own ? 'national' : 'international', numerals })
      // A number without a plan is grouped the way it would be while typing: after its calling code only.
      return shown === value ? formatPhonePartial(value, region, { numerals }).text : shown
    },
    typed: (input) => input.replace(NOT_TYPED, ''),
    settings: read,
  })
  const { result } = state
  const messages = useParsedMessages(state, options, settings)

  // The country being read: the number's own, then its calling code, then the field's region for a national number.
  const international = /^(?:\+|00|٠٠|۰۰)/.test(state.text.replace(NOT_TYPED, ''))
  const code = result.callingCode
  const codeRegion = Object.values(PHONE_PLANS).find((plan) => plan.callingCode === code)?.region
  const readRegion = result.region ?? (international ? codeRegion : region)
  const affix = readRegion !== undefined ? (text.regions[readRegion.toUpperCase()] ?? readRegion) : code !== null ? `\u2066+${toPhoneNumerals(code, numerals)}\u2069` : null

  const chrome = useFieldChrome(options, { ...messages, affix: affix !== null })
  const refs = useMergedRef(state.controlRef)

  const plan = planOf(region)
  const example = plan?.types.find((t) => options.types === undefined || options.types.includes(t.type))?.example
  const placeholder = options.placeholder ?? (plan && example ? formatPhone(`+${plan.callingCode}${example}`, { style: 'national', numerals }) : undefined)

  return {
    value: state.value,
    details: result,
    affix,
    errorMessage: chrome.errorMessage,
    notice: messages.notice,
    invalid: chrome.invalid,
    getInputProps: (props) =>
      controlProps(props, {
        ...chrome.control,
        type: 'tel',
        // A number is a left-to-right island in any interface; `data-align` puts it at the interface's own edge.
        dir: 'ltr',
        'data-align': settings.align,
        ...state.input,
      }, refs, { inputMode: 'tel', autoComplete: 'tel', placeholder }),
    getLabelProps: chrome.getLabelProps,
    getDescriptionProps: chrome.getDescriptionProps,
    getErrorProps: chrome.getErrorProps,
    getNoticeProps: chrome.getNoticeProps,
    getAffixProps: (props) => ({ ...props, id: chrome.ids.affix }),
    getHiddenInputProps: () => ({ type: 'hidden', name: options.name, value: state.value ?? '', disabled: options.disabled }),
  }
}
