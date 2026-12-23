/**
 * One field of a form, for any control: a hayzo field, a plain <input>, or an input of another library.
 *
 *   const name = useFormField('name', { form, required: true })
 *   <label {...name.getLabelProps()}>الاسم</label>
 *   <input {...name.getInputProps()} />
 *   {name.error ? <p {...name.getErrorProps()}>{name.error}</p> : null}
 *
 * Only this field re-renders when its value, issue or state changes.
 */
import { useCallback, useId, useLayoutEffect, useRef, useSyncExternalStore, type ChangeEvent, type FocusEvent, type ReactNode } from 'react'
import { fieldControlAria, fieldIds, hasMessage } from '../../behavior/field'
import { mergeProps } from '../../internal/props'
import type { FormApi, FormFieldEntry, FormValidateOn, FormValidator } from './form-api'
import { UNREADABLE, describeFormIssue, type FormIssue } from './messages'
import { useFormContext, useFormLanguage, type FormLabels } from './use-form'

export interface UseFormFieldOptions {
  /** Default: the form of the nearest `<Form>`. */
  form?: FormApi<any> | undefined
  /** What the error summary calls the field. Default: the text of its <label>. */
  label?: ReactNode
  /** Set it when you render `getDescriptionProps()`, so the control is described by it. */
  description?: ReactNode
  /** Empty is not accepted. Checked before `validate`. */
  required?: boolean | undefined
  disabled?: boolean | undefined
  /** One validator or several; the first issue wins, and later ones do not run. */
  validate?: FormValidator | readonly FormValidator[] | undefined
  /** Default: the form's, which is `'blur'` unless it says otherwise. A submit always validates. */
  validateOn?: FormValidateOn | undefined
  /** With `validateOn="change"`: wait this long after the last keystroke. */
  debounceMs?: number | undefined
  /** Validate again when one of these paths changes. */
  dependsOn?: readonly string[] | undefined
  /** Base id: the parts are `x-control`, `x-label`, `x-description`, `x-error`. */
  id?: string | undefined
  /** The id of the control itself, when it is not `x-control`. */
  controlId?: string | undefined
  labels?: Partial<FormLabels> | undefined
}

type AnyProps = Record<string, unknown>
export interface FormFieldProps {
  id: string
  name: string
  error: string | undefined
  required: boolean
  disabled: boolean
  onBlur: (event: FocusEvent<HTMLElement>) => void
}

export interface FormFieldBinding {
  name: string
  value: any
  setValue: (value: unknown) => void
  /** The sentence to show, in the reader's language and numerals. */
  error: string | undefined
  /** The code behind it. */
  issue: FormIssue | null
  invalid: boolean
  /** An asynchronous validator is running. */
  checking: boolean
  touched: boolean
  dirty: boolean
  required: boolean
  disabled: boolean
  text: FormLabels
  /** For a hayzo field: `value`, `onValueChange`, `error`, `required`, `disabled`, `name`, `id`, `onBlur`. */
  getFieldProps(): FormFieldProps & { value: any; onValueChange: (value: unknown) => void }
  /** The same for Checkbox and Switch: `checked` and `onCheckedChange`. */
  getCheckedProps(): FormFieldProps & { checked: boolean; onCheckedChange: (checked: boolean) => void }
  /** For a plain <input>, <textarea> or <select>, or anything that takes their props. */
  getInputProps<P extends object>(props?: P): P & AnyProps
  /** For a plain <input type="checkbox">. */
  getCheckboxProps<P extends object>(props?: P): P & AnyProps
  getLabelProps(): { id: string; htmlFor: string }
  getDescriptionProps(): { id: string }
  getErrorProps(): { id: string }
  /** For the element that says «جارٍ التحقق…». Keep it mounted and change its text, so the change is announced. */
  getStatusProps(): { role: 'status' }
}

const toList = (validate: UseFormFieldOptions['validate']): readonly FormValidator[] => (typeof validate === 'function' ? [validate] : (validate ?? []))

/** Focus left the field for good: not to another part of it, nor to a panel it opened, nor because the window lost focus. */
function leaves(event: FocusEvent<HTMLElement>): boolean {
  const { currentTarget, target, relatedTarget } = event
  if (!relatedTarget) return !(currentTarget.ownerDocument.activeElement === target && !currentTarget.ownerDocument.hasFocus())
  if (currentTarget.contains(relatedTarget as Node)) return false
  const portal = (relatedTarget as Element).closest?.('[data-hz-portal]')
  return !portal || portal.contains(currentTarget)
}

export function useFormField(name: string, options: UseFormFieldOptions = {}): FormFieldBinding {
  const { label, description, required = false, validate, debounceMs, dependsOn, controlId, labels } = options
  const form = useFormContext(options.form)
  const { internal } = form
  const language = useFormLanguage(form, labels)
  const auto = `hz-${useId().replace(/:/g, '')}`
  const base = options.id ?? auto
  const ids = { ...fieldIds(base), ...(controlId ? { control: controlId } : {}) }
  const disabled = !!options.disabled || !!internal.behavior('disabled')
  const validateOn = options.validateOn ?? internal.behavior('validateOn') ?? 'blur'

  const read = useCallback(() => internal.getFieldState(name), [internal, name])
  const state = useSyncExternalStore(form.subscribe, read, read)
  const { issue } = state
  // A control that already shows why it cannot read what was typed keeps its own message: it knows more than the form.
  const speaksForItself = issue !== null && typeof issue === 'object' && 'code' in issue && issue.code === UNREADABLE && issue.params?.text !== undefined
  const error = issue === null || speaksForItself || disabled ? undefined : describeFormIssue(issue, language)

  const shown = useRef({ label, disabled })
  const entry = useRef<FormFieldEntry | null>(null)
  useLayoutEffect(() => {
    entry.current = Object.assign(entry.current ?? ({} as FormFieldEntry), { controlId: ids.control, rootId: base, label, required, disabled, validators: toList(validate), showsError: error !== undefined })
    // An element as a label is new on every render.
    const changed = shown.current.disabled !== disabled || (typeof label === 'string' && shown.current.label !== label)
    shown.current = { label, disabled }
    if (changed) internal.notify()
  })
  const depends = dependsOn?.join('\n')
  useLayoutEffect(
    () => internal.register(name, entry.current!, { validateOn, debounceMs, dependsOn: depends === undefined ? undefined : depends.split('\n').filter(Boolean) }),
    [internal, name, validateOn, debounceMs, depends],
  )

  const setValue = useCallback((value: unknown) => form.setValue(name, value), [form, name])
  const onBlur = useCallback((event: FocusEvent<HTMLElement>) => {
    if (leaves(event)) internal.touch(name)
  }, [internal, name])

  const shared: FormFieldProps = { id: base, name, error, required, disabled, onBlur }
  const control = (props: object | undefined, own: AnyProps): never => {
    const aria = fieldControlAria({ ids, hasDescription: hasMessage(description), hasError: error !== undefined, invalid: error !== undefined })
    const described = [aria['aria-describedby'], (props as AnyProps | undefined)?.['aria-describedby']].filter(Boolean).join(' ')
    return mergeProps(props as AnyProps | undefined, { ...aria, 'aria-describedby': described || undefined, name, required, disabled, onBlur, ...own }) as never
  }

  return {
    name,
    value: state.value,
    setValue,
    error,
    issue,
    invalid: issue !== null,
    checking: state.checking,
    touched: state.touched,
    dirty: state.dirty,
    required,
    disabled,
    text: language.labels,
    getFieldProps: () => ({ ...shared, value: state.value, onValueChange: setValue }),
    getCheckedProps: () => ({ ...shared, checked: state.value === true, onCheckedChange: setValue }),
    getInputProps: (props) =>
      control(props, {
        value: state.value === null ? '' : String(state.value),
        onChange: (event: ChangeEvent<HTMLInputElement>) => setValue(event.target.value === '' ? null : event.target.value),
      }),
    getCheckboxProps: (props) => control(props, { type: 'checkbox', checked: state.value === true, onChange: (event: ChangeEvent<HTMLInputElement>) => setValue(event.target.checked) }),
    getLabelProps: () => ({ id: ids.label, htmlFor: ids.control }),
    getDescriptionProps: () => ({ id: ids.description }),
    getErrorProps: () => ({ id: ids.error }),
    getStatusProps: () => ({ role: 'status' }),
  }
}
