/**
 * @hayzo/headless/tree — tree view behaviour (WAI-ARIA APG "Tree View"), framework-free.
 *
 * Built on the collection engine (`flatten` gives the visible rows), the selection engine (single / multiple /
 * range) and the typeahead engine (Arabic-tolerant type-to-focus). Pure: no DOM, no timers, no `Date.now()`.
 * Every transition returns a new state plus effect data the binding must carry out (move DOM focus, load
 * children, run the node's default action). A transition that changes nothing returns the same state object.
 *
 * Direction is a parameter. Horizontal arrows are logical: the arrow that points into the indentation expands a
 * node or enters it, the other one collapses it or goes to the parent. In RTL that is ArrowLeft / ArrowRight.
 *
 * See README.md. Evidence level: unit-verified only.
 */
import { stripBidiControls } from '@hayzo/arabic'
import { createCollection, type Collection, type CollectionItem } from '../collection/index'
import type { KeyInput } from '../keyboard/index'
import {
  EMPTY_SELECTION,
  isSelected,
  selectionReducer,
  type SelectionAction,
  type SelectionMode,
  type SelectionState,
} from '../selection/index'
import { DEFAULT_TYPEAHEAD_TIMEOUT_MS, createTypeahead } from '../typeahead/index'
import type { Dir } from '../types'

export type { Dir, KeyInput, SelectionMode, SelectionState }

/** The direction used when none is given. hayzoUI is Arabic-first; the React binding always passes the scope's direction. */
export const DEFAULT_TREE_DIR: Dir = 'rtl'

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

/** One node as the developer writes it. Only `key` and `textValue` are required. */
export interface TreeNode<T = unknown> {
  key: string
  /** Plain-text label: used by typeahead and by the binding's accessible name. */
  textValue: string
  value?: T
  disabled?: boolean
  children?: readonly TreeNode<T>[]
  /** True for a branch whose children are not in the data yet (they are loaded when it is first expanded). */
  hasChildren?: boolean
}

export type TreeLoadStatus = 'loading' | 'loaded' | 'error'

/** One keystroke kept for typeahead. The buffer is recomputed from these, so the state stays plain data. */
export interface TreeTypeaheadInput {
  readonly char: string
  readonly at: number
}

export interface TreeState {
  readonly expanded: ReadonlySet<string>
  readonly focused: string | null
  readonly selection: SelectionState
  /** Lazy branches only. A key that is absent has not been asked for yet. */
  readonly loading: ReadonlyMap<string, TreeLoadStatus>
  readonly typeahead: readonly TreeTypeaheadInput[]
}

export const EMPTY_TREE: TreeState = Object.freeze({
  expanded: new Set<string>() as ReadonlySet<string>,
  focused: null,
  selection: EMPTY_SELECTION,
  loading: new Map<string, TreeLoadStatus>() as ReadonlyMap<string, TreeLoadStatus>,
  typeahead: Object.freeze([]) as readonly TreeTypeaheadInput[],
})

export interface TreeContext {
  collection: Collection<unknown>
  /** Default {@link DEFAULT_TREE_DIR}. */
  dir?: Dir
  /** Default 'single'. */
  selectionMode?: SelectionMode
  /** Keys of branches whose children are loaded on first expansion. */
  lazy?: ReadonlySet<string>
  /** Default 500 ms (the typeahead engine's default). */
  typeaheadTimeoutMs?: number
  /** Single selection only: moving focus also selects. Default false. */
  selectionFollowsFocus?: boolean
}

export type TreeMove = 'next' | 'prev' | 'first' | 'last' | 'parent' | 'firstChild'

export type TreeAction =
  | { type: 'expand'; key: string }
  | { type: 'collapse'; key: string }
  | { type: 'toggleExpanded'; key: string }
  /** APG `*`: expand every branch that is a sibling of `key` (and `key` itself). */
  | { type: 'expandSiblings'; key: string }
  | { type: 'expandAll' }
  | { type: 'collapseAll' }
  | { type: 'focus'; key: string }
  | { type: 'blur' }
  /** `extend` (Shift+arrow) also extends a multiple selection over the visible rows. */
  | { type: 'move'; to: TreeMove; extend?: boolean }
  /** The arrow that points into the indentation: expand a closed branch, else go to its first child. */
  | { type: 'into' }
  /** The arrow that points out of the indentation: collapse an open branch, else go to the parent. */
  | { type: 'out' }
  | { type: 'toggleSelected'; key: string }
  | { type: 'selectOnly'; key: string }
  | { type: 'extendSelectionTo'; key: string }
  | { type: 'selectAllVisible' }
  | { type: 'clearSelection' }
  /** Enter: run the node's default action. In single selection it also selects the node. */
  | { type: 'activate'; key: string }
  /** `now` is the binding's clock in ms. Without it every keystroke starts a new search. */
  | { type: 'typeahead'; char: string; now?: number }
  /** The binding has put the children into the collection it now passes as context. */
  | { type: 'loadSucceeded'; key: string }
  | { type: 'loadFailed'; key: string }
  /** The collection changed: forget keys that no longer exist. */
  | { type: 'sync' }

export type TreeEffect =
  /** Fetch the children of a lazy branch, then dispatch `loadSucceeded` or `loadFailed`. */
  | { type: 'load'; key: string }
  /** Move DOM focus to this node. */
  | { type: 'focus'; key: string }
  | { type: 'activate'; key: string }

export interface TreeTransition {
  readonly state: TreeState
  readonly effects: readonly TreeEffect[]
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

interface FlatRow {
  key: string
  depth: number
  parent: string | null
}

const NO_EFFECTS: readonly TreeEffect[] = Object.freeze([])
const NO_KEYS: readonly string[] = Object.freeze([])

function flat(state: TreeState, ctx: TreeContext): readonly FlatRow[] {
  return ctx.collection.flatten(state.expanded)
}

function isFocusable(ctx: TreeContext, key: string): boolean {
  const item = ctx.collection.get(key)
  return item !== undefined && item.disabled !== true
}

function childrenOf(ctx: TreeContext, key: string | null): readonly CollectionItem<unknown>[] {
  if (key === null) return ctx.collection.items
  return ctx.collection.get(key)?.children ?? []
}

function isBranch(state: TreeState, ctx: TreeContext, key: string): boolean {
  if (childrenOf(ctx, key).length > 0) return true
  return ctx.lazy?.has(key) === true && state.loading.get(key) !== 'loaded'
}

function focusableKeys(rows: readonly FlatRow[], ctx: TreeContext): string[] {
  const out: string[] = []
  for (const row of rows) if (isFocusable(ctx, row.key)) out.push(row.key)
  return out
}

function selectionCtx(ctx: TreeContext): { mode: SelectionMode; collection: Collection<unknown> } {
  return { mode: ctx.selectionMode ?? 'single', collection: ctx.collection }
}

function select(state: TreeState, ctx: TreeContext, action: SelectionAction): TreeState {
  const selection = selectionReducer(state.selection, action, selectionCtx(ctx))
  return selection === state.selection ? state : { ...state, selection }
}

/** Range selection over the rows the user can see, so a collapsed branch never selects its hidden children. */
function extendVisible(state: TreeState, ctx: TreeContext, key: string): TreeState {
  if ((ctx.selectionMode ?? 'single') !== 'multiple') return select(state, ctx, { type: 'replace', key })
  const rows = flat(state, ctx).map((row) => row.key)
  const anchor = state.selection.anchor
  const from = anchor === null ? -1 : rows.indexOf(anchor)
  const to = rows.indexOf(key)
  if (from < 0 || to < 0) return select(state, ctx, { type: 'replace', key })
  return select(state, ctx, { type: 'setMany', keys: rows.slice(Math.min(from, to), Math.max(from, to) + 1) })
}

function withFocus(state: TreeState, ctx: TreeContext, key: string, effects: TreeEffect[]): TreeState {
  if (state.focused === key) return state
  effects.push({ type: 'focus', key })
  let next: TreeState = { ...state, focused: key }
  if (ctx.selectionFollowsFocus === true && (ctx.selectionMode ?? 'single') === 'single') {
    next = select(next, ctx, { type: 'replace', key })
  }
  return next
}

/**
 * Where focus goes when the row holding it is about to be hidden and `anchor` (the branch that hides it, or its
 * root ancestor) cannot take it because it is disabled: the nearest focusable row that stays visible, looking
 * upward first. With no such row focus is cleared, so `focused` never names a row that is not on screen.
 */
function rescueFocus(next: TreeState, ctx: TreeContext, anchor: string, effects: TreeEffect[]): TreeState {
  if (isFocusable(ctx, anchor)) return withFocus(next, ctx, anchor, effects)
  const rows = flat(next, ctx)
  const at = rows.findIndex((row) => row.key === anchor)
  for (let i = at - 1; i >= 0; i--) if (isFocusable(ctx, rows[i]!.key)) return withFocus(next, ctx, rows[i]!.key, effects)
  for (let i = at + 1; i < rows.length; i++) if (isFocusable(ctx, rows[i]!.key)) return withFocus(next, ctx, rows[i]!.key, effects)
  return { ...next, focused: null }
}

function expandOne(state: TreeState, ctx: TreeContext, key: string, effects: TreeEffect[]): TreeState {
  if (ctx.collection.get(key) === undefined || !isBranch(state, ctx, key) || state.expanded.has(key)) return state
  const expanded = new Set(state.expanded).add(key)
  const needsLoad = childrenOf(ctx, key).length === 0 && state.loading.get(key) !== 'loading'
  if (!needsLoad) return { ...state, expanded }
  effects.push({ type: 'load', key })
  return { ...state, expanded, loading: new Map(state.loading).set(key, 'loading') }
}

function collapseOne(state: TreeState, ctx: TreeContext, key: string, effects: TreeEffect[]): TreeState {
  if (!state.expanded.has(key)) return state
  // Focus must not end up on a row that is about to disappear: it goes to the branch being closed.
  let focusInside = false
  if (state.focused !== null && state.focused !== key) {
    const parents = new Map(flat(state, ctx).map((row) => [row.key, row.parent]))
    for (let at = parents.get(state.focused) ?? null; at !== null; at = parents.get(at) ?? null) {
      if (at === key) {
        focusInside = true
        break
      }
    }
  }
  const expanded = new Set(state.expanded)
  expanded.delete(key)
  const next: TreeState = { ...state, expanded }
  return focusInside ? rescueFocus(next, ctx, key, effects) : next
}

function timeoutOf(ctx: TreeContext): number {
  const t = ctx.typeaheadTimeoutMs
  return typeof t !== 'number' || Number.isNaN(t) ? DEFAULT_TYPEAHEAD_TIMEOUT_MS : Math.max(0, t)
}

/**
 * Replays the kept keystrokes through the typeahead engine, so the matching rules (Arabic folding, cycling on a
 * repeated letter, timeout) are that engine's and nothing is re-implemented here. Earlier keystrokes are replayed
 * against an empty key list: they only rebuild the buffer.
 */
function runTypeahead(
  history: readonly TreeTypeaheadInput[],
  char: string,
  now: number | undefined,
  keys: readonly string[],
  textOf: (key: string) => string,
  from: string | null,
  timeoutMs: number,
): { match: string | null; history: readonly TreeTypeaheadInput[] } {
  const at = now ?? 0
  const last = history[history.length - 1]
  const expired = now === undefined || (last !== undefined && at - last.at > timeoutMs)
  const kept = expired ? [] : history
  let clock = 0
  const engine = createTypeahead({ timeoutMs, now: () => clock })
  for (const input of kept) {
    clock = input.at
    engine.search(input.char, NO_KEYS, textOf, null)
  }
  clock = at
  const match = engine.search(char, keys, textOf, from)
  return { match, history: now === undefined ? kept : [...kept, { char, at }] }
}

function done(before: TreeState, state: TreeState, effects: TreeEffect[]): TreeTransition {
  return { state, effects: effects.length === 0 && state === before ? NO_EFFECTS : effects }
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export function treeReducer(state: TreeState, action: TreeAction, ctx: TreeContext): TreeTransition {
  const effects: TreeEffect[] = []
  switch (action.type) {
    case 'expand':
      return done(state, expandOne(state, ctx, action.key, effects), effects)

    case 'collapse':
      return done(state, collapseOne(state, ctx, action.key, effects), effects)

    case 'toggleExpanded':
      return done(
        state,
        state.expanded.has(action.key)
          ? collapseOne(state, ctx, action.key, effects)
          : expandOne(state, ctx, action.key, effects),
        effects,
      )

    case 'expandSiblings': {
      const row = flat(state, ctx).find((r) => r.key === action.key)
      if (row === undefined) return done(state, state, effects)
      let next = state
      for (const sibling of childrenOf(ctx, row.parent)) next = expandOne(next, ctx, sibling.key, effects)
      return done(state, next, effects)
    }

    case 'expandAll': {
      let next = state
      for (const key of ctx.collection.keys()) next = expandOne(next, ctx, key, effects)
      return done(state, next, effects)
    }

    case 'collapseAll': {
      if (state.expanded.size === 0) return done(state, state, effects)
      // Focus goes to the root-level ancestor of the focused row.
      let root: string | null = null
      if (state.focused !== null) {
        const parents = new Map(flat(state, ctx).map((row) => [row.key, row.parent]))
        root = state.focused
        for (let at = parents.get(root) ?? null; at !== null; at = parents.get(at) ?? null) root = at
      }
      let next: TreeState = { ...state, expanded: new Set<string>() }
      if (root !== null && root !== state.focused) next = rescueFocus(next, ctx, root, effects)
      return done(state, next, effects)
    }

    case 'focus': {
      const visible = flat(state, ctx).some((row) => row.key === action.key)
      if (!visible || !isFocusable(ctx, action.key)) return done(state, state, effects)
      return done(state, withFocus(state, ctx, action.key, effects), effects)
    }

    case 'blur':
      // Focus left the tree: the focused key is kept as the tab stop, only the typeahead buffer is dropped.
      return done(state, state.typeahead.length === 0 ? state : { ...state, typeahead: EMPTY_TREE.typeahead }, effects)

    case 'move': {
      const rows = flat(state, ctx)
      const keys = focusableKeys(rows, ctx)
      const at = state.focused === null ? -1 : keys.indexOf(state.focused)
      let target: string | undefined
      switch (action.to) {
        case 'first':
          target = keys[0]
          break
        case 'last':
          target = keys[keys.length - 1]
          break
        case 'next':
          target = at < 0 ? keys[0] : keys[at + 1]
          break
        case 'prev':
          target = at < 0 ? keys[keys.length - 1] : keys[at - 1]
          break
        case 'parent': {
          const parents = new Map(rows.map((row) => [row.key, row.parent]))
          let up = state.focused === null ? null : (parents.get(state.focused) ?? null)
          while (up !== null && !isFocusable(ctx, up)) up = parents.get(up) ?? null
          target = up ?? undefined
          break
        }
        case 'firstChild':
          if (state.focused !== null && state.expanded.has(state.focused)) {
            target = childrenOf(ctx, state.focused).find((child) => child.disabled !== true)?.key
          }
          break
      }
      if (target === undefined || target === state.focused) return done(state, state, effects)
      let next = state
      if (action.extend === true && (ctx.selectionMode ?? 'single') === 'multiple') {
        // A range needs a pivot: without one it starts at the row focus is leaving.
        if (next.selection.anchor === null && state.focused !== null) {
          next = select(next, ctx, { type: 'replace', key: state.focused })
        }
        next = withFocus(next, ctx, target, effects)
        next = extendVisible(next, ctx, target)
      } else {
        next = withFocus(next, ctx, target, effects)
      }
      return done(state, next, effects)
    }

    case 'into': {
      const key = state.focused
      if (key === null || !isBranch(state, ctx, key)) return done(state, state, effects)
      if (!state.expanded.has(key)) return done(state, expandOne(state, ctx, key, effects), effects)
      return treeReducer(state, { type: 'move', to: 'firstChild' }, ctx)
    }

    case 'out': {
      const key = state.focused
      if (key === null) return done(state, state, effects)
      if (state.expanded.has(key) && isBranch(state, ctx, key)) {
        return done(state, collapseOne(state, ctx, key, effects), effects)
      }
      return treeReducer(state, { type: 'move', to: 'parent' }, ctx)
    }

    case 'toggleSelected':
      return done(state, select(state, ctx, { type: 'toggle', key: action.key }), effects)

    case 'selectOnly':
      return done(state, select(state, ctx, { type: 'replace', key: action.key }), effects)

    case 'extendSelectionTo':
      return done(state, extendVisible(state, ctx, action.key), effects)

    case 'selectAllVisible': {
      if ((ctx.selectionMode ?? 'single') !== 'multiple') return done(state, state, effects)
      const keys = flat(state, ctx).map((row) => row.key)
      return done(state, select(state, ctx, { type: 'setMany', keys }), effects)
    }

    case 'clearSelection':
      return done(state, select(state, ctx, { type: 'clear' }), effects)

    case 'activate': {
      if (!isFocusable(ctx, action.key)) return done(state, state, effects)
      effects.push({ type: 'activate', key: action.key })
      const single = (ctx.selectionMode ?? 'single') === 'single'
      return done(state, single ? select(state, ctx, { type: 'replace', key: action.key }) : state, effects)
    }

    case 'typeahead': {
      const keys = focusableKeys(flat(state, ctx), ctx)
      // Bidi marks and isolates are invisible: a label written «RLM + محمد» still starts with «م», and a typed
      // mark is not a letter. The search engine keeps them, so they are removed here on both sides.
      const textOf = (key: string): string => stripBidiControls(ctx.collection.get(key)?.textValue ?? '').text
      const run = runTypeahead(state.typeahead, stripBidiControls(action.char).text, action.now, keys, textOf, state.focused, timeoutOf(ctx))
      const sameHistory = run.history.length === 0 && state.typeahead.length === 0
      let next: TreeState = sameHistory ? state : { ...state, typeahead: run.history }
      if (run.match !== null) next = withFocus(next, ctx, run.match, effects)
      return done(state, next, effects)
    }

    case 'loadSucceeded': {
      if (state.loading.get(action.key) !== 'loading') return done(state, state, effects)
      const loading = new Map(state.loading).set(action.key, 'loaded')
      let expanded = state.expanded
      if (childrenOf(ctx, action.key).length === 0 && expanded.has(action.key)) {
        // Loaded and empty: it is a leaf now, and a leaf is never expanded.
        const without = new Set(expanded)
        without.delete(action.key)
        expanded = without
      }
      return done(state, { ...state, loading, expanded }, effects)
    }

    case 'loadFailed': {
      if (state.loading.get(action.key) !== 'loading') return done(state, state, effects)
      const loading = new Map(state.loading).set(action.key, 'error')
      const expanded = new Set(state.expanded)
      expanded.delete(action.key)
      return done(state, { ...state, loading, expanded }, effects)
    }

    case 'sync': {
      const has = (key: string): boolean => ctx.collection.get(key) !== undefined
      const expanded = new Set([...state.expanded].filter(has))
      const loading = new Map([...state.loading].filter(([key]) => has(key)))
      // Focus survives only on a row that is still enabled and still on screen in the new collection.
      const stillShown = (key: string): boolean => isFocusable(ctx, key) && flat({ ...state, expanded }, ctx).some((row) => row.key === key)
      const focused = state.focused !== null && stillShown(state.focused) ? state.focused : null
      let selection = state.selection
      if (selection.selected !== 'all') {
        const kept = [...selection.selected].filter(has)
        if (kept.length !== selection.selected.size) {
          const anchor = selection.anchor !== null && has(selection.anchor) ? selection.anchor : null
          selection = { selected: new Set(kept), anchor }
        }
      }
      const unchanged =
        expanded.size === state.expanded.size &&
        loading.size === state.loading.size &&
        focused === state.focused &&
        selection === state.selection
      return done(state, unchanged ? state : { ...state, expanded, loading, focused, selection }, effects)
    }

    default: {
      const exhaustive: never = action
      void exhaustive
      return done(state, state, effects)
    }
  }
}

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

/**
 * The action a key asks for, or null when the key is not the tree's (leave the event alone).
 *
 *   ArrowDown / ArrowUp      next / previous visible node (Shift extends a multiple selection)
 *   ArrowRight / ArrowLeft   ltr: into / out;  rtl: out / into
 *   Home / End               first / last visible node (Shift extends)
 *   Enter                    activate the focused node
 *   Space                    toggle selection (Shift+Space extends the range to the focused node)
 *   *                        expand all siblings of the focused node
 *   Ctrl|Meta + A            select every visible node (multiple selection)
 *   a text key               typeahead (also the two-letter «لا» key of the Arabic layout)
 *
 * Alt + anything and Ctrl/Meta + arrow are not ours.
 */
export function treeKeyAction(e: KeyInput, state: TreeState, ctx: TreeContext, now?: number): TreeAction | null {
  if (e.alt) return null
  const chord = Boolean(e.ctrl || e.meta)
  const mode = ctx.selectionMode ?? 'single'
  const extend = Boolean(e.shift) && mode === 'multiple'
  const focused = state.focused
  switch (e.key) {
    case 'ArrowDown':
      return chord ? null : { type: 'move', to: 'next', extend }
    case 'ArrowUp':
      return chord ? null : { type: 'move', to: 'prev', extend }
    case 'ArrowRight':
      if (chord) return null
      return (ctx.dir ?? DEFAULT_TREE_DIR) === 'rtl' ? { type: 'out' } : { type: 'into' }
    case 'ArrowLeft':
      if (chord) return null
      return (ctx.dir ?? DEFAULT_TREE_DIR) === 'rtl' ? { type: 'into' } : { type: 'out' }
    case 'Home':
      return { type: 'move', to: 'first', extend }
    case 'End':
      return { type: 'move', to: 'last', extend }
    case 'Enter':
      return chord || focused === null ? null : { type: 'activate', key: focused }
    case ' ':
      if (focused === null || mode === 'none') return null
      return extend ? { type: 'extendSelectionTo', key: focused } : { type: 'toggleSelected', key: focused }
    case '*':
      return chord || focused === null ? null : { type: 'expandSiblings', key: focused }
    default:
      break
  }
  if (chord) return (e.key === 'a' || e.key === 'A') && mode === 'multiple' ? { type: 'selectAllVisible' } : null
  // Text keys go to typeahead. A named key ("Tab", "F5", "Dead", "Process") is an ASCII word of several
  // letters; one code point is always text, and so is a longer value without ASCII letters — the «لا» key of
  // the Arabic layout types two letters at once.
  if ([...e.key].length !== 1 && (e.key === '' || /[A-Za-z]/.test(e.key))) return null
  // A direction mark typed from the keyboard (RLM, LRM, ALM, an isolate) is not text to search for.
  if (stripBidiControls(e.key).text === '') return null
  return now === undefined ? { type: 'typeahead', char: e.key } : { type: 'typeahead', char: e.key, now }
}

// ---------------------------------------------------------------------------
// View model
// ---------------------------------------------------------------------------

export interface TreeRow {
  key: string
  textValue: string
  /** aria-level (1 = root). */
  level: number
  /** aria-posinset (1-based) and aria-setsize among the siblings. */
  posInSet: number
  setSize: number
  parent: string | null
  branch: boolean
  /** aria-expanded: true / false for a branch, null for a leaf (omit the attribute). */
  expanded: boolean | null
  selected: boolean
  focused: boolean
  /** Exactly one row has tabindex=0. */
  tabStop: boolean
  disabled: boolean
  /** 'idle' for everything that is not a lazy branch in flight. `loading` maps to aria-busy. */
  loadStatus: 'idle' | TreeLoadStatus
}

/** The visible rows, top to bottom, with everything the `treeitem` attributes need. */
export function treeRows(state: TreeState, ctx: TreeContext): readonly TreeRow[] {
  const rows = flat(state, ctx)
  const seen = new Map<string, number>()
  const out: TreeRow[] = []
  for (const row of rows) {
    const item = ctx.collection.get(row.key)
    if (item === undefined) continue
    const groupId = row.parent ?? ''
    const pos = (seen.get(groupId) ?? 0) + 1
    seen.set(groupId, pos)
    const branch = isBranch(state, ctx, row.key)
    out.push({
      key: row.key,
      textValue: item.textValue,
      level: row.depth + 1,
      posInSet: pos,
      setSize: childrenOf(ctx, row.parent).length,
      parent: row.parent,
      branch,
      expanded: branch ? state.expanded.has(row.key) : null,
      selected: isSelected(state.selection, row.key, { collection: ctx.collection }),
      focused: state.focused === row.key,
      tabStop: false,
      disabled: item.disabled === true,
      loadStatus: state.loading.get(row.key) ?? 'idle',
    })
  }
  const stop =
    out.find((row) => row.focused && !row.disabled) ??
    out.find((row) => row.selected && !row.disabled) ??
    out.find((row) => !row.disabled)
  if (stop !== undefined) stop.tabStop = true
  return out
}

// ---------------------------------------------------------------------------
// One-call form
// ---------------------------------------------------------------------------

export interface TreeOptions {
  dir?: Dir
  selectionMode?: SelectionMode
  selectionFollowsFocus?: boolean
  defaultExpanded?: Iterable<string>
  typeaheadTimeoutMs?: number
  /** The binding's clock (ms). Needed for multi-letter typeahead; without it each keystroke searches alone. */
  now?: () => number
}

export interface TreeKeyResult extends TreeTransition {
  /** False when the key is not the tree's: do not call preventDefault. */
  readonly handled: boolean
}

export interface Tree<T> {
  readonly collection: Collection<T>
  readonly context: TreeContext
  readonly initial: TreeState
  reduce(state: TreeState, action: TreeAction): TreeTransition
  key(state: TreeState, e: KeyInput): TreeKeyResult
  rows(state: TreeState): readonly TreeRow[]
}

/** Turns developer nodes into a collection plus the set of lazy branches. Throws `CollectionError` on bad data. */
export function buildTreeCollection<T>(nodes: readonly TreeNode<T>[]): {
  collection: Collection<T>
  lazy: ReadonlySet<string>
} {
  const lazy = new Set<string>()
  const convert = (node: TreeNode<T>): CollectionItem<T> => {
    const item: CollectionItem<T> = { key: node.key, value: node.value as T, textValue: node.textValue }
    if (node.disabled !== undefined) item.disabled = node.disabled
    if (node.children !== undefined && node.children.length > 0) item.children = node.children.map(convert)
    else if (node.hasChildren === true) lazy.add(node.key)
    return item
  }
  return { collection: createCollection(nodes.map(convert)), lazy }
}

/**
 * The short form: `createTree(nodes)` gives the initial state and three bound functions.
 * Defaults: RTL, single selection, nothing expanded.
 */
export function createTree<T = unknown>(nodes: readonly TreeNode<T>[], options: TreeOptions = {}): Tree<T> {
  const { collection, lazy } = buildTreeCollection(nodes)
  const context: TreeContext = {
    collection,
    lazy,
    dir: options.dir ?? DEFAULT_TREE_DIR,
    selectionMode: options.selectionMode ?? 'single',
    selectionFollowsFocus: options.selectionFollowsFocus ?? false,
  }
  if (options.typeaheadTimeoutMs !== undefined) context.typeaheadTimeoutMs = options.typeaheadTimeoutMs
  let initial: TreeState = EMPTY_TREE
  if (options.defaultExpanded !== undefined) {
    const expanded = new Set([...options.defaultExpanded].filter((key) => childrenOf(context, key).length > 0))
    if (expanded.size > 0) initial = { ...EMPTY_TREE, expanded }
  }
  const now = options.now
  return {
    collection,
    context,
    initial,
    reduce: (state, action) => treeReducer(state, action, context),
    key(state, e) {
      const action = treeKeyAction(e, state, context, now === undefined ? undefined : now())
      if (action === null) return { state, effects: NO_EFFECTS, handled: false }
      return { ...treeReducer(state, action, context), handled: true }
    },
    rows: (state) => treeRows(state, context),
  }
}
