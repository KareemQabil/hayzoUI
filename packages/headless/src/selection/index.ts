/**
 * Selection engine — single / multiple / range selection over a Collection.
 *
 * Pure TypeScript: no React, no DOM, no timers. Reconstructed from the
 * 2026-11-07 headless-engine contract (section 2); see README.md.
 */
import type { Collection } from '../collection/index'

// ---------------------------------------------------------------------------
// Public contract (2026-11-07) — do not change these shapes.
// ---------------------------------------------------------------------------

export type SelectionMode = 'none' | 'single' | 'multiple'

export interface SelectionState {
  /** A set of keys, or the symbolic `'all'` (accepted as input, never produced by the reducer). */
  readonly selected: ReadonlySet<string> | 'all'
  /** Pivot of range selection (the last key the user clicked without shift). */
  readonly anchor: string | null
}

export type SelectionAction =
  | { type: 'toggle'; key: string }
  | { type: 'replace'; key: string }
  | { type: 'extendTo'; key: string } // shift-click / shift+arrow: anchor..key in collection order
  | { type: 'selectAll' }
  | { type: 'clear' }
  | { type: 'setMany'; keys: readonly string[] }

// ---------------------------------------------------------------------------
// Additive exports (not in the original contract, structurally compatible).
// ---------------------------------------------------------------------------

/** Named alias of the reducer's third parameter. */
export interface SelectionContext {
  mode: SelectionMode
  collection: Collection<unknown>
  disabled?: ReadonlySet<string>
}

/**
 * SE-CR-01: optional context for the selectors. It is only consulted when
 * `state.selected === 'all'`, where the state itself carries no information
 * about disabled or unknown keys.
 */
export interface SelectionQueryContext {
  disabled?: ReadonlySet<string>
  collection?: Collection<unknown>
}

/** Canonical empty state. Its Set is never handed out by the reducer as a result of a change. */
export const EMPTY_SELECTION: SelectionState = Object.freeze({
  selected: new Set<string>() as ReadonlySet<string>,
  anchor: null,
})

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

/** A state whose selection is a concrete Set (what the reducer always returns). */
type SetState = SelectionState & { readonly selected: ReadonlySet<string> }

function hasConcreteSet(state: SelectionState): state is SetState {
  return state.selected !== 'all'
}

/** A key can be selected only if it exists in the collection and is not disabled by either source. */
function makeEligible(ctx: SelectionContext): (key: string) => boolean {
  const { collection, disabled } = ctx
  return (key) => {
    const item = collection.get(key)
    if (item === undefined || item.disabled === true) return false
    return disabled === undefined || !disabled.has(key)
  }
}

function sameMembers(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false
  for (const key of a) if (!b.has(key)) return false
  return true
}

/** Returns `base` itself when nothing changed, so callers can rely on reference equality. */
function commit(base: SetState, selected: Set<string>, anchor: string | null): SetState {
  if (anchor === base.anchor && sameMembers(base.selected, selected)) return base
  return { selected, anchor }
}

/**
 * Brings an incoming state into a shape the actions can work on:
 *  - raw `'all'` becomes the eligible keys of the collection, in document order;
 *  - in 'single' mode an oversized set is clamped to one key (first in document order).
 * A state that is already well-formed is returned as the same object.
 * Keys already present in a concrete Set are NOT pruned here (see README, "Invariants").
 */
function materialise(state: SelectionState, ctx: SelectionContext, eligible: (key: string) => boolean): SetState {
  if (!hasConcreteSet(state)) {
    const keys = ctx.collection.keys().filter(eligible)
    return { selected: new Set(ctx.mode === 'single' ? keys.slice(0, 1) : keys), anchor: state.anchor }
  }
  if (ctx.mode === 'single' && state.selected.size > 1) {
    const selected = state.selected
    // Prefer document order so that equal sets clamp to the same key regardless of insertion order.
    let keep = ctx.collection.keys().find((key) => selected.has(key))
    if (keep === undefined) keep = selected.values().next().value as string
    return { selected: new Set([keep]), anchor: state.anchor }
  }
  return state
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export function selectionReducer(
  state: SelectionState,
  action: SelectionAction,
  ctx: { mode: SelectionMode; collection: Collection<unknown>; disabled?: ReadonlySet<string> },
): SelectionState {
  if (ctx.mode === 'none') {
    const alreadyEmpty = hasConcreteSet(state) && state.selected.size === 0 && state.anchor === null
    return alreadyEmpty ? state : { selected: new Set<string>(), anchor: null }
  }

  const single = ctx.mode === 'single'
  const eligible = makeEligible(ctx)
  const base = materialise(state, ctx, eligible)
  const current = base.selected

  const replaceWith = (key: string): SetState => commit(base, new Set([key]), key)

  switch (action.type) {
    case 'toggle': {
      const { key } = action
      if (!eligible(key)) return base
      // In 'single' mode the other key (if any) is dropped, so start from empty.
      const next = single ? new Set<string>() : new Set(current)
      if (current.has(key)) next.delete(key)
      else next.add(key)
      return commit(base, next, key)
    }

    case 'replace':
      return eligible(action.key) ? replaceWith(action.key) : base

    case 'extendTo': {
      const { key } = action
      if (!eligible(key)) return base
      if (single || base.anchor === null) return replaceWith(key)
      const order = ctx.collection.keys()
      const from = order.indexOf(base.anchor)
      if (from === -1) return replaceWith(key) // anchor left the collection
      const to = order.indexOf(key)
      // Document order only: the range is the same whichever end was clicked first,
      // and reading direction (LTR/RTL) plays no part.
      const range = order.slice(Math.min(from, to), Math.max(from, to) + 1).filter(eligible)
      return commit(base, new Set(range), base.anchor)
    }

    case 'selectAll':
      if (single) return base
      return commit(base, new Set(ctx.collection.keys().filter(eligible)), base.anchor)

    case 'clear':
      return commit(base, new Set<string>(), null)

    case 'setMany': {
      const next = new Set<string>()
      for (const key of action.keys) {
        if (!eligible(key)) continue
        next.add(key)
        if (single) break
      }
      // Keep the pivot when it survived; otherwise restart from the first key that was set.
      let anchor: string | null = null
      if (base.anchor !== null && next.has(base.anchor)) anchor = base.anchor
      else {
        const first = next.values().next()
        anchor = first.done ? null : first.value
      }
      return commit(base, next, anchor)
    }

    default: {
      // Unknown action types (untyped callers) change nothing.
      const exhaustive: never = action
      void exhaustive
      return base
    }
  }
}

// ---------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------

/**
 * Whether `key` is selected.
 *
 * With a concrete Set this is plain membership. With raw `'all'` the two-parameter
 * call answers `true` for every key (the state knows nothing else); pass `ctx`
 * (SE-CR-01, additive) to exclude disabled keys and keys outside the collection.
 */
export function isSelected(state: SelectionState, key: string, ctx?: SelectionQueryContext): boolean {
  if (state.selected !== 'all') return state.selected.has(key)
  if (ctx === undefined) return true
  if (ctx.disabled !== undefined && ctx.disabled.has(key)) return false
  if (ctx.collection !== undefined) {
    const item = ctx.collection.get(key)
    return item !== undefined && item.disabled !== true
  }
  return true
}

/**
 * The selected keys within `scope` (for example the currently filtered rows),
 * in scope order. Resolves raw `'all'` over the scope; the optional `ctx`
 * (SE-CR-01, additive) removes disabled/unknown keys in that case.
 * Always returns a new array.
 */
export function selectedKeys(
  state: SelectionState,
  scope: readonly string[],
  ctx?: SelectionQueryContext,
): readonly string[] {
  return scope.filter((key) => isSelected(state, key, ctx))
}
