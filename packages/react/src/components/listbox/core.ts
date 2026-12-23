/**
 * The binding of @hayzo/headless/listbox to React, shared by useListbox and useSelect.
 *
 * All decisions (what a key does, what is selected, where type-to-select lands) are the engine's. This file keeps the
 * engine's state, feeds it events, turns its effects into value changes and scrolling, and derives option attributes.
 *
 * The value is the only source of truth for selection: before every event the engine's selection is set from the
 * current value, so a controlled owner that refuses a change is obeyed, and a stored value that is disabled or not in
 * the list (options still loading) is neither dropped nor replaced silently.
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from 'react'
import {
  createListboxState,
  isTextKey,
  listboxReducer,
  type ListboxContext,
  type ListboxEvent,
  type ListboxKeyEvent,
  type ListboxOrientation,
  type ListboxResult,
  type ListboxState,
  type ListboxStatus,
} from '@hayzo/headless/listbox'
import { useControllableState } from '../../platform/controllable'
import { directionOf, type ListboxDirection } from './environment'
import { arrangeOptions, sameListboxOptions, type ListboxOption, type ListboxOptionInput, type ListboxOptionList } from './options'

/** What made the value change. */
export type ListboxChangeReason = 'press' | 'keyboard' | 'typeahead' | 'tab' | 'clear' | 'reset' | 'autofill'

export interface ListboxChangeDetails<V extends string = string> {
  reason: ListboxChangeReason
  /** The chosen options in list order (label, description…), so a caller need not look them up. */
  options: readonly ListboxOption<V>[]
}

/** One value or `null`; with `multiple`, the chosen values in list order, or `null` when nothing is chosen. */
export interface ListboxSingleValue<V extends string = string> {
  multiple?: false
  value?: V | null
  defaultValue?: V | null
  onValueChange?: (value: V | null, details: ListboxChangeDetails<V>) => void
}
export interface ListboxMultipleValue<V extends string = string> {
  multiple: true
  value?: readonly V[] | null
  defaultValue?: readonly V[] | null
  onValueChange?: (value: readonly V[] | null, details: ListboxChangeDetails<V>) => void
}
export type ListboxValueProps<V extends string = string> = ListboxSingleValue<V> | ListboxMultipleValue<V>

type AnyValue<V extends string> = V | readonly V[] | null

interface CoreOptions<V extends string> {
  options: readonly ListboxOptionInput<V>[]
  valueProps: ListboxValueProps<V>
  /** Prefix of the ids of the options. */
  idBase: string
  direction: ListboxDirection | undefined
  disabled: boolean
  readOnly: boolean
  loading: boolean
  orientation?: Exclude<ListboxOrientation, 'grid'>
  selectOnFocus?: boolean
  deselectable?: boolean
  focusOnHover?: boolean
  /** Whether the user is on the list, so the active option is worth showing. */
  showActive: (state: ListboxState) => boolean
  /** The list has its final size: a requested scroll waits for this. */
  scrollReady: boolean
  /** Also bring the option into view in the page around the list. */
  scrollPage: boolean
}

export interface SendOptions {
  reason: ListboxChangeReason
  /** Engine settings for this event only. */
  context?: Partial<Pick<ListboxContext, 'selectOnFocus' | 'deselectable'>>
  /** Move from this option instead of the active one. */
  from?: string | null
  /** The pointer caused it: no scrolling and no focus ring. */
  quiet?: boolean
}

export interface ListboxCore<V extends string> {
  list: ListboxOptionList<V>
  status: ListboxStatus
  state: ListboxState
  multiple: boolean
  /** Current value as a list, in list order; empty when nothing is chosen. */
  values: readonly V[]
  /** Current value in the shape the caller uses. */
  value: AnyValue<V>
  selectedOptions: readonly ListboxOption<V>[]
  activeValue: V | null
  activeId: string | undefined
  listRef: RefObject<HTMLElement | null>
  setListElement: (element: HTMLElement | null) => void
  send: (event: ListboxEvent, options: SendOptions) => ListboxResult
  current: () => ListboxState
  setValues: (values: readonly string[], reason: ListboxChangeReason) => void
  resetValue: () => void
  controlled: boolean
  optionId: (value: string) => string | undefined
  getOptionProps: (value: V) => ListboxOptionProps
}

export interface ListboxOptionProps {
  id: string | undefined
  role: 'option'
  'aria-selected': boolean
  'aria-disabled': true | undefined
  'data-selected': '' | undefined
  'data-active': '' | undefined
  /** The active option was reached with the keyboard: draw a focus ring. */
  'data-focus-visible': '' | undefined
  'data-disabled': '' | undefined
  onClick: (event: MouseEvent) => void
  onPointerMove: (event: PointerEvent) => void
}

const warned = new Set<string>()
export function warnOnce(message: string): void {
  if (warned.has(message)) return
  warned.add(message)
  console.warn(message)
}

/** A React key event as the engine reads it; null while an input method is composing. */
export function toListboxKey(event: KeyboardEvent): ListboxKeyEvent | null {
  if (event.nativeEvent.isComposing || event.key === 'Process') return null
  // AltGr reports ctrl+alt, but what it types is text.
  const altGraph = event.getModifierState('AltGraph')
  return {
    type: 'key',
    key: event.key,
    shift: event.shiftKey,
    ctrl: event.ctrlKey && !altGraph,
    alt: event.altKey && !altGraph,
    meta: event.metaKey,
    // The physical key only where `key` is not Latin («ش» for Ctrl+A); on AZERTY `code` names the wrong letter.
    code: /^[a-z]$/i.test(event.key) ? undefined : event.code || undefined,
  }
}

export function reasonOfKey(key: string): ListboxChangeReason {
  return key !== ' ' && isTextKey(key) ? 'typeahead' : 'keyboard'
}

const EDGE = 4

/** Scrolls the list just enough to show the option; the first option also shows what is above it (a group heading). */
function reveal(list: HTMLElement, option: HTMLElement, isFirst: boolean): void {
  const l = list.getBoundingClientRect()
  const o = option.getBoundingClientRect()
  if (isFirst) list.scrollTop = 0
  else if (o.top < l.top + EDGE) list.scrollTop -= l.top + EDGE - o.top
  else if (o.bottom > l.bottom - EDGE) list.scrollTop += o.bottom - l.bottom + EDGE
  if (o.left < l.left + EDGE) list.scrollLeft -= l.left + EDGE - o.left
  else if (o.right > l.right - EDGE) list.scrollLeft += o.right - l.right + EDGE
}

/** `''` reads as nothing chosen: no option can have it, and a field that looks filled but fails `required` explains nothing. */
const toList = <V extends string>(value: AnyValue<V> | undefined): readonly V[] => (value === null || value === undefined || value === '' ? [] : typeof value === 'string' ? [value] : value)

/** Enter or Space kept down: only the first press acts, or a held key would open a list, choose and reopen it. */
export function isHeldActivation(event: KeyboardEvent): boolean {
  return event.repeat && (event.key === 'Enter' || event.key === ' ')
}

export function useListboxCore<V extends string>(options: CoreOptions<V>): ListboxCore<V> {
  const { valueProps, idBase, direction, disabled, readOnly, loading, orientation = 'vertical', showActive, scrollReady, scrollPage } = options
  const multiple = valueProps.multiple === true

  const inputs = useRef(options.options)
  if (!sameListboxOptions(inputs.current, options.options)) inputs.current = options.options
  const stable = inputs.current
  const list = useMemo(() => arrangeOptions(stable as readonly ListboxOptionInput<V>[], warnOnce), [stable])

  const { value: valueProp, defaultValue, onValueChange } = valueProps as { value?: AnyValue<V>; defaultValue?: AnyValue<V>; onValueChange?: (value: AnyValue<V>, details: ListboxChangeDetails<V>) => void }
  const initial = useRef<AnyValue<V>>(defaultValue ?? null)
  const [value, setValue] = useControllableState<AnyValue<V>, ListboxChangeDetails<V>>(valueProp, initial.current, onValueChange)
  const controlled = valueProp !== undefined

  const selected = useMemo<ReadonlySet<string>>(() => new Set(toList(value)), [value])
  const values = useMemo(() => {
    const known = list.options.filter((option) => selected.has(option.value)).map((option) => option.value)
    return known.length === selected.size ? known : [...known, ...([...selected].filter((key) => !list.get(key)) as V[])]
  }, [list, selected])
  const selectedOptions = useMemo(() => values.flatMap((key) => list.get(key) ?? []), [list, values])

  const listRef = useRef<HTMLElement | null>(null)
  const setListElement = useCallback((element: HTMLElement | null) => void (listRef.current = element), [])

  const context: ListboxContext = {
    collection: list.collection,
    dir: direction ?? 'rtl',
    now: () => performance.now(),
    selectionMode: multiple ? 'multiple' : 'single',
    orientation,
    selectOnFocus: options.selectOnFocus,
    focusOnHover: options.focusOnHover,
    deselectable: options.deselectable,
    disabled,
    loading,
  }
  const [stored, setStored] = useState(() => createListboxState(context))
  // The list may have changed since the last event: `sync` repairs the active option and the status, purely.
  const withSelection = (state: ListboxState, keys: ReadonlySet<string>): ListboxState => (state.selectedKeys === keys ? state : { ...state, selectedKeys: keys })
  const state = listboxReducer(withSelection(stored, selected), { type: 'sync' }, context).state

  // Refs, so two events before a re-render see each other, and so the callbacks below keep their identity.
  const latest = useRef({ context, selected, state: stored, list, readOnly, controlled, direction })
  latest.current = { context, selected, state: stored, list, readOnly, controlled, direction }
  const scrollTo = useRef<string | null>(null)
  /** How the active option was last reached: a keyboard user needs a focus ring, a mouse user does not. */
  const [modality, setModality] = useState<'keyboard' | 'pointer'>('keyboard')

  const setValues = useCallback(
    (keys: readonly string[], reason: ListboxChangeReason) => {
      const now = latest.current
      if (sameKeys(keys, now.selected)) return
      const next = inListOrder(now.list, keys)
      if (!now.controlled) now.selected = new Set(next)
      const chosen = next.flatMap((key) => now.list.get(key) ?? [])
      const external: AnyValue<V> = multiple ? (next.length > 0 ? (next as readonly string[] as readonly V[]) : null) : ((next[0] as V | undefined) ?? null)
      setValue(external, { reason, options: chosen })
    },
    [multiple, setValue],
  )

  const send = useCallback(
    (event: ListboxEvent, { reason, context: settings, from, quiet }: SendOptions): ListboxResult => {
      const now = latest.current
      const before = now.selected
      const base = withSelection(now.state, before)
      const result = listboxReducer(
        from === undefined ? base : { ...base, activeKey: from },
        event,
        { ...now.context, ...settings, dir: now.direction ?? directionOf(listRef.current) },
      )
      if (quiet || event.type === 'press' || event.type === 'pointerMove') setModality('pointer')
      else if (event.type === 'key' || event.type === 'text' || event.type === 'focus') setModality('keyboard')
      now.state = result.state
      setStored(result.state)
      for (const effect of result.effects) {
        if (effect.type === 'scrollIntoView' && !quiet) scrollTo.current = effect.key
        if (effect.type !== 'selectionChange' || now.readOnly) continue
        // A range or «select all» can neither unchoose a disabled option nor lose a value whose option has not arrived.
        const locked = multiple ? [...before].filter((key) => (!now.list.get(key) || now.list.get(key)?.disabled) && !effect.selectedKeys.includes(key)) : []
        setValues([...effect.selectedKeys, ...locked], reason)
      }
      return result
    },
    [multiple, setValues],
  )

  // The options arrived, or the active one left, while the user is on the list: go to the chosen option again.
  useLayoutEffect(() => {
    if (state.focused && state.activeKey === null && state.status === 'ready') send({ type: 'focus' }, { reason: 'keyboard' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, send])

  const optionId = (key: string): string | undefined => {
    const index = list.model.indexOf.get(key)
    return index === undefined ? undefined : `${idBase}-option-${index}`
  }
  const activeKey = showActive(state) ? state.activeKey : null
  const activeId = activeKey === null ? undefined : optionId(activeKey)

  useLayoutEffect(() => {
    const element = listRef.current
    if (scrollTo.current === null || !element || !scrollReady) return
    const id = optionId(scrollTo.current)
    const index = list.model.indexOf.get(scrollTo.current)
    scrollTo.current = null
    const option = id ? element.ownerDocument.getElementById(id) : null
    if (!option) return
    reveal(element, option, index === 0)
    if (scrollPage) option.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  })

  const pointerAt = useRef<string | null>(null)
  return {
    list,
    status: state.status,
    state,
    multiple,
    values,
    value,
    selectedOptions,
    activeValue: activeKey as V | null,
    activeId,
    listRef,
    setListElement,
    send,
    current: () => latest.current.state,
    setValues,
    resetValue: () => {
      if (!controlled) setValues(toList(initial.current), 'reset')
    },
    controlled,
    optionId,
    getOptionProps: (key) => {
      const off = disabled || !!list.get(key)?.disabled
      const active = key === activeKey
      return {
        id: optionId(key),
        role: 'option',
        'aria-selected': selected.has(key),
        'aria-disabled': off ? true : undefined,
        'data-selected': selected.has(key) ? '' : undefined,
        'data-active': active ? '' : undefined,
        'data-focus-visible': active && modality === 'keyboard' ? '' : undefined,
        'data-disabled': off ? '' : undefined,
        onClick: (event) => {
          if (!event.defaultPrevented) send({ type: 'press', key, shift: event.shiftKey, ctrl: event.ctrlKey, meta: event.metaKey }, { reason: 'press' })
        },
        onPointerMove: (event) => {
          // Scrolling with the keyboard moves options under a still pointer; only a pointer that moved counts.
          const at = `${event.screenX},${event.screenY}`
          if (!options.focusOnHover || event.pointerType === 'touch' || at === pointerAt.current) return
          pointerAt.current = at
          if (latest.current.state.activeKey !== key || modality !== 'pointer') send({ type: 'pointerMove', key }, { reason: 'press' })
        },
      }
    },
  }
}

function sameKeys(keys: readonly string[], selected: ReadonlySet<string>): boolean {
  const next = new Set(keys)
  return next.size === selected.size && [...next].every((key) => selected.has(key))
}

function inListOrder(list: ListboxOptionList, keys: readonly string[]): string[] {
  const wanted = new Set(keys)
  const known = list.options.filter((option) => wanted.has(option.value)).map((option) => option.value)
  return [...known, ...keys.filter((key) => !list.get(key))]
}
