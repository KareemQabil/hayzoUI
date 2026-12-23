/**
 * useSegmentedControl — one choice from a few, on native radio inputs.
 *
 *   const view = useSegmentedControl({ options: ['يوم', 'أسبوع'] })
 *   <div {...view.getGroupProps()}><label><input {...view.getInputProps('يوم')} /> يوم</label> …</div>
 *
 * The inputs are real radios, so forms and screen readers need nothing extra. The arrows are handled here rather than
 * left to the browser, because browsers disagree on what ArrowLeft means for radios in a right-to-left page.
 */
import { useRef, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react'
import { rovingMove, rovingTargetKey } from '@hayzo/headless/disclosure'
import { fieldControlAria, hasMessage, useFieldIds, type FieldIds } from '../../behavior/field'
import { useControllableState } from '../../platform/controllable'
import { useNavigationEnvironment, type NavigationEnvironmentOptions } from '../../internal/nav-kit'

export interface SegmentedControlOption<V extends string = string> {
  value: V
  /** Default: the value. */
  label?: ReactNode
  /** Decorative; shown before the label. */
  icon?: ReactNode
  /** Shows the icon alone. The label is still what assistive technology reads. */
  iconOnly?: boolean
  disabled?: boolean
}

export interface UseSegmentedControlOptions<V extends string = string> extends Pick<NavigationEnvironmentOptions, 'direction'> {
  options: readonly (V | SegmentedControlOption<V>)[]
  /** `null` is «nothing chosen» and is controlled. */
  value?: V | null
  /** Default: the first enabled option. Pass `null` to start with nothing chosen. */
  defaultValue?: V | null
  onValueChange?: (value: V) => void
  disabled?: boolean
  readOnly?: boolean
  required?: boolean
  /** Name of the radios in a form. */
  name?: string
  id?: string
  description?: ReactNode
  error?: ReactNode
  invalid?: boolean
}

export interface SegmentedControlInputProps {
  ref: (node: HTMLInputElement | null) => void
  type: 'radio'
  id: string
  name: string
  value: string
  checked: boolean
  disabled: boolean
  required: boolean | undefined
  tabIndex: 0 | -1
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
}

export interface SegmentedControlState<V extends string = string> {
  value: V | null
  options: readonly SegmentedControlOption<V>[]
  ids: FieldIds
  invalid: boolean
  select: (value: V) => void
  getGroupProps: () => { role: 'radiogroup'; id: string; 'aria-labelledby': string; 'aria-describedby'?: string; 'aria-invalid'?: true; 'aria-required'?: true; 'aria-readonly'?: true; 'aria-disabled'?: true }
  getLabelProps: () => { id: string }
  getInputProps: (value: V) => SegmentedControlInputProps
  getDescriptionProps: () => { id: string }
  getErrorProps: () => { id: string }
}

export function useSegmentedControl<V extends string = string>(input: UseSegmentedControlOptions<V>): SegmentedControlState<V> {
  const { value: valueProp, defaultValue, onValueChange, disabled = false, readOnly = false, required, name, id, description, error, invalid = false } = input
  const { directionAt } = useNavigationEnvironment(input)
  const ids = useFieldIds(id)
  const nodes = useRef(new Map<V, HTMLInputElement>())
  const options = input.options.map((option): SegmentedControlOption<V> => (typeof option === 'string' ? { value: option, label: option } : { label: option.value, ...option }))
  const keys = options.map((option) => option.value)
  const off = options.filter((option) => option.disabled).map((option) => option.value)
  const first = keys.find((key) => !off.includes(key)) ?? null
  const [value, setValue] = useControllableState<V | null>(valueProp, defaultValue === undefined ? first : defaultValue, (next) => next !== null && onValueChange?.(next))
  const stop = value !== null && keys.includes(value) && !off.includes(value) ? value : first

  const select = (next: V) => {
    if (!disabled && !readOnly && keys.includes(next) && !off.includes(next)) setValue(next, undefined)
  }
  const hasError = hasMessage(error)
  const { id: group, ...aria } = fieldControlAria({ ids, hasDescription: hasMessage(description), hasError, invalid })

  return {
    value,
    options,
    ids,
    invalid: invalid || hasError,
    select,
    getGroupProps: () => ({
      role: 'radiogroup',
      id: group,
      ...aria,
      'aria-labelledby': ids.label,
      'aria-required': required ? true : undefined,
      'aria-readonly': readOnly ? true : undefined,
      'aria-disabled': disabled ? true : undefined,
    }),
    getLabelProps: () => ({ id: ids.label }),
    getInputProps: (key) => ({
      ref: (node) => {
        if (node) nodes.current.set(key, node)
        else nodes.current.delete(key)
      },
      type: 'radio',
      id: `${group}-${keys.indexOf(key)}`,
      name: name ?? group,
      value: key,
      checked: value === key,
      disabled: disabled || off.includes(key),
      required,
      tabIndex: key === stop ? 0 : -1,
      onChange: (event) => event.currentTarget.checked && select(key),
      onKeyDown: (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        // Both axes, as in a radio group: the row may have wrapped onto a second line.
        const move = rovingMove(event.key, { orientation: 'horizontal', dir: directionAt(event.currentTarget) }) ?? rovingMove(event.key, { orientation: 'vertical', dir: 'ltr' })
        const target = move && (rovingTargetKey(keys, off, key, move) as V | null)
        if (!target) return
        event.preventDefault()
        nodes.current.get(target)?.focus()
        select(target)
      },
    }),
    getDescriptionProps: () => ({ id: ids.description }),
    getErrorProps: () => ({ id: ids.error }),
  }
}
