/**
 * @hayzo/headless/disclosure — which panels are open, and which tab is active.
 *
 * Three small pure models:
 *   - disclosure / accordion: a set of open panels (one or many at a time, collapsible or not);
 *   - roving: the key → move → index functions of a one-tab-stop group, with the same semantics as
 *     `packages/react/src/behavior/roving.ts` so that file can be replaced by this module;
 *   - tabs: selection plus roving focus, with automatic or manual activation.
 *
 * No DOM, no timers. Direction is a parameter; horizontal arrows are logical (in RTL ArrowLeft is "next").
 *
 * See README.md. Evidence level: unit-verified only.
 */
import type { KeyInput } from '../keyboard/index'
import type { Dir } from '../types'

export type { Dir, KeyInput }

/** The direction used when none is given. hayzoUI is Arabic-first; the React binding always passes the scope's direction. */
export const DEFAULT_DISCLOSURE_DIR: Dir = 'rtl'

// ---------------------------------------------------------------------------
// Roving focus (compatible with packages/react/src/behavior/roving.ts)
// ---------------------------------------------------------------------------

export type RovingOrientation = 'horizontal' | 'vertical'
export type RovingMove = 'next' | 'prev' | 'first' | 'last'

export interface RovingKeyOptions {
  orientation: RovingOrientation
  dir: Dir
}

/**
 * The move a key asks for in a group with this orientation and direction, or null when the key is not ours.
 * 'horizontal' uses ArrowLeft / ArrowRight (mirrored in RTL), 'vertical' uses ArrowUp / ArrowDown; the other axis
 * is ignored. Home / End are first / last. Looks at the key only: callers reject Alt / Ctrl / Meta chords first.
 */
export function rovingMove(key: string, { orientation, dir }: RovingKeyOptions): RovingMove | null {
  if (key === 'Home') return 'first'
  if (key === 'End') return 'last'
  if (orientation === 'vertical') {
    if (key === 'ArrowDown') return 'next'
    if (key === 'ArrowUp') return 'prev'
    return null
  }
  if (key === 'ArrowRight') return dir === 'rtl' ? 'prev' : 'next'
  if (key === 'ArrowLeft') return dir === 'rtl' ? 'next' : 'prev'
  return null
}

/**
 * The index a move lands on, skipping disabled items. `current` may be -1 (nothing focused yet).
 * Returns -1 when no item is enabled; returns `current` when the move cannot go further without wrapping.
 */
export function rovingTargetIndex(disabled: readonly boolean[], current: number, move: RovingMove, wrap = true): number {
  const n = disabled.length
  const enabled = (i: number): boolean => i >= 0 && i < n && !disabled[i]
  if (move === 'first' || move === 'last') {
    if (move === 'first') {
      for (let i = 0; i < n; i++) if (enabled(i)) return i
    } else {
      for (let i = n - 1; i >= 0; i--) if (enabled(i)) return i
    }
    return -1
  }
  const step = move === 'next' ? 1 : -1
  for (let k = 1; k <= n; k++) {
    let i = current + step * k
    if (wrap) i = ((i % n) + n) % n
    else if (i < 0 || i >= n) break
    if (enabled(i)) return i
  }
  return enabled(current) ? current : rovingTargetIndex(disabled, current, move === 'next' ? 'first' : 'last', wrap)
}

const EMPTY_SET: ReadonlySet<string> = new Set<string>()

function asSet(keys: Iterable<string> | undefined): ReadonlySet<string> {
  if (keys === undefined) return EMPTY_SET
  return keys instanceof Set ? (keys as ReadonlySet<string>) : new Set(keys)
}

/**
 * `rovingTargetIndex` over keys: the key a move lands on, or null when no item is enabled.
 * With no current key (null, or a key that is not in the list) 'next' starts at the first enabled item and
 * 'prev' at the last. `rovingTargetIndex` itself is kept identical to roving.ts, where a wrapping 'prev' from
 * -1 lands one item short of the end.
 */
export function rovingTargetKey(
  keys: readonly string[],
  disabled: Iterable<string> | undefined,
  current: string | null,
  move: RovingMove,
  wrap = true,
): string | null {
  const off = asSet(disabled)
  const at = current === null ? -1 : keys.indexOf(current)
  const from: RovingMove = at >= 0 ? move : move === 'next' ? 'first' : move === 'prev' ? 'last' : move
  const index = rovingTargetIndex(keys.map((key) => off.has(key)), at, from, wrap)
  return keys[index] ?? null
}

// ---------------------------------------------------------------------------
// Disclosure / accordion
// ---------------------------------------------------------------------------

export interface DisclosureOptions {
  /** Several panels may be open at once. Default false: opening one closes the other. */
  multiple?: boolean
  /** The last open panel may be closed. Default true. When false, once a panel is open one always stays open. */
  collapsible?: boolean
  /** Panels the user cannot open or close. */
  disabled?: Iterable<string>
}

export type DisclosureAction =
  | { type: 'toggle'; key: string }
  | { type: 'open'; key: string }
  | { type: 'close'; key: string }
  /** Programmatic: replace the open set (de-duplicated; cut to the first key when not `multiple`). Ignores `disabled` and `collapsible`. */
  | { type: 'set'; keys: readonly string[] }
  /** `multiple` only. */
  | { type: 'openAll'; keys: readonly string[] }
  | { type: 'closeAll' }

/** Nothing open. */
export const NO_PANELS: readonly string[] = Object.freeze([])

/**
 * The open panels after an action, in the order they were opened. Returns the same array when nothing changes.
 * User actions (`toggle`, `open`, `close`, `openAll`, `closeAll`) respect `disabled` and `collapsible`.
 */
export function disclosureReducer(open: readonly string[], action: DisclosureAction, options: DisclosureOptions = {}): readonly string[] {
  const multiple = options.multiple === true
  const collapsible = options.collapsible !== false
  const disabled = asSet(options.disabled)

  const openKey = (key: string): readonly string[] => {
    if (disabled.has(key) || open.includes(key)) return open
    if (multiple) return [...open, key]
    // Single: the panel being replaced closes, unless it is disabled (the user cannot close it).
    return open.some((k) => disabled.has(k)) ? open : [key]
  }
  const closeKey = (key: string): readonly string[] => {
    if (disabled.has(key) || !open.includes(key)) return open
    if (!collapsible && open.length === 1) return open
    return open.filter((k) => k !== key)
  }

  switch (action.type) {
    case 'toggle':
      return open.includes(action.key) ? closeKey(action.key) : openKey(action.key)
    case 'open':
      return openKey(action.key)
    case 'close':
      return closeKey(action.key)
    case 'set': {
      const unique = [...new Set(action.keys)]
      const next = multiple ? unique : unique.slice(0, 1)
      return next.length === open.length && next.every((key, i) => key === open[i]) ? open : next
    }
    case 'openAll': {
      if (!multiple) return open
      const added = action.keys.filter((key) => !open.includes(key) && !disabled.has(key))
      return added.length === 0 ? open : [...open, ...new Set(added)]
    }
    case 'closeAll': {
      const kept = open.filter((key) => disabled.has(key))
      if (kept.length === open.length) return open
      // Not collapsible: one panel stays open — the one opened first.
      if (!collapsible && kept.length === 0) return open.length === 1 ? open : open.slice(0, 1)
      return kept
    }
    default: {
      const exhaustive: never = action
      void exhaustive
      return open
    }
  }
}

/** The short form: `toggleDisclosure(open, key)` — one panel at a time, collapsible. */
export function toggleDisclosure(open: readonly string[], key: string, options?: DisclosureOptions): readonly string[] {
  return disclosureReducer(open, { type: 'toggle', key }, options)
}

export interface DisclosureItem {
  key: string
  /** aria-expanded on the header button; the panel is hidden when false. */
  open: boolean
  disabled: boolean
  /**
   * True when activating the header would change nothing because this is the open panel of a non-collapsible
   * group: APG asks for aria-disabled="true" on that header (it stays focusable).
   */
  locked: boolean
}

/** One entry per panel, in `keys` order, with what the header button needs. */
export function disclosureItems(open: readonly string[], keys: readonly string[], options: DisclosureOptions = {}): DisclosureItem[] {
  const disabled = asSet(options.disabled)
  const collapsible = options.collapsible !== false
  return keys.map((key) => {
    const isOpen = open.includes(key)
    return { key, open: isOpen, disabled: disabled.has(key), locked: isOpen && !collapsible && open.length === 1 }
  })
}

/**
 * Optional header-to-header keys (not in APG's required set; Radix and Base UI add them): ArrowDown / ArrowUp /
 * Home / End, wrapping, skipping disabled headers. None of them depends on direction. Returns the header to
 * focus, or null when the key is not ours.
 */
export function disclosureKeyTarget(e: KeyInput, keys: readonly string[], current: string | null, options: DisclosureOptions = {}): string | null {
  if (e.alt || e.ctrl || e.meta) return null
  const move = rovingMove(e.key, { orientation: 'vertical', dir: 'ltr' })
  return move === null ? null : rovingTargetKey(keys, options.disabled, current, move, true)
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

export interface TabsState {
  /** The active tab (its panel is shown). null only when there is no enabled tab. */
  readonly selected: string | null
  /** The tab that holds keyboard focus; null when focus is outside the tab list. */
  readonly focused: string | null
}

export interface TabsOptions {
  /** Tab keys in document order (the first tab is at inline-start: on the right in RTL). */
  keys: readonly string[]
  disabled?: Iterable<string>
  /** 'automatic' (default): moving focus selects. 'manual': Enter or Space selects the focused tab. */
  activation?: 'automatic' | 'manual'
  /** Default 'horizontal'. */
  orientation?: RovingOrientation
  /** Default 'rtl'. */
  dir?: Dir
  /** Default true. */
  wrap?: boolean
}

export type TabsAction =
  | { type: 'key'; key: KeyInput }
  | { type: 'move'; move: RovingMove }
  /** Focus arrived on a tab (Tab key, pointer). Never selects by itself. */
  | { type: 'focus'; key: string }
  | { type: 'blur' }
  /** A click, or Enter / Space. */
  | { type: 'select'; key: string }
  /** The tab list changed: repair a selected or focused key that is gone or disabled. */
  | { type: 'sync' }

export type TabsEffect =
  /** Move DOM focus to this tab. */
  | { type: 'focus'; key: string }
  /** The active tab changed (call onValueChange). */
  | { type: 'select'; key: string }

export interface TabsTransition {
  readonly state: TabsState
  readonly effects: readonly TabsEffect[]
  /** False when a key was not ours: do not call preventDefault. Always true for non-key actions. */
  readonly handled: boolean
}

const NO_TAB_EFFECTS: readonly TabsEffect[] = Object.freeze([])

function firstEnabled(options: TabsOptions): string | null {
  return rovingTargetKey(options.keys, options.disabled, null, 'first')
}

/** The starting state: the given tab if it exists and is enabled, otherwise the first enabled tab. */
export function initialTabs(options: TabsOptions, selected?: string | null): TabsState {
  const off = asSet(options.disabled)
  const usable = typeof selected === 'string' && options.keys.includes(selected) && !off.has(selected)
  return { selected: usable ? selected : firstEnabled(options), focused: null }
}

export function tabsReducer(state: TabsState, action: TabsAction, options: TabsOptions): TabsTransition {
  const off = asSet(options.disabled)
  const usable = (key: string): boolean => options.keys.includes(key) && !off.has(key)
  const effects: TabsEffect[] = []
  const finish = (next: TabsState, handled = true): TabsTransition => {
    const same = next.selected === state.selected && next.focused === state.focused
    return { state: same ? state : next, effects: effects.length === 0 ? NO_TAB_EFFECTS : effects, handled }
  }
  const select = (key: string, focused: string | null): TabsState => {
    if (state.selected !== key) effects.push({ type: 'select', key })
    return { selected: key, focused }
  }
  const moveTo = (move: RovingMove): TabsTransition => {
    // A focused key that left the list is no place to start from: fall back to the selected tab.
    const origin = state.focused !== null && options.keys.includes(state.focused) ? state.focused : state.selected
    const target = rovingTargetKey(options.keys, off, origin, move, options.wrap !== false)
    if (target === null) return finish(state)
    if (target !== state.focused) effects.push({ type: 'focus', key: target })
    return finish(options.activation === 'manual' ? { selected: state.selected, focused: target } : select(target, target))
  }

  switch (action.type) {
    case 'key': {
      const e = action.key
      if (e.alt || e.ctrl || e.meta) return finish(state, false)
      if (e.key === 'Enter' || e.key === ' ') {
        const key = state.focused
        if (key === null || !usable(key)) return finish(state, false)
        return finish(select(key, key))
      }
      const move = rovingMove(e.key, { orientation: options.orientation ?? 'horizontal', dir: options.dir ?? DEFAULT_DISCLOSURE_DIR })
      return move === null ? finish(state, false) : moveTo(move)
    }
    case 'move':
      return moveTo(action.move)
    case 'focus':
      return finish(usable(action.key) ? { selected: state.selected, focused: action.key } : state)
    case 'blur':
      return finish({ selected: state.selected, focused: null })
    case 'select':
      return finish(usable(action.key) ? select(action.key, state.focused) : state)
    case 'sync': {
      const selected = state.selected !== null && usable(state.selected) ? state.selected : firstEnabled(options)
      const focused = state.focused !== null && usable(state.focused) ? state.focused : null
      if (selected !== null && selected !== state.selected) effects.push({ type: 'select', key: selected })
      return finish({ selected, focused })
    }
    default: {
      const exhaustive: never = action
      void exhaustive
      return finish(state)
    }
  }
}

/** The short form for a keydown: `tabsKey(state, { key: 'ArrowLeft' }, { keys })`. */
export function tabsKey(state: TabsState, key: KeyInput, options: TabsOptions): TabsTransition {
  return tabsReducer(state, { type: 'key', key }, options)
}

export interface TabItem {
  key: string
  /** aria-selected, and whether its panel is shown. */
  selected: boolean
  focused: boolean
  /** tabindex 0 for exactly one tab — the selected one — and -1 for the rest. */
  tabStop: boolean
  disabled: boolean
}

export function tabItems(state: TabsState, options: TabsOptions): TabItem[] {
  const off = asSet(options.disabled)
  const stop = state.selected !== null && options.keys.includes(state.selected) ? state.selected : firstEnabled(options)
  return options.keys.map((key) => ({
    key,
    selected: key === state.selected,
    focused: key === state.focused,
    tabStop: key === stop,
    disabled: off.has(key),
  }))
}
