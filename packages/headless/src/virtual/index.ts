/**
 * Virtual window — pure windowing math for variable-size lists and grids.
 *
 * Reconstruction from the 2026-11-07 headless-engine contract (module 5). No DOM, no React,
 * no timers: every function is a calculation over numbers the caller measured.
 *
 * One axis at a time. All offsets are distances from the *start* edge of that axis
 * (block-start for vertical lists, inline-start for horizontal ones), so the same math serves
 * LTR and RTL; `normalizeScrollLeft` converts the browser's physical `scrollLeft` to that space.
 */

import type { Dir } from '../types'

/** Writing direction. Always a parameter, never inferred. The same type as the keyboard module's `Dir`. */
export type { Dir }

export interface VirtualWindow { start: number; end: number; offsetStart: number; totalSize: number }

export type VirtualErrorCode =
  | 'INVALID_COUNT'
  | 'INVALID_SIZE'
  | 'INDEX_OUT_OF_RANGE'
  | 'INVALID_ARGUMENT'
  | 'INVALID_DIRECTION'
  | 'COUNT_MISMATCH'

/** Typed failure for every invalid input this module rejects. Additive to the contract. */
export class VirtualError extends Error {
  readonly name = 'VirtualError'
  constructor(readonly code: VirtualErrorCode, message: string) {
    super(message)
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/** Largest supported item count: keeps every index and `i & -i` inside int32 arithmetic. */
export const MAX_VIRTUAL_COUNT = 2 ** 30

interface CacheMeta { readonly count: number; steps: number }

/** Bookkeeping for caches made here. Keyed weakly so it never extends a cache's lifetime. */
const META = new WeakMap<object, CacheMeta>()

const fail = (code: VirtualErrorCode, message: string): never => { throw new VirtualError(code, message) }

/** Rejects NaN (and non-numbers reaching us through untyped callers); ±Infinity is allowed and clamps. */
const number = (value: number, name: string): number =>
  typeof value !== 'number' || value !== value ? fail('INVALID_ARGUMENT', name + ' must be a number, got ' + String(value)) : value

const clamp = (value: number, min: number, max: number): number => (value < min ? min : value > max ? max : value)

/**
 * Variable-size cache backed by a Fenwick (binary indexed) tree.
 *
 * The returned object is the one intentionally mutable object in this module: `set` records a
 * measured size in place. Everything else here is a pure function of its arguments.
 *
 * - `set(index, size)`     O(log n). Size must be finite and >= 0 (zero is allowed).
 * - `offsetOf(index)`      O(log n). Sum of the sizes before `index`; `offsetOf(count)` is the total.
 * - `indexAt(offset)`      O(log n). Item containing `offset`: 0 when `offset <= 0`, otherwise the
 *                          largest `i` with `offsetOf(i) <= offset`, capped at `count - 1`.
 *                          Zero-size items contain nothing, so they are skipped. Empty cache -> 0.
 * - `total()`              O(1) amortised (recomputed in O(log n) after a `set`).
 */
export function createSizeCache(count: number, estimate: number): {
  set(index: number, size: number): void; offsetOf(index: number): number; indexAt(offset: number): number; total(): number } {
  if (!Number.isInteger(count) || count < 0 || count > MAX_VIRTUAL_COUNT)
    fail('INVALID_COUNT', 'count must be an integer in 0..' + MAX_VIRTUAL_COUNT + ', got ' + String(count))
  if (typeof estimate !== 'number' || !Number.isFinite(estimate) || estimate < 0)
    fail('INVALID_SIZE', 'estimate must be a finite number >= 0, got ' + String(estimate))

  const n = count
  const sizes = new Float64Array(n)
  // tree[i] (1-based) holds the sum of the `i & -i` items ending at item i - 1.
  const tree = new Float64Array(n + 1)
  if (estimate > 0) {
    sizes.fill(estimate)
    // Uniform start: each node is one multiplication, so construction is O(n) and adds no rounding chain.
    for (let i = 1; i <= n; i++) tree[i] = estimate * (i & -i)
  }
  /** Highest power of two <= n (0 for an empty cache); the first stride of every descent. */
  const top = n === 0 ? 0 : 1 << (31 - Math.clz32(n))
  const meta: CacheMeta = { count: n, steps: 0 }
  let totalCache = -1

  /**
   * Prefix sum of the first `index` items. Blocks are added largest-first — the same order
   * `indexAt` accumulates them — so `indexAt` sees bit-identical partial sums.
   */
  const prefix = (index: number): number => {
    let pos = 0, sum = 0
    for (let bit = top; bit > 0; bit >>= 1) {
      meta.steps++
      if (index & bit) { pos += bit; sum += tree[pos] as number }
    }
    // Delta updates on fractional sizes can leave a residue a few ulps below zero.
    return sum > 0 ? sum : 0
  }

  const cache = {
    set(index: number, size: number): void {
      if (!Number.isInteger(index) || index < 0 || index >= n)
        fail('INDEX_OUT_OF_RANGE', 'set index must be an integer in 0..' + (n - 1) + ', got ' + String(index))
      if (typeof size !== 'number' || !Number.isFinite(size) || size < 0)
        fail('INVALID_SIZE', 'size must be a finite number >= 0, got ' + String(size))
      const delta = size - (sizes[index] as number)
      if (delta === 0) return
      sizes[index] = size
      for (let i = index + 1; i <= n; i += i & -i) {
        meta.steps++
        tree[i] = (tree[i] as number) + delta
      }
      totalCache = -1
    },
    offsetOf(index: number): number {
      if (!Number.isInteger(index) || index < 0 || index > n)
        fail('INDEX_OUT_OF_RANGE', 'offsetOf index must be an integer in 0..' + n + ', got ' + String(index))
      return prefix(index)
    },
    indexAt(offset: number): number {
      number(offset, 'offset')
      if (n === 0 || offset <= 0) return 0
      // Descend: keep the largest `pos` whose prefix sum is still <= offset.
      let pos = 0, sum = 0
      for (let bit = top; bit > 0; bit >>= 1) {
        meta.steps++
        const next = pos + bit
        if (next <= n) {
          const candidate = sum + (tree[next] as number)
          if (candidate <= offset) { pos = next; sum = candidate }
        }
      }
      return pos < n ? pos : n - 1
    },
    total(): number {
      if (totalCache < 0) totalCache = prefix(n)
      return totalCache
    },
  }
  META.set(cache, meta)
  return cache
}

type SizeCache = ReturnType<typeof createSizeCache>

/**
 * Diagnostics for a cache created by `createSizeCache` (null for any other object).
 * `steps` is the cumulative number of tree-loop iterations spent in `set` / `offsetOf` /
 * `indexAt` / `total` since creation; tests use it to prove lookups are logarithmic without
 * timing anything. Additive to the contract; not meant for product code.
 * @internal
 */
export function inspectSizeCache(sizes: SizeCache): { count: number; steps: number } | null {
  const meta = META.get(sizes)
  return meta ? { count: meta.count, steps: meta.steps } : null
}

/**
 * Half-open window `[start, end)` of the items intersecting `[scroll, scroll + viewport)`,
 * widened by `overscan` items on each side and clamped to `[0, count]`.
 *
 * - `scroll` is clamped into `[0, max(0, total - viewport)]` first, so over-scroll and rubber-band
 *   values never produce an out-of-range window.
 * - `offsetStart` is `offsetOf(start)` — where the first rendered item must be positioned.
 * - `count === 0` -> all zeros. `viewport <= 0` -> the empty range at the scroll position, plus overscan.
 * - Negative `viewport` / `overscan` are treated as 0; fractional `overscan` is floored.
 * - Throws `VirtualError` for NaN arguments, a non-integer or negative `count`, and a `count`
 *   that differs from the cache's own (`COUNT_MISMATCH`).
 */
export function computeWindow(o: { count: number; viewport: number; scroll: number; overscan: number;
  sizes: ReturnType<typeof createSizeCache> }): VirtualWindow {
  const { count, sizes } = o
  if (!Number.isInteger(count) || count < 0)
    fail('INVALID_COUNT', 'count must be a non-negative integer, got ' + String(count))
  const viewport = Math.max(0, number(o.viewport, 'viewport'))
  const overscan = Math.max(0, Math.floor(number(o.overscan, 'overscan')))
  const rawScroll = number(o.scroll, 'scroll')
  const meta = META.get(sizes)
  if (meta && meta.count !== count)
    fail('COUNT_MISMATCH', 'count ' + count + ' does not match the size cache (' + meta.count + ' items)')
  if (count === 0) return { start: 0, end: 0, offsetStart: 0, totalSize: 0 }

  const totalSize = sizes.total()
  const scroll = clamp(rawScroll, 0, Math.max(0, totalSize - viewport))
  const first = sizes.indexAt(scroll)
  let afterLast = first
  if (viewport > 0) {
    const edge = scroll + viewport
    const at = sizes.indexAt(edge)
    // An item starting exactly on the far edge is outside the half-open viewport.
    afterLast = sizes.offsetOf(at) < edge ? at + 1 : at
    if (afterLast < first) afterLast = first
  }
  const start = Math.max(0, first - overscan)
  const end = Math.min(count, afterLast + overscan)
  return { start, end, offsetStart: sizes.offsetOf(start), totalSize }
}

/**
 * Scroll offset (already clamped to `[0, max(0, total - viewport)]`) that brings item `index`
 * to the requested alignment.
 *
 * - `start`   item's leading edge on the viewport's leading edge.
 * - `center`  item's midpoint on the viewport's midpoint.
 * - `end`     item's trailing edge on the viewport's trailing edge.
 * - `nearest` the current (clamped) scroll when the item is already fully visible; otherwise the
 *             smallest movement that makes it fully visible. An item larger than the viewport can
 *             never be fully visible, so it aligns to `start`.
 *
 * `index` is clamped into the cache's range (fractions are floored). An empty or zero-total
 * cache yields 0. Throws `VirtualError` for NaN arguments or an unknown `align`.
 */
export function scrollToIndex(o: { index: number; align: 'start' | 'center' | 'end' | 'nearest'; viewport: number;
  scroll: number; sizes: ReturnType<typeof createSizeCache> }): number {
  const { align, sizes } = o
  const rawIndex = number(o.index, 'index')
  const viewport = Math.max(0, number(o.viewport, 'viewport'))
  const rawScroll = number(o.scroll, 'scroll')
  if (align !== 'start' && align !== 'center' && align !== 'end' && align !== 'nearest')
    fail('INVALID_ARGUMENT', 'align must be start | center | end | nearest, got ' + String(align))
  const total = sizes.total()
  if (!(total > 0)) return 0
  const maxScroll = Math.max(0, total - viewport)
  const current = clamp(rawScroll, 0, maxScroll)
  // total > 0 guarantees at least one item, and indexAt(+Infinity) is the last index.
  const index = clamp(Math.floor(rawIndex), 0, sizes.indexAt(Infinity))
  const itemStart = sizes.offsetOf(index)
  const itemEnd = Math.max(itemStart, sizes.offsetOf(index + 1))
  let target: number
  if (align === 'start') target = itemStart
  else if (align === 'end') target = itemEnd - viewport
  else if (align === 'center') target = itemStart + (itemEnd - itemStart) / 2 - viewport / 2
  else if (itemEnd - itemStart > viewport) target = itemStart
  else if (itemStart < current) target = itemStart
  else if (itemEnd > current + viewport) target = itemEnd - viewport
  else target = current
  return clamp(target, 0, maxScroll)
}

const scrollRange = (o: { dir: Dir; max: number }): number => {
  if (o.dir !== 'ltr' && o.dir !== 'rtl') fail('INVALID_DIRECTION', "dir must be 'ltr' or 'rtl', got " + String(o.dir))
  return Math.max(0, number(o.max, 'max'))
}

/**
 * Browser `scrollLeft` -> distance from inline-start, in `0..max`
 * (`max` = `scrollWidth - clientWidth`).
 *
 * - `ltr`: `scrollLeft` already is that distance; it is only clamped.
 * - `rtl`: spec-following engines (Chrome >= 85, Firefox, Safari) report 0 at inline-start and
 *   grow *negative* as content scrolls toward inline-end, so the distance is `-raw`, clamped.
 *
 * Only that negative RTL mode is handled. Legacy positive modes (pre-85 Chrome, old WebKit, IE)
 * are not detected — detecting them needs a DOM probe, which this pure module must not do.
 */
export function normalizeScrollLeft(raw: number, o: { dir: Dir; max: number }): number {
  const max = scrollRange(o)
  const value = number(raw, 'raw')
  return clamp(o.dir === 'rtl' ? -value : value, 0, max) + 0 // "+ 0" turns -0 into 0
}

/**
 * Inverse of `normalizeScrollLeft`: distance from inline-start -> the value to assign to
 * `element.scrollLeft` (0..max in LTR, -max..0 in RTL). Additive to the contract.
 */
export function denormalizeScrollLeft(normalized: number, o: { dir: Dir; max: number }): number {
  const max = scrollRange(o)
  const value = clamp(number(normalized, 'normalized'), 0, max)
  return (o.dir === 'rtl' ? -value : value) + 0
}
