/**
 * F3 atom: TextField — atomic.text-field@0.2.0. Contract: ./contracts.ts (TEXT_FIELD_CONTRACT).
 * Behavior from useFieldIds/fieldControlAria (F2) and useControllableState (F1); style from the field recipe (S3).
 *
 * Value contract: `value` / `defaultValue` / `onValueChange`, with null for empty (an empty string never leaks).
 * Content direction: the field follows the experience direction; `contentDirection="ltr"` is for data that is
 * always left-to-right (email, code, URL) and `"auto"` takes the direction from the first strong character.
 *
 * Root passthrough: `ref` goes to the <input> (the primary element); `className`, `style`, `id`, `data-*` and other
 * DOM attributes go to the root [data-hz='field']. With `id="x"` the parts are `x-control`, `x-label`,
 * `x-description`, `x-error`.
 */
import type { ReactNode, Ref } from 'react'
import { fieldControlAria, hasMessage, useFieldIds } from '../behavior/field'
import type { RootDomProps } from '../internal/props'
import { RequiredMark } from '../internal/required-mark'
import { useControllableState } from '../platform/controllable'
import { useExperience } from '../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/recipes/field.css'
import { labelsFor, type AtomLabels } from './labels'

interface TextFieldOwnProps {
  label: ReactNode
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
  description?: ReactNode
  /** An error message; it is announced with the field and makes it invalid. */
  error?: ReactNode
  /** Invalid without a message of its own (the reason is shown elsewhere). `error` implies it. */
  invalid?: boolean
  placeholder?: string
  required?: boolean
  disabled?: boolean
  readOnly?: boolean
  type?: 'text' | 'email' | 'tel' | 'url' | 'search' | 'password'
  inputMode?: 'text' | 'email' | 'tel' | 'url' | 'search' | 'numeric' | 'decimal'
  autoComplete?: string
  contentDirection?: 'inherit' | 'ltr' | 'auto'
  name?: string
  /** Placed on the root; the parts derive their ids from it. */
  id?: string
  labels?: Partial<Pick<AtomLabels, 'required'>>
  ref?: Ref<HTMLInputElement>
}

export type TextFieldProps = TextFieldOwnProps & RootDomProps<'div', TextFieldOwnProps>

export function TextField({ label, value, defaultValue = null, onValueChange, description, error, invalid = false, placeholder, required, disabled, readOnly, type = 'text', inputMode, autoComplete, contentDirection = 'inherit', name, id, labels, ref, ...rest }: TextFieldProps) {
  const { locale, direction, mixedScriptAlignment } = useExperience()
  const text = { ...labelsFor(locale), ...labels }
  const ids = useFieldIds(id)
  const [current, setCurrent] = useControllableState<string | null>(value, defaultValue, onValueChange ? (next) => onValueChange(next) : undefined)
  const hasError = hasMessage(error)
  const markInvalid = invalid || hasError
  const aria = fieldControlAria({ ids, hasDescription: !!description, hasError, invalid })
  // Content in its own direction (an email in an Arabic form) aligns with the interface under the 'ui' policy, and
  // with its own start under 'content'. Physical on purpose: the input's own dir is the content's, not the UI's.
  const align = contentDirection !== 'inherit' && mixedScriptAlignment === 'ui' ? (direction === 'rtl' ? 'right' : 'left') : undefined

  return (
    <div {...rest} id={id} data-hz="field" data-invalid={markInvalid ? '' : undefined} data-disabled={disabled ? '' : undefined} data-readonly={readOnly ? '' : undefined}>
      <label data-slot="label" id={ids.label} htmlFor={ids.control}>
        {label}
        <RequiredMark required={required} text={text.required} />
      </label>
      <div data-slot="control">
        <input
          ref={ref}
          data-slot="input"
          {...aria}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          name={name}
          dir={contentDirection === 'inherit' ? undefined : contentDirection}
          data-align={align}
          value={current ?? ''}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          onChange={(event) => setCurrent(event.target.value === '' ? null : event.target.value, undefined)}
        />
      </div>
      {hasError ? (
        <p data-slot="error" id={ids.error}>
          <svg data-slot="error-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M10 5.5v5.5M10 13.6v.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>{error}</span>
        </p>
      ) : null}
      {description ? <p data-slot="description" id={ids.description}>{description}</p> : null}
    </div>
  )
}
