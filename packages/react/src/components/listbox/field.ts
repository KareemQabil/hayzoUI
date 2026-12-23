/**
 * The form side of Listbox and Select: label, description, error, and the native inputs that carry the value.
 *
 * The visible control is not a form element, so one real <input> sits beside it, hidden from sight, from the Tab order
 * and from assistive technology. It submits the value, takes part in `form.checkValidity()` through `required`, lets
 * the browser autofill it, and resets with the form. When the browser refuses a submit because of it, the native
 * bubble (which would speak the browser's language) is replaced by the message catalogue's text, announced with the
 * field, and the first invalid control takes focus.
 */
import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type FocusEvent, type FormEvent, type ReactNode } from 'react'
import { format } from '@hayzo/arabic/messages'
import { fieldControlAria, hasMessage, type FieldIds } from '../../behavior/field'
import { labelLanguage } from '../../internal/locale'
import { visuallyHiddenStyle } from '../../internal/visually-hidden'
import type { ListboxEnvironment } from './environment'
import type { ListboxCore } from './core'

export interface ListboxFieldOptions {
  /** Submitted with the form under this name: one entry, or one per chosen option with `multiple`. */
  name?: string
  /** Id of the form it belongs to, when it is rendered outside it. */
  form?: string
  /** Autofill hint for a single choice, such as `country-name`. The browser's text is matched to an option. */
  autoComplete?: string
  required?: boolean
  disabled?: boolean
  readOnly?: boolean
  /** Invalid without a message of its own. `error` implies it. */
  invalid?: boolean
  /** Help text; pass it so the control is described by the element that gets `getDescriptionProps()`. */
  description?: ReactNode
  /** Error message; pass it so the control is invalid and described by the element that gets `getErrorProps()`. */
  error?: ReactNode
}

export interface ListboxInputProps {
  ref: (element: HTMLInputElement | null) => void
  type: 'text'
  name: string | undefined
  form: string | undefined
  value: string
  required: boolean
  disabled: boolean
  autoComplete: string
  tabIndex: -1
  'aria-hidden': true
  style: CSSProperties
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
  onInvalid: (event: FormEvent<HTMLInputElement>) => void
  onFocus: (event: FocusEvent<HTMLInputElement>) => void
}

export interface ListboxField {
  invalid: boolean
  /** The caller's `error`, or the built-in message after a refused submit; null when there is nothing to say. */
  error: ReactNode
  controlAria: ReturnType<typeof fieldControlAria>
  getInputProps: () => ListboxInputProps
  /** `multiple` with a `name` only: one entry per chosen option. Render each as `<input key={entry.value} {...entry} />`. */
  hiddenInputs: readonly { type: 'hidden'; name: string; value: string; form: string | undefined; disabled: boolean }[]
}

type Validatable = Element & { willValidate: boolean; validity: ValidityState }

export function useListboxField<V extends string>(options: ListboxFieldOptions, core: ListboxCore<V>, ids: FieldIds, environment: ListboxEnvironment, focusControl: () => void): ListboxField {
  const { name, form, autoComplete, required = false, disabled = false, readOnly = false, description } = options
  const [refused, setRefused] = useState(false)
  const empty = core.values.length === 0
  if (refused && !empty) setRefused(false)
  const missing = refused && empty && required && !disabled && !readOnly
  const error = hasMessage(options.error) ? options.error : missing ? format('required', {}, { locale: labelLanguage(environment.locale), numerals: environment.numerals }) : null
  const hasError = hasMessage(error)
  const invalid = !!options.invalid || hasError

  const input = useRef<HTMLInputElement | null>(null)
  const [setInput] = useState(() => (element: HTMLInputElement | null) => void (input.current = element))
  const reset = useRef(() => {})
  reset.current = () => {
    setRefused(false)
    core.resetValue()
  }
  useEffect(() => {
    const owner = input.current?.form
    if (!owner) return
    const onReset = (event: Event) => {
      if (!event.defaultPrevented) reset.current()
    }
    owner.addEventListener('reset', onReset)
    return () => owner.removeEventListener('reset', onReset)
  }, [form])

  return {
    invalid,
    error,
    controlAria: fieldControlAria({ ids, hasDescription: hasMessage(description), hasError, invalid }),
    getInputProps: () => ({
      ref: setInput,
      type: 'text',
      // With several values the named entries are the hidden inputs; this one only answers «is anything chosen?».
      name: core.multiple ? undefined : name,
      form,
      value: core.values[0] ?? '',
      required: required && !readOnly,
      disabled,
      autoComplete: core.multiple ? 'off' : (autoComplete ?? 'off'),
      tabIndex: -1,
      'aria-hidden': true,
      style: visuallyHiddenStyle,
      onChange: (event) => {
        const text = event.target.value.trim()
        if (disabled || readOnly || core.multiple || text === '') return
        const match = core.list.options.find((option) => !option.disabled && (option.value === text || option.label === text))
        if (match && match.value !== core.values[0]) core.setValues([match.value], 'autofill')
      },
      onInvalid: (event) => {
        event.preventDefault()
        setRefused(true)
        const own = event.currentTarget
        const controls = own.form ? (Array.from(own.form.elements) as Validatable[]) : [own]
        if (controls.find((element) => element.willValidate && !element.validity.valid) === own) focusControl()
      },
      onFocus: focusControl,
    }),
    hiddenInputs: core.multiple && name !== undefined ? core.values.map((value) => ({ type: 'hidden' as const, name, value, form, disabled })) : [],
  }
}
