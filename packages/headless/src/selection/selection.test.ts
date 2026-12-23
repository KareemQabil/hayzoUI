import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createCollection, type Collection, type CollectionItem } from '../collection/index'
import {
  EMPTY_SELECTION,
  isSelected,
  selectedKeys,
  selectionReducer,
  type SelectionAction,
  type SelectionMode,
  type SelectionState,
} from './index'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const item = (key: string, disabled = false, textValue = key): CollectionItem<string> => ({
  key,
  value: key,
  textValue,
  ...(disabled ? { disabled: true } : {}),
})

/** a b c d e f — `c` is disabled by its item flag. */
const flat = () => createCollection([item('a'), item('b'), item('c', true), item('d'), item('e'), item('f')])

/** Arabic keys with Arabic text values; `عنب` is disabled by its item flag. */
const fruit = () =>
  createCollection([
    item('تفاحة', false, 'تفاحة حمراء'),
    item('موز', false, 'موز بلدي'),
    item('برتقال', false, 'برتقال أبو سرة'),
    item('عنب', true, 'عنب بناتي'),
    item('رمان', false, 'رمان طائفي'),
  ])

/** Preorder: root a b nested c last — `b` is disabled by its item flag. */
const tree = () =>
  createCollection<string>([
    {
      key: 'root',
      value: 'R',
      textValue: 'قسم',
      children: [
        item('a'),
        item('b', true),
        { key: 'nested', value: 'N', textValue: 'فرعي', children: [item('c')] },
      ],
    },
    item('last'),
  ])

const state = (keys: readonly string[] | 'all' = [], anchor: string | null = null): SelectionState => ({
  selected: keys === 'all' ? 'all' : new Set(keys),
  anchor,
})

const ctxOf = (mode: SelectionMode, collection: Collection<unknown>, disabled?: readonly string[]) =>
  disabled === undefined ? { mode, collection } : { mode, collection, disabled: new Set(disabled) }

/** Selected keys as a sorted array; fails loudly if the reducer ever leaks raw 'all'. */
const keysOf = (s: SelectionState): string[] => {
  if (s.selected === 'all') throw new Error("reducer returned raw 'all'")
  return [...s.selected].sort()
}

const run = (
  start: SelectionState,
  actions: readonly SelectionAction[],
  ctx: Parameters<typeof selectionReducer>[2],
): SelectionState => actions.reduce((s, action) => selectionReducer(s, action, ctx), start)

const EVERY_ACTION: readonly SelectionAction[] = [
  { type: 'toggle', key: 'a' },
  { type: 'replace', key: 'b' },
  { type: 'extendTo', key: 'e' },
  { type: 'selectAll' },
  { type: 'clear' },
  { type: 'setMany', keys: ['a', 'd'] },
]

/** A Set that throws on any mutation once constructed. */
class LockedSet extends Set<string> {
  private locked = false
  constructor(keys: readonly string[]) {
    super(keys)
    this.locked = true
  }
  override add(value: string): this {
    if (this.locked) throw new Error('input Set was mutated (add)')
    return super.add(value)
  }
  override delete(value: string): boolean {
    if (this.locked) throw new Error('input Set was mutated (delete)')
    return super.delete(value)
  }
  override clear(): void {
    if (this.locked) throw new Error('input Set was mutated (clear)')
    super.clear()
  }
}

/** Small deterministic PRNG (mulberry32) so property tests are reproducible. */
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

// ---------------------------------------------------------------------------
// Mode 'none'
// ---------------------------------------------------------------------------

describe('Selection — mode none', () => {
  it('SE-01 none: every action yields an empty selection', () => {
    const ctx = ctxOf('none', flat())
    for (const action of EVERY_ACTION) {
      const out = selectionReducer(state(['a', 'b'], 'a'), action, ctx)
      expect(keysOf(out)).toEqual([])
      expect(out.anchor).toBeNull()
    }
  })

  it('SE-02 none: an already-empty state is returned as the same object', () => {
    const ctx = ctxOf('none', flat())
    const empty = state()
    for (const action of EVERY_ACTION) expect(selectionReducer(empty, action, ctx)).toBe(empty)
    expect(selectionReducer(EMPTY_SELECTION, { type: 'selectAll' }, ctx)).toBe(EMPTY_SELECTION)
  })

  it("SE-03 none: raw 'all' input collapses to an empty Set", () => {
    const out = selectionReducer(state('all', 'a'), { type: 'toggle', key: 'a' }, ctxOf('none', flat()))
    expect(out.selected).not.toBe('all')
    expect(keysOf(out)).toEqual([])
    expect(out.anchor).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// Mode 'single'
// ---------------------------------------------------------------------------

describe('Selection — mode single', () => {
  it('SE-04 single: replace selects exactly one key and sets the anchor', () => {
    const out = selectionReducer(state(), { type: 'replace', key: 'b' }, ctxOf('single', flat()))
    expect(keysOf(out)).toEqual(['b'])
    expect(out.anchor).toBe('b')
  })

  it('SE-05 single: toggle on the selected key clears it', () => {
    const out = selectionReducer(state(['b'], 'b'), { type: 'toggle', key: 'b' }, ctxOf('single', flat()))
    expect(keysOf(out)).toEqual([])
    expect(out.anchor).toBe('b')
  })

  it('SE-06 single: toggle on another key moves the selection', () => {
    const out = selectionReducer(state(['b'], 'b'), { type: 'toggle', key: 'd' }, ctxOf('single', flat()))
    expect(keysOf(out)).toEqual(['d'])
    expect(out.anchor).toBe('d')
  })

  it('SE-07 single: extendTo behaves like replace', () => {
    const out = selectionReducer(state(['a'], 'a'), { type: 'extendTo', key: 'e' }, ctxOf('single', flat()))
    expect(keysOf(out)).toEqual(['e'])
    expect(out.anchor).toBe('e')
  })

  it('SE-08 single: selectAll is a no-op returning the same object', () => {
    const start = state(['a'], 'a')
    expect(selectionReducer(start, { type: 'selectAll' }, ctxOf('single', flat()))).toBe(start)
    const empty = state()
    expect(selectionReducer(empty, { type: 'selectAll' }, ctxOf('single', flat()))).toBe(empty)
  })

  it('SE-09 single: setMany keeps only the first eligible key', () => {
    // 'zz' is unknown and 'c' is disabled, so 'e' is the first eligible key.
    const out = selectionReducer(state(), { type: 'setMany', keys: ['zz', 'c', 'e', 'a'] }, ctxOf('single', flat()))
    expect(keysOf(out)).toEqual(['e'])
    expect(out.anchor).toBe('e')
  })

  it('SE-10 single: an oversized incoming Set is clamped to the first key in document order', () => {
    // Insertion order is e, b — document order picks b.
    const out = selectionReducer(state(['e', 'b'], 'e'), { type: 'toggle', key: 'zz' }, ctxOf('single', flat()))
    expect(keysOf(out)).toEqual(['b'])
    expect(out.anchor).toBe('e')
  })

  it("SE-11 single: raw 'all' materialises to the first eligible key only", () => {
    const out = selectionReducer(state('all'), { type: 'selectAll' }, ctxOf('single', flat(), ['a']))
    expect(keysOf(out)).toEqual(['b'])
  })
})

// ---------------------------------------------------------------------------
// Mode 'multiple'
// ---------------------------------------------------------------------------

describe('Selection — mode multiple', () => {
  it('SE-12 multiple: toggle adds then removes, and the anchor follows the key', () => {
    const ctx = ctxOf('multiple', flat())
    const added = run(state(), [{ type: 'toggle', key: 'a' }, { type: 'toggle', key: 'd' }], ctx)
    expect(keysOf(added)).toEqual(['a', 'd'])
    expect(added.anchor).toBe('d')
    const removed = selectionReducer(added, { type: 'toggle', key: 'a' }, ctx)
    expect(keysOf(removed)).toEqual(['d'])
    expect(removed.anchor).toBe('a')
  })

  it('SE-13 multiple: replace collapses the selection to one key', () => {
    const out = selectionReducer(state(['a', 'b', 'd'], 'a'), { type: 'replace', key: 'e' }, ctxOf('multiple', flat()))
    expect(keysOf(out)).toEqual(['e'])
    expect(out.anchor).toBe('e')
  })

  it('SE-14 extendTo: forward range is inclusive of both ends', () => {
    const col = createCollection([item('a'), item('b'), item('c'), item('d'), item('e')])
    const out = selectionReducer(state(['b'], 'b'), { type: 'extendTo', key: 'd' }, ctxOf('multiple', col))
    expect(keysOf(out)).toEqual(['b', 'c', 'd'])
    expect(out.anchor).toBe('b')
  })

  it('SE-15 extendTo: backward range selects the same keys as the forward one', () => {
    const col = createCollection([item('a'), item('b'), item('c'), item('d'), item('e')])
    const ctx = ctxOf('multiple', col)
    const forward = selectionReducer(state(['b'], 'b'), { type: 'extendTo', key: 'd' }, ctx)
    const backward = selectionReducer(state(['d'], 'd'), { type: 'extendTo', key: 'b' }, ctx)
    expect(keysOf(backward)).toEqual(keysOf(forward))
    expect(backward.anchor).toBe('d')
  })

  it('SE-16 extendTo: a new range replaces the old one around an unchanged anchor', () => {
    const col = createCollection([item('a'), item('b'), item('c'), item('d'), item('e')])
    const ctx = ctxOf('multiple', col)
    // Click c, shift-click e, then shift-click a: the c..e range must not survive.
    const out = run(
      state(),
      [
        { type: 'replace', key: 'c' },
        { type: 'extendTo', key: 'e' },
        { type: 'extendTo', key: 'a' },
      ],
      ctx,
    )
    expect(keysOf(out)).toEqual(['a', 'b', 'c'])
    expect(out.anchor).toBe('c')
  })

  it('SE-17 extendTo: keys outside the range are dropped (selection becomes exactly the range)', () => {
    const col = createCollection([item('a'), item('b'), item('c'), item('d'), item('e')])
    const out = selectionReducer(state(['a', 'e', 'c'], 'c'), { type: 'extendTo', key: 'd' }, ctxOf('multiple', col))
    expect(keysOf(out)).toEqual(['c', 'd'])
  })

  it('SE-18 extendTo: a null anchor behaves like replace', () => {
    const out = selectionReducer(state(['a', 'b'], null), { type: 'extendTo', key: 'e' }, ctxOf('multiple', flat()))
    expect(keysOf(out)).toEqual(['e'])
    expect(out.anchor).toBe('e')
  })

  it('SE-19 extendTo: an anchor unknown to the collection behaves like replace', () => {
    const out = selectionReducer(state(['a'], 'gone'), { type: 'extendTo', key: 'd' }, ctxOf('multiple', flat()))
    expect(keysOf(out)).toEqual(['d'])
    expect(out.anchor).toBe('d')
  })

  it('SE-20 extendTo: disabled keys inside the range are skipped (item flag and ctx set)', () => {
    // 'c' is disabled by flag, 'd' by ctx.
    const out = selectionReducer(state(['a'], 'a'), { type: 'extendTo', key: 'f' }, ctxOf('multiple', flat(), ['d']))
    expect(keysOf(out)).toEqual(['a', 'b', 'e', 'f'])
    expect(out.anchor).toBe('a')
  })

  it('SE-21 extendTo: a disabled anchor still pivots the range but is not selected', () => {
    const out = selectionReducer(state([], 'c'), { type: 'extendTo', key: 'e' }, ctxOf('multiple', flat()))
    expect(keysOf(out)).toEqual(['d', 'e'])
    expect(out.anchor).toBe('c')
  })

  it("SE-22 selectAll: materialises eligible keys into a Set, never raw 'all'", () => {
    const out = selectionReducer(state(['a'], 'a'), { type: 'selectAll' }, ctxOf('multiple', flat(), ['e']))
    expect(out.selected).toBeInstanceOf(Set)
    expect(keysOf(out)).toEqual(['a', 'b', 'd', 'f'])
    expect(out.anchor).toBe('a')
  })

  it('SE-23 selectAll: over a filtered collection selects only the filtered subset', () => {
    const filtered = createCollection([item('b'), item('c', true), item('e')])
    const out = selectionReducer(state(['a'], 'a'), { type: 'selectAll' }, ctxOf('multiple', filtered))
    expect(keysOf(out)).toEqual(['b', 'e'])
  })

  it('SE-24 clear: empties the selection and resets the anchor', () => {
    const out = selectionReducer(state(['a', 'b'], 'b'), { type: 'clear' }, ctxOf('multiple', flat()))
    expect(keysOf(out)).toEqual([])
    expect(out.anchor).toBeNull()
  })

  it('SE-25 setMany: drops disabled and unknown keys and removes duplicates', () => {
    const out = selectionReducer(
      state(['f'], 'f'),
      { type: 'setMany', keys: ['d', 'c', 'zz', 'a', 'd', 'e'] },
      ctxOf('multiple', flat(), ['e']),
    )
    expect(keysOf(out)).toEqual(['a', 'd'])
    // The old anchor 'f' is gone, so the anchor restarts at the first key that was set.
    expect(out.anchor).toBe('d')
  })

  it('SE-26 setMany: keeps the anchor when it survives, and nulls it for an empty result', () => {
    const ctx = ctxOf('multiple', flat())
    const kept = selectionReducer(state(['b'], 'b'), { type: 'setMany', keys: ['a', 'b'] }, ctx)
    expect(kept.anchor).toBe('b')
    const emptied = selectionReducer(state(['b'], 'b'), { type: 'setMany', keys: ['c', 'zz'] }, ctx)
    expect(keysOf(emptied)).toEqual([])
    expect(emptied.anchor).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// Disabled and unknown keys
// ---------------------------------------------------------------------------

describe('Selection — disabled and unknown keys', () => {
  it('SE-27 disabled by item flag: no action ever selects the key', () => {
    const ctx = ctxOf('multiple', flat())
    const start = state(['a'], 'a')
    const actions: SelectionAction[] = [
      { type: 'toggle', key: 'c' },
      { type: 'replace', key: 'c' },
      { type: 'extendTo', key: 'c' },
      { type: 'selectAll' },
      { type: 'setMany', keys: ['c'] },
    ]
    for (const action of actions) expect(isSelected(selectionReducer(start, action, ctx), 'c')).toBe(false)
    // The targeted actions on a disabled key are complete no-ops.
    for (const action of actions.slice(0, 3)) expect(selectionReducer(start, action, ctx)).toBe(start)
  })

  it('SE-28 disabled by ctx set: no action ever selects the key, in any mode', () => {
    const start = state(['a'], 'a')
    for (const mode of ['single', 'multiple'] as const) {
      const ctx = ctxOf(mode, flat(), ['b', 'e'])
      const actions: SelectionAction[] = [
        { type: 'toggle', key: 'b' },
        { type: 'replace', key: 'e' },
        { type: 'extendTo', key: 'e' },
        { type: 'extendTo', key: 'f' },
        { type: 'selectAll' },
        { type: 'setMany', keys: ['b', 'e', 'f'] },
      ]
      for (const action of actions) {
        const out = selectionReducer(start, action, ctx)
        expect(isSelected(out, 'b')).toBe(false)
        expect(isSelected(out, 'e')).toBe(false)
      }
    }
  })

  it('SE-29 unknown keys are ignored and the same state comes back', () => {
    const ctx = ctxOf('multiple', flat())
    const start = state(['a', 'b'], 'a')
    expect(selectionReducer(start, { type: 'toggle', key: 'nope' }, ctx)).toBe(start)
    expect(selectionReducer(start, { type: 'replace', key: 'nope' }, ctx)).toBe(start)
    expect(selectionReducer(start, { type: 'extendTo', key: 'nope' }, ctx)).toBe(start)
    expect(selectionReducer(start, { type: 'toggle', key: '' }, ctx)).toBe(start)
  })

  it('SE-30 an empty collection: nothing can be selected', () => {
    const ctx = ctxOf('multiple', createCollection([]))
    const out = run(state(), [{ type: 'selectAll' }, { type: 'toggle', key: 'a' }, { type: 'setMany', keys: ['a'] }], ctx)
    expect(keysOf(out)).toEqual([])
    expect(keysOf(selectionReducer(state('all'), { type: 'selectAll' }, ctx))).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// Raw 'all' as input
// ---------------------------------------------------------------------------

describe("Selection — raw 'all' input", () => {
  it("SE-31 'all' is materialised over the collection minus disabled before the action applies", () => {
    const out = selectionReducer(state('all', 'a'), { type: 'toggle', key: 'b' }, ctxOf('multiple', flat(), ['f']))
    // a b (c flag) d e (f ctx) minus the toggled b.
    expect(keysOf(out)).toEqual(['a', 'd', 'e'])
    expect(out.anchor).toBe('b')
  })

  it("SE-32 'all' plus an ignored action still returns a materialised Set", () => {
    const start = state('all', 'a')
    const out = selectionReducer(start, { type: 'toggle', key: 'nope' }, ctxOf('multiple', flat()))
    expect(out).not.toBe(start)
    expect(out.selected).toBeInstanceOf(Set)
    expect(keysOf(out)).toEqual(['a', 'b', 'd', 'e', 'f'])
    expect(out.anchor).toBe('a')
  })
})

// ---------------------------------------------------------------------------
// Trees, Arabic, RTL
// ---------------------------------------------------------------------------

describe('Selection — trees, Arabic and RTL', () => {
  it('SE-33 tree: a range crosses nesting levels in preorder', () => {
    const out = selectionReducer(state(['a'], 'a'), { type: 'extendTo', key: 'last' }, ctxOf('multiple', tree()))
    // a (b disabled) nested c last — 'root' precedes the anchor and stays out.
    expect(keysOf(out)).toEqual(['a', 'c', 'last', 'nested'])
  })

  it('SE-34 tree: selectAll reaches nested children and skips a disabled child', () => {
    const out = selectionReducer(state(), { type: 'selectAll' }, ctxOf('multiple', tree()))
    expect(keysOf(out)).toEqual(['a', 'c', 'last', 'nested', 'root'])
  })

  it('SE-35 tree: disabling a parent through ctx does not disable its children', () => {
    const out = selectionReducer(state(), { type: 'selectAll' }, ctxOf('multiple', tree(), ['root', 'nested']))
    expect(keysOf(out)).toEqual(['a', 'c', 'last'])
  })

  it('SE-36 Arabic keys and text values: toggle, range and disabled all work on Arabic keys', () => {
    const col = fruit()
    const ctx = ctxOf('multiple', col)
    const toggled = run(state(), [{ type: 'toggle', key: 'موز' }, { type: 'toggle', key: 'تفاحة' }], ctx)
    expect(keysOf(toggled)).toEqual(['تفاحة', 'موز'].sort())
    const ranged = selectionReducer(state(['تفاحة'], 'تفاحة'), { type: 'extendTo', key: 'رمان' }, ctx)
    expect(selectedKeys(ranged, col.keys())).toEqual(['تفاحة', 'موز', 'برتقال', 'رمان'])
    expect(isSelected(ranged, 'عنب')).toBe(false)
    expect(col.get('برتقال')?.textValue).toBe('برتقال أبو سرة')
  })

  it('SE-37 Arabic keys are compared exactly: a different spelling is an unknown key', () => {
    // Tolerant matching belongs to typeahead/search; selection keys are opaque strings.
    const ctx = ctxOf('multiple', fruit())
    const start = state(['موز'], 'موز')
    expect(selectionReducer(start, { type: 'toggle', key: 'تفاحه' }, ctx)).toBe(start)
    expect(selectionReducer(start, { type: 'toggle', key: 'مَوز' }, ctx)).toBe(start)
  })

  it('SE-38 document order is independent of RTL: ranges follow collection.keys(), not visual order', () => {
    const col = createCollection([item('يمين'), item('وسط-١'), item('وسط-٢'), item('يسار')])
    const ctx = ctxOf('multiple', col)
    // In an RTL row the items are painted right-to-left, i.e. in this visual left-to-right order:
    const visualLeftToRight = [...col.keys()].reverse()
    expect(visualLeftToRight[0]).toBe('يسار')

    // Anchor on the first item in document order ('يمين', painted at the right edge), extend to the third.
    const out = selectionReducer(state(['يمين'], 'يمين'), { type: 'extendTo', key: 'وسط-٢' }, ctx)
    expect(selectedKeys(out, col.keys())).toEqual(['يمين', 'وسط-١', 'وسط-٢'])
    expect(isSelected(out, 'يسار')).toBe(false)

    // The reducer has no direction input at all: the same call gives the same answer for any layout.
    const again = selectionReducer(state(['يمين'], 'يمين'), { type: 'extendTo', key: 'وسط-٢' }, ctx)
    expect(keysOf(again)).toEqual(keysOf(out))
  })
})

// ---------------------------------------------------------------------------
// Immutability, identity, determinism
// ---------------------------------------------------------------------------

describe('Selection — immutability and identity', () => {
  it('SE-39 immutability: frozen state, action, ctx and a locked Set are never mutated', () => {
    const disabled = new LockedSet(['e'])
    const ctx = Object.freeze({ mode: 'multiple' as const, collection: flat(), disabled })
    const actions: SelectionAction[] = [
      ...EVERY_ACTION,
      { type: 'toggle', key: 'b' },
      { type: 'setMany', keys: Object.freeze(['a', 'b', 'f']) as readonly string[] },
    ]
    for (const action of actions) {
      const selected = new LockedSet(['a', 'b'])
      const start: SelectionState = Object.freeze({ selected, anchor: 'a' })
      expect(() => selectionReducer(start, Object.freeze(action), ctx)).not.toThrow()
      expect([...selected]).toEqual(['a', 'b'])
      expect(start.anchor).toBe('a')
    }
    expect([...disabled]).toEqual(['e'])
    expect(() => selectionReducer(Object.freeze(state('all')), { type: 'clear' }, ctx)).not.toThrow()
  })

  it('SE-40 identity: every action that changes nothing returns the same state object', () => {
    const ctx = ctxOf('multiple', flat())
    const all = state(['a', 'b', 'd', 'e', 'f'], 'a')
    expect(selectionReducer(all, { type: 'selectAll' }, ctx)).toBe(all)

    const one = state(['b'], 'b')
    expect(selectionReducer(one, { type: 'replace', key: 'b' }, ctx)).toBe(one)
    expect(selectionReducer(one, { type: 'extendTo', key: 'b' }, ctx)).toBe(one)
    expect(selectionReducer(one, { type: 'setMany', keys: ['b', 'b'] }, ctx)).toBe(one)

    const range = state(['a', 'b', 'd'], 'a')
    expect(selectionReducer(range, { type: 'extendTo', key: 'd' }, ctx)).toBe(range)

    const empty = state()
    expect(selectionReducer(empty, { type: 'clear' }, ctx)).toBe(empty)
    expect(selectionReducer(empty, { type: 'setMany', keys: [] }, ctx)).toBe(empty)
  })

  it('SE-41 a changed result is a new state with a new Set, never an alias of the input', () => {
    const ctx = ctxOf('multiple', flat())
    const start = state(['a'], 'a')
    for (const action of EVERY_ACTION.filter((a) => a.type !== 'toggle')) {
      const out = selectionReducer(start, action, ctx)
      expect(out).not.toBe(start)
      expect(out.selected).not.toBe(start.selected)
    }
    // An anchor-only change (clear on an empty selection with an anchor) is still a new object.
    const anchored = state([], 'a')
    const cleared = selectionReducer(anchored, { type: 'clear' }, ctx)
    expect(cleared).not.toBe(anchored)
    expect(cleared.anchor).toBeNull()
  })

  it('SE-42 determinism: equal inputs give equal outputs, independent of Set insertion order', () => {
    const ctx = ctxOf('multiple', flat())
    for (const action of EVERY_ACTION) {
      const x = selectionReducer(state(['a', 'd', 'f'], 'd'), action, ctx)
      const y = selectionReducer(state(['f', 'a', 'd'], 'd'), action, ctx)
      expect(keysOf(x)).toEqual(keysOf(y))
      expect(x.anchor).toBe(y.anchor)
    }
  })

  it('SE-43 an unrecognised action type from an untyped caller changes nothing', () => {
    const start = state(['a'], 'a')
    const bogus = { type: 'invert' } as unknown as SelectionAction
    expect(selectionReducer(start, bogus, ctxOf('multiple', flat()))).toBe(start)
  })
})

// ---------------------------------------------------------------------------
// Selectors and SE-CR-01
// ---------------------------------------------------------------------------

describe('Selection — selectors', () => {
  it('SE-44 isSelected: plain membership for a Set, including the empty set', () => {
    expect(isSelected(state(['a', 'موز']), 'a')).toBe(true)
    expect(isSelected(state(['a', 'موز']), 'موز')).toBe(true)
    expect(isSelected(state(['a']), 'b')).toBe(false)
    expect(isSelected(EMPTY_SELECTION, 'a')).toBe(false)
  })

  it("SE-45 isSelected: the two-parameter call on raw 'all' answers true for any key (contract limit)", () => {
    expect(isSelected(state('all'), 'a')).toBe(true)
    expect(isSelected(state('all'), 'anything')).toBe(true)
  })

  it("SE-46 SE-CR-01 isSelected: optional ctx.disabled excludes disabled keys under raw 'all'", () => {
    const all = state('all')
    const ctx = { disabled: new Set(['b']) }
    expect(isSelected(all, 'a', ctx)).toBe(true)
    expect(isSelected(all, 'b', ctx)).toBe(false)
    // Without a collection there is no way to know a key is unknown.
    expect(isSelected(all, 'nope', ctx)).toBe(true)
    expect(isSelected(all, 'b', {})).toBe(true)
  })

  it("SE-47 SE-CR-01 isSelected: optional ctx.collection excludes flag-disabled and unknown keys under raw 'all'", () => {
    const all = state('all')
    const ctx = { collection: flat(), disabled: new Set(['e']) }
    expect(isSelected(all, 'a', ctx)).toBe(true)
    expect(isSelected(all, 'c', ctx)).toBe(false) // item flag
    expect(isSelected(all, 'e', ctx)).toBe(false) // ctx set
    expect(isSelected(all, 'nope', ctx)).toBe(false) // not in the collection
  })

  it('SE-48 SE-CR-01 isSelected: ctx never overrides a concrete Set', () => {
    const ctx = { collection: flat(), disabled: new Set(['a']) }
    expect(isSelected(state(['a', 'c', 'nope']), 'a', ctx)).toBe(true)
    expect(isSelected(state(['a', 'c', 'nope']), 'c', ctx)).toBe(true)
    expect(isSelected(state(['a', 'c', 'nope']), 'b', ctx)).toBe(false)
  })

  it('SE-49 selectedKeys: intersects a Set with the scope, in scope order', () => {
    const out = selectedKeys(state(['e', 'a', 'b']), ['f', 'e', 'd', 'a'])
    expect(out).toEqual(['e', 'a'])
  })

  it("SE-50 selectedKeys: resolves raw 'all' over the scope (e.g. filtered rows)", () => {
    const scope = ['b', 'e', 'f']
    const out = selectedKeys(state('all'), scope)
    expect(out).toEqual(scope)
    expect(out).not.toBe(scope) // always a new array
    expect(selectedKeys(state('all'), [])).toEqual([])
  })

  it("SE-51 SE-CR-01 selectedKeys: optional ctx removes disabled and unknown keys under raw 'all'", () => {
    const scope = ['a', 'b', 'c', 'zz', 'f']
    expect(selectedKeys(state('all'), scope, { disabled: new Set(['b']) })).toEqual(['a', 'c', 'zz', 'f'])
    expect(selectedKeys(state('all'), scope, { collection: flat(), disabled: new Set(['b']) })).toEqual(['a', 'f'])
    // A concrete Set is reported as-is.
    expect(selectedKeys(state(['b', 'zz']), scope, { collection: flat(), disabled: new Set(['b']) })).toEqual(['b', 'zz'])
  })

  it("SE-52 reducer and ctx-aware selectors agree on what raw 'all' means", () => {
    const col = flat()
    const disabled = new Set(['e'])
    const materialised = selectionReducer(state('all'), { type: 'selectAll' }, { mode: 'multiple', collection: col, disabled })
    expect(selectedKeys(state('all'), col.keys(), { collection: col, disabled })).toEqual(
      selectedKeys(materialised, col.keys()),
    )
  })

  it('SE-53 selectedKeys does not mutate a frozen scope', () => {
    const scope = Object.freeze(['a', 'b', 'c'])
    expect(() => selectedKeys(state(['a']), scope)).not.toThrow()
    expect(() => selectedKeys(state('all'), scope, { disabled: new Set(['a']) })).not.toThrow()
    expect(scope).toEqual(['a', 'b', 'c'])
  })
})

// ---------------------------------------------------------------------------
// Seeded property tests against a naive model
// ---------------------------------------------------------------------------

interface ModelState {
  sel: readonly string[] | 'all'
  anchor: string | null
}

/**
 * Deliberately naive re-statement of the rules using arrays and linear scans.
 * `order` is the document order, `blocked` every disabled key (flag or ctx).
 */
function model(
  s: ModelState,
  action: SelectionAction,
  mode: SelectionMode,
  order: readonly string[],
  blocked: readonly string[],
): { sel: string[]; anchor: string | null } {
  if (mode === 'none') return { sel: [], anchor: null }
  const ok = (k: string) => order.includes(k) && !blocked.includes(k)
  let sel = s.sel === 'all' ? order.filter(ok) : [...s.sel]
  if (mode === 'single' && sel.length > 1) {
    const before = sel
    sel = [order.find((k) => before.includes(k)) ?? before[0]!]
  }
  const same = { sel, anchor: s.anchor }

  switch (action.type) {
    case 'toggle':
      if (!ok(action.key)) return same
      if (sel.includes(action.key)) return { sel: sel.filter((k) => k !== action.key), anchor: action.key }
      return { sel: mode === 'single' ? [action.key] : [...sel, action.key], anchor: action.key }
    case 'replace':
      return ok(action.key) ? { sel: [action.key], anchor: action.key } : same
    case 'extendTo': {
      if (!ok(action.key)) return same
      const from = s.anchor === null ? -1 : order.indexOf(s.anchor)
      if (mode === 'single' || from === -1) return { sel: [action.key], anchor: action.key }
      const to = order.indexOf(action.key)
      const range: string[] = []
      for (let i = 0; i < order.length; i++) {
        const k = order[i]!
        if (((i >= from && i <= to) || (i >= to && i <= from)) && ok(k)) range.push(k)
      }
      return { sel: range, anchor: s.anchor }
    }
    case 'selectAll':
      return mode === 'single' ? same : { sel: order.filter(ok), anchor: s.anchor }
    case 'clear':
      return { sel: [], anchor: null }
    case 'setMany': {
      let next: string[] = []
      for (const k of action.keys) if (ok(k) && !next.includes(k)) next.push(k)
      if (mode === 'single') next = next.slice(0, 1)
      const anchor = s.anchor !== null && next.includes(s.anchor) ? s.anchor : (next[0] ?? null)
      return { sel: next, anchor }
    }
  }
}

const ARABIC_WORDS = ['فاتورة', 'عميل', 'مورد', 'طلب', 'منتج', 'مخزن', 'قيد', 'حساب', 'دفعة', 'عقد']

/** Random forest of up to `budget` nodes, with its preorder and flag-disabled keys computed independently. */
function randomForest(rnd: () => number, arabic: boolean) {
  const order: string[] = []
  const flagged: string[] = []
  let budget = 1 + Math.floor(rnd() * 14)
  const build = (depth: number): CollectionItem<string>[] => {
    const nodes: CollectionItem<string>[] = []
    const siblings = 1 + Math.floor(rnd() * 4)
    for (let i = 0; i < siblings && budget > 0; i++) {
      budget--
      const n = order.length
      const key = arabic ? `${ARABIC_WORDS[n % ARABIC_WORDS.length]!}-${n}` : `k${n}`
      const node: CollectionItem<string> = { key, value: key, textValue: arabic ? `بند ${key}` : key }
      order.push(key)
      if (rnd() < 0.2) {
        node.disabled = true
        flagged.push(key)
      }
      if (depth < 3 && rnd() < 0.3) node.children = build(depth + 1)
      nodes.push(node)
    }
    return nodes
  }
  const items: CollectionItem<string>[] = []
  while (budget > 0) items.push(...build(0))
  return { collection: createCollection(items), order, flagged }
}

describe('Selection — seeded properties', () => {
  it('SE-54 property: 640 seeded scenarios (5,120 actions) match the naive model', () => {
    const rnd = mulberry32(0x5e1ec7)
    const modes: readonly SelectionMode[] = ['none', 'single', 'multiple']
    let steps = 0
    let sawAll = 0
    let sawIdentity = 0

    for (let scenario = 0; scenario < 640; scenario++) {
      const { collection, order, flagged } = randomForest(rnd, scenario % 2 === 0)
      // Cross-check the test's own preorder against the collection so the model is on firm ground.
      expect(collection.keys()).toEqual(order)

      const ctxDisabled = order.filter(() => rnd() < 0.15)
      const blocked = [...new Set([...flagged, ...ctxDisabled])]
      const mode = modes[Math.floor(rnd() * modes.length)]!
      const ctx =
        rnd() < 0.25 && ctxDisabled.length === 0
          ? { mode, collection }
          : { mode, collection, disabled: new Set(ctxDisabled) }

      // Keys the actions may mention: mostly real ones, sometimes a ghost that is in no collection.
      const pool = [...order, 'ghost-1', 'شبح']
      const pick = () => pool[Math.floor(rnd() * pool.length)]!
      const pickAnchor = () => (rnd() < 0.25 ? null : pick())

      let current: SelectionState
      if (rnd() < 0.15) {
        current = { selected: 'all', anchor: pickAnchor() }
        sawAll++
      } else {
        current = { selected: new Set(pool.filter(() => rnd() < 0.3)), anchor: pickAnchor() }
      }

      for (let step = 0; step < 8; step++) {
        const roll = rnd()
        let action: SelectionAction
        if (roll < 0.25) action = { type: 'toggle', key: pick() }
        else if (roll < 0.4) action = { type: 'replace', key: pick() }
        else if (roll < 0.7) action = { type: 'extendTo', key: pick() }
        else if (roll < 0.8) action = { type: 'selectAll' }
        else if (roll < 0.87) action = { type: 'clear' }
        else action = { type: 'setMany', keys: Array.from({ length: Math.floor(rnd() * 6) }, pick) }

        const before: ModelState = {
          sel: current.selected === 'all' ? 'all' : [...current.selected],
          anchor: current.anchor,
        }
        const expected = model(before, action, mode, order, blocked)
        const actual = selectionReducer(current, action, ctx)
        steps++

        // 1. Never raw 'all'; same members and anchor as the model.
        expect(actual.selected).toBeInstanceOf(Set)
        expect(keysOf(actual)).toEqual([...expected.sel].sort())
        expect(actual.anchor).toBe(expected.anchor)

        // 2. Inputs untouched.
        if (current.selected !== 'all') expect([...current.selected]).toEqual(before.sel)
        expect(current.anchor).toBe(before.anchor)

        // 3. Same object exactly when nothing changed; otherwise a fresh state and a fresh Set.
        const unchanged =
          before.sel !== 'all' &&
          before.anchor === expected.anchor &&
          [...before.sel].sort().join('\u0000') === [...expected.sel].sort().join('\u0000')
        expect(actual === current).toBe(unchanged)
        if (unchanged) sawIdentity++
        else expect(actual.selected).not.toBe(current.selected)

        // 4. No action ever introduces a disabled or unknown key.
        const had = before.sel === 'all' ? [] : before.sel
        for (const key of keysOf(actual)) {
          if (!had.includes(key)) {
            expect(order).toContain(key)
            expect(blocked).not.toContain(key)
          }
        }

        // 5. Mode cardinality.
        if (mode === 'none') expect(keysOf(actual)).toHaveLength(0)
        if (mode === 'single') expect(keysOf(actual).length).toBeLessThanOrEqual(1)

        current = actual
      }
    }

    expect(steps).toBe(640 * 8)
    // The generator must actually exercise the interesting paths.
    expect(sawAll).toBeGreaterThan(40)
    expect(sawIdentity).toBeGreaterThan(200)
  })

  it('SE-55 property: 600 seeded cases — selectors match a naive filter, with and without SE-CR-01 ctx', () => {
    const rnd = mulberry32(20261107)
    for (let n = 0; n < 600; n++) {
      const { collection, order, flagged } = randomForest(rnd, n % 3 === 0)
      const ctxDisabled = order.filter(() => rnd() < 0.2)
      const disabled = new Set(ctxDisabled)
      const pool = [...order, 'ghost']
      const scope = pool.filter(() => rnd() < 0.6)
      const chosen = pool.filter(() => rnd() < 0.4)
      const raw: SelectionState = { selected: 'all', anchor: null }
      const concrete: SelectionState = { selected: new Set(chosen), anchor: null }

      // Concrete Set: membership only, ctx is irrelevant.
      const expectedConcrete = scope.filter((k) => chosen.includes(k))
      expect(selectedKeys(concrete, scope)).toEqual(expectedConcrete)
      expect(selectedKeys(concrete, scope, { collection, disabled })).toEqual(expectedConcrete)

      // Raw 'all': everything in scope, narrowed by whatever ctx is supplied.
      expect(selectedKeys(raw, scope)).toEqual(scope)
      expect(selectedKeys(raw, scope, { disabled })).toEqual(scope.filter((k) => !ctxDisabled.includes(k)))
      const eligible = scope.filter((k) => order.includes(k) && !flagged.includes(k) && !ctxDisabled.includes(k))
      expect(selectedKeys(raw, scope, { collection, disabled })).toEqual(eligible)

      // isSelected is consistent with selectedKeys key by key.
      for (const key of pool) {
        expect(isSelected(concrete, key)).toBe(chosen.includes(key))
        expect(isSelected(raw, key, { collection, disabled })).toBe(
          order.includes(key) && !flagged.includes(key) && !ctxDisabled.includes(key),
        )
      }
    }
  })
})

// ---------------------------------------------------------------------------
// Purity guard
// ---------------------------------------------------------------------------

describe('Selection — purity', () => {
  it('SE-56 the module source uses no React, DOM globals or timers and imports only the collection types', () => {
    const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8')
    expect(source).not.toMatch(/\b(window|document|globalThis|navigator)\s*[.[]/)
    expect(source).not.toMatch(/\b(setTimeout|setInterval|requestAnimationFrame|queueMicrotask)\b/)
    expect(source).not.toMatch(/Date\.now|Math\.random/)
    const imports = [...source.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1])
    expect(imports).toEqual(['../collection/index'])
  })
})
