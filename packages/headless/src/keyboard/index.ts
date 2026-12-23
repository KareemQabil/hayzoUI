/**
 * Headless core — keyboard: pure key → intent maps for lists and grids (WAI-ARIA APG), direction-aware.
 *
 * Reconstructed on 2026-12-23 from the 2026-11-07 headless engine contract (module 3). The original file was
 * lost; this is a re-implementation of the published contract, not a byte recovery.
 *
 * Rules
 *   - Pure, O(1), no DOM types, no globals, no timers. `KeyInput` is an abstract struct, not a KeyboardEvent.
 *   - Direction is a parameter, never inferred. Arrow keys are logical: in RTL ArrowLeft = next / inline-end.
 *   - RTL mirrors horizontal arrows only. Home/End/PageUp/PageDown and vertical arrows never mirror.
 *   - Inputs are never mutated; every non-null grid result is a new object.
 *   - `null` always means "not ours": the caller must leave the event alone (no preventDefault).
 */

import type { Dir } from '../types'

export type { Dir }

export interface KeyInput {
  key: string
  shift?: boolean
  ctrl?: boolean
  meta?: boolean
  alt?: boolean
}

export type ListMove = 'next' | 'prev' | 'first' | 'last' | 'pageNext' | 'pagePrev' | null

export interface GridPos {
  row: number
  col: number
}

/**
 * The move a key asks for in a one-dimensional group (listbox, menu, tabs, toolbar, radio group).
 *
 *   vertical    ArrowDown = next, ArrowUp = prev (same in both directions); horizontal arrows are not ours.
 *   horizontal  ltr: ArrowRight = next, ArrowLeft = prev; rtl: mirrored. Vertical arrows are not ours.
 *   Home = first, End = last, PageDown = pageNext, PageUp = pagePrev.
 *
 * Modifiers
 *   - Shift never changes the move (extending a range is the selection engine's job).
 *   - Alt + anything is not ours (browser history, Alt+Home, menus).
 *   - Ctrl/Meta + arrow and Ctrl/Meta + PageUp/PageDown are not ours (word jumps, tab switching, app shortcuts).
 *   - Ctrl/Meta + Home/End still mean first/last, so Ctrl+Shift+Home/End can extend a selection to the edge.
 */
export function listKeyAction(e: KeyInput, o: { orientation: 'vertical' | 'horizontal'; dir: Dir }): ListMove {
  if (e.alt) return null
  const chord = Boolean(e.ctrl || e.meta)
  switch (e.key) {
    case 'Home':
      return 'first'
    case 'End':
      return 'last'
    case 'PageDown':
      return chord ? null : 'pageNext'
    case 'PageUp':
      return chord ? null : 'pagePrev'
    case 'ArrowDown':
      return chord || o.orientation !== 'vertical' ? null : 'next'
    case 'ArrowUp':
      return chord || o.orientation !== 'vertical' ? null : 'prev'
    case 'ArrowRight':
      if (chord || o.orientation !== 'horizontal') return null
      return o.dir === 'rtl' ? 'prev' : 'next'
    case 'ArrowLeft':
      if (chord || o.orientation !== 'horizontal') return null
      return o.dir === 'rtl' ? 'next' : 'prev'
    default:
      return null
  }
}

/** Integer part of a coordinate; NaN counts as 0 so a corrupt position still resolves to a real cell. */
function whole(n: number): number {
  return n !== n ? 0 : Math.trunc(n)
}

/** Clamp into [0, max]. `max` is always a finite integer ≥ 0 here. `|| 0` folds -0 into 0. */
function clamp(n: number, max: number): number {
  return (n < 0 ? 0 : n > max ? max : n) || 0
}

/**
 * The cell a key moves to in a two-dimensional grid, in logical coordinates (row 0 = top, col 0 = inline-start).
 *
 *   ArrowUp / ArrowDown      previous / next row
 *   ArrowLeft / ArrowRight   previous / next column in ltr; mirrored in rtl (and only these two mirror)
 *   Home / End               first / last column of the current row
 *   Ctrl|Meta + Home / End   first cell / last cell of the grid
 *   PageUp / PageDown        `pageSize` rows up / down (a page is at least one row)
 *
 * Returns
 *   - a NEW position, clamped to the grid. A move into an edge returns the clamped — possibly identical —
 *     position, so the caller can still preventDefault (no page scroll at the edge of a grid).
 *   - null when the key is not ours: unrecognised key, Alt + anything, Ctrl/Meta + arrow or PageUp/PageDown.
 *   - null when the grid has no cells (rows ≤ 0, cols ≤ 0, or a non-finite size).
 *
 * An out-of-range, fractional or NaN `pos` is normalised first (truncated, then clamped), then the move applies.
 * Shift never changes the move.
 */
export function gridKeyAction(
  e: KeyInput,
  o: { dir: Dir; rows: number; cols: number; pos: GridPos; pageSize: number },
): GridPos | null {
  if (e.alt) return null
  const rows = Math.floor(o.rows)
  const cols = Math.floor(o.cols)
  // `!(x >= 1)` is also true for NaN.
  if (!(rows >= 1) || !(cols >= 1) || rows === Infinity || cols === Infinity) return null

  const lastRow = rows - 1
  const lastCol = cols - 1
  const row = clamp(whole(o.pos.row), lastRow)
  const col = clamp(whole(o.pos.col), lastCol)
  const chord = Boolean(e.ctrl || e.meta)

  switch (e.key) {
    case 'Home':
      return chord ? { row: 0, col: 0 } : { row, col: 0 }
    case 'End':
      return chord ? { row: lastRow, col: lastCol } : { row, col: lastCol }
    default:
      break
  }
  if (chord) return null

  switch (e.key) {
    case 'ArrowUp':
      return { row: clamp(row - 1, lastRow), col }
    case 'ArrowDown':
      return { row: clamp(row + 1, lastRow), col }
    case 'ArrowRight':
      return { row, col: clamp(o.dir === 'rtl' ? col - 1 : col + 1, lastCol) }
    case 'ArrowLeft':
      return { row, col: clamp(o.dir === 'rtl' ? col + 1 : col - 1, lastCol) }
    case 'PageUp':
      return { row: clamp(row - pageStep(o.pageSize), lastRow), col }
    case 'PageDown':
      return { row: clamp(row + pageStep(o.pageSize), lastRow), col }
    default:
      return null
  }
}

/** Rows a page key moves: the integer part of pageSize, never less than one row. */
function pageStep(pageSize: number): number {
  const n = whole(pageSize)
  return n < 1 ? 1 : n
}

/**
 * Additive: adapts anything shaped like a keyboard event (DOM KeyboardEvent, React synthetic event, a test
 * double) to `KeyInput`. Structural on purpose — this module imports no DOM types. Always returns a new object
 * with all four modifiers as booleans.
 */
export function keyInputFromEvent(e: {
  key: string
  shiftKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
}): KeyInput {
  return {
    key: e.key,
    shift: e.shiftKey === true,
    ctrl: e.ctrlKey === true,
    meta: e.metaKey === true,
    alt: e.altKey === true,
  }
}

/**
 * Additive: true for the two keys that activate the focused item — Enter and Space (' ').
 * Looks at the key only; what a modifier means (Ctrl+Space toggles, Shift+Space extends) is the caller's call.
 */
export function isActivationKey(e: KeyInput): boolean {
  return e.key === 'Enter' || e.key === ' '
}
