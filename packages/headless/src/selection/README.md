# Selection

Pure TypeScript selection engine: single, multiple and range selection over a
[`Collection`](../collection/README.md), plus select-all over a subset. No React, no DOM, no timers; runs in plain Node.

> **Provenance.** This module is a **reconstruction from the 2026-11-07 headless-engine contract** (section 2)
> and the surviving handoff log. It is **not a byte recovery** of the original implementation, which was lost
> (every copy in git history is truncated). The public signatures match the contract; internal behaviour follows
> the decisions listed below.
>
> **Evidence level: unit-verified only.** No browser, screen-reader, device or assistive-technology claim is made.

## Public API

```ts
export type SelectionMode = 'none' | 'single' | 'multiple'

export interface SelectionState {
  readonly selected: ReadonlySet<string> | 'all'
  readonly anchor: string | null
}

export type SelectionAction =
  | { type: 'toggle'; key: string }
  | { type: 'replace'; key: string }
  | { type: 'extendTo'; key: string }   // shift-click / shift+arrow: anchor..key in collection order
  | { type: 'selectAll' }
  | { type: 'clear' }
  | { type: 'setMany'; keys: readonly string[] }

export function selectionReducer(
  state: SelectionState,
  action: SelectionAction,
  ctx: { mode: SelectionMode; collection: Collection<unknown>; disabled?: ReadonlySet<string> },
): SelectionState

export function isSelected(state: SelectionState, key: string, ctx?: SelectionQueryContext): boolean
export function selectedKeys(state: SelectionState, scope: readonly string[], ctx?: SelectionQueryContext): readonly string[]
```

Additive exports (not in the original contract):

| Export | What it is |
| --- | --- |
| `SelectionContext` | Named alias of the reducer's third parameter (structurally identical). |
| `SelectionQueryContext` | `{ disabled?: ReadonlySet<string>; collection?: Collection<unknown> }` — the optional selector context from SE-CR-01. |
| `EMPTY_SELECTION` | Frozen `{ selected: empty Set, anchor: null }`, a convenient initial state. |

### Actions

A key is **eligible** when it exists in `ctx.collection`, its item does not have `disabled: true`, and it is not in
`ctx.disabled`. Only the key itself is checked: a disabled parent does not disable its children.

| Action | `multiple` | `single` |
| --- | --- | --- |
| `toggle` | Adds or removes the key; anchor becomes the key. | Selects the key, or clears if it was the selected one; anchor becomes the key. |
| `replace` | Selection becomes `{key}`; anchor becomes the key. | Same. |
| `extendTo` | Selection becomes exactly the eligible keys between anchor and key (inclusive) in `collection.keys()` order; anchor unchanged. Falls back to `replace` when the anchor is `null` or not in the collection. | Same as `replace`. |
| `selectAll` | Selection becomes exactly the eligible keys of the collection; anchor unchanged. | No-op. |
| `clear` | Empty selection, anchor `null`. | Same. |
| `setMany` | Selection becomes the eligible keys given (duplicates removed). Anchor is kept if still selected, otherwise the first key set, otherwise `null`. | Keeps only the first eligible key. |

`toggle`, `replace` and `extendTo` on an ineligible key (disabled or unknown) do nothing.
In mode `none` every action returns an empty selection with a `null` anchor.

## Invariants

- **Disabled and unknown keys are never selected by any action**, including `selectAll`, `extendTo` and `setMany`.
- **The reducer never returns raw `'all'`.** `selectAll` materialises the eligible keys into a `Set`. A state built
  elsewhere with `selected: 'all'` is accepted as input: before any action it is materialised over the collection
  minus disabled keys (in `single` mode, to the first eligible key).
- **Mode cardinality.** `none` → always empty. `single` → at most one key; an oversized incoming `Set` is clamped
  to its first key in document order.
- **Range selection uses document order only.** It is direction-independent (anchor before or after the key gives
  the same keys) and independent of LTR/RTL: the reducer takes no direction input. A disabled anchor still works as
  the pivot but is not selected.
- **Identity when unchanged.** If an action changes neither the members nor the anchor, the *same state object* is
  returned (safe for `===` memoisation). The one exception is raw `'all'` input, which always comes back as a new
  materialised state.
- **No mutation.** Inputs (state, its `Set`, action, key arrays, ctx) are never modified. A changed result is a new
  object holding a new `Set`.
- **Existing members are not pruned.** Keys already in an incoming `Set` that are disabled or outside the current
  collection are left alone by actions that edit the set (`toggle`); the reducer only guarantees that it never
  *adds* an ineligible key. Actions that rebuild the selection (`replace`, `extendTo`, `selectAll`, `setMany`,
  `clear`) naturally drop them.
- **Deterministic.** Equal inputs give equal outputs; `Set` insertion order of the input does not affect membership
  or anchor of the result.

## Complexity

`n` = collection size, `s` = current selection size, `k` = `setMany` payload / scope length.

| Operation | Time |
| --- | --- |
| `toggle` | O(s) (copies the set) |
| `replace`, `clear` | O(1) plus an O(s) equality check only when sizes match |
| `extendTo`, `selectAll`, materialising `'all'` | O(n) |
| `setMany` | O(k) |
| `isSelected` | O(1) |
| `selectedKeys` | O(k) |

Memory: one new `Set` per changed result. No numerical budget was specified for this module.

## Known limits

- Two-parameter `isSelected(state, key)` on a raw `'all'` state answers `true` for every key, including disabled and
  unknown ones, because the state carries no such information. Pass the optional third parameter, or run the state
  through the reducer once (see below).
- `selectAll` selects the eligible keys of `ctx.collection` and nothing else. To "select all filtered rows while
  keeping earlier picks", build the union yourself and dispatch `setMany` with a collection that contains all rows.
- Keys are compared as exact strings. Arabic-tolerant matching (hamza, taa marbuta, diacritics, digits) belongs to
  typeahead/search, not to selection.
- `extendTo` and `selectAll` call `collection.keys()`, which copies the key list; very large collections pay O(n) per
  range action.
- No focus tracking, no keyboard handling, no ARIA attributes: those live in the keyboard engine and the React layer.

## Contract notes (SE-CR-01)

The original log filed **SE-CR-01**: with `selected: 'all'`, the published selectors cannot know which keys are
disabled. It is resolved here **additively, with no breaking change**:

- `isSelected(state, key)` and `selectedKeys(state, scope)` work exactly as published.
- Both accept an **optional** last parameter `ctx?: { disabled?: ReadonlySet<string>; collection?: Collection<unknown> }`.
  It is consulted **only** when `state.selected === 'all'`:
  - `disabled` — keys in this set are reported as not selected;
  - `collection` — keys missing from it, or whose item has `disabled: true`, are reported as not selected.
- For a concrete `Set` the context is ignored: membership is the single source of truth.
- With the same collection and disabled set, the ctx-aware selectors and the reducer's materialisation of `'all'`
  agree (test `SE-52`).

Choices made where the contract was silent:

1. `extendTo` onto a disabled or unknown key is a no-op (rather than extending the range up to it).
2. `selectAll` replaces the selection with the collection's eligible keys (rather than adding to it) and keeps the anchor.
3. `setMany` anchor rule: keep the anchor if still selected, else first key set, else `null`.
4. `toggle` that deselects still moves the anchor to that key (standard ctrl-click behaviour).
5. Disabled state is per key; ancestors are not consulted.
6. Mode `none` also resets the anchor to `null`.

## Tests

`selection.test.ts` — 56 Vitest tests, IDs `SE-01` … `SE-56`: all three modes, every action, disabled via item flag
and via ctx set, unknown keys, bidirectional ranges, tree collections, Arabic keys and text values, document order
independent of RTL, immutability with frozen inputs and a mutation-trapping `Set`, identity when unchanged, the
SE-CR-01 parameters, and two seeded property tests (mulberry32, fixed seeds): 640 scenarios / 5,120 actions against
a naive array model, and 600 selector cases.

```sh
pnpm exec vitest run packages/headless/src/selection
```
