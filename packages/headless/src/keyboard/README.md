# Keyboard (KB)

Pure key → intent maps for one-dimensional groups (listbox, menu, tabs, toolbar, radio group) and two-dimensional
grids, following the WAI-ARIA Authoring Practices keyboard patterns, with direction as an explicit parameter.

The module answers one question: *"given this key and these modifiers, what move is being asked for?"* It does not
move focus, touch the DOM or know about disabled items. The collection engine resolves a move to a key; the React
layer moves focus.

## Provenance and evidence level

- **This is a reconstruction, not a byte recovery.** The original implementation (headless branch commit
  `f324bdad…`) was lost: every blob of this module in git history is truncated. The code here was rewritten on
  2026-12-23 from the published contract in `HEADLESS_ENGINE_BRIEF_2026-11-07` (module 3) and the invariants
  recorded in `HEADLESS_LOG.md`. Behaviour the contract left open is listed under "Decisions the contract left
  open" below; it may differ from the lost file in those places.
- **Evidence level: unit-verified only.** 62 Vitest tests run in Node. There is no browser, screen-reader or
  physical-keyboard claim. Nothing here has been checked against real `KeyboardEvent`s from any browser, IME or
  Arabic keyboard layout.

## Public API

Contract (exact signatures from the 2026-11-07 brief):

```ts
export type Dir = 'ltr' | 'rtl'
export interface KeyInput { key: string; shift?: boolean; ctrl?: boolean; meta?: boolean; alt?: boolean }
export type ListMove = 'next' | 'prev' | 'first' | 'last' | 'pageNext' | 'pagePrev' | null
export function listKeyAction(e: KeyInput, o: { orientation: 'vertical' | 'horizontal'; dir: Dir }): ListMove
export interface GridPos { row: number; col: number }
export function gridKeyAction(e: KeyInput, o: { dir: Dir; rows: number; cols: number; pos: GridPos; pageSize: number }): GridPos | null
```

Additive (not in the brief; added for the React layer):

```ts
export function keyInputFromEvent(e: { key: string; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): KeyInput
export function isActivationKey(e: KeyInput): boolean   // Enter or Space (' ')
```

`keyInputFromEvent` is structural: a DOM `KeyboardEvent`, a React synthetic event or a plain test object all fit,
and the module imports no DOM types. It always returns a new object with all four modifiers as booleans.

`isActivationKey` looks at the key only. What a modifier means on activation (Ctrl+Space toggles, Shift+Space
extends) is the caller's decision.

`null` always means **"not ours"**: leave the event alone and do not call `preventDefault`.

## Key tables

### `listKeyAction`

| Key          | vertical · ltr | vertical · rtl | horizontal · ltr | horizontal · rtl |
| ------------ | -------------- | -------------- | ---------------- | ---------------- |
| `ArrowDown`  | `next`         | `next`         | `null`           | `null`           |
| `ArrowUp`    | `prev`         | `prev`         | `null`           | `null`           |
| `ArrowRight` | `null`         | `null`         | `next`           | `prev`           |
| `ArrowLeft`  | `null`         | `null`         | `prev`           | `next`           |
| `Home`       | `first`        | `first`        | `first`          | `first`          |
| `End`        | `last`         | `last`         | `last`           | `last`           |
| `PageDown`   | `pageNext`     | `pageNext`     | `pageNext`       | `pageNext`       |
| `PageUp`     | `pagePrev`     | `pagePrev`     | `pagePrev`       | `pagePrev`       |
| anything else (`Enter`, `' '`, `Tab`, `a`, `ض`, …) | `null` | `null` | `null` | `null` |

### `gridKeyAction`

Coordinates are logical: row 0 is the top row, **col 0 is inline-start** (the right-hand column in RTL).

| Key                        | ltr                               | rtl                               |
| -------------------------- | --------------------------------- | --------------------------------- |
| `ArrowUp`                  | row − 1                           | row − 1                           |
| `ArrowDown`                | row + 1                           | row + 1                           |
| `ArrowRight`               | col + 1                           | col − 1                           |
| `ArrowLeft`                | col − 1                           | col + 1                           |
| `Home`                     | col = 0 (same row)                | col = 0 (same row)                |
| `End`                      | col = cols − 1 (same row)         | col = cols − 1 (same row)         |
| `Ctrl`/`Meta` + `Home`     | (0, 0)                            | (0, 0)                            |
| `Ctrl`/`Meta` + `End`      | (rows − 1, cols − 1)              | (rows − 1, cols − 1)              |
| `PageUp`                   | row − pageSize                    | row − pageSize                    |
| `PageDown`                 | row + pageSize                    | row + pageSize                    |
| anything else              | `null`                            | `null`                            |

Every result is clamped to `0 ≤ row < rows`, `0 ≤ col < cols`.

### Modifiers (both functions)

| Modifier held                          | Effect                                                             |
| -------------------------------------- | ------------------------------------------------------------------ |
| `Shift`                                | None. The move is unchanged; range extension is the selection engine's job. |
| `Alt` (with any key)                   | `null` — browser history, Alt+Home, opening popups.                 |
| `Ctrl`/`Meta` + arrow                  | `null` — word jumps, app shortcuts.                                 |
| `Ctrl`/`Meta` + `PageUp`/`PageDown`    | `null` — browser tab switching.                                     |
| `Ctrl`/`Meta` + `Home`/`End` (list)    | `first` / `last`, same as without the modifier.                    |
| `Ctrl`/`Meta` + `Home`/`End` (grid)    | First / last cell of the grid.                                     |

## Invariants

1. **RTL mirrors horizontal arrows only.** `f(key, rtl) === f(swap(key), ltr)` where `swap` exchanges `ArrowLeft`
   and `ArrowRight`; for every other key the result does not depend on `dir`. Home, End, PageUp, PageDown and the
   vertical arrows never mirror.
2. **Direction is a parameter, never inferred.** No `document.dir`, no computed style.
3. **Grid results are always in bounds** and are whole numbers (never `-0`, never `NaN`).
4. **Edges clamp, they do not wrap and do not return `null`.** A move into an edge returns the clamped — possibly
   identical — position, so the caller can still `preventDefault` and avoid scrolling the page.
5. **`null` from `gridKeyAction` means exactly one of:** unrecognised key, blocked modifier chord, or a grid with
   no cells (`rows ≤ 0`, `cols ≤ 0`, or a non-finite size).
6. **An out-of-range `pos` is normalised first, then moved.** Fractions are truncated, `NaN` counts as 0, the
   result is clamped into the grid, and only then is the move applied.
7. **A page is at least one row.** `pageSize` is truncated and floored at 1; a huge or infinite `pageSize` lands
   on the first / last row.
8. **No mutation, new objects.** `e`, `o` and `o.pos` are never written to; every non-null `GridPos` is a fresh
   object, even when it equals the input.
9. **Deterministic and pure.** Same input, same output. No DOM, no `window`/`document`, no timers, no module state.
10. **Key names are exact.** Matching is case-sensitive on the standard `KeyboardEvent.key` values.
11. **Shift never changes the answer.**

## Complexity

Both maps are O(1) time and O(1) memory: one `switch`, at most one small allocation (the returned `GridPos`).

Measured in this sandbox (Node 22, single Vitest run, test overhead included): 1,000,000 `gridKeyAction` calls in
about 85 ms and 1,000,000 `listKeyAction` calls in about 35 ms. The tests assert the generous CI bound of
< 5000 ms for each. This is a Node measurement, not a browser performance claim.

## Tests

`keyboard.test.ts` — 62 tests, IDs `KB-01` … `KB-62`:

- every key in both orientations and both directions; modifiers; unrecognised, wrong-case and Arabic-character keys;
- grid edges, clamping, page jumps, Ctrl/Meta+Home/End in ltr and rtl, degenerate and empty grids, immutability;
- the two additive helpers;
- three seeded property tests (inline mulberry32, fixed seeds, 1200 + 3000 + 800 cases) checking the maps against
  independent models, the bounds invariant, the RTL mirror law, Shift-independence, immutability and round trips;
- two budget assertions (one million calls each).

```
pnpm exec vitest run packages/headless/src/keyboard
pnpm exec tsc --noEmit --strict --noUncheckedIndexedAccess --target ES2020 --lib ES2020 --module ESNext \
  --moduleResolution bundler --allowImportingTsExtensions --skipLibCheck --types node \
  packages/headless/src/keyboard/index.ts packages/headless/src/keyboard/keyboard.test.ts
```

## Decisions the contract left open

The brief fixes the signatures and says "arrows, Home/End (row), Ctrl+Home/End (grid), PageUp/PageDown; RTL mirrors
horizontal arrows only". These points were not specified and were decided during the reconstruction:

| Open point                                         | Choice here                                    | Why |
| -------------------------------------------------- | ---------------------------------------------- | --- |
| List: `Ctrl`/`Meta` + `Home`/`End`                 | `first` / `last`                               | APG listbox uses Ctrl+Shift+Home/End to extend a selection to the edge; the selection engine needs the move. |
| List and grid: `Alt` + `Home`/`End`/`Page*`        | `null`                                         | Alt chords belong to the browser (Alt+Home opens the home page). |
| List and grid: `Ctrl`/`Meta` + `PageUp`/`PageDown` | `null`                                         | Browser tab switching. |
| Grid: `Ctrl`/`Meta` + arrow                        | `null`                                         | Not defined by the APG grid pattern; left free for the app (jump to data edge, column reorder). |
| Grid: `pageSize ≤ 0`, fractional or `NaN`          | Treated as 1 row (after truncation)            | A page key that does nothing but still swallows the event would be a trap. |
| Grid: fractional / `NaN` / infinite `pos`          | Truncated, `NaN` → 0, then clamped             | Always resolve to a real cell rather than propagate a bad number. |
| Grid: fractional / non-finite `rows`, `cols`       | Floored; non-finite or < 1 → `null`            | A grid without a whole cell has no position to return. |
| `isActivationKey` with modifiers                   | Key only; modifiers ignored                    | The caller knows whether Ctrl+Space toggles or Shift+Space extends. |

## Known limits

- No focus management, no ARIA attributes, no `preventDefault`. The platform layer owns those.
- No knowledge of disabled, hidden or merged cells: the grid is a plain `rows × cols` rectangle. Skipping disabled
  cells, row/column spans and wrapping from the end of one row to the start of the next are the caller's job.
- No wrapping. `next` at the end of a list is still `next`; whether it wraps is the collection engine's `wrap`
  option. Grid moves clamp.
- A clamped grid move returns a position equal to the current one. Compare `row`/`col` to tell "moved" from
  "stayed at the edge"; identity (`===`) is always different.
- Only standard `KeyboardEvent.key` names are recognised. Legacy names (`Up`, `Down`, `Left`, `Right`, `Spacebar`)
  and `keyCode`/`code` are not handled.
- macOS equivalents such as `Cmd+ArrowUp` (start of document) or `Fn+Arrow` are not interpreted here; `Fn+Arrow`
  normally reaches the page already translated to `Home`/`End`/`PageUp`/`PageDown`, but that is not verified.
- `listKeyAction` returns `pageNext`/`pagePrev` without a size; how many items a page is belongs to the caller
  (usually the virtual window).
- No typeahead and no character keys: those belong to the typeahead engine. IME composition is not considered;
  the caller should not feed keys while `isComposing` is true.
- `packages/react/src/behavior/roving.ts` still uses its own `rovingMove`. Its results agree with `listKeyAction` for
  arrows, Home and End; `listKeyAction` additionally returns `pageNext`/`pagePrev`, which a roving caller must
  ignore or map. That swap has not been made here.
