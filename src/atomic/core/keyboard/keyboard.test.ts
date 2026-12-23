import { describe, it, expect } from 'vitest'
import {
  gridKeyAction,
  isActivationKey,
  keyInputFromEvent,
  listKeyAction,
  type Dir,
  type GridPos,
  type KeyInput,
  type ListMove,
} from './index'

const k = (key: string, mods: Omit<KeyInput, 'key'> = {}): KeyInput => ({ key, ...mods })

const list = (key: string, orientation: 'vertical' | 'horizontal', dir: Dir, mods: Omit<KeyInput, 'key'> = {}): ListMove =>
  listKeyAction(k(key, mods), { orientation, dir })

interface GridOpts {
  dir?: Dir
  rows?: number
  cols?: number
  pos?: GridPos
  pageSize?: number
}
/** A 10 × 6 grid, cursor at (4, 2), page of 3 rows, ltr — unless overridden. */
const grid = (key: string, o: GridOpts = {}, mods: Omit<KeyInput, 'key'> = {}): GridPos | null =>
  gridKeyAction(k(key, mods), {
    dir: o.dir ?? 'ltr',
    rows: o.rows ?? 10,
    cols: o.cols ?? 6,
    pos: o.pos ?? { row: 4, col: 2 },
    pageSize: o.pageSize ?? 3,
  })

/** Deterministic PRNG (mulberry32) — fixed seed, no dependency. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const DIRS: readonly Dir[] = ['ltr', 'rtl']
const ORIENTATIONS = ['vertical', 'horizontal'] as const
const NAV_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'] as const
const FOREIGN_KEYS = ['Enter', ' ', 'Tab', 'Escape', 'a', 'A', 'ض', 'ا', 'ي', '٣', 'F2', 'Delete', 'Backspace', 'Shift', '', 'arrowdown', 'Up', 'Left']
const swapHorizontal = (key: string): string => (key === 'ArrowLeft' ? 'ArrowRight' : key === 'ArrowRight' ? 'ArrowLeft' : key)

describe('keyboard · listKeyAction', () => {
  it('KB-01 vertical ArrowDown is next in ltr and rtl', () => {
    expect(list('ArrowDown', 'vertical', 'ltr')).toBe('next')
    expect(list('ArrowDown', 'vertical', 'rtl')).toBe('next')
  })

  it('KB-02 vertical ArrowUp is prev in ltr and rtl', () => {
    expect(list('ArrowUp', 'vertical', 'ltr')).toBe('prev')
    expect(list('ArrowUp', 'vertical', 'rtl')).toBe('prev')
  })

  it('KB-03 vertical lists ignore horizontal arrows in both directions', () => {
    for (const dir of DIRS) {
      expect(list('ArrowLeft', 'vertical', dir)).toBeNull()
      expect(list('ArrowRight', 'vertical', dir)).toBeNull()
    }
  })

  it('KB-04 horizontal ltr: ArrowRight is next, ArrowLeft is prev', () => {
    expect(list('ArrowRight', 'horizontal', 'ltr')).toBe('next')
    expect(list('ArrowLeft', 'horizontal', 'ltr')).toBe('prev')
  })

  it('KB-05 horizontal rtl mirrors: ArrowLeft is next, ArrowRight is prev', () => {
    expect(list('ArrowLeft', 'horizontal', 'rtl')).toBe('next')
    expect(list('ArrowRight', 'horizontal', 'rtl')).toBe('prev')
  })

  it('KB-06 horizontal lists ignore vertical arrows in both directions', () => {
    for (const dir of DIRS) {
      expect(list('ArrowUp', 'horizontal', dir)).toBeNull()
      expect(list('ArrowDown', 'horizontal', dir)).toBeNull()
    }
  })

  it('KB-07 Home is first in every orientation and direction', () => {
    for (const orientation of ORIENTATIONS) for (const dir of DIRS) expect(list('Home', orientation, dir)).toBe('first')
  })

  it('KB-08 End is last in every orientation and direction', () => {
    for (const orientation of ORIENTATIONS) for (const dir of DIRS) expect(list('End', orientation, dir)).toBe('last')
  })

  it('KB-09 PageDown is pageNext in every orientation and direction (never mirrored)', () => {
    for (const orientation of ORIENTATIONS) for (const dir of DIRS) expect(list('PageDown', orientation, dir)).toBe('pageNext')
  })

  it('KB-10 PageUp is pagePrev in every orientation and direction (never mirrored)', () => {
    for (const orientation of ORIENTATIONS) for (const dir of DIRS) expect(list('PageUp', orientation, dir)).toBe('pagePrev')
  })

  it('KB-11 Shift keeps the movement intent for every navigation key', () => {
    for (const orientation of ORIENTATIONS)
      for (const dir of DIRS)
        for (const key of NAV_KEYS) expect(list(key, orientation, dir, { shift: true })).toBe(list(key, orientation, dir))
    expect(list('ArrowDown', 'vertical', 'rtl', { shift: true })).toBe('next')
    expect(list('ArrowLeft', 'horizontal', 'rtl', { shift: true })).toBe('next')
  })

  it('KB-12 Alt + arrow is not ours (browser back/forward, opening a popup)', () => {
    for (const dir of DIRS) {
      expect(list('ArrowDown', 'vertical', dir, { alt: true })).toBeNull()
      expect(list('ArrowUp', 'vertical', dir, { alt: true })).toBeNull()
      expect(list('ArrowLeft', 'horizontal', dir, { alt: true })).toBeNull()
      expect(list('ArrowRight', 'horizontal', dir, { alt: true })).toBeNull()
    }
  })

  it('KB-13 Ctrl + arrow is not ours', () => {
    for (const dir of DIRS) {
      expect(list('ArrowDown', 'vertical', dir, { ctrl: true })).toBeNull()
      expect(list('ArrowUp', 'vertical', dir, { ctrl: true })).toBeNull()
      expect(list('ArrowLeft', 'horizontal', dir, { ctrl: true })).toBeNull()
      expect(list('ArrowRight', 'horizontal', dir, { ctrl: true })).toBeNull()
    }
  })

  it('KB-14 Meta + arrow is not ours', () => {
    for (const dir of DIRS) {
      expect(list('ArrowDown', 'vertical', dir, { meta: true })).toBeNull()
      expect(list('ArrowUp', 'vertical', dir, { meta: true })).toBeNull()
      expect(list('ArrowLeft', 'horizontal', dir, { meta: true })).toBeNull()
      expect(list('ArrowRight', 'horizontal', dir, { meta: true })).toBeNull()
    }
  })

  it('KB-15 a blocking modifier still blocks when Shift is also held', () => {
    expect(list('ArrowDown', 'vertical', 'ltr', { shift: true, alt: true })).toBeNull()
    expect(list('ArrowLeft', 'horizontal', 'rtl', { shift: true, ctrl: true })).toBeNull()
    expect(list('ArrowRight', 'horizontal', 'rtl', { shift: true, meta: true })).toBeNull()
  })

  it('KB-16 Ctrl/Meta + Home/End still mean first/last (Ctrl+Shift+Home extends a selection to the edge)', () => {
    for (const orientation of ORIENTATIONS)
      for (const dir of DIRS) {
        expect(list('Home', orientation, dir, { ctrl: true })).toBe('first')
        expect(list('End', orientation, dir, { ctrl: true, shift: true })).toBe('last')
        expect(list('Home', orientation, dir, { meta: true, shift: true })).toBe('first')
        expect(list('End', orientation, dir, { meta: true })).toBe('last')
      }
  })

  it('KB-17 Alt + Home/End/PageUp/PageDown and Ctrl/Meta + PageUp/PageDown are not ours', () => {
    for (const key of ['Home', 'End', 'PageUp', 'PageDown']) expect(list(key, 'vertical', 'rtl', { alt: true })).toBeNull()
    for (const key of ['PageUp', 'PageDown']) {
      expect(list(key, 'vertical', 'ltr', { ctrl: true })).toBeNull()
      expect(list(key, 'horizontal', 'rtl', { meta: true })).toBeNull()
    }
  })

  it('KB-18 unrecognised keys return null in every orientation and direction', () => {
    for (const orientation of ORIENTATIONS)
      for (const dir of DIRS) for (const key of FOREIGN_KEYS) expect(list(key, orientation, dir)).toBeNull()
  })

  it('KB-19 Arabic characters are never navigation (ض, ا, Arabic-Indic digit), with or without Shift', () => {
    for (const key of ['ض', 'ا', 'ب', 'ة', 'ى', '٣', 'ـ']) {
      expect(list(key, 'vertical', 'rtl')).toBeNull()
      expect(list(key, 'horizontal', 'rtl')).toBeNull()
      expect(list(key, 'horizontal', 'rtl', { shift: true })).toBeNull()
    }
  })

  it('KB-20 key names are exact: wrong case and legacy names are not recognised', () => {
    for (const key of ['arrowdown', 'ARROWDOWN', 'home', 'END', 'Down', 'Up', 'Left', 'Right', 'PgDn', 'Arrow Down', ' ArrowDown'])
      expect(list(key, 'vertical', 'ltr')).toBeNull()
  })

  it('KB-21 does not mutate the key input or the options, and is deterministic', () => {
    const e: KeyInput = Object.freeze({ key: 'ArrowLeft', shift: true })
    const o = Object.freeze({ orientation: 'horizontal' as const, dir: 'rtl' as const })
    expect(listKeyAction(e, o)).toBe('next')
    expect(listKeyAction(e, o)).toBe('next')
    expect(e).toEqual({ key: 'ArrowLeft', shift: true })
    expect(o).toEqual({ orientation: 'horizontal', dir: 'rtl' })
  })

  it('KB-22 explicit false modifiers behave like absent modifiers', () => {
    const off = { shift: false, ctrl: false, meta: false, alt: false }
    for (const orientation of ORIENTATIONS)
      for (const dir of DIRS) for (const key of NAV_KEYS) expect(list(key, orientation, dir, off)).toBe(list(key, orientation, dir))
  })
})

describe('keyboard · gridKeyAction', () => {
  it('KB-23 ArrowDown / ArrowUp move one row and keep the column', () => {
    expect(grid('ArrowDown')).toEqual({ row: 5, col: 2 })
    expect(grid('ArrowUp')).toEqual({ row: 3, col: 2 })
  })

  it('KB-24 ltr: ArrowRight moves to the next column, ArrowLeft to the previous', () => {
    expect(grid('ArrowRight')).toEqual({ row: 4, col: 3 })
    expect(grid('ArrowLeft')).toEqual({ row: 4, col: 1 })
  })

  it('KB-25 rtl: ArrowLeft moves to the next logical column, ArrowRight to the previous', () => {
    expect(grid('ArrowLeft', { dir: 'rtl' })).toEqual({ row: 4, col: 3 })
    expect(grid('ArrowRight', { dir: 'rtl' })).toEqual({ row: 4, col: 1 })
  })

  it('KB-26 rtl does not mirror vertical arrows', () => {
    expect(grid('ArrowDown', { dir: 'rtl' })).toEqual({ row: 5, col: 2 })
    expect(grid('ArrowUp', { dir: 'rtl' })).toEqual({ row: 3, col: 2 })
  })

  it('KB-27 Home / End go to the first / last column of the current row', () => {
    expect(grid('Home')).toEqual({ row: 4, col: 0 })
    expect(grid('End')).toEqual({ row: 4, col: 5 })
  })

  it('KB-28 Home / End are logical: identical in rtl (col 0 is inline-start)', () => {
    expect(grid('Home', { dir: 'rtl' })).toEqual({ row: 4, col: 0 })
    expect(grid('End', { dir: 'rtl' })).toEqual({ row: 4, col: 5 })
  })

  it('KB-29 Ctrl+Home / Ctrl+End go to the first / last cell of the grid, in ltr and rtl', () => {
    for (const dir of DIRS) {
      expect(grid('Home', { dir }, { ctrl: true })).toEqual({ row: 0, col: 0 })
      expect(grid('End', { dir }, { ctrl: true })).toEqual({ row: 9, col: 5 })
    }
  })

  it('KB-30 Meta+Home / Meta+End behave like Ctrl+Home / Ctrl+End, in ltr and rtl', () => {
    for (const dir of DIRS) {
      expect(grid('Home', { dir }, { meta: true })).toEqual({ row: 0, col: 0 })
      expect(grid('End', { dir }, { meta: true })).toEqual({ row: 9, col: 5 })
    }
  })

  it('KB-31 PageDown / PageUp move by pageSize rows and keep the column', () => {
    expect(grid('PageDown')).toEqual({ row: 7, col: 2 })
    expect(grid('PageUp')).toEqual({ row: 1, col: 2 })
    expect(grid('PageDown', { dir: 'rtl' })).toEqual({ row: 7, col: 2 })
    expect(grid('PageUp', { dir: 'rtl' })).toEqual({ row: 1, col: 2 })
  })

  it('KB-32 page jumps clamp at the first and last row', () => {
    expect(grid('PageDown', { pos: { row: 8, col: 2 } })).toEqual({ row: 9, col: 2 })
    expect(grid('PageUp', { pos: { row: 1, col: 2 } })).toEqual({ row: 0, col: 2 })
    expect(grid('PageDown', { pageSize: 1000 })).toEqual({ row: 9, col: 2 })
    expect(grid('PageUp', { pageSize: 1000 })).toEqual({ row: 0, col: 2 })
    expect(grid('PageDown', { pageSize: Infinity })).toEqual({ row: 9, col: 2 })
    expect(grid('PageUp', { pageSize: Infinity })).toEqual({ row: 0, col: 2 })
  })

  it('KB-33 a page is at least one row: zero, negative, fractional and NaN pageSize', () => {
    for (const pageSize of [0, -5, 0.4, NaN, -Infinity]) {
      expect(grid('PageDown', { pageSize })).toEqual({ row: 5, col: 2 })
      expect(grid('PageUp', { pageSize })).toEqual({ row: 3, col: 2 })
    }
    expect(grid('PageDown', { pageSize: 2.9 })).toEqual({ row: 6, col: 2 })
  })

  it('KB-34 top and bottom edges clamp: the same position comes back, not null', () => {
    expect(grid('ArrowUp', { pos: { row: 0, col: 2 } })).toEqual({ row: 0, col: 2 })
    expect(grid('ArrowDown', { pos: { row: 9, col: 2 } })).toEqual({ row: 9, col: 2 })
  })

  it('KB-35 ltr inline edges clamp: ArrowLeft at col 0 and ArrowRight at the last col stay put', () => {
    expect(grid('ArrowLeft', { pos: { row: 4, col: 0 } })).toEqual({ row: 4, col: 0 })
    expect(grid('ArrowRight', { pos: { row: 4, col: 5 } })).toEqual({ row: 4, col: 5 })
  })

  it('KB-36 rtl inline edges clamp: ArrowRight at col 0 and ArrowLeft at the last col stay put', () => {
    expect(grid('ArrowRight', { dir: 'rtl', pos: { row: 4, col: 0 } })).toEqual({ row: 4, col: 0 })
    expect(grid('ArrowLeft', { dir: 'rtl', pos: { row: 4, col: 5 } })).toEqual({ row: 4, col: 5 })
    expect(grid('ArrowLeft', { dir: 'rtl', pos: { row: 4, col: 0 } })).toEqual({ row: 4, col: 1 })
    expect(grid('ArrowRight', { dir: 'rtl', pos: { row: 4, col: 5 } })).toEqual({ row: 4, col: 4 })
  })

  it('KB-37 Home / End / Ctrl+Home / Ctrl+End at their own target return an equal position', () => {
    expect(grid('Home', { pos: { row: 4, col: 0 } })).toEqual({ row: 4, col: 0 })
    expect(grid('End', { pos: { row: 4, col: 5 } })).toEqual({ row: 4, col: 5 })
    expect(grid('Home', { pos: { row: 0, col: 0 } }, { ctrl: true })).toEqual({ row: 0, col: 0 })
    expect(grid('End', { pos: { row: 9, col: 5 } }, { ctrl: true })).toEqual({ row: 9, col: 5 })
  })

  it('KB-38 an out-of-range position is clamped first, then moved', () => {
    expect(grid('ArrowUp', { pos: { row: 99, col: 99 } })).toEqual({ row: 8, col: 5 })
    expect(grid('ArrowDown', { pos: { row: -7, col: -7 } })).toEqual({ row: 1, col: 0 })
    expect(grid('ArrowRight', { pos: { row: -1, col: -1 } })).toEqual({ row: 0, col: 1 })
    expect(grid('ArrowLeft', { pos: { row: 50, col: 50 } })).toEqual({ row: 9, col: 4 })
    expect(grid('Home', { pos: { row: 50, col: 50 } })).toEqual({ row: 9, col: 0 })
    expect(grid('PageUp', { pos: { row: Infinity, col: -Infinity } })).toEqual({ row: 6, col: 0 })
  })

  it('KB-39 fractional and NaN positions are normalised to whole cells', () => {
    expect(grid('ArrowDown', { pos: { row: 2.7, col: 1.2 } })).toEqual({ row: 3, col: 1 })
    expect(grid('ArrowRight', { pos: { row: NaN, col: NaN } })).toEqual({ row: 0, col: 1 })
    const r = grid('ArrowLeft', { pos: { row: -0.5, col: -0.5 } })
    expect(r).toEqual({ row: 0, col: 0 })
    expect(Object.is(r?.row, 0) && Object.is(r?.col, 0)).toBe(true) // never -0
  })

  it('KB-40 an empty grid has no answer: rows ≤ 0 or cols ≤ 0 return null for every key', () => {
    for (const key of NAV_KEYS) {
      expect(grid(key, { rows: 0 })).toBeNull()
      expect(grid(key, { cols: 0 })).toBeNull()
      expect(grid(key, { rows: -3 })).toBeNull()
      expect(grid(key, { cols: -1 })).toBeNull()
      expect(grid(key, { rows: 0, cols: 0 }, { ctrl: true })).toBeNull()
    }
  })

  it('KB-41 non-finite or sub-one grid sizes return null; fractional sizes are floored', () => {
    for (const bad of [NaN, Infinity, -Infinity, 0.5]) {
      expect(grid('ArrowDown', { rows: bad })).toBeNull()
      expect(grid('End', { cols: bad })).toBeNull()
    }
    expect(grid('End', { rows: 3.9, cols: 4.9, pos: { row: 0, col: 0 } }, { ctrl: true })).toEqual({ row: 2, col: 3 })
  })

  it('KB-42 a 1 × 1 grid answers every navigation key with (0, 0)', () => {
    for (const dir of DIRS)
      for (const key of NAV_KEYS) expect(grid(key, { dir, rows: 1, cols: 1, pos: { row: 0, col: 0 } })).toEqual({ row: 0, col: 0 })
  })

  it('KB-43 single-row and single-column grids move along their only axis', () => {
    const row = { rows: 1, cols: 5, pos: { row: 0, col: 2 } }
    expect(grid('ArrowDown', row)).toEqual({ row: 0, col: 2 })
    expect(grid('PageDown', row)).toEqual({ row: 0, col: 2 })
    expect(grid('ArrowRight', row)).toEqual({ row: 0, col: 3 })
    expect(grid('ArrowRight', { ...row, dir: 'rtl' })).toEqual({ row: 0, col: 1 })
    const col = { rows: 5, cols: 1, pos: { row: 2, col: 0 } }
    expect(grid('ArrowRight', col)).toEqual({ row: 2, col: 0 })
    expect(grid('ArrowLeft', { ...col, dir: 'rtl' })).toEqual({ row: 2, col: 0 })
    expect(grid('End', col)).toEqual({ row: 2, col: 0 })
    expect(grid('ArrowDown', col)).toEqual({ row: 3, col: 0 })
  })

  it('KB-44 Alt + any key is not ours, in ltr and rtl', () => {
    for (const dir of DIRS) for (const key of NAV_KEYS) expect(grid(key, { dir }, { alt: true })).toBeNull()
    expect(grid('ArrowLeft', { dir: 'rtl' }, { alt: true, shift: true })).toBeNull()
    expect(grid('Home', {}, { alt: true, ctrl: true })).toBeNull()
  })

  it('KB-45 Ctrl/Meta + arrow and Ctrl/Meta + PageUp/PageDown are not ours', () => {
    for (const dir of DIRS)
      for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']) {
        expect(grid(key, { dir }, { ctrl: true })).toBeNull()
        expect(grid(key, { dir }, { meta: true })).toBeNull()
      }
  })

  it('KB-46 Shift keeps the movement intent, including with Ctrl+Home/End', () => {
    for (const dir of DIRS) for (const key of NAV_KEYS) expect(grid(key, { dir }, { shift: true })).toEqual(grid(key, { dir }))
    expect(grid('Home', { dir: 'rtl' }, { shift: true, ctrl: true })).toEqual({ row: 0, col: 0 })
    expect(grid('End', { dir: 'rtl' }, { shift: true, meta: true })).toEqual({ row: 9, col: 5 })
  })

  it('KB-47 unrecognised and Arabic-character keys return null, even with Ctrl held', () => {
    for (const dir of DIRS)
      for (const key of FOREIGN_KEYS) {
        expect(grid(key, { dir })).toBeNull()
        expect(grid(key, { dir }, { ctrl: true })).toBeNull()
      }
    expect(grid('ض', { dir: 'rtl' })).toBeNull()
    expect(grid('ض', { dir: 'rtl' }, { shift: true })).toBeNull()
  })

  it('KB-48 never mutates the input position, key input or options', () => {
    const pos = Object.freeze({ row: 4, col: 2 })
    const e = Object.freeze({ key: 'ArrowLeft', shift: true })
    const o = Object.freeze({ dir: 'rtl' as const, rows: 10, cols: 6, pos, pageSize: 3 })
    for (const key of NAV_KEYS) expect(() => gridKeyAction({ key }, o)).not.toThrow()
    expect(gridKeyAction(e, o)).toEqual({ row: 4, col: 3 })
    expect(pos).toEqual({ row: 4, col: 2 })
    expect(e).toEqual({ key: 'ArrowLeft', shift: true })
    expect(o).toEqual({ dir: 'rtl', rows: 10, cols: 6, pos: { row: 4, col: 2 }, pageSize: 3 })
  })

  it('KB-49 always returns a new object, even when the position does not change', () => {
    const pos = { row: 0, col: 0 }
    for (const dir of DIRS)
      for (const key of NAV_KEYS) {
        const a = gridKeyAction({ key }, { dir, rows: 1, cols: 1, pos, pageSize: 3 })
        const b = gridKeyAction({ key }, { dir, rows: 1, cols: 1, pos, pageSize: 3 })
        expect(a).toEqual(pos)
        expect(a).not.toBe(pos)
        expect(a).not.toBe(b)
      }
    expect(pos).toEqual({ row: 0, col: 0 })
  })

  it('KB-50 walking a full row in rtl with ArrowLeft visits every logical column in order, then stays', () => {
    let pos: GridPos = { row: 1, col: 0 }
    const visited: number[] = [pos.col]
    for (let i = 0; i < 8; i++) {
      const next = gridKeyAction({ key: 'ArrowLeft' }, { dir: 'rtl', rows: 3, cols: 5, pos, pageSize: 2 })
      expect(next).not.toBeNull()
      pos = next as GridPos
      visited.push(pos.col)
    }
    expect(visited).toEqual([0, 1, 2, 3, 4, 4, 4, 4, 4])
    expect(pos.row).toBe(1)
  })
})

describe('keyboard · additive helpers', () => {
  it('KB-51 keyInputFromEvent maps event-shaped modifiers to KeyInput', () => {
    expect(keyInputFromEvent({ key: 'ArrowLeft', shiftKey: true, ctrlKey: false, metaKey: true, altKey: false })).toEqual({
      key: 'ArrowLeft',
      shift: true,
      ctrl: false,
      meta: true,
      alt: false,
    })
  })

  it('KB-52 keyInputFromEvent defaults missing modifiers to false and keeps Arabic keys intact', () => {
    expect(keyInputFromEvent({ key: 'ض' })).toEqual({ key: 'ض', shift: false, ctrl: false, meta: false, alt: false })
  })

  it('KB-53 keyInputFromEvent returns a new object and does not mutate the event', () => {
    const event = Object.freeze({ key: 'End', shiftKey: true, ctrlKey: true, metaKey: false, altKey: false, extra: 'ignored' })
    const a = keyInputFromEvent(event)
    const b = keyInputFromEvent(event)
    expect(a).toEqual(b)
    expect(a).not.toBe(b)
    expect(a).not.toBe(event)
    expect(Object.keys(a).sort()).toEqual(['alt', 'ctrl', 'key', 'meta', 'shift'])
    expect(event.shiftKey).toBe(true)
  })

  it('KB-54 keyInputFromEvent output drives both maps (event → KeyInput → intent)', () => {
    const rtlNext = keyInputFromEvent({ key: 'ArrowLeft', shiftKey: true })
    expect(listKeyAction(rtlNext, { orientation: 'horizontal', dir: 'rtl' })).toBe('next')
    const altBack = keyInputFromEvent({ key: 'ArrowLeft', altKey: true })
    expect(listKeyAction(altBack, { orientation: 'horizontal', dir: 'rtl' })).toBeNull()
    const gridEnd = keyInputFromEvent({ key: 'End', ctrlKey: true })
    expect(gridKeyAction(gridEnd, { dir: 'rtl', rows: 4, cols: 3, pos: { row: 1, col: 1 }, pageSize: 2 })).toEqual({ row: 3, col: 2 })
  })

  it('KB-55 isActivationKey is true for Enter and Space', () => {
    expect(isActivationKey({ key: 'Enter' })).toBe(true)
    expect(isActivationKey({ key: ' ' })).toBe(true)
    expect(isActivationKey({ key: ' ', shift: true })).toBe(true)
    expect(isActivationKey({ key: 'Enter', ctrl: true })).toBe(true)
  })

  it('KB-56 isActivationKey is false for navigation, text, Arabic and look-alike keys', () => {
    for (const key of [...NAV_KEYS, 'Tab', 'Escape', 'a', 'ض', '', 'enter', 'Space', 'Spacebar', '  ', '\n', '\u00a0'])
      expect(isActivationKey({ key })).toBe(false)
  })

  it('KB-57 activation keys are never navigation, and navigation keys are never activation', () => {
    for (const key of ['Enter', ' ']) {
      for (const orientation of ORIENTATIONS) for (const dir of DIRS) expect(list(key, orientation, dir)).toBeNull()
      for (const dir of DIRS) expect(grid(key, { dir })).toBeNull()
    }
  })
})

describe('keyboard · properties and budget', () => {
  it('KB-58 seeded property (1200 cases): listKeyAction matches an independent table and mirrors only horizontal arrows', () => {
    const rand = mulberry32(0x4b420058)
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T
    // Independent model: a lookup table keyed by orientation + dir, written out by hand.
    const table: Record<string, Record<string, ListMove>> = {
      'vertical/ltr': { ArrowDown: 'next', ArrowUp: 'prev' },
      'vertical/rtl': { ArrowDown: 'next', ArrowUp: 'prev' },
      'horizontal/ltr': { ArrowRight: 'next', ArrowLeft: 'prev' },
      'horizontal/rtl': { ArrowLeft: 'next', ArrowRight: 'prev' },
    }
    const common: Record<string, ListMove> = { Home: 'first', End: 'last', PageDown: 'pageNext', PageUp: 'pagePrev' }
    const keys = [...NAV_KEYS, ...FOREIGN_KEYS]
    let moved = 0
    for (let i = 0; i < 1200; i++) {
      const key = pick(keys)
      const orientation = pick(ORIENTATIONS)
      const dir = pick(DIRS)
      const e: KeyInput = { key, shift: rand() < 0.5, ctrl: rand() < 0.15, meta: rand() < 0.15, alt: rand() < 0.15 }
      const snapshot = { ...e }
      const got = listKeyAction(e, { orientation, dir })

      const chord = e.ctrl === true || e.meta === true
      let want: ListMove = table[`${orientation}/${dir}`]?.[key] ?? common[key] ?? null
      if (e.alt) want = null
      else if (chord && key !== 'Home' && key !== 'End') want = null
      expect(got).toBe(want)

      // Mirror law: rtl equals ltr with ArrowLeft/ArrowRight swapped.
      const other: Dir = dir === 'ltr' ? 'rtl' : 'ltr'
      expect(listKeyAction({ ...e, key: swapHorizontal(key) }, { orientation, dir: other })).toBe(got)
      // Direction is irrelevant for everything except horizontal arrows.
      if (key !== 'ArrowLeft' && key !== 'ArrowRight') expect(listKeyAction(e, { orientation, dir: other })).toBe(got)
      // Shift never matters; inputs are untouched.
      expect(listKeyAction({ ...e, shift: !e.shift }, { orientation, dir })).toBe(got)
      expect(e).toEqual(snapshot)
      if (got !== null) moved++
    }
    expect(moved).toBeGreaterThan(100) // the generator really exercises the non-null branches
  })

  it('KB-59 seeded property (3000 cases): gridKeyAction stays in bounds, matches a naive model, and rtl equals ltr with horizontal arrows swapped', () => {
    const rand = mulberry32(0x4b420059)
    const int = (min: number, max: number): number => min + Math.floor(rand() * (max - min + 1))
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T
    const keys = [...NAV_KEYS, ...NAV_KEYS, ...NAV_KEYS, ...NAV_KEYS, ...FOREIGN_KEYS] // navigation keys weighted 4×
    const bound = (n: number, max: number): number => Math.min(Math.max(n, 0), max)

    let answered = 0
    let stayed = 0
    let empty = 0
    for (let i = 0; i < 3000; i++) {
      // Mostly real grids; about one case in six has no cells at all.
      const rows = rand() < 0.08 ? int(-1, 0) : int(1, 12)
      const cols = rand() < 0.08 ? int(-1, 0) : int(1, 12)
      const pos = { row: int(-3, 15), col: int(-3, 15) }
      const pageSize = int(-1, 14)
      const dir = pick(DIRS)
      const key = pick(keys)
      const e: KeyInput = { key, shift: rand() < 0.5, ctrl: rand() < 0.2, meta: rand() < 0.1, alt: rand() < 0.1 }
      const o = { dir, rows, cols, pos, pageSize }
      const posBefore = { ...pos }
      const eBefore = { ...e }

      const got = gridKeyAction(e, o)
      if (rows < 1 || cols < 1) {
        empty++
        expect(got).toBeNull()
      }

      // Naive model: express every move as a (dRow, dCol) step from the clamped start, then clamp once.
      let want: GridPos | null = null
      const chord = e.ctrl === true || e.meta === true
      if (rows >= 1 && cols >= 1 && !e.alt) {
        const r0 = bound(pos.row, rows - 1)
        const c0 = bound(pos.col, cols - 1)
        const inline = dir === 'rtl' ? -1 : 1
        const page = Math.max(1, pageSize)
        const BIG = 1e6
        let step: readonly [number, number] | null = null
        if (key === 'Home') step = chord ? [-BIG, -BIG] : [0, -BIG]
        else if (key === 'End') step = chord ? [BIG, BIG] : [0, BIG]
        else if (!chord) {
          if (key === 'ArrowUp') step = [-1, 0]
          else if (key === 'ArrowDown') step = [1, 0]
          else if (key === 'ArrowRight') step = [0, inline]
          else if (key === 'ArrowLeft') step = [0, -inline]
          else if (key === 'PageUp') step = [-page, 0]
          else if (key === 'PageDown') step = [page, 0]
        }
        if (step) want = { row: bound(r0 + step[0], rows - 1), col: bound(c0 + step[1], cols - 1) }
      }
      expect(got).toEqual(want)

      // Never mutates.
      expect(pos).toEqual(posBefore)
      expect(e).toEqual(eBefore)

      // Mirror law: rtl equals ltr with ArrowLeft/ArrowRight swapped.
      const other: Dir = dir === 'ltr' ? 'rtl' : 'ltr'
      expect(gridKeyAction({ ...e, key: swapHorizontal(key) }, { ...o, dir: other })).toEqual(got)
      // Direction is irrelevant for everything except horizontal arrows.
      if (key !== 'ArrowLeft' && key !== 'ArrowRight') expect(gridKeyAction(e, { ...o, dir: other })).toEqual(got)
      // Shift never matters; deterministic.
      expect(gridKeyAction({ ...e, shift: !e.shift }, o)).toEqual(got)
      expect(gridKeyAction(e, o)).toEqual(got)

      if (got !== null) {
        answered++
        // In bounds, whole cells, a fresh object.
        expect(Number.isInteger(got.row) && Number.isInteger(got.col)).toBe(true)
        expect(got.row).toBeGreaterThanOrEqual(0)
        expect(got.row).toBeLessThan(rows)
        expect(got.col).toBeGreaterThanOrEqual(0)
        expect(got.col).toBeLessThan(cols)
        expect(got).not.toBe(pos)
        // A single key moves along one axis only (grid-corner jumps excepted).
        const r0 = bound(pos.row, rows - 1)
        const c0 = bound(pos.col, cols - 1)
        if (!((key === 'Home' || key === 'End') && chord)) expect(got.row === r0 || got.col === c0).toBe(true)
        if (got.row === r0 && got.col === c0) stayed++
        // Idempotent edges: Home twice = Home once, End twice = End once.
        if (key === 'Home' || key === 'End') expect(gridKeyAction(e, { ...o, pos: got })).toEqual(got)
      }
    }
    expect(answered).toBeGreaterThan(600) // enough non-null results to be meaningful
    expect(stayed).toBeGreaterThan(20) // edge clamps were actually hit
    expect(empty).toBeGreaterThan(100) // and so were empty grids
  })

  it('KB-60 seeded property (800 cases): a move and its opposite return to the start when no edge is hit', () => {
    const rand = mulberry32(0x4b420060)
    const int = (min: number, max: number): number => min + Math.floor(rand() * (max - min + 1))
    const pairs: readonly (readonly [string, string])[] = [
      ['ArrowUp', 'ArrowDown'],
      ['ArrowDown', 'ArrowUp'],
      ['ArrowLeft', 'ArrowRight'],
      ['ArrowRight', 'ArrowLeft'],
      ['PageUp', 'PageDown'],
      ['PageDown', 'PageUp'],
    ]
    let roundTrips = 0
    for (let i = 0; i < 800; i++) {
      const rows = int(1, 40)
      const cols = int(1, 40)
      const pageSize = int(1, 10)
      const dir: Dir = rand() < 0.5 ? 'ltr' : 'rtl'
      const pos = { row: int(0, rows - 1), col: int(0, cols - 1) }
      const pair = pairs[int(0, pairs.length - 1)] as readonly [string, string]
      const there = gridKeyAction({ key: pair[0] }, { dir, rows, cols, pos, pageSize })
      expect(there).not.toBeNull()
      const moved = there as GridPos
      const distance = Math.abs(moved.row - pos.row) + Math.abs(moved.col - pos.col)
      const full = pair[0].startsWith('Page') ? pageSize : 1
      expect(distance).toBeLessThanOrEqual(full)
      if (distance === full) {
        const back = gridKeyAction({ key: pair[1] }, { dir, rows, cols, pos: moved, pageSize })
        expect(back).toEqual(pos)
        roundTrips++
      }
    }
    expect(roundTrips).toBeGreaterThan(300)
  })

  it('KB-61 budget: 1,000,000 gridKeyAction calls finish in under 5000 ms', () => {
    const keys = [...NAV_KEYS, 'ض', 'Enter']
    const ltr = { dir: 'ltr' as Dir, rows: 1000, cols: 50, pos: { row: 500, col: 25 }, pageSize: 20 }
    const rtl = { ...ltr, dir: 'rtl' as Dir }
    let pos: GridPos = { row: 500, col: 25 }
    let answered = 0
    const started = Date.now()
    for (let i = 0; i < 1_000_000; i++) {
      const o = i & 1 ? rtl : ltr
      o.pos = pos
      const next = gridKeyAction({ key: keys[i % keys.length] as string, ctrl: i % 97 === 0 }, o)
      if (next !== null) {
        pos = next
        answered++
      }
    }
    const elapsed = Date.now() - started
    expect(answered).toBeGreaterThan(700_000)
    expect(pos.row).toBeGreaterThanOrEqual(0)
    expect(pos.row).toBeLessThan(1000)
    expect(pos.col).toBeGreaterThanOrEqual(0)
    expect(pos.col).toBeLessThan(50)
    expect(elapsed).toBeLessThan(5000)
  })

  it('KB-62 budget: 1,000,000 listKeyAction calls finish in under 5000 ms', () => {
    const keys = [...NAV_KEYS, 'ض', 'Enter']
    const opts = [
      { orientation: 'vertical' as const, dir: 'ltr' as Dir },
      { orientation: 'vertical' as const, dir: 'rtl' as Dir },
      { orientation: 'horizontal' as const, dir: 'ltr' as Dir },
      { orientation: 'horizontal' as const, dir: 'rtl' as Dir },
    ]
    let moves = 0
    const started = Date.now()
    for (let i = 0; i < 1_000_000; i++) {
      const o = opts[i & 3] as (typeof opts)[number]
      if (listKeyAction({ key: keys[i % keys.length] as string, shift: (i & 8) === 8 }, o) !== null) moves++
    }
    const elapsed = Date.now() - started
    expect(moves).toBeGreaterThan(400_000)
    expect(elapsed).toBeLessThan(5000)
  })
})
