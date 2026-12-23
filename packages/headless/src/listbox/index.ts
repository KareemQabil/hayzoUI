/**
 * Listbox engine — the state machine behind Select, ListBox and the popup of a Combobox.
 *
 * A pure reducer: (state, event, ctx) → { state, effects, handled }. No DOM, no timers; direction and
 * clock are parameters. It composes the existing engines instead of re-implementing them:
 *
 *   collection  key registry and item data            ../collection
 *   selection   single / multiple / range / toggle    ../selection
 *   keyboard    key → logical move, RTL mirroring      ../keyboard
 *   typeahead   Arabic-tolerant type-to-select         ../typeahead (through ./typeahead-buffer)
 *
 * Pattern: WAI-ARIA APG "Listbox". Differences are listed in README.md.
 * Evidence level: unit-verified only.
 */
import type { Collection } from '../collection/index'
import { gridKeyAction, listKeyAction, type Dir, type KeyInput, type ListMove } from '../keyboard/index'
import { selectionReducer, type SelectionAction, type SelectionMode } from '../selection/index'
import { DEFAULT_TYPEAHEAD_TIMEOUT_MS } from '../typeahead/index'
import { getOptionModel, toCollection, type ItemInput, type OptionModel, type OptionRow } from './model'
import {
  EMPTY_TYPEAHEAD,
  createLogicalClock,
  extendsLogicalBuffer,
  isTextKey,
  typeaheadActive,
  typeaheadStep,
  type TypeaheadBuffer,
} from './typeahead-buffer'

export { EngineInputError, getOptionModel, toCollection } from './model'
export type { EngineInputErrorCode, ItemInput, OptionModel, OptionRow } from './model'
export { EMPTY_TYPEAHEAD, isTextKey } from './typeahead-buffer'
export type { TypeaheadBuffer } from './typeahead-buffer'
export type { Dir, SelectionMode }

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ListboxOrientation = 'vertical' | 'horizontal' | 'grid'

/** `loading` and `empty` both mean "no options"; `ready` means at least one option exists. */
export type ListboxStatus = 'ready' | 'empty' | 'loading'

export interface ListboxState {
  /** The virtually focused option (aria-activedescendant / roving tabindex target). Never a disabled key. */
  readonly activeKey: string | null
  /** Selected option keys. Independent of `activeKey`. */
  readonly selectedKeys: ReadonlySet<string>
  /** Pivot of range selection (selection engine's anchor). */
  readonly anchorKey: string | null
  readonly focused: boolean
  readonly typeahead: TypeaheadBuffer
  readonly status: ListboxStatus
}

export interface ListboxContext {
  collection: Collection<unknown>
  /** Direction of the surface. Only horizontal and grid orientations read it; it is still never guessed. */
  dir: Dir
  /** Clock in milliseconds. Read at most once per event, and only for typeahead. */
  now: () => number
  /** Default 'single'. */
  selectionMode?: SelectionMode
  /** Default 'vertical'. */
  orientation?: ListboxOrientation
  /** Grid orientation: options per row. Default 1. */
  columns?: number
  /** Options (lists) or rows (grids) moved by PageUp / PageDown. Default 10. */
  pageSize?: number
  /** Arrow keys wrap from the last option to the first. Default false. Grids never wrap. */
  wrap?: boolean
  /** Selection follows the active option. Default false. */
  selectOnFocus?: boolean
  /** Pointer movement over an option makes it active (popup lists). Default false. */
  focusOnHover?: boolean
  /** Single mode only: activating the selected option clears the selection. Default false. */
  deselectable?: boolean
  /** Extra disabled keys (options or sections), on top of each item's own `disabled`. */
  disabledKeys?: ReadonlySet<string>
  /** The whole listbox is disabled: user events change nothing. */
  disabled?: boolean
  /** Options are being fetched. With no options the status is 'loading' instead of 'empty'. */
  loading?: boolean
  /** Default true. */
  typeahead?: boolean
  /** Default 500 (the typeahead engine's default). */
  typeaheadTimeoutMs?: number
}

export interface ListboxKeyEvent extends KeyInput {
  type: 'key'
  /**
   * `KeyboardEvent.code`, optional. Used only to recognise Ctrl/⌘+A by its physical key: on an Arabic
   * layout `key` is «ش», not "a".
   */
  code?: string
}

export type ListboxEvent =
  | ListboxKeyEvent
  /** Committed text for typeahead that did not arrive as a key (IME commit). Never pre-edit text. */
  | { type: 'text'; text: string }
  /** The listbox received focus. 'auto' (default) keeps a valid active option, else the selected one, else the first. */
  | { type: 'focus'; strategy?: 'auto' | 'selected' | 'first' | 'last' }
  | { type: 'blur' }
  /** Click / tap on an option. */
  | { type: 'press'; key: string; shift?: boolean; ctrl?: boolean; meta?: boolean }
  | { type: 'pointerMove'; key: string }
  | { type: 'setActive'; key: string | null }
  /** Controlled sync of the selection. Emits no `selectionChange`. */
  | { type: 'setSelected'; keys: readonly string[] }
  | { type: 'selectAll' }
  | { type: 'clear' }
  /** The collection or context changed: repair the state against it. */
  | { type: 'sync' }

export type ListboxEffect =
  /** The active option changed. Roving-tabindex bindings focus it; active-descendant bindings read the state. */
  | { type: 'focus'; key: string }
  /** Keyboard-originated move: bring the option into view. */
  | { type: 'scrollIntoView'; key: string }
  /** `selectedKeys` are in document order. `value` is the first of them, or null. */
  | { type: 'selectionChange'; selectedKeys: readonly string[]; value: string | null }
  /** The user acted on an option (Enter, Space, click). A single Select closes on this. */
  | { type: 'activate'; key: string; via: 'enter' | 'space' | 'press' }
  /** The option list became empty, started loading, or arrived. The binding owns the wording. */
  | { type: 'announce'; code: 'empty' | 'loading' | 'loaded'; count: number }

export interface ListboxResult {
  readonly state: ListboxState
  readonly effects: readonly ListboxEffect[]
  /** True when the event was consumed (the binding calls preventDefault). False means "not ours". */
  readonly handled: boolean
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

interface Settings {
  mode: SelectionMode
  orientation: ListboxOrientation
  columns: number
  pageSize: number
  wrap: boolean
  selectOnFocus: boolean
  timeoutMs: number
}

function wholeAtLeastOne(n: number | undefined, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback
  const whole = Math.floor(n)
  return whole < 1 ? 1 : whole
}

function settings(ctx: ListboxContext): Settings {
  const timeout = ctx.typeaheadTimeoutMs
  return {
    mode: ctx.selectionMode ?? 'single',
    orientation: ctx.orientation ?? 'vertical',
    columns: wholeAtLeastOne(ctx.columns, 1),
    pageSize: wholeAtLeastOne(ctx.pageSize, 10),
    wrap: ctx.wrap === true,
    selectOnFocus: ctx.selectOnFocus === true,
    timeoutMs: typeof timeout !== 'number' || Number.isNaN(timeout) ? DEFAULT_TYPEAHEAD_TIMEOUT_MS : Math.max(0, timeout),
  }
}

function statusOf(model: OptionModel, ctx: ListboxContext): ListboxStatus {
  if (model.optionKeys.length > 0) return 'ready'
  return ctx.loading === true ? 'loading' : 'empty'
}

interface Draft {
  activeKey: string | null
  selectedKeys: ReadonlySet<string>
  anchorKey: string | null
  focused: boolean
  typeahead: TypeaheadBuffer
  status: ListboxStatus
  /** Emit scrollIntoView when the active key changed. */
  scroll: boolean
  /** Selection changed by a controlled sync: no selectionChange effect. */
  silent: boolean
  handled: boolean
  extra: ListboxEffect[]
}

function sameMembers(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a === b) return true
  if (a.size !== b.size) return false
  for (const key of a) if (!b.has(key)) return false
  return true
}

/** Selected keys in document order; keys that are no longer options keep their insertion order at the end. */
function orderedSelection(selected: ReadonlySet<string>, model: OptionModel): string[] {
  if (selected.size === 0) return []
  const out = model.optionKeys.filter((key) => selected.has(key))
  if (out.length !== selected.size) for (const key of selected) if (!model.indexOf.has(key)) out.push(key)
  return out
}

function select(d: Draft, action: SelectionAction, model: OptionModel, ctx: ListboxContext, mode: SelectionMode): void {
  const next = selectionReducer({ selected: d.selectedKeys, anchor: d.anchorKey }, action, {
    mode,
    collection: ctx.collection,
    disabled: model.unselectable,
  })
  // The reducer never returns raw 'all'.
  if (next.selected !== 'all') d.selectedKeys = next.selected
  d.anchorKey = next.anchor
}

function firstEnabled(model: OptionModel): string | null {
  return model.enabledKeys[0] ?? null
}

function lastEnabled(model: OptionModel): string | null {
  return model.enabledKeys[model.enabledKeys.length - 1] ?? null
}

function firstSelectedEnabled(selected: ReadonlySet<string>, model: OptionModel): string | null {
  if (selected.size === 0) return null
  for (const key of model.enabledKeys) if (selected.has(key)) return key
  return null
}

/** Where a one-dimensional move lands. Returns `active` itself when there is nowhere to go. */
function listTarget(move: Exclude<ListMove, null>, active: string | null, model: OptionModel, s: Settings): string | null {
  const keys = model.optionKeys
  const count = keys.length
  const ok = (i: number): boolean => {
    const key = keys[i]
    return key !== undefined && model.enabled.has(key)
  }
  const at = active === null ? -1 : (model.indexOf.get(active) ?? -1)
  if (at < 0) return move === 'prev' || move === 'last' || move === 'pagePrev' ? lastEnabled(model) : firstEnabled(model)
  switch (move) {
    case 'first':
      return firstEnabled(model)
    case 'last':
      return lastEnabled(model)
    case 'next':
      for (let i = at + 1; i < count; i++) if (ok(i)) return keys[i] ?? active
      if (s.wrap) for (let i = 0; i < at; i++) if (ok(i)) return keys[i] ?? active
      return active
    case 'prev':
      for (let i = at - 1; i >= 0; i--) if (ok(i)) return keys[i] ?? active
      if (s.wrap) for (let i = count - 1; i > at; i--) if (ok(i)) return keys[i] ?? active
      return active
    case 'pageNext': {
      const goal = Math.min(at + s.pageSize, count - 1)
      for (let i = goal; i < count; i++) if (ok(i)) return keys[i] ?? active
      for (let i = goal - 1; i > at; i--) if (ok(i)) return keys[i] ?? active
      return active
    }
    case 'pagePrev': {
      const goal = Math.max(at - s.pageSize, 0)
      for (let i = goal; i >= 0; i--) if (ok(i)) return keys[i] ?? active
      for (let i = goal + 1; i < at; i++) if (ok(i)) return keys[i] ?? active
      return active
    }
  }
}

/**
 * Where a grid key lands. `undefined` means the key is not a grid key. Options fill rows of `columns`
 * cells in document order; column 0 is inline-start. A disabled target is skipped in the direction of
 * travel, falling back toward the starting cell; a move with nowhere to go stays put.
 */
function gridTarget(e: KeyInput, active: string | null, model: OptionModel, s: Settings, dir: Dir): string | null | undefined {
  const keys = model.optionKeys
  const count = keys.length
  const cols = s.columns
  if (count === 0) {
    return gridKeyAction(e, { dir, rows: 1, cols: 1, pos: { row: 0, col: 0 }, pageSize: s.pageSize }) === null ? undefined : null
  }
  const rows = Math.ceil(count / cols)
  const at = active === null ? -1 : (model.indexOf.get(active) ?? -1)
  if (at < 0) {
    const probe = gridKeyAction(e, { dir, rows, cols, pos: { row: 0, col: 0 }, pageSize: s.pageSize })
    if (probe === null) return undefined
    return e.key === 'End' ? lastEnabled(model) : firstEnabled(model)
  }
  const pos = { row: Math.floor(at / cols), col: at % cols }
  const target = gridKeyAction(e, { dir, rows, cols, pos, pageSize: s.pageSize })
  if (target === null) return undefined
  // Ctrl/⌘+Home and Ctrl/⌘+End mean "the first / last option of the grid", wherever disabled cells are.
  if ((e.ctrl === true || e.meta === true) && (e.key === 'Home' || e.key === 'End')) {
    return (e.key === 'Home' ? firstEnabled(model) : lastEnabled(model)) ?? active
  }

  const vertical = target.row !== pos.row && target.col === pos.col
  let goal = target.row * cols + target.col
  if (vertical) while (goal >= count) goal -= cols // the last row may be short: fall back to the lowest real cell
  else goal = Math.min(goal, count - 1)
  if (goal === at) return active

  const ok = (i: number): boolean => {
    const key = keys[i]
    return key !== undefined && model.enabled.has(key)
  }
  const sign = goal > at ? 1 : -1
  const unit = vertical ? cols : 1
  const goalRow = Math.floor(goal / cols)
  for (let i = goal; i >= 0 && i < count; i += sign * unit) {
    if (!vertical && Math.floor(i / cols) !== goalRow) break
    if (ok(i)) return keys[i] ?? active
  }
  for (let i = goal - sign * unit; sign > 0 ? i > at : i < at; i -= sign * unit) {
    if (ok(i)) return keys[i] ?? active
  }
  return active
}

const ARROWS: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

function isSelectAllKey(e: ListboxKeyEvent): boolean {
  if (e.code !== undefined) return e.code === 'KeyA'
  return e.key === 'a' || e.key === 'A'
}

function typeText(d: Draft, text: string, now: number, model: OptionModel, ctx: ListboxContext, s: Settings): void {
  const step = typeaheadStep(d.typeahead, text, now, s.timeoutMs)
  d.typeahead = step.buffer
  d.handled = true
  if (step.ignored) return
  const hit = model.typeahead(step.buffer.text, d.activeKey)
  if (hit === null) return
  d.activeKey = hit
  d.scroll = true
  if (s.selectOnFocus && s.mode !== 'none') select(d, { type: 'replace', key: hit }, model, ctx, s.mode)
}

function activate(
  d: Draft,
  via: 'enter' | 'space' | 'press',
  mods: { shift: boolean; chord: boolean },
  previousActive: string | null,
  model: OptionModel,
  ctx: ListboxContext,
  s: Settings,
): void {
  const key = d.activeKey
  if (key === null) return
  if (s.mode === 'multiple') {
    if (mods.shift) {
      if (d.anchorKey === null) d.anchorKey = previousActive ?? key
      select(d, { type: 'extendTo', key }, model, ctx, s.mode)
    } else if (via === 'press' && s.selectOnFocus && !mods.chord) {
      select(d, { type: 'replace', key }, model, ctx, s.mode)
    } else {
      select(d, { type: 'toggle', key }, model, ctx, s.mode)
    }
  } else if (s.mode === 'single') {
    select(d, { type: ctx.deselectable === true ? 'toggle' : 'replace', key }, model, ctx, s.mode)
  }
  d.extra.push({ type: 'activate', key, via })
}

function onKey(d: Draft, e: ListboxKeyEvent, model: OptionModel, ctx: ListboxContext, s: Settings): void {
  const chord = e.ctrl === true || e.meta === true
  const alt = e.alt === true
  const shift = e.shift === true

  if (chord && !alt && isSelectAllKey(e)) {
    if (s.mode !== 'multiple') return
    d.handled = true
    d.typeahead = EMPTY_TYPEAHEAD
    const everything = model.enabledKeys.length > 0 && model.enabledKeys.every((key) => d.selectedKeys.has(key))
    select(d, everything ? { type: 'clear' } : { type: 'selectAll' }, model, ctx, s.mode)
    return
  }

  // Navigation. In the "selection follows focus" multi-select model Ctrl+Arrow moves without selecting,
  // so the chord is hidden from the key map (which otherwise leaves Ctrl+Arrow to the application).
  const focusOnly = chord && !alt && s.mode === 'multiple' && s.selectOnFocus && ARROWS.has(e.key)
  let target: string | null | undefined
  if (s.orientation === 'grid') {
    target = gridTarget(focusOnly ? { key: e.key, shift } : e, d.activeKey, model, s, ctx.dir)
  } else {
    const move = listKeyAction(focusOnly ? { key: e.key, shift } : e, { orientation: s.orientation, dir: ctx.dir })
    target = move === null ? undefined : listTarget(move, d.activeKey, model, s)
  }
  if (target !== undefined) {
    d.handled = true
    d.typeahead = EMPTY_TYPEAHEAD
    if (target === null) return
    const previous = d.activeKey
    d.activeKey = target
    d.scroll = true
    if (s.mode === 'multiple') {
      if (shift) {
        if (d.anchorKey === null) d.anchorKey = previous ?? target
        select(d, { type: 'extendTo', key: target }, model, ctx, s.mode)
      } else if (s.selectOnFocus && !focusOnly) {
        select(d, { type: 'replace', key: target }, model, ctx, s.mode)
      }
    } else if (s.mode === 'single' && s.selectOnFocus) {
      select(d, { type: 'replace', key: target }, model, ctx, s.mode)
    }
    return
  }

  if (alt) return

  if (e.key === ' ') {
    // A space continues a typeahead in progress («عبد الله»); otherwise it activates.
    if (!chord && ctx.typeahead !== false && d.typeahead.text !== '') {
      const now = ctx.now()
      if (typeaheadActive(d.typeahead, now, s.timeoutMs)) {
        typeText(d, ' ', now, model, ctx, s)
        return
      }
    }
    d.typeahead = EMPTY_TYPEAHEAD
    if (d.activeKey === null) return
    d.handled = true
    activate(d, 'space', { shift, chord }, d.activeKey, model, ctx, s)
    return
  }

  if (e.key === 'Enter') {
    d.typeahead = EMPTY_TYPEAHEAD
    if (chord || d.activeKey === null) return
    d.handled = true
    activate(d, 'enter', { shift: false, chord: false }, d.activeKey, model, ctx, s)
    return
  }

  if (!chord && ctx.typeahead !== false && isTextKey(e.key)) {
    typeText(d, e.key, ctx.now(), model, ctx, s)
    return
  }

  if (e.key === 'Escape') d.typeahead = EMPTY_TYPEAHEAD
}

function finish(previous: ListboxState, d: Draft, model: OptionModel): ListboxResult {
  const effects: ListboxEffect[] = []
  let selectedKeys = d.selectedKeys
  if (selectedKeys !== previous.selectedKeys && sameMembers(selectedKeys, previous.selectedKeys)) {
    selectedKeys = previous.selectedKeys
  }
  if (selectedKeys !== previous.selectedKeys && !d.silent) {
    const ordered = orderedSelection(selectedKeys, model)
    effects.push({ type: 'selectionChange', selectedKeys: ordered, value: ordered[0] ?? null })
  }
  if (d.activeKey !== previous.activeKey && d.activeKey !== null) {
    effects.push({ type: 'focus', key: d.activeKey })
    if (d.scroll) effects.push({ type: 'scrollIntoView', key: d.activeKey })
  }
  for (const effect of d.extra) effects.push(effect)
  if (d.status !== previous.status) {
    effects.push({ type: 'announce', code: d.status === 'ready' ? 'loaded' : d.status, count: model.optionKeys.length })
  }

  const unchanged =
    d.activeKey === previous.activeKey &&
    selectedKeys === previous.selectedKeys &&
    d.anchorKey === previous.anchorKey &&
    d.focused === previous.focused &&
    d.typeahead === previous.typeahead &&
    d.status === previous.status
  const state: ListboxState = unchanged
    ? previous
    : {
        activeKey: d.activeKey,
        selectedKeys,
        anchorKey: d.anchorKey,
        focused: d.focused,
        typeahead: d.typeahead,
        status: d.status,
      }
  return { state, effects, handled: d.handled }
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export function listboxReducer(state: ListboxState, event: ListboxEvent, ctx: ListboxContext): ListboxResult {
  const model = getOptionModel(ctx.collection, ctx.disabledKeys)
  const s = settings(ctx)
  const d: Draft = {
    activeKey: state.activeKey,
    selectedKeys: state.selectedKeys,
    anchorKey: state.anchorKey,
    focused: state.focused,
    typeahead: state.typeahead,
    status: statusOf(model, ctx),
    scroll: false,
    silent: false,
    handled: false,
    extra: [],
  }

  // Repair against the current context, so no event ever leaves an impossible state behind.
  if (d.activeKey !== null && !model.enabled.has(d.activeKey)) d.activeKey = null
  if (s.mode === 'none') {
    if (d.selectedKeys.size > 0) d.selectedKeys = new Set<string>()
    d.anchorKey = null
  } else if (s.mode === 'single' && d.selectedKeys.size > 1) {
    const keep = orderedSelection(d.selectedKeys, model)[0]
    d.selectedKeys = new Set(keep === undefined ? [] : [keep])
  }

  const inert = ctx.disabled === true

  switch (event.type) {
    case 'key':
      if (!inert) onKey(d, event, model, ctx, s)
      break

    case 'text':
      if (!inert && ctx.typeahead !== false && typeof event.text === 'string' && event.text !== '') {
        typeText(d, event.text, ctx.now(), model, ctx, s)
      }
      break

    case 'focus': {
      d.focused = true
      const strategy = event.strategy ?? 'auto'
      let next: string | null
      if (strategy === 'first') next = firstEnabled(model)
      else if (strategy === 'last') next = lastEnabled(model)
      else if (strategy === 'auto' && d.activeKey !== null) next = d.activeKey
      else next = firstSelectedEnabled(d.selectedKeys, model) ?? firstEnabled(model)
      d.activeKey = next
      d.scroll = true
      break
    }

    case 'blur':
      d.focused = false
      d.typeahead = EMPTY_TYPEAHEAD
      break

    case 'press': {
      if (inert || !model.enabled.has(event.key)) break
      const previous = d.activeKey
      d.activeKey = event.key
      d.typeahead = EMPTY_TYPEAHEAD
      d.handled = true
      const chord = event.ctrl === true || event.meta === true
      activate(d, 'press', { shift: event.shift === true, chord }, previous, model, ctx, s)
      break
    }

    case 'pointerMove':
      if (!inert && ctx.focusOnHover === true && model.enabled.has(event.key)) d.activeKey = event.key
      break

    case 'setActive':
      if (event.key === null || model.enabled.has(event.key)) d.activeKey = event.key
      break

    case 'setSelected':
      d.silent = true
      select(d, { type: 'setMany', keys: event.keys }, model, ctx, s.mode)
      break

    case 'selectAll':
      if (!inert && s.mode === 'multiple') select(d, { type: 'selectAll' }, model, ctx, s.mode)
      break

    case 'clear':
      if (!inert) select(d, { type: 'clear' }, model, ctx, s.mode)
      break

    case 'sync':
      break

    default: {
      const exhaustive: never = event
      void exhaustive
    }
  }

  return finish(state, d, model)
}

// ---------------------------------------------------------------------------
// State construction and selectors
// ---------------------------------------------------------------------------

/**
 * Initial state for a context. Initial selected keys go through the selection engine, so disabled,
 * unknown and (in single mode) surplus keys are dropped.
 */
export function createListboxState(
  ctx: Pick<ListboxContext, 'collection' | 'disabledKeys' | 'selectionMode' | 'loading'>,
  init?: { selectedKeys?: Iterable<string>; activeKey?: string | null },
): ListboxState {
  const model = getOptionModel(ctx.collection, ctx.disabledKeys)
  const mode = ctx.selectionMode ?? 'single'
  const selection = selectionReducer(
    { selected: new Set<string>(), anchor: null },
    { type: 'setMany', keys: init?.selectedKeys === undefined ? [] : [...init.selectedKeys] },
    { mode, collection: ctx.collection, disabled: model.unselectable },
  )
  const active = init?.activeKey ?? null
  return {
    activeKey: active !== null && model.enabled.has(active) ? active : null,
    selectedKeys: selection.selected === 'all' ? new Set<string>() : selection.selected,
    anchorKey: selection.anchor,
    focused: false,
    typeahead: EMPTY_TYPEAHEAD,
    status: model.optionKeys.length > 0 ? 'ready' : ctx.loading === true ? 'loading' : 'empty',
  }
}

/** Section and option rows in document order, with effective `disabled`. */
export function listboxRows(ctx: Pick<ListboxContext, 'collection' | 'disabledKeys'>): readonly OptionRow[] {
  return getOptionModel(ctx.collection, ctx.disabledKeys).rows
}

/** Selected keys in document order. */
export function listboxSelectedKeys(state: ListboxState, ctx: Pick<ListboxContext, 'collection' | 'disabledKeys'>): readonly string[] {
  return orderedSelection(state.selectedKeys, getOptionModel(ctx.collection, ctx.disabledKeys))
}

/** The single value: the first selected key in document order, or null when nothing is selected. */
export function listboxValue(state: ListboxState, ctx: Pick<ListboxContext, 'collection' | 'disabledKeys'>): string | null {
  return listboxSelectedKeys(state, ctx)[0] ?? null
}

// ---------------------------------------------------------------------------
// Controller — the one-call form
// ---------------------------------------------------------------------------

export interface ListboxOptions extends Omit<ListboxContext, 'collection' | 'dir' | 'now'> {
  /** Strings (key and label at once), collection items, or a ready Collection. */
  items: readonly ItemInput[] | Collection<unknown>
  /** Default 'rtl'. Only horizontal and grid orientations read it. */
  dir?: Dir
  /** Clock for the typeahead timeout, e.g. `() => performance.now()`. Without it a logical clock is used (see README). */
  now?: () => number
  /** Initially selected keys. */
  selectedKeys?: Iterable<string>
  /** Called for every effect, after the state has been updated. */
  onEffect?: (effect: ListboxEffect, state: ListboxState) => void
}

export interface Listbox {
  readonly state: ListboxState
  /** First selected key in document order, or null. */
  readonly value: string | null
  readonly selectedKeys: readonly string[]
  readonly rows: readonly OptionRow[]
  readonly context: ListboxContext
  send(event: ListboxEvent): ListboxResult
  /** Replace items and/or options, then repair the state against them. */
  update(patch: Partial<Omit<ListboxOptions, 'selectedKeys' | 'now'>>): ListboxResult
}

/**
 * A listbox in one call: `createListbox({ items: ['القاهرة', 'الرياض'] })`.
 * A thin stateful wrapper over `listboxReducer`; everything it does can be done with the reducer alone.
 */
export function createListbox(options: ListboxOptions): Listbox {
  const { items, dir, now, selectedKeys, onEffect: initialOnEffect, ...rest } = options
  const logical = now === undefined ? createLogicalClock() : null
  let onEffect = initialOnEffect
  let ctx: ListboxContext = {
    ...rest,
    collection: toCollection(items),
    dir: dir ?? 'rtl',
    now: now ?? (logical as { now: () => number }).now,
  }
  let state = createListboxState(ctx, selectedKeys === undefined ? undefined : { selectedKeys })

  const send = (event: ListboxEvent): ListboxResult => {
    if (logical !== null) logical.tick(extendsLogicalBuffer(event))
    const result = listboxReducer(state, event, ctx)
    state = result.state
    if (onEffect !== undefined) for (const effect of result.effects) onEffect(effect, state)
    return result
  }

  return {
    get state() {
      return state
    },
    get value() {
      return listboxValue(state, ctx)
    },
    get selectedKeys() {
      return listboxSelectedKeys(state, ctx)
    },
    get rows() {
      return listboxRows(ctx)
    },
    get context() {
      return ctx
    },
    send,
    update(patch) {
      const { items: nextItems, dir: nextDir, onEffect: nextOnEffect, ...other } = patch
      ctx = { ...ctx, ...other }
      if (nextItems !== undefined) ctx.collection = toCollection(nextItems)
      if (nextDir !== undefined) ctx.dir = nextDir
      if ('onEffect' in patch) onEffect = nextOnEffect
      return send({ type: 'sync' })
    },
  }
}
