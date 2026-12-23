/**
 * useListbox — an always-visible list of options as prop-getters for any elements. No styles, no component, no
 * ExperienceScope needed:
 *
 *   const city = useListbox({ options: ['القاهرة', 'الرياض'] })
 *   <span {...city.getLabelProps()}>المدينة</span>
 *   <ul {...city.getListboxProps()}>
 *     {city.options.map((o) => <li key={o.value} {...city.getOptionProps(o.value)}>{o.label}</li>)}
 *   </ul>
 */
import { useRef, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import type { ListboxStatus } from '@hayzo/headless/listbox'
import { useFieldIds, type FieldIds } from '../../behavior/field'
import { isHeldActivation, useListboxCore, reasonOfKey, toListboxKey, type ListboxCore, type ListboxMultipleValue, type ListboxOptionProps, type ListboxSingleValue, type ListboxValueProps } from './core'
import { useListboxEnvironment, type ListboxEnvironmentOptions } from '../../internal/environment'
import { useListboxField, type ListboxFieldOptions, type ListboxInputProps, type ListboxField } from './field'
import type { ListboxNode, ListboxOption, ListboxOptionInput } from './options'

export interface UseListboxBaseOptions<V extends string = string> extends ListboxFieldOptions, ListboxEnvironmentOptions {
  /** Strings, or `{ value, label, description?, group?, disabled? }`. An inline array is fine. */
  options: readonly ListboxOptionInput<V>[]
  /** Options are being fetched: the list is busy and an empty one says so. */
  loading?: boolean
  /** Single choice: activating the chosen option clears it. Default false. */
  clearable?: boolean
  /** Moving with the keyboard chooses at once (a master–detail list). Default false: Space or Enter chooses. */
  selectOnFocus?: boolean
  /** `horizontal` moves with ArrowLeft and ArrowRight, mirrored in RTL. Default `vertical`. */
  orientation?: 'vertical' | 'horizontal'
  /** The parts derive their ids from it. */
  id?: string
}
export type UseListboxOptions<V extends string = string> = UseListboxBaseOptions<V> & ListboxValueProps<V>

export interface UseListboxResult<V extends string = string> {
  ids: FieldIds
  /** Current value: `V | null`, or `readonly V[] | null` with `multiple`. */
  value: V | readonly V[] | null
  /** Every option in display order; `nodes` is the same with groups. */
  options: readonly ListboxOption<V>[]
  nodes: readonly ListboxNode<V>[]
  selectedOptions: readonly ListboxOption<V>[]
  /** The option the keyboard is on, while the list has focus. */
  activeValue: V | null
  status: ListboxStatus
  invalid: boolean
  error: ReactNode
  clear: () => void
  getLabelProps: () => { id: string; onClick: () => void }
  getListboxProps: () => ListboxElementProps
  getOptionProps: (value: V) => ListboxOptionProps
  getDescriptionProps: () => { id: string }
  getErrorProps: () => { id: string }
  /** The native input that submits, validates and resets. Needed only inside a form. */
  getInputProps: () => ListboxInputProps
  hiddenInputs: ListboxField['hiddenInputs']
}

export interface ListboxElementProps {
  ref: (element: HTMLElement | null) => void
  id: string
  role: 'listbox'
  tabIndex: 0 | -1
  'aria-labelledby': string
  'aria-describedby': string | undefined
  'aria-invalid': true | undefined
  'aria-required': true | undefined
  'aria-readonly': true | undefined
  'aria-disabled': true | undefined
  'aria-busy': true | undefined
  'aria-multiselectable': true | undefined
  'aria-orientation': 'horizontal' | undefined
  'aria-activedescendant': string | undefined
  onKeyDown: (event: KeyboardEvent) => void
  onFocus: (event: FocusEvent) => void
  onBlur: (event: FocusEvent) => void
  onMouseDown: (event: MouseEvent) => void
}

/** The hook and the engine binding behind it; the component needs both. */
export function useListboxInternals<V extends string = string>(options: UseListboxOptions<V>): { result: UseListboxResult<V>; core: ListboxCore<V>; environment: ReturnType<typeof useListboxEnvironment> } {
  const { disabled = false, readOnly = false, required = false, loading = false, orientation = 'vertical', id } = options
  const environment = useListboxEnvironment(options)
  const ids = useFieldIds(id)
  const core = useListboxCore<V>({
    options: options.options,
    valueProps: options,
    idBase: ids.control,
    direction: environment.direction,
    disabled,
    readOnly,
    loading,
    orientation,
    selectOnFocus: options.selectOnFocus,
    deselectable: options.clearable,
    showActive: (state) => state.focused && !disabled,
    scrollReady: true,
    scrollPage: true,
  })
  // `tabindex="-1"` keeps a disabled list out of the Tab order, but a script could still focus it.
  const focus = () => {
    if (!disabled) core.listRef.current?.focus()
  }
  const field = useListboxField(options, core, ids, environment, focus)
  /** The option under a press that is about to focus the list; undefined when focus comes from elsewhere. */
  const pressed = useRef<string | null | undefined>(undefined)

  const { id: controlId, ...aria } = field.controlAria
  const result: UseListboxResult<V> = {
    ids,
    value: core.value,
    options: core.list.options,
    nodes: core.list.nodes,
    selectedOptions: core.selectedOptions,
    activeValue: core.activeValue,
    status: core.status,
    invalid: field.invalid,
    error: field.error,
    clear: () => {
      if (core.values.length > 0 && !disabled && !readOnly) core.setValues([], 'clear')
    },
    getLabelProps: () => ({ id: ids.label, onClick: focus }),
    getListboxProps: () => ({
      ref: core.setListElement,
      id: controlId,
      role: 'listbox',
      tabIndex: disabled ? -1 : 0,
      'aria-labelledby': ids.label,
      'aria-describedby': aria['aria-describedby'],
      'aria-invalid': aria['aria-invalid'],
      'aria-required': required ? true : undefined,
      'aria-readonly': readOnly ? true : undefined,
      'aria-disabled': disabled ? true : undefined,
      'aria-busy': loading ? true : undefined,
      'aria-multiselectable': core.multiple ? true : undefined,
      'aria-orientation': orientation === 'horizontal' ? 'horizontal' : undefined,
      'aria-activedescendant': core.activeId,
      onKeyDown: (event) => {
        if (event.defaultPrevented) return
        if (isHeldActivation(event)) return event.preventDefault()
        const key = toListboxKey(event)
        if (key && core.send(key, { reason: reasonOfKey(event.key) }).handled) event.preventDefault()
      },
      onFocus: (event) => {
        if (event.target !== event.currentTarget) return
        // A press must not scroll the list between pointer down and click, or the click lands on another option.
        const byPress = pressed.current !== undefined
        if (typeof pressed.current === 'string') core.send({ type: 'setActive', key: pressed.current }, { reason: 'press', quiet: true })
        core.send({ type: 'focus' }, { reason: 'press', quiet: byPress })
        pressed.current = undefined
      },
      onBlur: (event) => {
        if (event.target === event.currentTarget) core.send({ type: 'blur' }, { reason: 'keyboard' })
      },
      onMouseDown: (event) => {
        if (disabled || event.currentTarget === document.activeElement) return
        const option = (event.target as Element).closest('[role="option"]')
        pressed.current = core.list.options.find((o) => core.optionId(o.value) === option?.id)?.value ?? null
      },
    }),
    getOptionProps: core.getOptionProps,
    getDescriptionProps: () => ({ id: ids.description }),
    getErrorProps: () => ({ id: ids.error }),
    getInputProps: field.getInputProps,
    hiddenInputs: field.hiddenInputs,
  }
  return { result, core, environment }
}

// Two overloads and the union: inferred together, a `string[]` would also be offered to the single value's `V`.
export function useListbox<V extends string = string>(options: UseListboxBaseOptions<V> & ListboxSingleValue<V>): UseListboxResult<V>
export function useListbox<V extends string = string>(options: UseListboxBaseOptions<V> & ListboxMultipleValue<V>): UseListboxResult<V>
export function useListbox<V extends string = string>(options: UseListboxOptions<V>): UseListboxResult<V>
export function useListbox<V extends string = string>(options: UseListboxOptions<V>): UseListboxResult<V> {
  return useListboxInternals(options).result
}
