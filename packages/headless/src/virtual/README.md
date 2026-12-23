# Virtual window (VW)

Pure TypeScript windowing math for virtualized lists, grids and tab strips: variable item sizes,
which items to render for a scroll position, where to scroll to reveal an item, and RTL
`scrollLeft` normalization. No React, no DOM, no timers — it runs in plain Node. The React layer
measures elements and reads/writes scroll positions; this module only computes.

## Provenance

This is a **reconstruction** written on 2026-12-23 from the published contract
(`HEADLESS_ENGINE_BRIEF_2026-11-07`, section 5) and the historical log entry for "Module 5".
It is **not a byte recovery**: the original file was lost (every blob in git history is a
truncated stub), so internals, error codes and test IDs are new. The five contract signatures
are implemented exactly as published.

**Evidence level: unit-verified only.** Nothing here was run in a browser, on a device or with a
screen reader. The RTL behaviour encodes the documented `scrollLeft` convention; it has not been
observed in a real engine by this module's tests.

## Coordinate model

One axis at a time. Every offset is a distance from the **start edge** of that axis — block-start
for a vertical list, inline-start for a horizontal one. Item 0 is at offset 0 in both LTR and RTL,
so the same math serves both; only the conversion to and from the browser's physical `scrollLeft`
depends on direction, and direction is always an explicit parameter.

## Public API

```ts
type Dir = 'ltr' | 'rtl'   // identical to the keyboard module's Dir; declared locally

interface VirtualWindow { start: number; end: number; offsetStart: number; totalSize: number }

createSizeCache(count, estimate): { set(index, size); offsetOf(index); indexAt(offset); total() }
computeWindow({ count, viewport, scroll, overscan, sizes }): VirtualWindow
scrollToIndex({ index, align, viewport, scroll, sizes }): number
normalizeScrollLeft(raw, { dir, max }): number
```

Additive exports (not in the 2026-11-07 contract):

| Export | Why |
| --- | --- |
| `denormalizeScrollLeft(normalized, { dir, max })` | Inverse of `normalizeScrollLeft`; the React layer needs it to assign `element.scrollLeft`. |
| `VirtualError`, `VirtualErrorCode` | Typed failures: `INVALID_COUNT`, `INVALID_SIZE`, `INDEX_OUT_OF_RANGE`, `INVALID_ARGUMENT`, `INVALID_DIRECTION`, `COUNT_MISMATCH`. |
| `MAX_VIRTUAL_COUNT` | Largest supported count (2^30). |
| `inspectSizeCache(cache)` | `{ count, steps }` diagnostics (`null` for foreign objects). `steps` counts tree-loop iterations so tests can prove logarithmic cost without timing. Not for product code. |

### `createSizeCache(count, estimate)`

Every item starts at `estimate`; `set` records a measured size.

- `set(index, size)` — size must be finite and `>= 0` (zero is allowed). Negative, NaN, infinite
  or non-number sizes throw `INVALID_SIZE`; a non-integer or out-of-range index throws
  `INDEX_OUT_OF_RANGE`. A rejected call changes nothing.
- `offsetOf(index)` — sum of the sizes before `index`, for `0 <= index <= count`.
  `offsetOf(count) === total()`.
- `indexAt(offset)` — the item containing `offset`: `0` when `offset <= 0`; otherwise the largest
  `i` with `offsetOf(i) <= offset`, capped at `count - 1` (so `offset >= total` gives the last
  item). Zero-size items contain no offset and are skipped. An empty cache returns `0`.
  `±Infinity` clamps; NaN throws `INVALID_ARGUMENT`.
- `total()` — sum of all sizes.

**The cache is the one intentionally mutable object in this module.** `set` updates it in place;
that is its purpose. It cannot be resized: when the item count changes, create a new cache and
replay the measurements you want to keep.

### `computeWindow`

Half-open `[start, end)` of the items intersecting `[scroll, scroll + viewport)`, widened by
`overscan` items on each side and clamped to `[0, count]`.

- `scroll` is first clamped into `[0, max(0, total - viewport)]`, so rubber-band and stale scroll
  values never produce an out-of-range window.
- An item that starts exactly on the far edge is outside (half-open). Partially visible items on
  either edge are inside.
- `offsetStart = offsetOf(start)` — the position of the first rendered item. `totalSize = total()`.
- `count === 0` → `{ start: 0, end: 0, offsetStart: 0, totalSize: 0 }`.
- `viewport <= 0` → the empty range at the scroll position, then overscan is applied.
- Negative `overscan` is treated as 0, fractions are floored, `Infinity` covers the whole list.
- NaN in `viewport` / `scroll` / `overscan` throws `INVALID_ARGUMENT`.

### `scrollToIndex`

Returns the scroll offset, already clamped to `[0, max(0, total - viewport)]`, for an alignment:

| `align` | Result |
| --- | --- |
| `start` | Item's leading edge on the viewport's leading edge. |
| `center` | Item's midpoint on the viewport's midpoint. |
| `end` | Item's trailing edge on the viewport's trailing edge. |
| `nearest` | The current (clamped) scroll if the item is already fully visible; otherwise the smallest movement that makes it fully visible. An item larger than the viewport can never be fully visible, so it aligns to `start`. |

`index` is clamped into range (fractions floored, `±Infinity` allowed). An empty or zero-total
cache returns `0`. NaN arguments or an unknown `align` throw `INVALID_ARGUMENT`.

### `normalizeScrollLeft` / `denormalizeScrollLeft`

`max` is `scrollWidth - clientWidth`. `normalizeScrollLeft` returns the distance from
inline-start in `0..max`:

- `ltr`: `clamp(raw, 0, max)`.
- `rtl`: spec-following engines (Chrome ≥ 85, Firefox, Safari) report `0` at inline-start and
  negative values as content scrolls toward inline-end, so the result is `clamp(-raw, 0, max)`.

`denormalizeScrollLeft` goes the other way (`0..max` in LTR, `-max..0` in RTL). Neither returns
`-0`. A negative `max` is treated as 0. An unknown `dir` throws `INVALID_DIRECTION`.

## Invariants

- Pure and deterministic: no DOM reads, no globals, no clocks. Argument objects are never
  mutated; every result is a new object or a number. Only the cache's `set` mutates, and only the
  cache.
- `0 <= start <= end <= count`, `offsetStart === offsetOf(start)`.
- With `overscan = 0` and `viewport > 0`: every positive-size item intersecting the viewport is
  inside the window, and every positive-size item inside the window intersects the viewport.
- `scrollToIndex` always returns a reachable scroll offset. For an item that fits the viewport,
  every alignment leaves it fully visible, and `nearest` from that result is a fixed point.
- `normalizeScrollLeft(denormalizeScrollLeft(x, o), o) === clamp(x, 0, max)` in both directions.
- `offsetOf(count) === total()` exactly (same summation order).

## Complexity

The cache is a Fenwick (binary indexed) tree over a `Float64Array`.

| Operation | Time |
| --- | --- |
| `createSizeCache` | O(n), 16 bytes per item |
| `set`, `offsetOf`, `indexAt` | O(log n) — at most `floor(log2 n) + 1` loop steps |
| `total` | O(1) after the first call following a `set` (which costs O(log n)) |
| `computeWindow`, `scrollToIndex` | O(log n) — a constant number of cache calls |
| `normalizeScrollLeft`, `denormalizeScrollLeft` | O(1) |

Asserted in tests: a 100,000-item cache with 10,000 updates and 20,000 `indexAt` lookups finishes
well under the 5,000 ms budget (single-digit milliseconds when measured here in Node), and the
step counter shows about 2× the work for 1,000× the items.

## Known limits

- **Float accumulation.** Sizes are stored as doubles and updated by delta, so fractional sizes
  that are not exact in binary (for example `0.1`) can leave offsets a few ulps away from a fresh
  left-to-right sum. Integer sizes and binary fractions (`.5`, `.25`, …) stay exact while totals
  are below 2^53. Round measured sizes if you need exact comparisons. At the ulp level, an item
  smaller than the rounding error of its offset may be skipped by `indexAt`.
- **Negative-RTL mode only.** `normalizeScrollLeft` handles the spec behaviour (negative values in
  RTL). Legacy modes that report positive RTL values (Chrome < 85, old WebKit, IE/EdgeHTML) are
  not detected — that needs a DOM probe, which a pure module cannot do — and clamp to 0.
- **`count` must match the cache.** `computeWindow` throws `COUNT_MISMATCH` when `count` differs
  from a cache made by `createSizeCache`. A foreign object that merely has the same four methods
  cannot be checked, and a wrong `count` there gives a wrong window.
- **Zero-size items at boundaries.** They occupy no space, so `indexAt` never returns one for a
  positive offset, and whether one sitting exactly on a viewport edge falls in the window is a
  tie-break (those stacked on the far edge are kept except the last item starting there). They
  are always reachable through overscan and `scrollToIndex`.
- **`viewport <= 0` at the very end** reports the empty range at the last item (`count - 1`), not
  at `count`, because `indexAt` is capped.
- **No resize.** The cache has a fixed count; there is no insert/remove.
- **One axis.** Grids call the functions once per axis.
- **Size limits.** `count <= 2^30`; totals beyond `Number.MAX_VALUE` are not guarded.

## Tests

`virtual.test.ts` — 66 Vitest cases, IDs `VW-01` … `VW-66`: cache basics, updates, zero sizes,
typed failures, `indexAt` at every boundary, windows at top/middle/bottom with and without
overscan, clamped scroll, oversized viewport, all four alignments including oversize items,
normalize/denormalize round trips in both directions, an Arabic RTL tab-strip case, a seeded
800-scenario property test against a naive prefix-sum model (fixed seed, mulberry32), a
fractional-size tolerance test, the performance budget and two structural logarithmic checks.

```
pnpm exec vitest run packages/headless/src/virtual
```
