/**
 * F3 atom: Checkbox — atomic.checkbox@0.2.0. Contract: ./choice-contracts.ts (CHECKBOX_CONTRACT).
 * A native <input type="checkbox"> (the platform owns Space, form submission and the accessibility role), drawn by
 * the choice recipe through data-* hooks. Field wiring (label, description, error) from behavior/field.ts.
 *
 * State contract: `checked` / `defaultChecked` / `onCheckedChange(checked)`.
 * Indeterminate: sets the native `indeterminate` DOM property, which the platform exposes as aria-checked="mixed";
 * no aria-checked attribute is added (ARIA in HTML: native state wins). Activating an indeterminate box reports the
 * next checked value; the box stays mixed until the owner clears `indeterminate`.
 *
 * Root passthrough: `ref` goes to the <input>; `className`, `style`, `id`, `data-*` and other DOM attributes go to
 * the root [data-hz='checkbox'].
 */
import { useLayoutEffect, useRef, type ReactNode, type Ref } from 'react'
import { fieldControlAria, hasMessage, useFieldIds } from '../behavior/field'
import { useMergedRefs, type RootDomProps } from '../internal/props'
import { RequiredMark } from '../internal/required-mark'
import { useControllableState } from '../platform/controllable'
import { useExperience } from '../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/recipes/choice.css'
import { labelsFor, type AtomLabels } from './labels'

interface CheckboxOwnProps {
  label: ReactNode
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  indeterminate?: boolean
  description?: ReactNode
  /** An error message; it is announced with the checkbox and makes it invalid. */
  error?: ReactNode
  /** Invalid without a message of its own. `error` implies it. */
  invalid?: boolean
  required?: boolean
  disabled?: boolean
  name?: string
  value?: string
  /** Placed on the root; the parts derive their ids from it. */
  id?: string
  labels?: Partial<Pick<AtomLabels, 'required'>>
  ref?: Ref<HTMLInputElement>
}

export type CheckboxProps = CheckboxOwnProps & RootDomProps<'div', CheckboxOwnProps>

export function Checkbox({ label, checked, defaultChecked = false, onCheckedChange, indeterminate = false, description, error, invalid = false, required, disabled, name, value, id, labels, ref, ...rest }: CheckboxProps) {
  const { locale } = useExperience()
  const text = { ...labelsFor(locale), ...labels }
  const ids = useFieldIds(id)
  const [current, setCurrent] = useControllableState<boolean>(checked, defaultChecked, onCheckedChange ? (next) => onCheckedChange(next) : undefined)
  const input = useRef<HTMLInputElement>(null)
  const inputRef = useMergedRefs(input, ref)
  const hasError = hasMessage(error)
  const aria = fieldControlAria({ ids, hasDescription: !!description, hasError, invalid })

  // Every render: a click clears the native flag, so it is re-applied while the owner still asks for it.
  useLayoutEffect(() => {
    if (input.current) input.current.indeterminate = indeterminate
  })

  return (
    <div {...rest} id={id} data-hz="checkbox" data-invalid={invalid || hasError ? '' : undefined} data-disabled={disabled ? '' : undefined}>
      <span data-slot="control">
        <input
          ref={inputRef}
          data-slot="input"
          type="checkbox"
          {...aria}
          name={name}
          value={value}
          checked={current}
          required={required}
          disabled={disabled}
          onChange={(event) => {
            if (!disabled) setCurrent(event.target.checked, undefined)
          }}
        />
        <span data-slot="box" aria-hidden="true">
          <svg data-slot="indicator" viewBox="0 0 16 16" focusable="false">
            <path data-mark="check" d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path data-mark="dash" d="M4 8h8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </span>
      </span>
      <span data-slot="text">
        <label data-slot="label" id={ids.label} htmlFor={ids.control}>
          {label}
          <RequiredMark required={required} text={text.required} />
        </label>
        {hasError ? <span data-slot="error" id={ids.error}>{error}</span> : null}
        {description ? <span data-slot="description" id={ids.description}>{description}</span> : null}
      </span>
    </div>
  )
}
