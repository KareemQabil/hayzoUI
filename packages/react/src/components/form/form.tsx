/**
 * F3 pattern: Form — atomic.form@0.1.0. Contracts: ./contract.ts.
 * State and validation from the FormStore of @hayzo/headless through ./form-api; sentences from @hayzo/arabic/messages.
 *
 *   <Form onSubmit={save}>
 *     <FormField name="name" required><TextField label="اسم العميل" /></FormField>
 *     <FormSubmit>حفظ</FormSubmit>
 *   </Form>
 *
 * Root passthrough: `ref`, `className`, `style`, `id`, `data-*` and DOM attributes of <Form> go to the <form>, those of
 * <FormField> to the element around the field, those of <FormSummary> to the summary.
 */
import { Fragment, cloneElement, isValidElement, useCallback, useMemo, useSyncExternalStore, type ReactElement, type ReactNode, type Ref } from 'react'
import { listSeparator } from '../../internal/locale'
import { MixedText } from '../../internal/mixed-text'
import { composeEventHandlers, mergeProps, useMergedRefs, type RootDomProps } from '../../internal/props'
import { RequiredMark } from '../../internal/required-mark'
import { useExperience } from '../../platform/experience'
import { hasMessage } from '../../behavior/field'
import { Button, type ButtonProps } from '../button'
import { Checkbox } from '../checkbox'
import { Switch } from '../switch'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/form/form.css'
import type { FormApi, FormBehavior, FormValidateOn } from './form-api'
import { FormContext, useForm, useFormContext, useFormState, type FormLabels } from './use-form'
import { useFormField, type FormFieldBinding, type UseFormFieldOptions } from './use-form-field'
import { useFormSummary } from './use-form-summary'

interface FormOwnProps<V extends object> extends Pick<FormBehavior<V>, 'onSubmit' | 'onSubmitError' | 'validate' | 'messages' | 'disabled'> {
  /** From `useForm()`, when something outside the form needs it. Without it the form makes its own. */
  form?: FormApi<V>
  /** Read once, and only without `form`. */
  initialValues?: V
  /** When fields validate, unless a field says otherwise. Default `'blur'`. A submit always validates everything. */
  validateOn?: FormValidateOn
  /** `vertical` (default) stacks the fields; `inline` puts them in a row that wraps, for filters. */
  layout?: 'vertical' | 'inline'
  /** The list of what stopped the submission, above the fields. `false` when you place `<FormSummary />` yourself. */
  summary?: boolean
  labels?: Partial<FormLabels>
  children?: ReactNode
  ref?: Ref<HTMLFormElement>
}
export type FormProps<V extends object = Record<string, unknown>> = FormOwnProps<V> & RootDomProps<'form', FormOwnProps<V>>

export function Form<V extends object = Record<string, unknown>>({
  form: given, initialValues, onSubmit, onSubmitError, validate, validateOn, messages, disabled, layout = 'vertical', summary = true, labels, children, ref, ...rest
}: FormProps<V>) {
  useExperience() // must render inside a scope: direction and tokens come from it, never from a prop
  const own = useForm<V>({ initialValues })
  const form = given ?? own
  form.internal.configure('component', { onSubmit, onSubmitError, validate, validateOn, messages, disabled })
  const { submitting } = useFormState(form)
  const off = !!form.internal.behavior('disabled')
  const shownMessages = form.internal.behavior('messages')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the last three are read by the fields while they render
  const context = useMemo(() => ({ form, labels }), [form, labels, off, shownMessages, validateOn])
  const { ref: attach, noValidate, onSubmit: submit, onReset } = form.getFormProps()
  const formRef = useMergedRefs(attach, ref)
  return (
    <FormContext.Provider value={context}>
      <form
        {...rest}
        ref={formRef}
        noValidate={noValidate}
        onSubmit={submit}
        onReset={composeEventHandlers(rest.onReset, onReset)}
        data-hz="form"
        data-layout={layout}
        data-submitting={submitting ? '' : undefined}
        data-disabled={off ? '' : undefined}
        aria-busy={submitting ? true : undefined}
      >
        {summary ? <FormSummary /> : null}
        {children}
      </form>
    </FormContext.Provider>
  )
}

interface FormFieldOwnProps extends Omit<UseFormFieldOptions, 'id' | 'controlId'> {
  /** Path of the value: `name`, `address.city`, `items.0.quantity`. */
  name: string
  /**
   * One control, or a function that receives the field.
   *   - a hayzo field: gets `value`, `onValueChange`, `error`, `required`, `disabled`, `name`
   *   - a plain <input>, <textarea> or <select>: gets the native props; `label` and the error are rendered around it
   *   - `(field) => …`: spread `field.getFieldProps()`, `field.getInputProps()` or read what you need
   */
  children: ReactElement | ((field: FormFieldBinding) => ReactNode)
  /** Known for Checkbox, Switch and any value that is true or false. Say `checked` for a control of yours that starts empty. */
  kind?: 'value' | 'checked'
}
export type FormFieldComponentProps = FormFieldOwnProps & RootDomProps<'div', FormFieldOwnProps>

type ChildProps = Record<string, any>

export function FormField({ name, children, kind, form, label, description, required, disabled, validate, validateOn, debounceMs, dependsOn, labels, ...rest }: FormFieldComponentProps) {
  useExperience()
  const child = typeof children !== 'function' && isValidElement<ChildProps>(children) ? children : null
  const theirs: ChildProps = child?.props ?? {}
  const native = typeof child?.type === 'string'
  const shownLabel = label ?? theirs.label
  const field = useFormField(name, {
    form, label: shownLabel, description, validate, validateOn, debounceMs, dependsOn, labels,
    // What is already written on the control counts: <TextField required /> is a required field.
    required: required ?? !!theirs.required,
    disabled: disabled ?? !!theirs.disabled,
    ...(theirs.id ? (native ? { controlId: theirs.id } : { id: theirs.id }) : {}),
  })
  const { subscribe, internal } = useFormContext(form)
  const generation = useSyncExternalStore(subscribe, internal.generation, internal.generation)

  const drawsError = native || child?.type === Switch
  let control: ReactNode
  if (typeof children === 'function') control = children(field)
  else if (!child) throw new Error(`<FormField name="${name}"> needs one control or a function as its child. | يحتاج <FormField name="${name}"> إلى عنصر إدخال واحد أو دالة بداخله.`)
  else if (native) control = cloneElement(child, theirs.type === 'checkbox' ? field.getCheckboxProps(theirs) : field.getInputProps(theirs))
  else {
    const checked = (kind ?? (typeof field.value === 'boolean' || child.type === Checkbox || child.type === Switch ? 'checked' : 'value')) === 'checked'
    const own = checked ? field.getCheckedProps() : field.getFieldProps()
    control = cloneElement(child, {
      ...mergeProps(theirs, own as unknown as ChildProps),
      ...(shownLabel === undefined ? {} : { label: shownLabel }),
      ...(theirs.description === undefined && description !== undefined ? { description } : {}),
      // Switch has no `error` of its own: the field draws it below instead of losing it in an attribute.
      error: drawsError ? undefined : (field.error ?? theirs.error),
    })
  }
  // A plain control has no parts of its own, so the field draws them. In a render function they are the caller's.
  return (
    <div
      {...rest}
      data-hz="form-field"
      data-invalid={field.invalid ? '' : undefined}
      data-checking={field.checking ? '' : undefined}
      data-disabled={field.disabled ? '' : undefined}
    >
      {native && hasMessage(shownLabel) ? (
        <label data-slot="label" {...field.getLabelProps()}>
          {shownLabel}
          {/* The space is part of the accessible name: «ملاحظة (مطلوب)», not one word. */}
          <RequiredMark required={field.required} text={field.text.required} />
        </label>
      ) : null}
      {/* Rebuilt by a reset, so text that never became a value does not stay behind. */}
      <Fragment key={generation}>{control}</Fragment>
      {drawsError && field.error !== undefined ? <p data-slot="error" {...field.getErrorProps()}>{field.error}</p> : null}
      {native && hasMessage(description) ? <p data-slot="description" {...field.getDescriptionProps()}>{description}</p> : null}
      <span data-slot="status" {...field.getStatusProps()}>{field.checking ? field.text.checking : null}</span>
    </div>
  )
}

interface FormSummaryOwnProps {
  /** Default: the form around it. */
  form?: FormApi<any>
  labels?: Partial<FormLabels>
  ref?: Ref<HTMLDivElement>
}
export type FormSummaryProps = FormSummaryOwnProps & RootDomProps<'div', FormSummaryOwnProps>

/**
 * What stopped the last submission: a counted heading and a link per field. An entry goes when its issue goes.
 * Announced when it appears (role="alert"); later changes are not announced again, so fixing a field is quiet.
 */
export function FormSummary({ form, labels, ref, ...rest }: FormSummaryProps) {
  const { locale } = useExperience()
  const { internal } = useFormContext(form)
  const { title, entries } = useFormSummary(form, labels)
  const keep = useCallback((element: HTMLDivElement | null) => {
    internal.summary.current = element
  }, [internal])
  const summaryRef = useMergedRefs(keep, ref)
  if (entries.length === 0) return null
  return (
    <div {...rest} ref={summaryRef} data-hz="form-summary" role="alert" aria-atomic={false} aria-relevant="additions" tabIndex={-1}>
      <p data-slot="title">{title}</p>
      <ul data-slot="list" role="list">
        {entries.map((entry, index) => (
          <li key={entry.path ?? `form:${index}`} data-slot="item">
            {entry.path === null ? null : (
              <>
                <a
                  data-slot="link"
                  href={entry.href}
                  onClick={(event) => {
                    // Focus and not the address bar: a hash would end up in the history and in hash routers.
                    event.preventDefault()
                    entry.focus()
                  }}
                >
                  {typeof entry.label === 'string' ? <MixedText text={entry.label} /> : entry.label}
                  {entry.row ? listSeparator(locale) + entry.row : null}
                </a>
                {': '}
              </>
            )}
            <span data-slot="message">{entry.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export type FormSubmitProps = Omit<ButtonProps, 'form' | 'type'> & {
  /** Default: the form around it. Give it to place the button elsewhere, in a page header or a dialog footer. */
  form?: FormApi<any>
}

/** The submit button of the form: busy from the first press until `onSubmit` settles, checks included. */
export function FormSubmit({ form, loading, disabled, onPress, ...rest }: FormSubmitProps) {
  const found = useFormContext(form)
  const { submitting } = useFormState(found)
  return (
    <Button
      {...rest}
      type="submit"
      loading={loading || submitting}
      disabled={disabled || !!found.internal.behavior('disabled')}
      onPress={(event) => {
        const own = onPress?.(event)
        // Outside a <form> the browser has nothing to submit, and inside another one it would submit that.
        const around = event.currentTarget.form
        const mine = found.internal.element()
        if (!around || (mine && around !== mine)) {
          event.preventDefault()
          void found.submit()
        }
        return own
      }}
    />
  )
}
