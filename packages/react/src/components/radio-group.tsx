/**
 * F3 atom: RadioGroup — atomic.radio-group@0.2.0. Contract: ./choice-contracts.ts (RADIO_GROUP_CONTRACT).
 * A <fieldset role="radiogroup"> named by its <legend>, holding native radios that share one `name`.
 *
 * Value contract: `value` / `defaultValue` / `onValueChange(value)`, with null for "nothing chosen yet".
 *
 * Keyboard: native radio behavior — Tab enters the group at the checked radio (or the first one), arrows move and
 * select, disabled radios are skipped. Browsers resolve ArrowLeft/ArrowRight against the element's direction, which
 * the radios inherit from the experience scope, so in RTL ArrowLeft moves to the next radio without code here.
 * (Not reproducible in jsdom: covered by the browser check BR-AT-06.)
 *
 * Root passthrough: the <fieldset> is root and primary element — `ref`, `className`, `style`, `id`, `data-*` and
 * other DOM attributes reach it.
 */
import { useId, type ReactNode, type Ref } from 'react'
import { fieldControlAria, hasMessage, useFieldIds } from '../behavior/field'
import type { RootDomProps } from '../internal/props'
import { RequiredMark } from '../internal/required-mark'
import { useControllableState } from '../platform/controllable'
import { useExperience } from '../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/recipes/choice.css'
import { labelsFor, type AtomLabels } from './labels'

export interface RadioOption<V extends string = string> {
  value: V
  label: ReactNode
  description?: ReactNode
  disabled?: boolean
}

interface RadioGroupOwnProps<V extends string = string> {
  label: ReactNode
  options: readonly RadioOption<V>[]
  value?: V | null
  defaultValue?: V | null
  onValueChange?: (value: V | null) => void
  description?: ReactNode
  /** An error message; it is announced with the group and makes it invalid. */
  error?: ReactNode
  /** Invalid without a message of its own. `error` implies it. */
  invalid?: boolean
  orientation?: 'vertical' | 'horizontal'
  required?: boolean
  disabled?: boolean
  name?: string
  /** Placed on the root; the parts derive their ids from it. */
  id?: string
  labels?: Partial<Pick<AtomLabels, 'required'>>
  ref?: Ref<HTMLFieldSetElement>
}

export type RadioGroupProps<V extends string = string> = RadioGroupOwnProps<V> & RootDomProps<'fieldset', RadioGroupOwnProps>

export function RadioGroup<V extends string = string>({ label, options, value, defaultValue = null, onValueChange, description, error, invalid = false, orientation = 'vertical', required, disabled, name, id, labels, ref, ...rest }: RadioGroupProps<V>) {
  const { locale } = useExperience()
  const text = { ...labelsFor(locale), ...labels }
  const ids = useFieldIds(id)
  const groupName = name ?? `${ids.control}-name`
  const optionBase = 'hz' + useId().replace(/:/g, '')
  const [current, setCurrent] = useControllableState<V | null>(value, defaultValue, onValueChange ? (next) => onValueChange(next) : undefined)
  const hasError = hasMessage(error)
  const aria = fieldControlAria({ ids, hasDescription: !!description, hasError, invalid })

  return (
    <fieldset
      {...rest}
      ref={ref}
      data-hz="radio-group"
      data-orientation={orientation}
      data-invalid={invalid || hasError ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      role="radiogroup"
      {...aria}
      // The group's own ids first (error, description), then any the caller adds: an extra hint is never dropped.
      aria-describedby={[aria['aria-describedby'], rest['aria-describedby']].filter(Boolean).join(' ') || undefined}
      id={id ?? aria.id}
      aria-labelledby={ids.label}
      aria-required={required ? true : undefined}
      disabled={disabled}
    >
      <legend data-slot="legend" id={ids.label}>
        {label}
        <RequiredMark required={required} text={text.required} />
      </legend>
      {hasError ? <p data-slot="error" id={ids.error}>{error}</p> : null}
      {description ? <p data-slot="description" id={ids.description}>{description}</p> : null}
      <div data-slot="options">
        {options.map((option, i) => {
          const optionId = `${optionBase}-${i}`
          return (
            <div key={option.value} data-slot="option" data-disabled={option.disabled ? '' : undefined}>
              <span data-slot="control">
                <input
                  data-slot="input"
                  type="radio"
                  id={optionId}
                  name={groupName}
                  value={option.value}
                  checked={current === option.value}
                  disabled={option.disabled}
                  required={required}
                  aria-describedby={option.description ? `${optionId}-description` : undefined}
                  onChange={(event) => {
                    // Guard as well as native disabled: a synthetic click must not report a disabled choice.
                    if (event.target.checked && !option.disabled && !disabled) setCurrent(option.value, undefined)
                  }}
                />
                <span data-slot="box" aria-hidden="true" />
              </span>
              <span data-slot="text">
                <label data-slot="label" htmlFor={optionId}>{option.label}</label>
                {option.description ? <span data-slot="option-description" id={`${optionId}-description`}>{option.description}</span> : null}
              </span>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}
