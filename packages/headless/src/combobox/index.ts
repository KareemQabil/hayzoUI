/**
 * Combobox engine — the state machine behind Combobox and Autocomplete.
 *
 * A pure reducer: (state, event, ctx) → { state, effects, handled }. No DOM, no timers, no network.
 * The text in the input and the committed value are separate; filtering is delegated to a matcher
 * (default: the tolerant Arabic match of @hayzo/arabic); focus stays in the input and the highlighted
 * option is an active descendant; asynchronous options are protected by request ids; nothing is
 * committed or rewritten while an IME composition is in progress.
 *
 * Pattern: WAI-ARIA APG "Combobox" (editable, list autocomplete). Differences are listed in README.md.
 * Evidence level: unit-verified only.
 */
import { matchText, normalizeForSearch } from '@hayzo/arabic'
import type { Collection } from '../collection/index'
import type { KeyInput } from '../keyboard/index'
import { TYPEAHEAD_SEARCH } from '../typeahead/index'
import { getOptionModel, toCollection, type ItemInput, type OptionModel } from '../listbox/model'

export { EngineInputError, toCollection } from '../listbox/model'
export type { EngineInputErrorCode, ItemInput } from '../listbox/model'

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

/** [start, end) offsets into the option's ORIGINAL text (UTF-16 units), for highlighting. */
export type HighlightRange = readonly [number, number]

export interface ComboboxMatch {
  readonly match: boolean
  readonly ranges: readonly HighlightRange[]
}

/** Decides whether an option is shown for a query, and which parts of its text to highlight. */
export type ComboboxMatcher = (query: string, text: string, key: string) => ComboboxMatch

/**
 * The tolerance profile of the default matcher: hamza and alef forms, ى ≈ ي, ة ≈ ه; diacritics, tatweel,
 * digit systems and Latin case are always folded by `normalizeForSearch`.
 */
export const COMBOBOX_SEARCH = TYPEAHEAD_SEARCH

// Zero-width and bidi control characters a keyboard can insert without the user seeing them.
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u061c\ufeff]/g

/**
 * The query as it is compared: compatibility forms unfolded (NFKC turns the Arabic presentation forms that
 * PDFs and old systems produce — «ﻻ», «ﷲ», «ﺑ» — into ordinary letters) and invisible format characters
 * removed. A view for matching only: the text in the input is never changed.
 */
export function cleanQuery(query: string): string {
  return query.normalize('NFKC').replace(INVISIBLE, '')
}

function isBlank(query: string): boolean {
  return cleanQuery(query).trim() === ''
}

/** Default matcher: tolerant substring match from @hayzo/arabic, ranges in the option's original text. */
export const defaultComboboxMatcher: ComboboxMatcher = (query, text) => matchText(cleanQuery(query), text, COMBOBOX_SEARCH)

function comparable(text: string): string {
  return normalizeForSearch(cleanQuery(text), COMBOBOX_SEARCH).text.trim()
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * A committed value. `key` is the option's key, or null for free text that matches no option
 * (only when `allowsCustomValue`). An empty combobox has the value `null`, never an empty object.
 */
export interface ComboboxValue {
  readonly key: string | null
  readonly text: string
}

/** Key of the "create «text»" row. It can be the active key; it is never a value. */
export const COMBOBOX_CREATE_KEY = '\u0000hayzo:create'

export interface ComboboxState {
  /** What the input shows. */
  readonly inputValue: string
  readonly value: ComboboxValue | null
  readonly open: boolean
  /** Active descendant: an enabled visible option, the create row, or null. Always null while closed. */
  readonly activeKey: string | null
  /** The text the list is filtered by. '' shows every option. Not always equal to `inputValue`. */
  readonly query: string
  readonly composing: boolean
  readonly focused: boolean
  /** The request whose answer is awaited (remote filtering), or null. */
  readonly pending: { readonly id: number; readonly query: string } | null
  /** The last request id issued. Ids only grow. */
  readonly requestSeq: number
  /** The query whose results the collection currently holds (remote filtering), or null before the first answer. */
  readonly loadedQuery: string | null
  readonly loadError: boolean
}

export interface ComboboxContext {
  collection: Collection<unknown>
  /** Default {@link defaultComboboxMatcher}. */
  matcher?: ComboboxMatcher
  /**
   * 'local' (default): the matcher decides which options are visible.
   * 'remote': the collection already holds the answer for the query; the engine emits `load` effects,
   * shows every option, and uses the matcher for highlight ranges only.
   */
  filter?: 'local' | 'remote'
  /** Free text that matches no option may be committed. Default false. */
  allowsCustomValue?: boolean
  /** Offer a "create" row when the text matches no option exactly (tolerantly compared). Default false. */
  allowsCreate?: boolean
  /** Highlight the first match while typing so Enter picks it. Default: true unless `allowsCustomValue`. */
  autoHighlight?: boolean
  /** On blur: 'commit' the text / highlighted option, or 'revert' the text to the committed value. Default: 'commit' when `allowsCustomValue`, else 'revert'. */
  blurBehavior?: 'commit' | 'revert'
  /** A second Escape (popup already closed) clears the text and the value. Default true. */
  clearOnEscape?: boolean
  /** The value may become null (emptying the text, clear button, Escape). Default true. */
  clearable?: boolean
  /** Arrow keys wrap around the list. Default true. */
  wrap?: boolean
  /** Options moved by PageUp / PageDown. Default 10. */
  pageSize?: number
  /** Filter on every `input` during a composition instead of waiting for its end. Default false. See README. */
  filterWhileComposing?: boolean
  /** Open the popup when the input receives focus. Default false. */
  openOnFocus?: boolean
  disabledKeys?: ReadonlySet<string>
  disabled?: boolean
  readOnly?: boolean
}

export interface ComboboxKeyEvent extends KeyInput {
  type: 'key'
  /** `KeyboardEvent.isComposing` (or keyCode 229). A key pressed during a composition belongs to the IME. */
  composing?: boolean
}

export type ComboboxOpenReason = 'input' | 'arrow' | 'toggle' | 'focus' | 'programmatic'
export type ComboboxCloseReason = 'escape' | 'commit' | 'blur' | 'outside' | 'toggle' | 'alt-arrow' | 'programmatic'
export type ComboboxCommitReason = 'enter' | 'press' | 'blur' | 'clear' | 'escape'
export type ComboboxInputReason = 'input' | 'commit' | 'revert' | 'clear'

export type ComboboxEvent =
  /** The input's text changed. `composing` mirrors `InputEvent.isComposing`. */
  | { type: 'input'; text: string; composing?: boolean }
  | { type: 'compositionStart' }
  /** `text` is the input's full text after the composition, when the binding has it. */
  | { type: 'compositionEnd'; text?: string }
  | ComboboxKeyEvent
  | { type: 'focus' }
  | { type: 'blur' }
  /** Click / tap on an option row (or the create row). */
  | { type: 'press'; key: string }
  | { type: 'pointerMove'; key: string }
  /** The trigger button. */
  | { type: 'toggle' }
  | { type: 'open' }
  | { type: 'close'; reason?: ComboboxCloseReason }
  /** The clear button. */
  | { type: 'clear' }
  /** The answer to request `requestId` is now in the collection. Ignored when stale. */
  | { type: 'loaded'; requestId: number }
  | { type: 'loadFailed'; requestId: number }
  /** Controlled sync of the value: a key, a full value, or null. Emits no `commit`. */
  | { type: 'setValue'; value: ComboboxValue | string | null }
  /** Controlled sync of the text. Emits no `inputChange`. */
  | { type: 'setInputValue'; text: string }
  /** The collection or context changed: repair the state against it. */
  | { type: 'sync' }

export type ComboboxEffect =
  | { type: 'open'; reason: ComboboxOpenReason }
  | { type: 'close'; reason: ComboboxCloseReason }
  /** The committed value changed. */
  | { type: 'commit'; value: ComboboxValue | null; reason: ComboboxCommitReason }
  /** The engine or the user changed the input text. */
  | { type: 'inputChange'; text: string; reason: ComboboxInputReason }
  /** Keyboard-originated highlight: bring the option into view. DOM focus stays in the input. */
  | { type: 'scrollIntoView'; key: string }
  /** A pointer action finished: put DOM focus back in the input. */
  | { type: 'focusInput' }
  /** Fetch options for `query`, then answer with `loaded` / `loadFailed` carrying this `requestId`. */
  | { type: 'load'; requestId: number; query: string }
  /** Request `requestId` was superseded; its answer will be ignored. */
  | { type: 'abort'; requestId: number }
  /** The create row was chosen. The application adds the option and syncs the value. */
  | { type: 'create'; text: string }
  /** For a live region. The binding owns the wording. */
  | { type: 'announce'; code: 'results' | 'empty' | 'loading' | 'error'; count: number }

export interface ComboboxResult {
  readonly state: ComboboxState
  readonly effects: readonly ComboboxEffect[]
  /** True when the event was consumed (the binding calls preventDefault). False means "not ours". */
  readonly handled: boolean
}

export interface ComboboxRow {
  readonly key: string
  readonly kind: 'section' | 'option' | 'create'
  readonly textValue: string
  readonly disabled: boolean
  readonly section: string | null
  /** Highlight ranges exactly as the matcher returned them. */
  readonly ranges: readonly HighlightRange[]
}

export type ComboboxStatus = 'ready' | 'empty' | 'loading' | 'error'

export interface ComboboxView {
  /** Visible rows in document order: sections that still have a visible option, options, then the create row. */
  readonly rows: readonly ComboboxRow[]
  /** Number of visible options (sections and the create row are not counted). */
  readonly count: number
  /** 'ready' when there is something to show; otherwise why the list is empty. */
  readonly status: ComboboxStatus
  /** A request is in flight (also true while older results are still shown). */
  readonly loading: boolean
}

// ---------------------------------------------------------------------------
// Visible rows (memoised per collection)
// ---------------------------------------------------------------------------

interface Visible {
  readonly rows: readonly ComboboxRow[]
  /** Keys the highlight can land on, in order: enabled visible options, then the create row. */
  readonly navigable: readonly string[]
  readonly navigableSet: ReadonlySet<string>
  readonly count: number
  readonly hasCreate: boolean
}

interface VisibleCache {
  query: string
  matcher: ComboboxMatcher
  disabledKeys: ReadonlySet<string> | undefined
  remote: boolean
  create: boolean
  visible: Visible
}

const visibleCache = new WeakMap<object, VisibleCache>()
const NO_RANGES: readonly HighlightRange[] = Object.freeze([])

function computeVisible(ctx: ComboboxContext, query: string): Visible {
  const matcher = ctx.matcher ?? defaultComboboxMatcher
  const remote = ctx.filter === 'remote'
  const create = ctx.allowsCreate === true
  const hit = visibleCache.get(ctx.collection)
  if (
    hit !== undefined &&
    hit.query === query &&
    hit.matcher === matcher &&
    hit.disabledKeys === ctx.disabledKeys &&
    hit.remote === remote &&
    hit.create === create
  ) {
    return hit.visible
  }

  const model = getOptionModel(ctx.collection, ctx.disabledKeys)
  const blank = isBlank(query)
  const wanted = blank ? '' : comparable(query)
  const rows: ComboboxRow[] = []
  const navigable: string[] = []
  let count = 0
  let exact = false
  // A section row is emitted lazily, just before its first visible option.
  const pendingSections = new Map<string, ComboboxRow>()

  for (const row of model.rows) {
    if (row.kind === 'section') {
      pendingSections.set(row.key, {
        key: row.key,
        kind: 'section',
        textValue: row.textValue,
        disabled: row.disabled,
        section: row.section,
        ranges: NO_RANGES,
      })
      continue
    }
    let ranges: readonly HighlightRange[] = NO_RANGES
    if (!blank) {
      const result = matcher(query, row.textValue, row.key)
      if (!result.match && !remote) continue
      if (result.match) ranges = result.ranges
      if (!exact && comparable(row.textValue) === wanted) exact = true
    }
    emitSections(row.section, model, pendingSections, rows)
    rows.push({ key: row.key, kind: 'option', textValue: row.textValue, disabled: row.disabled, section: row.section, ranges })
    count++
    if (!row.disabled) navigable.push(row.key)
  }

  // A query with nothing comparable in it (a bare diacritic or tatweel) names no option that could be found again.
  const hasCreate = create && !blank && wanted !== '' && !exact
  if (hasCreate) {
    rows.push({ key: COMBOBOX_CREATE_KEY, kind: 'create', textValue: query, disabled: false, section: null, ranges: NO_RANGES })
    navigable.push(COMBOBOX_CREATE_KEY)
  }

  const visible: Visible = { rows, navigable, navigableSet: new Set(navigable), count, hasCreate }
  visibleCache.set(ctx.collection, { query, matcher, disabledKeys: ctx.disabledKeys, remote, create, visible })
  return visible
}

function emitSections(section: string | null, model: OptionModel, pending: Map<string, ComboboxRow>, rows: ComboboxRow[]): void {
  if (section === null) return
  const row = pending.get(section)
  if (row === undefined) return
  pending.delete(section)
  emitSections(row.section, model, pending, rows)
  rows.push(row)
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

interface Settings {
  remote: boolean
  custom: boolean
  autoHighlight: boolean
  blur: 'commit' | 'revert'
  clearOnEscape: boolean
  clearable: boolean
  wrap: boolean
  pageSize: number
}

function settings(ctx: ComboboxContext): Settings {
  const custom = ctx.allowsCustomValue === true
  const page = ctx.pageSize
  return {
    remote: ctx.filter === 'remote',
    custom,
    autoHighlight: ctx.autoHighlight ?? !custom,
    blur: ctx.blurBehavior ?? (custom ? 'commit' : 'revert'),
    clearOnEscape: ctx.clearOnEscape !== false,
    clearable: ctx.clearable !== false,
    wrap: ctx.wrap !== false,
    pageSize: typeof page === 'number' && Number.isFinite(page) && page >= 1 ? Math.floor(page) : 10,
  }
}

interface Draft {
  inputValue: string
  value: ComboboxValue | null
  open: boolean
  activeKey: string | null
  query: string
  composing: boolean
  focused: boolean
  pending: { readonly id: number; readonly query: string } | null
  requestSeq: number
  loadedQuery: string | null
  loadError: boolean

  openReason: ComboboxOpenReason
  closeReason: ComboboxCloseReason
  commitReason: ComboboxCommitReason
  inputReason: ComboboxInputReason
  /** Value / text changed by a controlled sync: no commit / inputChange effect. */
  silentValue: boolean
  silentInput: boolean
  scroll: boolean
  /** Announce the result count when it is settled. */
  announce: boolean
  handled: boolean
  extra: ComboboxEffect[]
}

function sameValue(a: ComboboxValue | null, b: ComboboxValue | null): boolean {
  if (a === b) return true
  if (a === null || b === null) return false
  return a.key === b.key && a.text === b.text
}

/** Start a request for `query` if the popup is open and the collection does not already answer it. */
function requestOptions(d: Draft, query: string, s: Settings): void {
  if (!s.remote || !d.open) return
  if (d.pending !== null) {
    if (d.pending.query === query) return
    d.extra.push({ type: 'abort', requestId: d.pending.id })
    d.pending = null
  }
  if (d.loadedQuery === query && !d.loadError) return
  d.requestSeq += 1
  d.pending = { id: d.requestSeq, query }
  d.loadError = false
  d.extra.push({ type: 'load', requestId: d.requestSeq, query }, { type: 'announce', code: 'loading', count: 0 })
}

function highlightFirst(d: Draft, ctx: ComboboxContext, s: Settings): void {
  // Remote filtering: while the answer is awaited the rows still belong to an older query, so nothing is
  // highlighted for Enter to pick by accident. `loaded` highlights the first row of the real answer.
  const stale = s.remote && d.pending !== null
  d.activeKey = s.autoHighlight && d.open && !stale ? (computeVisible(ctx, d.query).navigable[0] ?? null) : null
}

/** The text changed for good (not a pre-edit): filter by it and open. */
function applyQuery(d: Draft, text: string, ctx: ComboboxContext, s: Settings): void {
  const changed = d.query !== text
  d.query = text
  if (text !== '' && !d.open) {
    d.open = true
    d.openReason = 'input'
  }
  if (changed) {
    requestOptions(d, text, s)
    d.announce = true
  }
  if (changed || d.activeKey === null) highlightFirst(d, ctx, s)
  // Emptying the text clears the value at once: an empty combobox has no value.
  if (text === '' && d.inputValue === '' && d.value !== null && s.clearable) {
    d.value = null
    d.commitReason = 'clear'
  }
}

function selectedIfVisible(d: Draft, ctx: ComboboxContext): string | null {
  const key = d.value?.key ?? null
  return key !== null && computeVisible(ctx, d.query).navigableSet.has(key) ? key : null
}

function openPopup(d: Draft, reason: ComboboxOpenReason, ctx: ComboboxContext, s: Settings): void {
  if (d.open) return
  d.open = true
  d.openReason = reason
  requestOptions(d, d.query, s)
}

function closePopup(d: Draft, reason: ComboboxCloseReason): void {
  if (d.open) {
    d.open = false
    d.closeReason = reason
  }
  d.activeKey = null
}

function setText(d: Draft, text: string, reason: ComboboxInputReason): void {
  if (d.inputValue !== text) {
    d.inputValue = text
    d.inputReason = reason
  }
}

function commitValue(d: Draft, value: ComboboxValue | null, reason: ComboboxCommitReason): void {
  if (!sameValue(d.value, value)) {
    d.value = value
    d.commitReason = reason
  }
  setText(d, value === null ? '' : value.text, value === null ? 'clear' : 'commit')
  d.query = ''
}

function commitOption(d: Draft, key: string, reason: ComboboxCommitReason, model: OptionModel): void {
  commitValue(d, { key, text: model.textOf(key) }, reason)
  closePopup(d, 'commit')
}

function chooseCreate(d: Draft): void {
  // The row shows the query, so the query is what gets created (they differ only mid-composition).
  d.extra.push({ type: 'create', text: d.query })
  closePopup(d, 'commit')
  // The edit is over: the list is no longer narrowed, and a value sync may now rewrite the text.
  d.query = ''
}

function choose(d: Draft, key: string, reason: ComboboxCommitReason, model: OptionModel): void {
  if (key === COMBOBOX_CREATE_KEY) chooseCreate(d)
  else commitOption(d, key, reason, model)
}

/** The enabled option whose text is exactly `text`, if there is exactly that option. */
function optionWithText(text: string, model: OptionModel): string | null {
  for (const key of model.enabledKeys) if (model.textOf(key) === text) return key
  return null
}

/** The single enabled option that equals `text` under the tolerant comparison, or null (none or several). */
function tolerantOption(text: string, model: OptionModel): string | null {
  const wanted = comparable(text)
  if (wanted === '') return null
  let found: string | null = null
  for (const key of model.enabledKeys) {
    if (comparable(model.textOf(key)) !== wanted) continue
    if (found !== null) return null
    found = key
  }
  return found
}

/** Commit what was typed as free text (or as the option with exactly that text). Custom values only. */
function commitTyped(d: Draft, reason: ComboboxCommitReason, model: OptionModel, s: Settings): void {
  const text = d.inputValue
  // Text made only of whitespace or invisible format characters is empty: an empty combobox has the value null.
  if (isBlank(text)) {
    commitValue(d, s.clearable ? null : d.value, reason)
    if (d.inputValue !== '') d.inputReason = 'revert'
    return
  }
  commitValue(d, { key: optionWithText(text, model), text }, reason)
}

function move(d: Draft, step: number, ctx: ComboboxContext, s: Settings): void {
  const keys = computeVisible(ctx, d.query).navigable
  const count = keys.length
  if (count === 0) {
    d.activeKey = null
    return
  }
  const at = d.activeKey === null ? -1 : keys.indexOf(d.activeKey)
  let next: number
  if (at < 0) next = step > 0 ? 0 : count - 1
  else if (Math.abs(step) === 1) {
    next = at + step
    if (next < 0 || next >= count) next = s.wrap ? (next + count) % count : at
  } else next = Math.max(0, Math.min(count - 1, at + step))
  d.activeKey = keys[next] ?? null
  d.scroll = true
}

function onKey(d: Draft, e: ComboboxKeyEvent, ctx: ComboboxContext, s: Settings, model: OptionModel): void {
  // A key pressed during a composition belongs to the IME (Enter confirms a candidate, Escape cancels it).
  if (d.composing || e.composing === true) return
  if (e.ctrl === true || e.meta === true) return
  const alt = e.alt === true

  switch (e.key) {
    case 'ArrowDown':
    case 'ArrowUp': {
      const down = e.key === 'ArrowDown'
      d.handled = true
      if (alt) {
        if (down) openPopup(d, 'arrow', ctx, s)
        else closePopup(d, 'alt-arrow')
        return
      }
      if (!d.open) {
        openPopup(d, 'arrow', ctx, s)
        const selected = selectedIfVisible(d, ctx)
        if (selected !== null) {
          d.activeKey = selected
          d.scroll = true
        } else move(d, down ? 1 : -1, ctx, s)
        return
      }
      move(d, down ? 1 : -1, ctx, s)
      return
    }

    case 'PageDown':
    case 'PageUp':
      if (alt || !d.open) return
      d.handled = true
      move(d, e.key === 'PageDown' ? s.pageSize : -s.pageSize, ctx, s)
      return

    case 'Enter': {
      if (alt) return
      if (d.open && d.activeKey !== null) {
        d.handled = true
        choose(d, d.activeKey, 'enter', model)
        return
      }
      if (s.custom) {
        // Closed popup: commit, but leave the key to the form (implicit submission).
        d.handled = d.open
        commitTyped(d, 'enter', model, s)
        closePopup(d, 'commit')
        return
      }
      // Strict value, nothing highlighted: swallow Enter only while the popup is open, so a form is
      // not submitted with text that is not a value.
      d.handled = d.open
      return
    }

    case 'Escape': {
      if (alt) return
      if (d.open) {
        d.handled = true
        closePopup(d, 'escape')
        return
      }
      if (s.clearOnEscape && s.clearable && (d.inputValue !== '' || d.value !== null)) {
        d.handled = true
        commitValue(d, null, 'escape')
      }
      return
    }

    default:
      // Home, End, ArrowLeft, ArrowRight, Tab and text keys belong to the input.
      return
  }
}

function onBlur(d: Draft, ctx: ComboboxContext, s: Settings, model: OptionModel): void {
  const wasOpen = d.open
  const active = d.activeKey
  d.focused = false
  d.composing = false
  closePopup(d, 'blur')

  if (ctx.readOnly === true || ctx.disabled === true) {
    d.query = ''
    return
  }
  const text = d.inputValue
  const committedText = d.value === null ? '' : d.value.text
  if (text === committedText) {
    d.query = ''
    return
  }
  if (text === '') {
    if (s.clearable) commitValue(d, null, 'blur')
    else commitValue(d, d.value, 'blur')
    d.inputReason = d.inputValue === '' ? 'clear' : 'revert'
    return
  }
  if (s.blur === 'revert') {
    setText(d, committedText, 'revert')
    d.query = ''
    return
  }
  if (s.custom) {
    commitTyped(d, 'blur', model, s)
    return
  }
  // Strict value, commit-on-blur: the highlighted option, else the one option the text names.
  const key = wasOpen && active !== null && active !== COMBOBOX_CREATE_KEY ? active : tolerantOption(text, model)
  if (key !== null) commitValue(d, { key, text: model.textOf(key) }, 'blur')
  else {
    setText(d, committedText, 'revert')
    d.query = ''
  }
}

function normaliseValue(input: ComboboxValue | string | null, model: OptionModel): ComboboxValue | null {
  // Empty is null: an empty key, or free text with no text, is not a value.
  if (input === null || input === '') return null
  if (typeof input === 'string') return { key: input, text: model.indexOf.has(input) ? model.textOf(input) : input }
  if (input.key === null && input.text === '') return null
  return { key: input.key, text: input.text }
}

function finish(previous: ComboboxState, d: Draft, ctx: ComboboxContext): ComboboxResult {
  // Invariants, enforced last so every path obeys them.
  if (!d.open) d.activeKey = null
  else if (d.activeKey !== null && !computeVisible(ctx, d.query).navigableSet.has(d.activeKey)) d.activeKey = null

  const effects: ComboboxEffect[] = []
  if (d.inputValue !== previous.inputValue && !d.silentInput) {
    effects.push({ type: 'inputChange', text: d.inputValue, reason: d.inputReason })
  }
  const value = sameValue(d.value, previous.value) ? previous.value : d.value
  if (value !== previous.value && !d.silentValue) effects.push({ type: 'commit', value, reason: d.commitReason })
  for (const effect of d.extra) effects.push(effect)
  if (d.open && !previous.open) effects.push({ type: 'open', reason: d.openReason })
  if (!d.open && previous.open) effects.push({ type: 'close', reason: d.closeReason })
  if (d.scroll && d.activeKey !== null && d.activeKey !== previous.activeKey) {
    effects.push({ type: 'scrollIntoView', key: d.activeKey })
  }
  if (d.announce && d.open && d.pending === null) {
    const count = computeVisible(ctx, d.query).count
    effects.push({ type: 'announce', code: d.loadError ? 'error' : count === 0 ? 'empty' : 'results', count })
  }

  const pending =
    d.pending !== null && previous.pending !== null && d.pending.id === previous.pending.id ? previous.pending : d.pending
  const unchanged =
    d.inputValue === previous.inputValue &&
    value === previous.value &&
    d.open === previous.open &&
    d.activeKey === previous.activeKey &&
    d.query === previous.query &&
    d.composing === previous.composing &&
    d.focused === previous.focused &&
    pending === previous.pending &&
    d.requestSeq === previous.requestSeq &&
    d.loadedQuery === previous.loadedQuery &&
    d.loadError === previous.loadError
  const state: ComboboxState = unchanged
    ? previous
    : {
        inputValue: d.inputValue,
        value,
        open: d.open,
        activeKey: d.activeKey,
        query: d.query,
        composing: d.composing,
        focused: d.focused,
        pending,
        requestSeq: d.requestSeq,
        loadedQuery: d.loadedQuery,
        loadError: d.loadError,
      }
  return { state, effects, handled: d.handled }
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export function comboboxReducer(state: ComboboxState, event: ComboboxEvent, ctx: ComboboxContext): ComboboxResult {
  const model = getOptionModel(ctx.collection, ctx.disabledKeys)
  const s = settings(ctx)
  const d: Draft = {
    inputValue: state.inputValue,
    value: state.value,
    open: state.open,
    activeKey: state.activeKey,
    query: state.query,
    composing: state.composing,
    focused: state.focused,
    pending: state.pending,
    requestSeq: state.requestSeq,
    loadedQuery: state.loadedQuery,
    loadError: state.loadError,
    openReason: 'programmatic',
    closeReason: 'programmatic',
    commitReason: 'clear',
    inputReason: 'input',
    silentValue: false,
    silentInput: false,
    scroll: false,
    announce: false,
    handled: false,
    extra: [],
  }
  // Repair against the current context first: a highlight that is gone (the collection or the disabled
  // keys changed) must not survive into the event's own logic.
  if (d.activeKey !== null && !(d.open && computeVisible(ctx, d.query).navigableSet.has(d.activeKey))) d.activeKey = null

  // `disabled` and `readOnly` freeze everything the user could change; bookkeeping events still run.
  const inert = ctx.disabled === true || ctx.readOnly === true

  switch (event.type) {
    case 'input': {
      if (inert) break
      const text = typeof event.text === 'string' ? event.text : ''
      setText(d, text, 'input')
      // An explicit flag from the event wins: `false` also ends a composition whose end event was never forwarded.
      if (event.composing !== undefined) d.composing = event.composing
      if (!d.composing || ctx.filterWhileComposing === true) applyQuery(d, text, ctx, s)
      break
    }

    case 'compositionStart':
      if (!inert) d.composing = true
      break

    case 'compositionEnd': {
      if (inert) break
      d.composing = false
      if (typeof event.text === 'string') setText(d, event.text, 'input')
      // Only now is the text final. If it did not change during the composition (a cancelled
      // pre-edit), there is nothing to filter and the popup stays as it was.
      if (d.inputValue !== (d.query === '' && state.value !== null ? state.value.text : d.query)) {
        applyQuery(d, d.inputValue, ctx, s)
      }
      break
    }

    case 'key':
      if (!inert) onKey(d, event, ctx, s, model)
      break

    case 'focus':
      d.focused = true
      if (!inert && ctx.openOnFocus === true) {
        openPopup(d, 'focus', ctx, s)
        d.activeKey = selectedIfVisible(d, ctx)
      }
      break

    case 'blur':
      onBlur(d, ctx, s, model)
      break

    case 'press': {
      if (inert || !d.open) break
      const visible = computeVisible(ctx, d.query)
      if (!visible.navigableSet.has(event.key)) break
      d.handled = true
      choose(d, event.key, 'press', model)
      d.extra.push({ type: 'focusInput' })
      break
    }

    case 'pointerMove':
      if (!inert && d.open && computeVisible(ctx, d.query).navigableSet.has(event.key)) d.activeKey = event.key
      break

    case 'toggle':
      if (inert) break
      d.handled = true
      if (d.open) closePopup(d, 'toggle')
      else {
        // The button means "show me everything": the list is not narrowed by the current text.
        d.query = ''
        openPopup(d, 'toggle', ctx, s)
        d.activeKey = selectedIfVisible(d, ctx)
      }
      d.extra.push({ type: 'focusInput' })
      break

    case 'open':
      if (inert || d.open) break
      openPopup(d, 'programmatic', ctx, s)
      d.activeKey = selectedIfVisible(d, ctx)
      break

    case 'close':
      closePopup(d, event.reason ?? 'programmatic')
      break

    case 'clear':
      if (inert || !s.clearable) break
      d.handled = true
      commitValue(d, null, 'clear')
      d.composing = false
      requestOptions(d, '', s)
      highlightFirst(d, ctx, s)
      d.extra.push({ type: 'focusInput' })
      break

    case 'loaded':
      if (d.pending === null || d.pending.id !== event.requestId) break
      d.handled = true
      d.loadedQuery = d.pending.query
      d.pending = null
      d.loadError = false
      d.announce = true
      if (d.open && d.activeKey === null) highlightFirst(d, ctx, s)
      break

    case 'loadFailed':
      if (d.pending === null || d.pending.id !== event.requestId) break
      d.handled = true
      d.pending = null
      d.loadError = true
      d.announce = true
      break

    case 'setValue': {
      d.silentValue = true
      d.silentInput = true
      const next = normaliseValue(event.value, model)
      d.value = next
      // The text follows the value unless the user is in the middle of editing it.
      if (!d.focused || d.query === '') d.inputValue = next === null ? '' : next.text
      break
    }

    case 'setInputValue':
      d.silentInput = true
      if (!d.composing) d.inputValue = typeof event.text === 'string' ? event.text : ''
      break

    case 'sync':
      if (d.open && d.activeKey === null && !d.composing && d.query !== '') highlightFirst(d, ctx, s)
      break

    default: {
      const exhaustive: never = event
      void exhaustive
    }
  }

  return finish(state, d, ctx)
}

// ---------------------------------------------------------------------------
// State construction and selectors
// ---------------------------------------------------------------------------

/** Initial state. `value` may be an option key, a full value, or null (empty). */
export function createComboboxState(
  ctx: Pick<ComboboxContext, 'collection' | 'disabledKeys'>,
  init?: { value?: ComboboxValue | string | null; inputValue?: string },
): ComboboxState {
  const model = getOptionModel(ctx.collection, ctx.disabledKeys)
  const value = normaliseValue(init?.value ?? null, model)
  return {
    inputValue: init?.inputValue ?? (value === null ? '' : value.text),
    value,
    open: false,
    activeKey: null,
    query: '',
    composing: false,
    focused: false,
    pending: null,
    requestSeq: 0,
    loadedQuery: null,
    loadError: false,
  }
}

/** What to render: visible rows with highlight ranges, and why the list is empty when it is. */
export function comboboxView(state: ComboboxState, ctx: ComboboxContext): ComboboxView {
  const visible = computeVisible(ctx, state.query)
  const loading = state.pending !== null
  let status: ComboboxStatus = 'ready'
  if (visible.rows.length === 0) status = loading ? 'loading' : state.loadError ? 'error' : 'empty'
  return { rows: visible.rows, count: visible.count, status, loading }
}

/** Whether an answer for `requestId` would still be accepted. Check it before putting the answer in the collection. */
export function isCurrentRequest(state: ComboboxState, requestId: number): boolean {
  return state.pending !== null && state.pending.id === requestId
}

// ---------------------------------------------------------------------------
// Controller — the one-call form
// ---------------------------------------------------------------------------

export interface ComboboxOptions extends Omit<ComboboxContext, 'collection'> {
  /** Strings (key and label at once), collection items, or a ready Collection. */
  items: readonly ItemInput[] | Collection<unknown>
  /** Initial value: an option key, a full value, or null. */
  value?: ComboboxValue | string | null
  /** Called for every effect, after the state has been updated. */
  onEffect?: (effect: ComboboxEffect, state: ComboboxState) => void
}

export interface Combobox {
  readonly state: ComboboxState
  readonly value: ComboboxValue | null
  readonly inputValue: string
  readonly open: boolean
  readonly view: ComboboxView
  readonly context: ComboboxContext
  send(event: ComboboxEvent): ComboboxResult
  /** Deliver the answer of a `load` effect. Returns false (and changes nothing) when the request is stale. */
  resolve(requestId: number, items: readonly ItemInput[] | Collection<unknown>): boolean
  /** Report that a `load` failed. Returns false when the request is stale. */
  reject(requestId: number): boolean
  /** Replace items and/or options, then repair the state against them. */
  update(patch: Partial<Omit<ComboboxOptions, 'value'>>): ComboboxResult
}

/**
 * A combobox in one call: `createCombobox({ items: ['القاهرة', 'الإسكندرية'] })`.
 * A thin stateful wrapper over `comboboxReducer`; everything it does can be done with the reducer alone.
 */
export function createCombobox(options: ComboboxOptions): Combobox {
  const { items, value: initialValue, onEffect: initialOnEffect, ...rest } = options
  let onEffect = initialOnEffect
  let ctx: ComboboxContext = { ...rest, collection: toCollection(items) }
  let state = createComboboxState(ctx, { value: initialValue ?? null })

  const send = (event: ComboboxEvent): ComboboxResult => {
    const result = comboboxReducer(state, event, ctx)
    state = result.state
    if (onEffect !== undefined) for (const effect of result.effects) onEffect(effect, state)
    return result
  }

  return {
    get state() {
      return state
    },
    get value() {
      return state.value
    },
    get inputValue() {
      return state.inputValue
    },
    get open() {
      return state.open
    },
    get view() {
      return comboboxView(state, ctx)
    },
    get context() {
      return ctx
    },
    send,
    resolve(requestId, nextItems) {
      if (!isCurrentRequest(state, requestId)) return false
      ctx = { ...ctx, collection: toCollection(nextItems) }
      send({ type: 'loaded', requestId })
      return true
    },
    reject(requestId) {
      if (!isCurrentRequest(state, requestId)) return false
      send({ type: 'loadFailed', requestId })
      return true
    },
    update(patch) {
      const { items: nextItems, onEffect: nextOnEffect, ...other } = patch
      ctx = { ...ctx, ...other }
      if (nextItems !== undefined) ctx.collection = toCollection(nextItems)
      if ('onEffect' in patch) onEffect = nextOnEffect
      return send({ type: 'sync' })
    },
  }
}
