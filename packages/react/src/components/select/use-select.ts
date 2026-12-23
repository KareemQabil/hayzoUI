/**
 * useSelect — a trigger with a popup list as prop-getters for any elements: the trigger can be a <button> or a
 * read-only <input> from any library. No styles, no component, no ExperienceScope needed:
 *
 *   const city = useSelect({ options: ['القاهرة', 'الرياض'] })
 *   <label {...city.getLabelProps()}>المدينة</label>
 *   <button {...city.getTriggerProps()}>{city.valueText ?? city.placeholder}</button>
 *   {city.open && (
 *     <div {...city.getPopupProps()}>
 *       <ul {...city.getListboxProps()}>
 *         {city.options.map((o) => <li key={o.value} {...city.getOptionProps(o.value)}>{o.label}</li>)}
 *       </ul>
 *     </div>
 *   )}
 *
 * Focus never leaves the trigger: `aria-activedescendant` names the active option. The engine decides what keys do
 * inside the list; this hook adds what a collapsed list needs — opening, closing, type-to-select while closed, Tab.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { isTextKey, type ListboxStatus } from '@hayzo/headless/listbox'
import { DEFAULT_TYPEAHEAD_TIMEOUT_MS } from '@hayzo/headless/typeahead'
import { useFieldIds, type FieldIds } from '../../behavior/field'
import { useAnchoredPosition, useLayer, type Placement } from '../../behavior/overlay'
import { useControllableState } from '../../platform/controllable'
import { isHeldActivation, reasonOfKey, toListboxKey, useListboxCore, type ListboxChangeReason, type ListboxMultipleValue, type ListboxOptionProps, type ListboxSingleValue, type ListboxValueProps } from '../listbox/core'
import { directionOf, useListboxEnvironment, type ListboxDirection, type ListboxEnvironmentOptions } from '../../internal/environment'
import { useListboxField, type ListboxField, type ListboxFieldOptions, type ListboxInputProps } from '../listbox/field'
import { selectLabels, type SelectLabels } from '../listbox/labels'
import type { ListboxNode, ListboxOption, ListboxOptionInput } from '../listbox/options'

/** What opened or closed the popup. */
export type SelectOpenReason = 'trigger' | 'keyboard' | 'typeahead' | 'select' | 'escape' | 'outside' | 'tab-out' | 'focus-out'

export interface UseSelectBaseOptions<V extends string = string> extends ListboxFieldOptions, ListboxEnvironmentOptions {
  /** Strings, or `{ value, label, description?, group?, disabled? }`. An inline array is fine. */
  options: readonly ListboxOptionInput<V>[]
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean, details: { reason: SelectOpenReason }) => void
  /** Shown while nothing is chosen. */
  placeholder?: string
  /** Options are being fetched. */
  loading?: boolean
  /** The choice can be cleared: a button in the component, and Delete or Backspace on the closed trigger. */
  clearable?: boolean
  /**
   * Tab while the list is open. `true` (default): the option the keyboard moved to, or typing named, is chosen, then focus moves on; an
   * option that was only hovered, or a list opened and left untouched, changes nothing. `false`: Tab only closes.
   * With `multiple` Tab always only closes.
   */
  commitOnTab?: boolean
  /** Side and alignment of the popup, logical. It flips when there is no room. Default `block-end-start`. */
  placement?: Placement
  /** Tallest popup in px; it is also kept inside the room on its side. Default 320. */
  maxPopupHeight?: number
  labels?: Partial<SelectLabels>
  /** The parts derive their ids from it. */
  id?: string
}
export type UseSelectOptions<V extends string = string> = UseSelectBaseOptions<V> & ListboxValueProps<V>

export interface SelectTriggerProps {
  ref: (element: HTMLElement | null) => void
  id: string
  type: 'button'
  role: 'combobox'
  disabled: boolean
  'aria-haspopup': 'listbox'
  'aria-expanded': boolean
  'aria-controls': string | undefined
  'aria-activedescendant': string | undefined
  'aria-describedby': string | undefined
  'aria-invalid': true | undefined
  'aria-required': true | undefined
  'aria-readonly': true | undefined
  'data-state': 'open' | 'closed'
  'data-placeholder': '' | undefined
  onClick: (event: MouseEvent) => void
  onKeyDown: (event: KeyboardEvent) => void
  onKeyUp: (event: KeyboardEvent) => void
  onBlur: (event: FocusEvent) => void
}

export interface SelectPopupProps {
  ref: (element: HTMLElement | null) => void
  style: CSSProperties
  'data-state': 'open'
  'data-placement': Placement
  'data-positioned': '' | undefined
  onMouseDown: (event: MouseEvent) => void
  onClick: (event: MouseEvent) => void
}

export interface SelectListProps {
  ref: (element: HTMLElement | null) => void
  id: string
  role: 'listbox'
  tabIndex: -1
  'aria-labelledby': string
  'aria-multiselectable': true | undefined
  'aria-busy': true | undefined
}

export interface UseSelectResult<V extends string = string> {
  ids: FieldIds
  open: boolean
  setOpen: (open: boolean) => void
  /** Current value: `V | null`, or `readonly V[] | null` with `multiple`. */
  value: V | readonly V[] | null
  /** What to show for the value: the option's label, or «٣ مختارة»; null when nothing is chosen. */
  valueText: string | null
  placeholder: string
  /** The built-in strings in the current language, with `labels` applied. */
  text: SelectLabels
  options: readonly ListboxOption<V>[]
  nodes: readonly ListboxNode<V>[]
  selectedOptions: readonly ListboxOption<V>[]
  activeValue: V | null
  status: ListboxStatus
  invalid: boolean
  error: ReactNode
  /** `clearable`, with something to clear and permission to clear it. */
  canClear: boolean
  clear: () => void
  triggerRef: RefObject<HTMLElement | null>
  getLabelProps: () => { id: string; htmlFor: string; onClick: (event: MouseEvent) => void }
  getTriggerProps: () => SelectTriggerProps
  getPopupProps: () => SelectPopupProps
  getListboxProps: () => SelectListProps
  getOptionProps: (value: V) => ListboxOptionProps
  getDescriptionProps: () => { id: string }
  getErrorProps: () => { id: string }
  /** The native input that submits, validates, autofills and resets. Needed only inside a form. */
  getInputProps: () => ListboxInputProps
  hiddenInputs: ListboxField['hiddenInputs']
}

const OPENING_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Home', 'End'])
const DEFAULT_MAX_HEIGHT = 320
const POPUP_GAP = 4

// Two overloads and the union: inferred together, a `string[]` would also be offered to the single value's `V`.
export function useSelect<V extends string = string>(options: UseSelectBaseOptions<V> & ListboxSingleValue<V>): UseSelectResult<V>
export function useSelect<V extends string = string>(options: UseSelectBaseOptions<V> & ListboxMultipleValue<V>): UseSelectResult<V>
export function useSelect<V extends string = string>(options: UseSelectOptions<V>): UseSelectResult<V>
export function useSelect<V extends string = string>(options: UseSelectOptions<V>): UseSelectResult<V> {
  const { disabled = false, readOnly = false, required = false, loading = false, clearable = false, commitOnTab = true, placement = 'block-end-start', maxPopupHeight = DEFAULT_MAX_HEIGHT, id } = options
  const environment = useListboxEnvironment(options)
  const ids = useFieldIds(id)
  const listId = `${ids.control}-list`
  const text = selectLabels(environment.locale, options.labels)

  const [openState, setOpenState] = useControllableState<boolean, { reason: SelectOpenReason }>(options.open, options.defaultOpen ?? false, options.onOpenChange)
  const open = openState && !disabled && !readOnly

  const triggerRef = useRef<HTMLElement | null>(null)
  const setTrigger = useCallback((element: HTMLElement | null) => void (triggerRef.current = element), [])
  // State as well as a ref: the popup mounts later than `open` (through a portal), and layers and measuring wait for it.
  const popupRef = useRef<HTMLElement | null>(null)
  const [popup, setPopupElement] = useState<HTMLElement | null>(null)
  const setPopup = useCallback((element: HTMLElement | null) => {
    popupRef.current = element
    setPopupElement(element)
  }, [])
  const live = open && popup !== null

  const [pageDirection, setPageDirection] = useState<ListboxDirection>('rtl')
  const direction = environment.direction ?? pageDirection
  const { position, style } = useAnchoredPosition(triggerRef, popupRef, { placement, dir: direction, offset: POPUP_GAP, matchAnchorWidth: 'min', maxHeight: maxPopupHeight, enabled: live })

  const core = useListboxCore<V>({
    options: options.options,
    valueProps: options,
    idBase: listId,
    direction,
    disabled,
    readOnly,
    loading,
    focusOnHover: true,
    showActive: () => open,
    scrollReady: position !== null,
    scrollPage: false,
  })

  /** The active option was reached (or named by typing) with the keyboard since the list opened: what Tab may commit. */
  const moved = useRef(false)
  const focusTrigger = () => {
    if (triggerRef.current && triggerRef.current !== triggerRef.current.ownerDocument.activeElement) triggerRef.current.focus({ preventScroll: true })
  }
  const field = useListboxField(options, core, ids, environment, () => triggerRef.current?.focus())

  const show = (reason: SelectOpenReason, strategy: 'selected' | 'first' | 'last') => {
    moved.current = false
    // Text typed on the closed trigger ends here, or a Space right after opening would continue it instead of choosing.
    core.send({ type: 'blur' }, { reason: 'keyboard' })
    core.send({ type: 'setActive', key: null }, { reason: 'keyboard' })
    core.send({ type: 'focus', strategy }, { reason: 'keyboard' })
    setOpenState(true, { reason })
  }
  const hide = (reason: SelectOpenReason) => {
    setOpenState(false, { reason })
    if (reason === 'select' || reason === 'escape' || reason === 'keyboard') focusTrigger()
  }

  // `open` may also change from outside (controlled, defaultOpen): the list always starts on the chosen option and
  // forgets where it was when it closes.
  useLayoutEffect(() => {
    if (open) {
      setPageDirection(directionOf(triggerRef.current))
      if (core.current().activeKey === null) core.send({ type: 'focus', strategy: 'selected' }, { reason: 'keyboard' })
    } else if (core.current().focused || core.current().activeKey !== null) {
      core.send({ type: 'setActive', key: null }, { reason: 'keyboard' })
      core.send({ type: 'blur' }, { reason: 'keyboard' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useLayer(live, {
    element: () => popupRef.current,
    ignore: () => [triggerRef.current],
    onEscape: () => hide('escape'),
    onOutsidePress: () => hide('outside'),
  })

  // A popup left open by an owner while the control became disabled or read-only is closed for good, not just hidden.
  useEffect(() => {
    if (openState && (disabled || readOnly)) setOpenState(false, { reason: 'focus-out' })
  }, [openState, disabled, readOnly, setOpenState])

  const canClear = clearable && core.values.length > 0 && !disabled && !readOnly
  const clear = () => {
    if (core.values.length === 0 || disabled || readOnly) return
    core.setValues([], 'clear')
    focusTrigger()
  }

  /** Sends a key to the engine and closes a single choice once an option was chosen. */
  const sendKey = (event: KeyboardEvent, reason: ListboxChangeReason): boolean => {
    const key = toListboxKey(event)
    if (!key) return false
    const before = core.current().activeKey
    const { handled, effects, state } = core.send(key, { reason })
    // Typing the name of the option the list opened on moves nothing, yet the user named it.
    const named = reason === 'typeahead' && core.list.model.typeahead(state.typeahead.text, before) !== null
    if (state.activeKey !== before || named) moved.current = true
    if (!core.multiple && effects.some((effect) => effect.type === 'activate')) hide('select')
    return handled
  }

  const onClosedKey = (event: KeyboardEvent) => {
    const key = toListboxKey(event)
    if (!key || key.ctrl || key.meta) return
    if (clearable && (key.key === 'Delete' || key.key === 'Backspace')) {
      event.preventDefault()
      clear()
      return
    }
    // A space continues a name being typed («عبد الله»); otherwise it opens the list.
    const { typeahead } = core.current()
    const typing = typeahead.text !== '' && performance.now() - typeahead.at <= DEFAULT_TYPEAHEAD_TIMEOUT_MS
    if (!key.alt && isTextKey(key.key) && (key.key !== ' ' || (typing && !core.multiple))) {
      event.preventDefault()
      if (core.multiple) {
        show('typeahead', 'selected')
        sendKey(event, 'typeahead')
      } else {
        // As a native select does: typing on the closed control chooses the option it reaches.
        core.send(key, { reason: 'typeahead', context: { selectOnFocus: true }, from: core.values[0] ?? null })
        core.send({ type: 'setActive', key: null }, { reason: 'typeahead' })
      }
      return
    }
    if (!OPENING_KEYS.has(key.key) || (key.alt && !key.key.startsWith('Arrow'))) return
    event.preventDefault()
    const chosen = core.values.some((value) => core.list.model.enabled.has(value))
    show('keyboard', key.key === 'Home' ? 'first' : key.key === 'End' ? 'last' : key.key === 'ArrowUp' && !chosen ? 'last' : 'selected')
  }

  const onOpenKey = (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      // Not prevented: the popup holds nothing tabbable, so focus moves on from the trigger by itself.
      const { activeKey } = core.current()
      if (commitOnTab && !core.multiple && moved.current && activeKey !== null) core.send({ type: 'key', key: 'Enter' }, { reason: 'tab' })
      hide('tab-out')
      return
    }
    if (event.key === 'ArrowUp' && event.altKey) {
      event.preventDefault()
      if (!core.multiple && core.current().activeKey !== null) core.send({ type: 'key', key: 'Enter' }, { reason: 'keyboard' })
      hide('keyboard')
      return
    }
    // Escape belongs to the overlay layer stack, so a dialog around the select stays open.
    if (event.key === 'Escape') return
    // Enter and Space would click the button and close the list even when no option is active.
    if (sendKey(event, reasonOfKey(event.key)) || event.key === 'Enter' || event.key === ' ') event.preventDefault()
  }

  const count = core.values.length
  const first = core.selectedOptions[0]
  // A stored value whose option has not arrived is shown as it is rather than as «nothing chosen».
  const valueText = count === 0 ? null : count > 1 ? text.selected(count, environment.numerals) : (first?.label ?? (loading ? text.loading : core.values[0]!))

  const { id: controlId, ...aria } = field.controlAria
  return {
    ids,
    open,
    setOpen: (next) => {
      if (!next) hide('trigger')
      else if (!disabled && !readOnly) show('trigger', 'selected')
    },
    value: core.value,
    valueText,
    placeholder: options.placeholder ?? text.placeholder,
    text,
    options: core.list.options,
    nodes: core.list.nodes,
    selectedOptions: core.selectedOptions,
    activeValue: core.activeValue,
    status: core.status,
    invalid: field.invalid,
    error: field.error,
    canClear,
    clear,
    triggerRef,
    getLabelProps: () => ({
      id: ids.label,
      htmlFor: controlId,
      // A label click on a <button> would press it; on a native select it only moves focus.
      onClick: (event) => {
        event.preventDefault()
        triggerRef.current?.focus()
      },
    }),
    getTriggerProps: () => ({
      ref: setTrigger,
      id: controlId,
      type: 'button',
      role: 'combobox',
      disabled,
      'aria-haspopup': 'listbox',
      'aria-expanded': open,
      'aria-controls': open ? listId : undefined,
      'aria-activedescendant': core.activeId,
      'aria-describedby': aria['aria-describedby'],
      'aria-invalid': aria['aria-invalid'],
      'aria-required': required ? true : undefined,
      'aria-readonly': readOnly ? true : undefined,
      'data-state': open ? 'open' : 'closed',
      'data-placeholder': count === 0 ? '' : undefined,
      onClick: (event) => {
        if (event.defaultPrevented || disabled || readOnly) return
        // Safari does not focus a button on click, and the keyboard is handled here.
        focusTrigger()
        if (open) hide('trigger')
        else show('trigger', 'selected')
      },
      onKeyDown: (event) => {
        if (event.defaultPrevented || disabled || readOnly) return
        if (isHeldActivation(event)) event.preventDefault()
        else if (open) onOpenKey(event)
        else onClosedKey(event)
      },
      // Firefox clicks a button on Space keyup even when keydown was prevented.
      onKeyUp: (event) => {
        if (event.key === ' ') event.preventDefault()
      },
      onBlur: (event) => {
        const to = event.relatedTarget as Node | null
        // No target: the window lost focus, or the press was on nothing; the layer handles presses.
        if (open && to && to !== triggerRef.current && !popupRef.current?.contains(to)) hide('focus-out')
      },
    }),
    getPopupProps: () => ({
      ref: setPopup,
      style: { position: 'fixed', ...(style ?? { left: 0, top: 0 }) },
      'data-state': 'open',
      'data-placement': position?.placement ?? placement,
      'data-positioned': position ? '' : undefined,
      // Focus stays on the trigger, whatever is pressed in the popup.
      onMouseDown: (event) => event.preventDefault(),
      // The popup's own box is only exposed as the scrim of the touch sheet.
      onClick: (event) => {
        if (event.target === event.currentTarget) hide('outside')
      },
    }),
    getListboxProps: () => ({
      ref: core.setListElement,
      id: listId,
      role: 'listbox',
      tabIndex: -1,
      'aria-labelledby': ids.label,
      'aria-multiselectable': core.multiple ? true : undefined,
      'aria-busy': loading ? true : undefined,
    }),
    getOptionProps: (value) => {
      const props = core.getOptionProps(value)
      return {
        ...props,
        onClick: (event) => {
          if (event.defaultPrevented || props['aria-disabled']) return
          props.onClick(event)
          if (!core.multiple) hide('select')
        },
        onPointerMove: (event) => {
          const before = core.current().activeKey
          props.onPointerMove(event)
          if (core.current().activeKey !== before) moved.current = false
        },
      }
    },
    getDescriptionProps: () => ({ id: ids.description }),
    getErrorProps: () => ({ id: ids.error }),
    getInputProps: field.getInputProps,
    hiddenInputs: field.hiddenInputs,
  }
}
