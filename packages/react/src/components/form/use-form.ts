/** `useForm` and the hooks that read a form: its state, one value, its language. */
import { createContext, useCallback, useContext, useState, useSyncExternalStore } from 'react'
import { displayNumerals, labelLanguage, pickLabels } from '../../internal/locale'
import { useExperience, type ExperienceValue } from '../../platform/experience'
import { createFormApi, type FormApi, type FormBehavior, type FormState } from './form-api'
import type { FormLanguage } from './messages'

export interface FormLabels {
  /** Shown while an asynchronous validator runs. */
  checking: string
  /** The mark next to the label of a required plain input. */
  required: string
  /** Heading of the error summary. Default: the count worded with the plural forms of the language. */
  summary?: (count: number) => string
}
export const FORM_LABELS = {
  ar: { checking: 'جارٍ التحقق…', required: 'مطلوب' },
  en: { checking: 'Checking…', required: 'required' },
} as const

export interface FormContextValue {
  form: FormApi<any>
  labels: Partial<FormLabels> | undefined
}
/** A new value is provided whenever something fields read while rendering changes (messages, labels, disabled). */
export const FormContext = createContext<FormContextValue | null>(null)

export interface UseFormOptions<V extends object> extends FormBehavior<V> {
  /** Read once. Use `form.reset(values)` when a record arrives later. */
  initialValues?: V | undefined
}

/**
 * One form. The returned object never changes and typing never re-renders the component that calls this:
 * read what you need with `useFormState(form)` or `useFormValue('name', form)`.
 */
export function useForm<V extends object = Record<string, unknown>>({ initialValues, ...behavior }: UseFormOptions<V> = {}): FormApi<V> {
  const [form] = useState(() => createFormApi<V>(initialValues))
  form.internal.configure('hook', behavior)
  return form
}

/** The form given, or the one of the nearest `<Form>`. */
export function useFormContext(form?: FormApi<any>): FormApi<any> {
  const context = useContext(FormContext)
  const found = form ?? context?.form
  if (!found) {
    throw new Error(
      'This field has no form. Render it inside <Form>, or pass the object from useForm() as `form`. | هذا الحقل بلا نموذج: يوضع داخل <Form>، أو يُمرَّر إليه الكائن الذي تُرجعه useForm() في الخاصية form.',
    )
  }
  return found
}

/** Submitting, dirty, valid, attempts… Re-renders only when one of them changes. */
export function useFormState(form?: FormApi<any>): FormState {
  const { subscribe, getState } = useFormContext(form)
  return useSyncExternalStore(subscribe, getState, getState)
}

/** The value of one path, for a field that depends on another. Re-renders only when that value changes. */
export function useFormValue<T = unknown>(name: string, form?: FormApi<any>): T | null {
  const found = useFormContext(form)
  const read = useCallback(() => found.getValue(name) as T | null, [found, name])
  return useSyncExternalStore(found.subscribe, read, read)
}

/** The experience scope, or null outside one: the hooks also serve apps that use no hayzo component. */
function useOptionalExperience(): ExperienceValue | null {
  try {
    // The context is read before the throw, so the order of hooks is the same either way.
    return useExperience()
  } catch {
    return null
  }
}

/** Language, numerals and strings: what the form states, else the scope, else Arabic with Latin digits. */
export function useFormLanguage(form: FormApi<any>, labels?: Partial<FormLabels>): FormLanguage & { labels: FormLabels } {
  const scope = useOptionalExperience()
  const context = useContext(FormContext)
  const { behavior } = form.internal
  const locale = labelLanguage(behavior('locale') ?? scope?.locale ?? 'ar')
  return {
    locale,
    numerals: behavior('numerals') ?? (scope ? displayNumerals(scope) : 'latn'),
    messages: behavior('messages'),
    labels: { ...pickLabels<FormLabels>(locale, FORM_LABELS), ...(context?.form === form ? context.labels : undefined), ...labels },
  }
}
