import { describe, expect, test } from 'vitest'
import { createCollection } from '../collection/index'
import {
  EngineInputError,
  createListbox,
  createListboxState,
  getOptionModel,
  isTextKey,
  listboxReducer,
  listboxRows,
  type ItemInput,
  type Listbox,
  type ListboxContext,
  type ListboxEffect,
  type ListboxEvent,
  type ListboxOptions,
  type ListboxState,
} from './index'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

function fakeClock(): { now: () => number; advance: (ms: number) => void } {
  let t = 1000
  return { now: () => t, advance: (ms) => void (t += ms) }
}

type Mods = { shift?: boolean; ctrl?: boolean; meta?: boolean; alt?: boolean; code?: string }
const key = (k: string, mods: Mods = {}): ListboxEvent => ({ type: 'key', key: k, ...mods })

function make(items: readonly ItemInput[], options: Partial<ListboxOptions> = {}): Listbox & { clock: ReturnType<typeof fakeClock> } {
  const clock = fakeClock()
  const listbox = createListbox({ items, now: clock.now, ...options })
  return Object.assign(listbox, { clock })
}

function type(listbox: Listbox, text: string): void {
  for (const ch of Array.from(text)) listbox.send(key(ch))
}

const effectTypes = (effects: readonly ListboxEffect[]): string[] => effects.map((effect) => effect.type)

const LETTERS = ['a', 'b', 'c', 'd', 'e'] as const
const WITH_C_DISABLED: ItemInput[] = ['a', 'b', { key: 'c', disabled: true }, 'd', 'e']

// ---------------------------------------------------------------------------
// Smallest usage
// ---------------------------------------------------------------------------

describe('listbox — smallest usage', () => {
  test('LBX-01 the README snippet works with zero configuration', () => {
    const cities = createListbox({ items: ['القاهرة', 'الرياض', 'جدة'] })
    cities.send({ type: 'key', key: 'ArrowDown' })
    cities.send({ type: 'key', key: 'ج' })
    cities.send({ type: 'key', key: 'Enter' })

    expect(cities.state.activeKey).toBe('جدة')
    expect(cities.value).toBe('جدة')
    expect(cities.selectedKeys).toEqual(['جدة'])
  })
})

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

describe('listbox — navigation', () => {
  test('LBX-02 ArrowDown with no active option lands on the first enabled option and skips disabled ones', () => {
    const lb = make([{ key: 'x', disabled: true }, 'a', { key: 'y', disabled: true }, 'b'])
    const first = lb.send(key('ArrowDown'))
    expect(lb.state.activeKey).toBe('a')
    expect(first.handled).toBe(true)
    expect(first.effects).toEqual([
      { type: 'focus', key: 'a' },
      { type: 'scrollIntoView', key: 'a' },
    ])
    lb.send(key('ArrowDown'))
    expect(lb.state.activeKey).toBe('b')
  })

  test('LBX-03 ArrowUp with no active option lands on the last enabled option', () => {
    const lb = make(['a', 'b', { key: 'z', disabled: true }])
    lb.send(key('ArrowUp'))
    expect(lb.state.activeKey).toBe('b')
  })

  test('LBX-04 arrows stop at the ends by default and wrap only when asked', () => {
    const plain = make(LETTERS)
    plain.send(key('End'))
    const atEnd = plain.send(key('ArrowDown'))
    expect(plain.state.activeKey).toBe('e')
    expect(atEnd.handled).toBe(true) // still ours: the page must not scroll
    expect(atEnd.effects).toEqual([])

    const wrapping = make(LETTERS, { wrap: true })
    wrapping.send(key('End'))
    wrapping.send(key('ArrowDown'))
    expect(wrapping.state.activeKey).toBe('a')
    wrapping.send(key('ArrowUp'))
    expect(wrapping.state.activeKey).toBe('e')
  })

  test('LBX-05 Home and End go to the first and last enabled options', () => {
    const lb = make([{ key: 'x', disabled: true }, 'a', 'b', 'c', { key: 'y', disabled: true }])
    lb.send(key('End'))
    expect(lb.state.activeKey).toBe('c')
    lb.send(key('Home'))
    expect(lb.state.activeKey).toBe('a')
  })

  test('LBX-06 PageDown and PageUp move by pageSize and resolve a disabled landing to the nearest enabled option', () => {
    const items: ItemInput[] = Array.from({ length: 20 }, (_, i) => ({ key: `k${i}`, disabled: i === 5 || i === 14 }))
    const lb = make(items, { pageSize: 5 })
    lb.send(key('Home'))
    lb.send(key('PageDown')) // 0 → 5 is disabled → 6
    expect(lb.state.activeKey).toBe('k6')
    lb.send(key('PageDown')) // 6 → 11
    expect(lb.state.activeKey).toBe('k11')
    lb.send(key('PageDown')) // 11 → 16
    lb.send(key('PageDown')) // 16 → clamp 19
    expect(lb.state.activeKey).toBe('k19')
    lb.send(key('PageUp')) // 19 → 14 is disabled → 13
    expect(lb.state.activeKey).toBe('k13')
    lb.send(key('PageUp'))
    lb.send(key('PageUp'))
    lb.send(key('PageUp'))
    expect(lb.state.activeKey).toBe('k0')
  })

  test('LBX-07 horizontal orientation in LTR: ArrowRight is next, vertical arrows are not ours', () => {
    const lb = make(LETTERS, { orientation: 'horizontal', dir: 'ltr' })
    lb.send(key('ArrowRight'))
    lb.send(key('ArrowRight'))
    expect(lb.state.activeKey).toBe('b')
    lb.send(key('ArrowLeft'))
    expect(lb.state.activeKey).toBe('a')
    const down = lb.send(key('ArrowDown'))
    expect(down.handled).toBe(false)
    expect(lb.state.activeKey).toBe('a')
  })

  test('LBX-08 horizontal orientation in RTL mirrors: ArrowLeft is next and ArrowRight is previous', () => {
    const lb = make(LETTERS, { orientation: 'horizontal', dir: 'rtl' })
    lb.send(key('ArrowLeft'))
    lb.send(key('ArrowLeft'))
    expect(lb.state.activeKey).toBe('b')
    lb.send(key('ArrowRight'))
    expect(lb.state.activeKey).toBe('a')
    // Home / End never mirror.
    lb.send(key('End'))
    expect(lb.state.activeKey).toBe('e')
  })

  test('LBX-09 vertical lists ignore direction entirely', () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      const lb = make(LETTERS, { dir })
      lb.send(key('ArrowDown'))
      lb.send(key('ArrowDown'))
      expect(lb.state.activeKey).toBe('b')
      expect(lb.send(key('ArrowLeft')).handled).toBe(false)
      expect(lb.send(key('ArrowRight')).handled).toBe(false)
    }
  })

  test('LBX-10 grid orientation in LTR: arrows, Home/End in the row, Ctrl+Home/End, PageDown, short last row', () => {
    const cells = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'] // rows: [0 1 2] [3 4 5] [6]
    const lb = make(cells, { orientation: 'grid', columns: 3, dir: 'ltr' })
    lb.send(key('ArrowRight')) // no active → first
    expect(lb.state.activeKey).toBe('c0')
    lb.send(key('ArrowRight'))
    expect(lb.state.activeKey).toBe('c1')
    lb.send(key('ArrowDown'))
    expect(lb.state.activeKey).toBe('c4')
    lb.send(key('ArrowDown')) // the cell below does not exist: stay
    expect(lb.state.activeKey).toBe('c4')
    lb.send(key('End'))
    expect(lb.state.activeKey).toBe('c5')
    lb.send(key('Home'))
    expect(lb.state.activeKey).toBe('c3')
    lb.send(key('End', { ctrl: true }))
    expect(lb.state.activeKey).toBe('c6')
    lb.send(key('Home', { ctrl: true }))
    expect(lb.state.activeKey).toBe('c0')
    lb.send(key('PageDown'))
    expect(lb.state.activeKey).toBe('c6')
  })

  test('LBX-11 grid orientation in RTL: ArrowLeft moves toward inline-end, ArrowRight toward inline-start', () => {
    const lb = make(['c0', 'c1', 'c2', 'c3', 'c4', 'c5'], { orientation: 'grid', columns: 3, dir: 'rtl' })
    lb.send(key('Home'))
    lb.send(key('ArrowLeft'))
    expect(lb.state.activeKey).toBe('c1')
    lb.send(key('ArrowLeft'))
    expect(lb.state.activeKey).toBe('c2')
    lb.send(key('ArrowLeft')) // edge: clamp, still handled
    expect(lb.state.activeKey).toBe('c2')
    lb.send(key('ArrowRight'))
    expect(lb.state.activeKey).toBe('c1')
    lb.send(key('ArrowDown')) // vertical arrows never mirror
    expect(lb.state.activeKey).toBe('c4')
  })

  test('LBX-12 grid moves skip disabled cells in the direction of travel and stay put when blocked', () => {
    const cells: ItemInput[] = Array.from({ length: 9 }, (_, i) => ({ key: `c${i}`, disabled: i === 4 }))
    const lb = make(cells, { orientation: 'grid', columns: 3, dir: 'ltr' })
    lb.send({ type: 'setActive', key: 'c1' })
    lb.send(key('ArrowDown')) // c4 disabled → c7
    expect(lb.state.activeKey).toBe('c7')
    lb.send({ type: 'setActive', key: 'c3' })
    lb.send(key('ArrowRight')) // c4 disabled → c5
    expect(lb.state.activeKey).toBe('c5')
    lb.send(key('ArrowLeft')) // c4 disabled → c3
    expect(lb.state.activeKey).toBe('c3')

    const blocked = make(
      Array.from({ length: 9 }, (_, i) => ({ key: `c${i}`, disabled: i === 4 || i === 5 })),
      { orientation: 'grid', columns: 3, dir: 'ltr' },
    )
    blocked.send({ type: 'setActive', key: 'c3' })
    const stay = blocked.send(key('ArrowRight'))
    expect(blocked.state.activeKey).toBe('c3')
    expect(stay.handled).toBe(true)
  })

  test('LBX-13 Alt chords and Ctrl/Meta+Arrow are left to the application', () => {
    const lb = make(LETTERS)
    lb.send(key('ArrowDown'))
    const before = lb.state
    expect(lb.send(key('ArrowDown', { alt: true })).handled).toBe(false)
    expect(lb.send(key('ArrowDown', { ctrl: true })).handled).toBe(false)
    expect(lb.send(key('k', { meta: true })).handled).toBe(false)
    expect(lb.send(key('Tab')).handled).toBe(false)
    expect(lb.state).toBe(before)
  })
})

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

describe('listbox — selection', () => {
  test('LBX-14 the active option and the selected option are independent', () => {
    const lb = make(LETTERS, { selectedKeys: ['d'] })
    lb.send({ type: 'focus' })
    expect(lb.state.activeKey).toBe('d') // focus goes to the selected option
    lb.send(key('ArrowUp'))
    lb.send(key('ArrowUp'))
    expect(lb.state.activeKey).toBe('b')
    expect(lb.value).toBe('d')
  })

  test('LBX-15 single mode: Space and Enter select the active option and report an activation', () => {
    const lb = make(LETTERS)
    lb.send(key('ArrowDown'))
    const space = lb.send(key(' '))
    expect(lb.value).toBe('a')
    expect(space.effects).toEqual([
      { type: 'selectionChange', selectedKeys: ['a'], value: 'a' },
      { type: 'activate', key: 'a', via: 'space' },
    ])
    lb.send(key('ArrowDown'))
    const enter = lb.send(key('Enter'))
    expect(lb.value).toBe('b')
    expect(effectTypes(enter.effects)).toEqual(['selectionChange', 'activate'])
  })

  test('LBX-16 single mode never deselects on re-activation unless deselectable', () => {
    const strict = make(LETTERS)
    strict.send(key('ArrowDown'))
    strict.send(key(' '))
    const again = strict.send(key(' '))
    expect(strict.value).toBe('a')
    expect(effectTypes(again.effects)).toEqual(['activate'])

    const loose = make(LETTERS, { deselectable: true })
    loose.send(key('ArrowDown'))
    loose.send(key(' '))
    loose.send(key(' '))
    expect(loose.value).toBeNull()
    expect(loose.selectedKeys).toEqual([])
  })

  test('LBX-17 selectOnFocus makes the selection follow the active option', () => {
    const lb = make(WITH_C_DISABLED, { selectOnFocus: true })
    lb.send(key('ArrowDown'))
    expect(lb.value).toBe('a')
    lb.send(key('ArrowDown'))
    lb.send(key('ArrowDown'))
    expect(lb.state.activeKey).toBe('d')
    expect(lb.value).toBe('d')
    lb.send(key('Home'))
    expect(lb.value).toBe('a')
  })

  test('LBX-18 receiving focus never selects, even with selectOnFocus', () => {
    const lb = make(LETTERS, { selectOnFocus: true })
    const result = lb.send({ type: 'focus' })
    expect(lb.state.activeKey).toBe('a')
    expect(lb.value).toBeNull()
    expect(effectTypes(result.effects)).not.toContain('selectionChange')
  })

  test('LBX-19 multiple mode: Space toggles and the effect lists keys in document order', () => {
    const lb = make(LETTERS, { selectionMode: 'multiple' })
    lb.send(key('End'))
    lb.send(key(' '))
    lb.send(key('Home'))
    const second = lb.send(key(' '))
    expect(second.effects[0]).toEqual({ type: 'selectionChange', selectedKeys: ['a', 'e'], value: 'a' })
    lb.send(key(' '))
    expect(lb.selectedKeys).toEqual(['e'])
  })

  test('LBX-20 multiple mode: Shift+Arrow selects the range from the anchor and never a disabled option', () => {
    const lb = make(WITH_C_DISABLED, { selectionMode: 'multiple' })
    lb.send({ type: 'focus' })
    lb.send(key('ArrowDown', { shift: true }))
    expect(lb.selectedKeys).toEqual(['a', 'b'])
    lb.send(key('ArrowDown', { shift: true }))
    expect(lb.state.activeKey).toBe('d')
    expect(lb.selectedKeys).toEqual(['a', 'b', 'd'])
    lb.send(key('ArrowUp', { shift: true }))
    expect(lb.selectedKeys).toEqual(['a', 'b'])
    expect(lb.state.anchorKey).toBe('a')
  })

  test('LBX-21 multiple mode: Ctrl+Shift+End extends to the end; Ctrl+A selects all, then clears', () => {
    const lb = make(WITH_C_DISABLED, { selectionMode: 'multiple' })
    lb.send({ type: 'setActive', key: 'b' })
    lb.send(key('End', { ctrl: true, shift: true }))
    expect(lb.selectedKeys).toEqual(['b', 'd', 'e'])
    expect(lb.state.activeKey).toBe('e')
    const all = lb.send(key('a', { ctrl: true }))
    expect(all.handled).toBe(true)
    expect(lb.selectedKeys).toEqual(['a', 'b', 'd', 'e'])
    lb.send(key('a', { meta: true }))
    expect(lb.selectedKeys).toEqual([])
  })

  test('LBX-22 Ctrl+A is recognised by physical key on an Arabic layout, where key is «ش»', () => {
    const lb = make(LETTERS, { selectionMode: 'multiple' })
    const result = lb.send(key('ش', { ctrl: true, code: 'KeyA' }))
    expect(result.handled).toBe(true)
    expect(lb.selectedKeys).toEqual([...LETTERS])
    // Another letter with Ctrl is neither select-all nor typeahead.
    const other = lb.send(key('س', { ctrl: true, code: 'KeyS' }))
    expect(other.handled).toBe(false)
    expect(lb.state.typeahead.text).toBe('')
    // In single mode there is nothing to select all.
    const single = make(LETTERS)
    expect(single.send(key('a', { ctrl: true })).handled).toBe(false)
  })

  test('LBX-23 multiple + selectOnFocus: arrows replace, Ctrl+Arrow only moves, Ctrl+Space toggles', () => {
    const lb = make(WITH_C_DISABLED, { selectionMode: 'multiple', selectOnFocus: true })
    lb.send(key('ArrowDown'))
    lb.send(key('ArrowDown'))
    expect(lb.selectedKeys).toEqual(['b'])
    const moved = lb.send(key('ArrowDown', { ctrl: true }))
    expect(moved.handled).toBe(true)
    expect(lb.state.activeKey).toBe('d')
    expect(lb.selectedKeys).toEqual(['b'])
    lb.send(key(' ', { ctrl: true }))
    expect(lb.selectedKeys).toEqual(['b', 'd'])
  })

  test('LBX-24 press: plain toggles in multiple mode, Shift selects a range, Ctrl toggles, disabled is ignored', () => {
    const lb = make(WITH_C_DISABLED, { selectionMode: 'multiple' })
    const first = lb.send({ type: 'press', key: 'a' })
    expect(first.effects).toEqual([
      { type: 'selectionChange', selectedKeys: ['a'], value: 'a' },
      { type: 'focus', key: 'a' },
      { type: 'activate', key: 'a', via: 'press' },
    ])
    lb.send({ type: 'press', key: 'e', shift: true })
    expect(lb.selectedKeys).toEqual(['a', 'b', 'd', 'e'])
    lb.send({ type: 'press', key: 'b', ctrl: true })
    expect(lb.selectedKeys).toEqual(['a', 'd', 'e'])
    const before = lb.state
    const ignored = lb.send({ type: 'press', key: 'c' })
    expect(ignored.handled).toBe(false)
    expect(lb.state).toBe(before)
    expect(lb.send({ type: 'press', key: 'nope' }).handled).toBe(false)
  })

  test('LBX-25 selection mode none: nothing is ever selected but activation is still reported', () => {
    const lb = make(LETTERS, { selectionMode: 'none', selectedKeys: ['a'] })
    expect(lb.selectedKeys).toEqual([])
    lb.send(key('ArrowDown'))
    const result = lb.send(key('Enter'))
    expect(lb.selectedKeys).toEqual([])
    expect(result.effects).toEqual([{ type: 'activate', key: 'a', via: 'enter' }])
  })

  test('LBX-26 setSelected is a silent controlled sync that drops disabled and unknown keys', () => {
    const lb = make(WITH_C_DISABLED, { selectionMode: 'multiple' })
    const result = lb.send({ type: 'setSelected', keys: ['e', 'c', 'ghost', 'a'] })
    expect(lb.selectedKeys).toEqual(['a', 'e'])
    expect(result.effects).toEqual([])
    const single = make(WITH_C_DISABLED, { selectedKeys: ['c', 'd', 'e'] })
    expect(single.selectedKeys).toEqual(['d'])
  })
})

// ---------------------------------------------------------------------------
// Sections, disabled, states
// ---------------------------------------------------------------------------

describe('listbox — sections, disabled items and states', () => {
  const grouped: ItemInput[] = [
    { key: 'eg', textValue: 'مصر', children: [{ key: 'cai', textValue: 'القاهرة' }, { key: 'alx', textValue: 'الإسكندرية' }] },
    { key: 'sa', textValue: 'السعودية', disabled: true, children: [{ key: 'ruh', textValue: 'الرياض' }] },
    { key: 'other', textValue: 'أخرى' },
  ]

  test('LBX-27 sections are rows but never options; a disabled section disables its options', () => {
    const lb = make(grouped, { selectionMode: 'multiple' })
    expect(lb.rows.map((row) => [row.key, row.kind, row.disabled, row.section, row.index])).toEqual([
      ['eg', 'section', false, null, -1],
      ['cai', 'option', false, 'eg', 0],
      ['alx', 'option', false, 'eg', 1],
      ['sa', 'section', true, null, -1],
      ['ruh', 'option', true, 'sa', 2],
      ['other', 'option', false, null, 3],
    ])
    lb.send(key('ArrowDown'))
    lb.send(key('ArrowDown'))
    lb.send(key('ArrowDown'))
    expect(lb.state.activeKey).toBe('other') // «الرياض» is skipped, section headers are never active
    lb.send(key('a', { ctrl: true }))
    expect(lb.selectedKeys).toEqual(['cai', 'alx', 'other'])
    lb.send({ type: 'setActive', key: 'eg' })
    expect(lb.state.activeKey).toBe('other')
    lb.send({ type: 'press', key: 'eg' })
    expect(lb.selectedKeys).toEqual(['cai', 'alx', 'other'])
  })

  test('LBX-28 a range across a section boundary never selects the section header', () => {
    const lb = make(grouped, { selectionMode: 'multiple' })
    lb.send({ type: 'press', key: 'cai' })
    lb.send({ type: 'press', key: 'other', shift: true })
    expect(lb.selectedKeys).toEqual(['cai', 'alx', 'other'])
    expect(lb.state.selectedKeys.has('sa')).toBe(false)
    expect(lb.state.selectedKeys.has('eg')).toBe(false)
  })

  test('LBX-29 context disabledKeys disable options on top of item flags', () => {
    const lb = make(LETTERS, { disabledKeys: new Set(['a', 'b']) })
    lb.send(key('ArrowDown'))
    expect(lb.state.activeKey).toBe('c')
    lb.send({ type: 'press', key: 'a' })
    expect(lb.value).toBeNull()
  })

  test('LBX-30 empty and loading states: status, announcements, and keys that do nothing but stay ours', () => {
    const lb = make([], { loading: true })
    expect(lb.state.status).toBe('loading')
    const down = lb.send(key('ArrowDown'))
    expect(down.handled).toBe(true)
    expect(lb.state.activeKey).toBeNull()

    const loaded = lb.update({ items: ['القاهرة', 'الرياض'], loading: false })
    expect(lb.state.status).toBe('ready')
    expect(loaded.effects).toEqual([{ type: 'announce', code: 'loaded', count: 2 }])

    const emptied = lb.update({ items: [] })
    expect(lb.state.status).toBe('empty')
    expect(emptied.effects).toEqual([{ type: 'announce', code: 'empty', count: 0 }])

    const again = lb.update({ loading: true })
    expect(again.effects).toEqual([{ type: 'announce', code: 'loading', count: 0 }])
    expect(lb.send({ type: 'focus' }).effects).toEqual([])
    expect(lb.state.activeKey).toBeNull()
  })

  test('LBX-31 sync repairs the active option when it becomes disabled or disappears; the selection is kept', () => {
    const lb = make(LETTERS, { selectedKeys: ['b'] })
    lb.send({ type: 'setActive', key: 'b' })
    lb.update({ disabledKeys: new Set(['b']) })
    expect(lb.state.activeKey).toBeNull()
    expect(lb.value).toBe('b') // a selected option that became disabled stays the value

    lb.send({ type: 'setActive', key: 'd' })
    lb.update({ items: ['a', 'b', 'c'], disabledKeys: undefined })
    expect(lb.state.activeKey).toBeNull()
    lb.send(key('ArrowDown'))
    expect(lb.state.activeKey).toBe('a')
  })

  test('LBX-32 a disabled listbox ignores user events but still accepts controlled syncs', () => {
    const lb = make(LETTERS, { disabled: true })
    const before = lb.state
    expect(lb.send(key('ArrowDown')).handled).toBe(false)
    expect(lb.send({ type: 'press', key: 'a' }).handled).toBe(false)
    lb.send(key('ب'))
    lb.send({ type: 'clear' })
    expect(lb.state).toBe(before)
    lb.send({ type: 'setSelected', keys: ['c'] })
    expect(lb.value).toBe('c')
  })

  test('LBX-33 focus strategies: auto keeps the active option, selected, first, last; blur keeps it too', () => {
    const lb = make(WITH_C_DISABLED, { selectedKeys: ['d'] })
    lb.send({ type: 'focus', strategy: 'last' })
    expect(lb.state.activeKey).toBe('e')
    expect(lb.state.focused).toBe(true)
    lb.send({ type: 'blur' })
    expect(lb.state.focused).toBe(false)
    expect(lb.state.activeKey).toBe('e')
    lb.send({ type: 'focus' })
    expect(lb.state.activeKey).toBe('e')
    lb.send({ type: 'focus', strategy: 'selected' })
    expect(lb.state.activeKey).toBe('d')
    lb.send({ type: 'focus', strategy: 'first' })
    expect(lb.state.activeKey).toBe('a')
  })

  test('LBX-34 focusOnHover: pointer movement activates enabled options without scrolling or selecting', () => {
    const off = make(WITH_C_DISABLED)
    off.send({ type: 'pointerMove', key: 'b' })
    expect(off.state.activeKey).toBeNull()

    const on = make(WITH_C_DISABLED, { focusOnHover: true, selectOnFocus: true })
    const hover = on.send({ type: 'pointerMove', key: 'b' })
    expect(on.state.activeKey).toBe('b')
    expect(hover.effects).toEqual([{ type: 'focus', key: 'b' }])
    expect(on.value).toBeNull()
    on.send({ type: 'pointerMove', key: 'c' })
    expect(on.state.activeKey).toBe('b')
  })
})

// ---------------------------------------------------------------------------
// Typeahead (Arabic)
// ---------------------------------------------------------------------------

describe('listbox — typeahead', () => {
  test('LBX-35 typing «ا» cycles through names that start with any hamza or alef form', () => {
    const lb = make(['باسم', 'أحمد', 'إبراهيم', 'آمنة', 'ٱلحسن'])
    lb.send(key('ا'))
    expect(lb.state.activeKey).toBe('أحمد')
    lb.send(key('ا'))
    expect(lb.state.activeKey).toBe('إبراهيم')
    lb.send(key('أ'))
    expect(lb.state.activeKey).toBe('آمنة')
    lb.send(key('إ'))
    expect(lb.state.activeKey).toBe('ٱلحسن')
    lb.send(key('ا'))
    expect(lb.state.activeKey).toBe('أحمد')
  })

  test('LBX-36 tashkeel in labels is ignored; a bare diacritic or tatweel keystroke changes nothing', () => {
    const lb = make(['مُحَمَّد', 'فاطمة', 'مصطفى', 'منى'])
    type(lb, 'مح')
    expect(lb.state.activeKey).toBe('مُحَمَّد')
    const buffer = lb.state.typeahead
    const tatweel = lb.send(key('ـ'))
    const fatha = lb.send(key('\u064e'))
    expect(tatweel.handled).toBe(true)
    expect(fatha.effects).toEqual([])
    expect(lb.state.typeahead).toBe(buffer)
    expect(lb.state.activeKey).toBe('مُحَمَّد')
  })

  test('LBX-37 ة≈ه and ى≈ي: «فاطمه» finds «فاطمة» and «مني» finds «منى»', () => {
    const lb = make(['مُحَمَّد', 'فاطمة', 'مصطفى', 'منى'])
    type(lb, 'فاطمه')
    expect(lb.state.activeKey).toBe('فاطمة')
    lb.clock.advance(1000)
    type(lb, 'مني')
    expect(lb.state.activeKey).toBe('منى')
    lb.clock.advance(1000)
    type(lb, 'مصطفي')
    expect(lb.state.activeKey).toBe('مصطفى')
  })

  test('LBX-38 digits match across Latin, Arabic-Indic and Extended Arabic-Indic numerals', () => {
    const lb = make(['3 أشهر', '٦ أشهر', '۹ أشهر', '12 شهرًا'])
    lb.send(key('٣'))
    expect(lb.state.activeKey).toBe('3 أشهر')
    lb.clock.advance(1000)
    lb.send(key('6'))
    expect(lb.state.activeKey).toBe('٦ أشهر')
    lb.clock.advance(1000)
    lb.send(key('9'))
    expect(lb.state.activeKey).toBe('۹ أشهر')
    lb.clock.advance(1000)
    lb.send(key('۱'))
    lb.send(key('٢'))
    expect(lb.state.activeKey).toBe('12 شهرًا')
  })

  test('LBX-39 the «لا» key reports two letters and is text; named keys are not', () => {
    const lb = make(['لبنان', 'لا شيء', 'ليبيا'])
    lb.send(key('لا'))
    expect(lb.state.activeKey).toBe('لا شيء')
    const before = lb.state
    for (const named of ['Shift', 'F5', 'Dead', 'Process', 'Unidentified', 'CapsLock']) {
      expect(lb.send(key(named)).handled).toBe(false)
    }
    expect(lb.state).toBe(before)
    expect(['a', 'ض', 'لا', '5', '٥', ' '].every(isTextKey)).toBe(true)
    expect(['', 'Enter', 'ArrowDown', 'F12', 'Dead'].some(isTextKey)).toBe(false)
  })

  test('LBX-40 the buffer continues at exactly the timeout and restarts after it (injected clock)', () => {
    const lb = make(['محمد', 'مصر', 'حسن'])
    lb.send(key('م'))
    expect(lb.state.activeKey).toBe('محمد')
    lb.clock.advance(500)
    lb.send(key('ص'))
    expect(lb.state.activeKey).toBe('مصر')
    expect(lb.state.typeahead.text).toBe('مص')
    lb.clock.advance(501)
    lb.send(key('ح'))
    expect(lb.state.activeKey).toBe('حسن')
    expect(lb.state.typeahead.text).toBe('ح')
  })

  test('LBX-41 Space continues a multi-word Arabic prefix and only activates when no buffer is running', () => {
    const lb = make(['عبد الله', 'عبد الرحمن', 'عبدالعزيز', 'علي'])
    type(lb, 'عبد')
    const space = lb.send(key(' '))
    expect(effectTypes(space.effects)).not.toContain('activate')
    type(lb, 'الر')
    expect(lb.state.activeKey).toBe('عبد الرحمن')
    expect(lb.value).toBeNull()
    lb.clock.advance(501)
    lb.send(key(' '))
    expect(lb.value).toBe('عبد الرحمن')
  })

  test('LBX-42 typeahead never lands on a disabled option and selects when selectOnFocus is on', () => {
    const lb = make([{ key: 'bgd', textValue: 'بغداد', disabled: true }, { key: 'bey', textValue: 'بيروت' }, 'تونس'], {
      selectOnFocus: true,
    })
    lb.send(key('ب'))
    expect(lb.state.activeKey).toBe('bey')
    expect(lb.value).toBe('bey')
    lb.send(key('ب'))
    expect(lb.state.activeKey).toBe('bey')
  })

  test('LBX-43 a text event feeds an IME commit as a whole; no match keeps the active option', () => {
    const lb = make(['القاهرة', 'الإسكندرية', 'أسوان'])
    lb.send({ type: 'text', text: 'الاس' })
    expect(lb.state.activeKey).toBe('الإسكندرية')
    lb.clock.advance(1000)
    const miss = lb.send({ type: 'text', text: 'زز' })
    expect(miss.handled).toBe(true)
    expect(lb.state.activeKey).toBe('الإسكندرية')
    const off = make(['القاهرة'], { typeahead: false })
    expect(off.send(key('ا')).handled).toBe(false)
    expect(off.state.activeKey).toBeNull()
  })

  test('LBX-44 without an injected clock a logical clock is used: other events end the buffer', () => {
    const lb = createListbox({ items: ['محمد', 'مصر', 'حسن'] })
    lb.send({ type: 'key', key: 'م' })
    lb.send({ type: 'key', key: 'ص' })
    expect(lb.state.activeKey).toBe('مصر')
    lb.send({ type: 'key', key: 'ArrowUp' })
    expect(lb.state.activeKey).toBe('محمد')
    lb.send({ type: 'key', key: 'ح' })
    expect(lb.state.activeKey).toBe('حسن')
  })
})

// ---------------------------------------------------------------------------
// Contract: purity, identity, errors
// ---------------------------------------------------------------------------

describe('listbox — contract', () => {
  function context(items: readonly ItemInput[], extra: Partial<ListboxContext> = {}): ListboxContext {
    const lb = createListbox({ items })
    return { collection: lb.context.collection, dir: 'rtl', now: () => 0, ...extra }
  }

  test('LBX-45 the reducer is pure: frozen inputs are untouched and equal calls give equal results', () => {
    const ctx = Object.freeze(context(WITH_C_DISABLED, { selectionMode: 'multiple' }))
    const state = createListboxState(ctx, { selectedKeys: ['a'] })
    Object.freeze(state)
    const event = Object.freeze({ type: 'key', key: 'ArrowDown', shift: true }) as ListboxEvent
    const one = listboxReducer(state, event, ctx)
    const two = listboxReducer(state, event, ctx)
    expect(one).toEqual(two)
    expect(state.activeKey).toBeNull()
    expect([...state.selectedKeys]).toEqual(['a'])
    expect(one.state).not.toBe(state)
  })

  test('LBX-46 an event that changes nothing returns the same state object', () => {
    const ctx = context(LETTERS)
    const state = createListboxState(ctx)
    expect(listboxReducer(state, { type: 'blur' }, ctx).state).toBe(state)
    expect(listboxReducer(state, { type: 'sync' }, ctx).state).toBe(state)
    expect(listboxReducer(state, { type: 'setSelected', keys: [] }, ctx).state).toBe(state)
    expect(listboxReducer(state, { type: 'key', key: 'Escape' }, ctx).state).toBe(state)
  })

  test('LBX-47 the clock is read at most once per event and only for typeahead', () => {
    let reads = 0
    const ctx = context(LETTERS, {
      now: () => {
        reads++
        return 0
      },
    })
    let state = createListboxState(ctx)
    for (const event of [key('ArrowDown'), key('Enter'), key(' '), { type: 'focus' } as ListboxEvent, key('End')]) {
      state = listboxReducer(state, event, ctx).state
    }
    expect(reads).toBe(0)
    state = listboxReducer(state, key('b'), ctx).state
    expect(reads).toBe(1)
    listboxReducer(state, key(' '), ctx)
    expect(reads).toBe(2)
  })

  test('LBX-48 duplicate and invalid items fail with a code and a fix in Arabic and English', () => {
    let caught: unknown
    try {
      createListbox({ items: ['القاهرة', 'القاهرة'] })
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(EngineInputError)
    const error = caught as EngineInputError
    expect(error.code).toBe('DUPLICATE_KEY')
    expect(error.subject).toBe('القاهرة')
    expect(error.message).toContain('Fix:')
    expect(error.messageAr).toContain('الحل:')
    expect(() => createListbox({ items: [''] })).toThrowError(EngineInputError)
    expect(() => createListbox({ items: [null as unknown as string] })).toThrowError(/Fix:/)
    expect(() => createListbox({ items: 'القاهرة' as unknown as string[] })).toThrowError(EngineInputError)
  })

  test('LBX-49 an existing Collection is accepted as is and shares its option model', () => {
    const collection = createCollection([
      { key: 'cai', value: 1, textValue: 'القاهرة' },
      { key: 'ruh', value: 2, textValue: 'الرياض', disabled: true },
    ])
    const lb = createListbox({ items: collection })
    expect(lb.context.collection).toBe(collection)
    expect(getOptionModel(collection).enabledKeys).toEqual(['cai'])
    expect(getOptionModel(collection)).toBe(getOptionModel(collection))
    expect(listboxRows({ collection })).toHaveLength(2)
  })

  test('LBX-50 onEffect receives every effect with the updated state', () => {
    const seen: [string, string | null][] = []
    const lb = createListbox({
      items: LETTERS,
      selectOnFocus: true,
      onEffect: (effect, state) => seen.push([effect.type, state.activeKey]),
    })
    lb.send(key('ArrowDown'))
    expect(seen).toEqual([
      ['selectionChange', 'a'],
      ['focus', 'a'],
      ['scrollIntoView', 'a'],
    ])
  })
})

// ---------------------------------------------------------------------------
// Property tests and budget
// ---------------------------------------------------------------------------

describe('listbox — properties', () => {
  const KEYS = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageDown', 'PageUp', 'Enter', ' ', 'a', 'ا', 'م', 'Escape', 'Tab']
  const LABELS = ['أحمد', 'إبراهيم', 'محمد', 'مريم', 'منى', 'علي', 'apple', 'avocado', 'مصطفى', 'آمنة', 'ٱلحسن', 'سارة']

  function randomItems(rand: () => number): { items: ItemInput[]; keys: string[] } {
    const count = Math.floor(rand() * 13)
    const items: ItemInput[] = []
    const keys: string[] = []
    let section: { key: string; textValue: string; disabled: boolean; children: ItemInput[] } | null = null
    for (let i = 0; i < count; i++) {
      const option = { key: `k${i}`, textValue: LABELS[Math.floor(rand() * LABELS.length)] ?? 'x', disabled: rand() < 0.25 }
      keys.push(option.key)
      if (rand() < 0.15) {
        section = { key: `s${i}`, textValue: 'قسم', disabled: rand() < 0.2, children: [] }
        items.push(section)
        keys.push(section.key)
      } else if (rand() < 0.1) section = null
      if (section !== null) section.children.push(option)
      else items.push(option)
    }
    return { items, keys }
  }

  function randomEvent(rand: () => number, keys: string[]): ListboxEvent {
    const pick = (): string => (rand() < 0.1 ? 'ghost' : (keys[Math.floor(rand() * keys.length)] ?? 'ghost'))
    const roll = rand()
    if (roll < 0.55) {
      return {
        type: 'key',
        key: KEYS[Math.floor(rand() * KEYS.length)] ?? 'Home',
        shift: rand() < 0.25,
        ctrl: rand() < 0.15,
        meta: rand() < 0.05,
        alt: rand() < 0.05,
      }
    }
    if (roll < 0.7) return { type: 'press', key: pick(), shift: rand() < 0.3, ctrl: rand() < 0.3 }
    if (roll < 0.76) return { type: 'pointerMove', key: pick() }
    if (roll < 0.82) return { type: 'setActive', key: rand() < 0.2 ? null : pick() }
    if (roll < 0.87) return { type: 'setSelected', keys: [pick(), pick(), pick()] }
    if (roll < 0.9) return { type: 'focus', strategy: (['auto', 'selected', 'first', 'last'] as const)[Math.floor(rand() * 4)] }
    if (roll < 0.93) return { type: 'blur' }
    if (roll < 0.95) return { type: 'selectAll' }
    if (roll < 0.97) return { type: 'clear' }
    if (roll < 0.99) return { type: 'text', text: 'مح' }
    return { type: 'sync' }
  }

  test('LBX-51 seed 0x1b0c5eed, 600 random sessions × 30 events: active and selected keys are always enabled options, cardinality and effects stay consistent', () => {
    const rand = mulberry32(0x1b0c5eed)
    let events = 0
    for (let session = 0; session < 600; session++) {
      const { items, keys } = randomItems(rand)
      let t = 0
      const mode = (['none', 'single', 'multiple'] as const)[Math.floor(rand() * 3)] ?? 'single'
      const ctx: ListboxContext = {
        collection: createListbox({ items }).context.collection,
        dir: rand() < 0.5 ? 'rtl' : 'ltr',
        now: () => t,
        selectionMode: mode,
        orientation: (['vertical', 'horizontal', 'grid'] as const)[Math.floor(rand() * 3)] ?? 'vertical',
        columns: 1 + Math.floor(rand() * 4),
        pageSize: 1 + Math.floor(rand() * 4),
        wrap: rand() < 0.5,
        selectOnFocus: rand() < 0.4,
        focusOnHover: rand() < 0.5,
        deselectable: rand() < 0.3,
      }
      if (rand() < 0.3) ctx.disabledKeys = new Set(keys.filter(() => rand() < 0.2))
      const model = getOptionModel(ctx.collection, ctx.disabledKeys)
      let state: ListboxState = createListboxState(ctx)

      for (let step = 0; step < 30; step++) {
        t += Math.floor(rand() * 400)
        const event = randomEvent(rand, keys)
        const result = listboxReducer(state, event, ctx)
        const next = result.state
        events++

        // Never an active or selected key that is disabled, a section, or unknown.
        if (next.activeKey !== null) expect(model.enabled.has(next.activeKey)).toBe(true)
        for (const selected of next.selectedKeys) expect(model.enabled.has(selected)).toBe(true)
        if (mode === 'none') expect(next.selectedKeys.size).toBe(0)
        if (mode === 'single') expect(next.selectedKeys.size).toBeLessThanOrEqual(1)
        if (next.anchorKey !== null) expect(ctx.collection.get(next.anchorKey)).toBeDefined()

        // Effects describe exactly what changed.
        const before = [...state.selectedKeys].sort()
        const after = [...next.selectedKeys].sort()
        const selectionChanged = before.join('|') !== after.join('|')
        const changeEffects = result.effects.filter((effect) => effect.type === 'selectionChange')
        expect(changeEffects.length).toBe(selectionChanged && event.type !== 'setSelected' ? 1 : 0)
        for (const effect of changeEffects) {
          if (effect.type === 'selectionChange') {
            expect([...effect.selectedKeys].sort()).toEqual(after)
            expect(effect.value).toBe(effect.selectedKeys[0] ?? null)
          }
        }
        const focusEffects = result.effects.filter((effect) => effect.type === 'focus')
        const activeMoved = next.activeKey !== state.activeKey && next.activeKey !== null
        expect(focusEffects.length).toBe(activeMoved ? 1 : 0)
        for (const effect of result.effects) {
          if (effect.type === 'focus' || effect.type === 'scrollIntoView') expect(effect.key).toBe(next.activeKey)
          if (effect.type === 'activate') expect(model.enabled.has(effect.key)).toBe(true)
        }

        // Identity when nothing changed; selection Set identity when its members did not change.
        if (!selectionChanged) expect(next.selectedKeys).toBe(state.selectedKeys)
        if (!selectionChanged && next.activeKey === state.activeKey && next.anchorKey === state.anchorKey
          && next.focused === state.focused && next.typeahead === state.typeahead) {
          expect(next).toBe(state)
        }
        state = next
      }
    }
    expect(events).toBe(18000)
  })

  test('LBX-52 seed 0x0a11ce5, 800 random lists × 20 moves: arrow/Home/End navigation agrees with a naive model', () => {
    const rand = mulberry32(0x0a11ce5)
    for (let round = 0; round < 800; round++) {
      const count = Math.floor(rand() * 10)
      const disabled = Array.from({ length: count }, () => rand() < 0.35)
      const items: ItemInput[] = disabled.map((flag, i) => ({ key: `k${i}`, disabled: flag }))
      const wrap = rand() < 0.5
      const horizontal = rand() < 0.5
      const dir = rand() < 0.5 ? 'rtl' : 'ltr'
      const lb = createListbox({ items, wrap, dir, orientation: horizontal ? 'horizontal' : 'vertical', typeahead: false })
      const enabled = disabled.map((flag, i) => (flag ? -1 : i)).filter((i) => i >= 0)
      let model: number | null = null

      for (let step = 0; step < 20; step++) {
        const move = (['next', 'prev', 'first', 'last'] as const)[Math.floor(rand() * 4)] ?? 'next'
        const forwardKey = horizontal ? (dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight') : 'ArrowDown'
        const backKey = horizontal ? (dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft') : 'ArrowUp'
        lb.send(key(move === 'next' ? forwardKey : move === 'prev' ? backKey : move === 'first' ? 'Home' : 'End'))

        if (enabled.length === 0) model = null
        else if (move === 'first' || (model === null && move === 'next')) model = enabled[0] ?? null
        else if (move === 'last' || (model === null && move === 'prev')) model = enabled[enabled.length - 1] ?? null
        else if (model !== null) {
          const current: number = model
          const candidates = move === 'next' ? enabled.filter((i) => i > current) : enabled.filter((i) => i < current).reverse()
          const fallback = move === 'next' ? enabled[0] : enabled[enabled.length - 1]
          model = candidates[0] ?? (wrap ? (fallback ?? current) : current)
        }
        expect(lb.state.activeKey).toBe(model === null ? null : `k${model}`)
      }
    }
  })

  test('LBX-53 budget: 2,000 arrow keys and a typeahead over 20,000 options stay under 3 s', () => {
    const items: ItemInput[] = Array.from({ length: 20000 }, (_, i) => ({ key: `k${i}`, textValue: `عنصر ${i}`, disabled: i % 7 === 3 }))
    const started = performance.now()
    const lb = createListbox({ items, selectionMode: 'multiple' })
    for (let i = 0; i < 2000; i++) lb.send(key(i % 3 === 0 ? 'ArrowUp' : 'ArrowDown'))
    lb.send({ type: 'text', text: 'عنصر ١٩٩٩٩' })
    expect(lb.state.activeKey).toBe('k19999')
    expect(performance.now() - started).toBeLessThan(3000)
  })
})
