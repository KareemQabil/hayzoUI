/**
 * F3 atom: Switch — atomic.switch@0.3.0. Contract: ./choice-contracts.ts (SWITCH_CONTRACT).
 * A native <button role="switch" aria-checked>: Space and Enter toggle through the native button click, and an
 * on/off change takes effect immediately (use a Checkbox for a choice that is submitted later).
 *
 * State contract: `checked` / `defaultChecked` / `onCheckedChange(checked)`.
 * Name: the visible label, referenced by aria-labelledby; it is also a <label for> so clicking it toggles.
 * Direction: the thumb travels toward the inline end when on — right in LTR, left in RTL — from the recipe alone.
 *
 * In a form: with a `name` it is submitted like a checkbox (`value`, default "on", only while it is on). A button carries
 * no form value, so one native checkbox, hidden from sight and from assistive technology, does that; it also answers
 * `required` («must be on») and follows a form reset. When the browser refuses a submit because of it, the switch says
 * why in the language of the scope and takes the focus.
 *
 * Root passthrough: `ref` goes to the <button role="switch">; `className`, `style`, `id`, `data-*` and other DOM
 * attributes go to the root [data-hz='switch'].
 */
import { useRef, useState, type ReactNode, type Ref } from 'react'
import { fieldControlAria, hasMessage, useFieldIds } from '../behavior/field'
import { isFirstInvalid, useFormReset } from '../internal/form-control'
import { useMergedRefs, type RootDomProps } from '../internal/props'
import { RequiredMark } from '../internal/required-mark'
import { visuallyHiddenStyle } from '../internal/visually-hidden'
import { useControllableState } from '../platform/controllable'
import { useExperience } from '../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/recipes/choice.css'
import { labelsFor, type AtomLabels } from './labels'

interface SwitchOwnProps {
  label: ReactNode
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  description?: ReactNode
  /** An error message; it is announced with the switch and makes it invalid. */
  error?: ReactNode
  /** Invalid without a message of its own. `error` implies it. */
  invalid?: boolean
  /** It must be on before the form is submitted (consent to the terms). */
  required?: boolean
  disabled?: boolean
  /** Submits `value` under this name while the switch is on. */
  name?: string
  /** Default "on", as a native checkbox. */
  value?: string
  /** Id of the form it belongs to, when it is rendered outside it. */
  form?: string
  /** Placed on the root; the parts derive their ids from it. */
  id?: string
  /** `mustBeOn` is said when a required switch that is off stops the form. */
  labels?: Partial<Pick<AtomLabels, 'required' | 'mustBeOn'>>
  ref?: Ref<HTMLButtonElement>
}

export type SwitchProps = SwitchOwnProps & RootDomProps<'div', SwitchOwnProps>

export function Switch({ label, checked, defaultChecked = false, onCheckedChange, description, error, invalid = false, required = false, disabled = false, name, value, form, id, labels, ref, ...rest }: SwitchProps) {
  const { locale } = useExperience() // must render inside a scope: direction comes from it, never from a prop
  const text = { ...labelsFor(locale), ...labels }
  const ids = useFieldIds(id)
  const [current, setCurrent] = useControllableState<boolean>(checked, defaultChecked, onCheckedChange ? (next) => onCheckedChange(next) : undefined)
  const button = useRef<HTMLButtonElement>(null)
  const buttonRef = useMergedRefs(button, ref)
  const native = useRef<HTMLInputElement>(null)
  const [refused, setRefused] = useState(false)
  if (refused && current) setRefused(false)
  useFormReset(native, () => {
    setRefused(false)
    setCurrent(defaultChecked, undefined)
  })

  const missing = refused && required && !current && !disabled
  const message = hasMessage(error) ? error : missing ? text.mustBeOn : null
  const hasError = hasMessage(message)

  return (
    <div {...rest} id={id} data-hz="switch" data-invalid={invalid || hasError ? '' : undefined} data-disabled={disabled ? '' : undefined}>
      <button
        ref={buttonRef}
        data-slot="control"
        type="button"
        role="switch"
        {...fieldControlAria({ ids, hasDescription: hasMessage(description), hasError, invalid })}
        aria-checked={current}
        aria-labelledby={ids.label}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={() => setCurrent(!current, undefined)}
      >
        <span data-slot="track" aria-hidden="true">
          <span data-slot="thumb" />
        </span>
      </button>
      {name === undefined && !required ? null : (
        <input
          ref={native}
          data-slot="input"
          type="checkbox"
          name={name}
          value={value}
          form={form}
          checked={current}
          required={required}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
          style={visuallyHiddenStyle}
          onChange={(event) => setCurrent(event.target.checked, undefined)}
          onInvalid={(event) => {
            event.preventDefault()
            setRefused(true)
            if (isFirstInvalid(event.currentTarget)) button.current?.focus()
          }}
          onFocus={() => button.current?.focus()}
        />
      )}
      <span data-slot="text">
        <label data-slot="label" id={ids.label} htmlFor={ids.control}>
          {label}
          <RequiredMark required={required} text={text.required} />
        </label>
        {hasError ? <span data-slot="error" id={ids.error}>{message}</span> : null}
        {hasMessage(description) ? <span data-slot="description" id={ids.description}>{description}</span> : null}
      </span>
    </div>
  )
}
