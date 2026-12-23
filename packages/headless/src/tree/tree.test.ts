import { describe, expect, test } from 'vitest'
import { createTypeahead } from '../typeahead/index'
import {
  EMPTY_TREE,
  buildTreeCollection,
  createTree,
  treeKeyAction,
  treeReducer,
  treeRows,
  type TreeAction,
  type TreeContext,
  type TreeNode,
  type TreeState,
} from './index'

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

/** A small Arabic file tree. `archive` is lazy, `locked` is disabled. */
const NODES: readonly TreeNode[] = [
  {
    key: 'docs',
    textValue: 'المستندات',
    children: [
      { key: 'invoices', textValue: 'الفواتير', children: [{ key: 'inv-1', textValue: 'فاتورة ١' }, { key: 'inv-2', textValue: 'فاتورة ٢' }] },
      { key: 'contracts', textValue: 'العقود' },
    ],
  },
  { key: 'images', textValue: 'الصور', children: [{ key: 'logo', textValue: 'الشعار' }] },
  { key: 'archive', textValue: 'الأرشيف', hasChildren: true },
  { key: 'locked', textValue: 'مقفل', disabled: true },
  { key: 'ahmad', textValue: 'أحمد' },
  { key: 'ibrahim', textValue: 'إبراهيم' },
]

function run(tree: ReturnType<typeof createTree>, actions: readonly TreeAction[], from: TreeState = tree.initial): TreeState {
  let state = from
  for (const action of actions) state = tree.reduce(state, action).state
  return state
}

const visibleKeys = (tree: ReturnType<typeof createTree>, state: TreeState): string[] => tree.rows(state).map((r) => r.key)

describe('tree — smallest usage', () => {
  test('TRE-01 the README snippet: one call, RTL by default, ArrowLeft expands and then enters the branch', () => {
    const tree = createTree([
      { key: 'docs', textValue: 'المستندات', children: [{ key: 'invoices', textValue: 'الفواتير' }] },
      { key: 'images', textValue: 'الصور' },
    ])
    let state = tree.initial
    state = tree.key(state, { key: 'ArrowDown' }).state // focus «المستندات»
    state = tree.key(state, { key: 'ArrowLeft' }).state // RTL: expands it
    state = tree.key(state, { key: 'ArrowLeft' }).state // RTL: moves into «الفواتير»

    expect(state.focused).toBe('invoices')
    expect(tree.rows(state).map((row) => [row.key, row.level, row.expanded])).toEqual([
      ['docs', 1, true],
      ['invoices', 2, null],
      ['images', 1, null],
    ])
  })
})

describe('tree — expand and collapse', () => {
  test('TRE-02 expand shows the children in document order and collapse hides them again', () => {
    const tree = createTree(NODES)
    const open = run(tree, [{ type: 'expand', key: 'docs' }])
    expect(visibleKeys(tree, open)).toEqual(['docs', 'invoices', 'contracts', 'images', 'archive', 'locked', 'ahmad', 'ibrahim'])
    const closed = run(tree, [{ type: 'collapse', key: 'docs' }], open)
    expect(visibleKeys(tree, closed)).toEqual(['docs', 'images', 'archive', 'locked', 'ahmad', 'ibrahim'])
  })

  test('TRE-03 expanding a leaf, an unknown key or an already expanded branch returns the same state object', () => {
    const tree = createTree(NODES)
    expect(tree.reduce(tree.initial, { type: 'expand', key: 'ahmad' }).state).toBe(tree.initial)
    expect(tree.reduce(tree.initial, { type: 'expand', key: 'nope' }).state).toBe(tree.initial)
    const open = run(tree, [{ type: 'expand', key: 'docs' }])
    const again = tree.reduce(open, { type: 'expand', key: 'docs' })
    expect(again.state).toBe(open)
    expect(again.effects).toEqual([])
  })

  test('TRE-04 collapsing a branch that holds focus moves focus to that branch', () => {
    const tree = createTree(NODES)
    const state = run(tree, [{ type: 'expand', key: 'docs' }, { type: 'expand', key: 'invoices' }, { type: 'focus', key: 'inv-2' }])
    const result = tree.reduce(state, { type: 'collapse', key: 'docs' })
    expect(result.state.focused).toBe('docs')
    expect(result.effects).toEqual([{ type: 'focus', key: 'docs' }])
  })

  test('TRE-05 a nested branch keeps its expanded state while an ancestor is collapsed', () => {
    const tree = createTree(NODES)
    const state = run(tree, [
      { type: 'expand', key: 'docs' },
      { type: 'expand', key: 'invoices' },
      { type: 'collapse', key: 'docs' },
      { type: 'expand', key: 'docs' },
    ])
    expect(visibleKeys(tree, state).slice(0, 5)).toEqual(['docs', 'invoices', 'inv-1', 'inv-2', 'contracts'])
  })

  test('TRE-06 the * action expands every sibling branch at the level of the focused node', () => {
    const tree = createTree(NODES)
    const result = tree.reduce(tree.initial, { type: 'expandSiblings', key: 'images' })
    expect([...result.state.expanded].sort()).toEqual(['archive', 'docs', 'images'])
    expect(result.effects).toEqual([{ type: 'load', key: 'archive' }])
    // The nested branch is not a sibling, so it stays closed.
    expect(result.state.expanded.has('invoices')).toBe(false)
  })

  test('TRE-07 collapseAll moves focus to the root ancestor of the focused node', () => {
    const tree = createTree(NODES, { defaultExpanded: ['docs', 'invoices'] })
    const focused = run(tree, [{ type: 'focus', key: 'inv-1' }])
    const result = tree.reduce(focused, { type: 'collapseAll' })
    expect(result.state.expanded.size).toBe(0)
    expect(result.state.focused).toBe('docs')
  })
})

describe('tree — arrow keys are logical', () => {
  const keysOf = (dir: 'ltr' | 'rtl') => {
    const tree = createTree(NODES, { dir })
    const at = run(tree, [{ type: 'focus', key: 'docs' }])
    return { tree, at }
  }

  test('TRE-08 RTL: ArrowLeft expands a closed branch and focus stays on it', () => {
    const { tree, at } = keysOf('rtl')
    const result = tree.key(at, { key: 'ArrowLeft' })
    expect(result.handled).toBe(true)
    expect(result.state.expanded.has('docs')).toBe(true)
    expect(result.state.focused).toBe('docs')
  })

  test('TRE-09 RTL: ArrowLeft on an open branch moves to its first child; ArrowRight there goes back to the parent', () => {
    const { tree, at } = keysOf('rtl')
    let state = tree.key(at, { key: 'ArrowLeft' }).state
    state = tree.key(state, { key: 'ArrowLeft' }).state
    expect(state.focused).toBe('invoices')
    state = tree.key(state, { key: 'ArrowRight' }).state
    expect(state.focused).toBe('docs')
    expect(state.expanded.has('docs')).toBe(true)
  })

  test('TRE-10 RTL: ArrowRight on an open branch collapses it; on a closed root it does nothing but is still handled', () => {
    const { tree, at } = keysOf('rtl')
    const open = tree.key(at, { key: 'ArrowLeft' }).state
    const closed = tree.key(open, { key: 'ArrowRight' })
    expect(closed.state.expanded.has('docs')).toBe(false)
    const again = tree.key(closed.state, { key: 'ArrowRight' })
    expect(again.state).toBe(closed.state)
    expect(again.handled).toBe(true)
  })

  test('TRE-11 LTR is the mirror image: ArrowRight expands and enters, ArrowLeft collapses and leaves', () => {
    const { tree, at } = keysOf('ltr')
    let state = tree.key(at, { key: 'ArrowRight' }).state
    expect(state.expanded.has('docs')).toBe(true)
    state = tree.key(state, { key: 'ArrowRight' }).state
    expect(state.focused).toBe('invoices')
    state = tree.key(state, { key: 'ArrowLeft' }).state
    expect(state.focused).toBe('docs')
    state = tree.key(state, { key: 'ArrowLeft' }).state
    expect(state.expanded.has('docs')).toBe(false)
  })

  test('TRE-12 the same key sequence with ArrowLeft and ArrowRight swapped gives identical states in RTL and LTR', () => {
    const swap = (key: string) => (key === 'ArrowLeft' ? 'ArrowRight' : key === 'ArrowRight' ? 'ArrowLeft' : key)
    const sequence = ['ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'End', 'ArrowLeft']
    const rtl = createTree(NODES, { dir: 'rtl' })
    const ltr = createTree(NODES, { dir: 'ltr' })
    let a = rtl.initial
    let b = ltr.initial
    for (const key of sequence) {
      a = rtl.key(a, { key }).state
      b = ltr.key(b, { key: swap(key) }).state
      expect(b.focused).toBe(a.focused)
      expect([...b.expanded]).toEqual([...a.expanded])
    }
  })

  test('TRE-13 ArrowDown / ArrowUp walk the visible rows, skip disabled nodes and stop at the ends', () => {
    const tree = createTree(NODES)
    let state = run(tree, [{ type: 'focus', key: 'archive' }])
    state = tree.key(state, { key: 'ArrowDown' }).state
    expect(state.focused).toBe('ahmad') // «مقفل» is disabled
    state = tree.key(state, { key: 'ArrowDown' }).state
    const end = tree.key(state, { key: 'ArrowDown' })
    expect(end.state.focused).toBe('ibrahim')
    expect(end.state).toBe(state)
    state = tree.key(state, { key: 'Home' }).state
    expect(state.focused).toBe('docs')
    expect(tree.key(state, { key: 'ArrowUp' }).state).toBe(state)
    expect(tree.key(state, { key: 'End' }).state.focused).toBe('ibrahim')
  })

  test('TRE-14 Alt + arrow and Ctrl + arrow are not ours; vertical arrows never mirror', () => {
    const tree = createTree(NODES)
    const at = run(tree, [{ type: 'focus', key: 'docs' }])
    expect(tree.key(at, { key: 'ArrowLeft', alt: true }).handled).toBe(false)
    expect(tree.key(at, { key: 'ArrowLeft', ctrl: true }).handled).toBe(false)
    expect(tree.key(at, { key: 'F5' }).handled).toBe(false)
    for (const dir of ['ltr', 'rtl'] as const) {
      const ctx: TreeContext = { ...tree.context, dir }
      expect(treeKeyAction({ key: 'ArrowDown' }, at, ctx)).toEqual({ type: 'move', to: 'next', extend: false })
      expect(treeKeyAction({ key: 'ArrowUp' }, at, ctx)).toEqual({ type: 'move', to: 'prev', extend: false })
    }
  })
})

describe('tree — selection', () => {
  test('TRE-15 single selection: Space toggles, Enter selects and reports an activate effect', () => {
    const tree = createTree(NODES)
    const at = run(tree, [{ type: 'focus', key: 'ahmad' }])
    const spaced = tree.key(at, { key: ' ' })
    expect([...(spaced.state.selection.selected as ReadonlySet<string>)]).toEqual(['ahmad'])
    const entered = tree.key(run(tree, [{ type: 'focus', key: 'ibrahim' }], spaced.state), { key: 'Enter' })
    expect([...(entered.state.selection.selected as ReadonlySet<string>)]).toEqual(['ibrahim'])
    expect(entered.effects).toEqual([{ type: 'activate', key: 'ibrahim' }])
  })

  test('TRE-16 multiple selection: Shift+ArrowDown extends over visible rows only, never into a collapsed branch', () => {
    const tree = createTree(NODES, { selectionMode: 'multiple' })
    let state = run(tree, [{ type: 'focus', key: 'docs' }])
    state = tree.key(state, { key: 'ArrowDown', shift: true }).state
    state = tree.key(state, { key: 'ArrowDown', shift: true }).state
    const selected = [...(state.selection.selected as ReadonlySet<string>)]
    expect(selected).toEqual(['docs', 'images', 'archive'])
    expect(selected).not.toContain('invoices')
    expect(state.selection.anchor).toBe('docs')
  })

  test('TRE-17 Ctrl+A selects every visible enabled node in multiple mode and is not ours in single mode', () => {
    const multi = createTree(NODES, { selectionMode: 'multiple', defaultExpanded: ['images'] })
    const all = multi.key(multi.initial, { key: 'a', ctrl: true })
    expect([...(all.state.selection.selected as ReadonlySet<string>)]).toEqual(['docs', 'images', 'logo', 'archive', 'ahmad', 'ibrahim'])
    const single = createTree(NODES)
    expect(single.key(single.initial, { key: 'a', ctrl: true }).handled).toBe(false)
  })

  test('TRE-18 selectionFollowsFocus selects the node focus lands on (single mode)', () => {
    const tree = createTree(NODES, { selectionFollowsFocus: true })
    let state = tree.key(tree.initial, { key: 'ArrowDown' }).state
    state = tree.key(state, { key: 'ArrowDown' }).state
    expect([...(state.selection.selected as ReadonlySet<string>)]).toEqual(['images'])
  })

  test('TRE-19 selection mode none: Space is not ours and a disabled node cannot be selected or focused', () => {
    const none = createTree(NODES, { selectionMode: 'none' })
    const at = run(none, [{ type: 'focus', key: 'ahmad' }])
    expect(none.key(at, { key: ' ' }).handled).toBe(false)
    const tree = createTree(NODES)
    expect(tree.reduce(tree.initial, { type: 'toggleSelected', key: 'locked' }).state).toBe(tree.initial)
    expect(tree.reduce(tree.initial, { type: 'focus', key: 'locked' }).state).toBe(tree.initial)
  })
})

describe('tree — typeahead', () => {
  test('TRE-20 an Arabic letter focuses the next visible node that starts with it, folding hamza forms', () => {
    const clock = { t: 1000 }
    const tree = createTree(NODES, { now: () => clock.t })
    // «ا» matches «الصور», «الأرشيف», «أحمد», «إبراهيم» … and cycles through them.
    let state = tree.key(tree.initial, { key: 'ا' }).state
    expect(state.focused).toBe('docs')
    clock.t += 100
    state = tree.key(state, { key: 'ا' }).state
    expect(state.focused).toBe('images')
  })

  test('TRE-21 letters inside the timeout build a prefix; after the timeout a new search starts', () => {
    const clock = { t: 0 }
    const tree = createTree(NODES, { now: () => clock.t })
    let state = tree.key(tree.initial, { key: 'ا' }).state
    clock.t += 100
    state = tree.key(state, { key: 'ح' }).state // «اح» → «أحمد»
    expect(state.focused).toBe('ahmad')
    clock.t += 5000
    state = tree.key(state, { key: 'م' }).state // new buffer «م» → «مقفل» is disabled, so «المستندات» does not match: nothing
    expect(state.focused).toBe('ahmad')
    expect(state.typeahead).toEqual([{ char: 'م', at: 5100 }])
  })

  test('TRE-22 typeahead never lands on a hidden or disabled node', () => {
    const tree = createTree(NODES, { now: () => 0 })
    // «ف» is the first letter of «فاتورة ١», which is hidden inside two collapsed branches.
    expect(tree.key(tree.initial, { key: 'ف' }).state.focused).toBeNull()
    expect(tree.key(tree.initial, { key: 'م' }).state.focused).toBeNull() // only «مقفل» (disabled) starts with م
  })

  test('TRE-23 without a clock each keystroke searches alone and no history is kept', () => {
    const tree = createTree(NODES)
    let state = tree.key(tree.initial, { key: 'ا' }).state
    state = tree.key(state, { key: 'ح' }).state
    expect(state.typeahead).toEqual([])
    expect(state.focused).toBe('docs') // «ح» alone matches nothing; focus stays on the «ا» match
  })

  test('TRE-33 the «لا» key of the Arabic layout arrives as two letters and is typeahead text; named keys are not', () => {
    const tree = createTree([{ key: 'file', textValue: 'ملف' }, { key: 'list', textValue: 'لائحة الأسعار' }, { key: 'tatweel', textValue: 'لـوحة' }], { now: () => 0 })
    expect(tree.key(tree.initial, { key: 'لا' }).state.focused).toBe('list')
    // Tashkeel and tatweel in the label do not get in the way: «لو» finds «لـوحة».
    expect(tree.key(tree.initial, { key: 'لو' }).state.focused).toBe('tatweel')
    for (const key of ['Dead', 'Process', 'Unidentified', 'F5', 'Tab', 'Escape', '']) {
      expect(tree.key(tree.initial, { key }).handled, key).toBe(false)
    }
  })

  test('TRE-24 seed 0x7ee1, 600 keystrokes: tree typeahead agrees with the typeahead engine fed the same stream', () => {
    const random = mulberry32(0x7ee1)
    const letters = ['ا', 'أ', 'ل', 'ص', 'ح', 'م', 'ع', 'ب', 'ـ', 'َ', 'x']
    const clock = { t: 0 }
    const tree = createTree(NODES, { now: () => clock.t, defaultExpanded: ['docs'] })
    const engine = createTypeahead({ now: () => clock.t })
    const keys = tree.rows(tree.initial).filter((row) => !row.disabled).map((row) => row.key)
    const textOf = (key: string) => tree.collection.get(key)?.textValue ?? ''
    let state = tree.initial
    for (let i = 0; i < 600; i++) {
      clock.t += random() < 0.2 ? 900 : Math.floor(random() * 300)
      const char = letters[Math.floor(random() * letters.length)]!
      const expected = engine.search(char, keys, textOf, state.focused)
      state = tree.key(state, { key: char }).state
      if (expected !== null) expect(state.focused).toBe(expected)
    }
    expect(state.typeahead.length).toBeLessThan(600)
  })
})

describe('tree — lazy children', () => {
  test('TRE-25 expanding a lazy branch marks it loading, emits one load effect and shows aria-busy data', () => {
    const tree = createTree(NODES)
    const result = tree.reduce(tree.initial, { type: 'expand', key: 'archive' })
    expect(result.effects).toEqual([{ type: 'load', key: 'archive' }])
    const row = tree.rows(result.state).find((r) => r.key === 'archive')!
    expect(row).toMatchObject({ branch: true, expanded: true, loadStatus: 'loading' })
    // Collapsing and expanding again while the request is in flight does not ask twice.
    const again = run(tree, [{ type: 'collapse', key: 'archive' }], result.state)
    expect(tree.reduce(again, { type: 'expand', key: 'archive' }).effects).toEqual([])
  })

  test('TRE-26 loadSucceeded with the new collection shows the children; an empty result turns the node into a leaf', () => {
    const tree = createTree(NODES)
    const loading = tree.reduce(tree.initial, { type: 'expand', key: 'archive' }).state
    const withKids = NODES.map((n) => (n.key === 'archive' ? { ...n, children: [{ key: 'old', textValue: 'قديم' }] } : n))
    const next = buildTreeCollection(withKids)
    const ctx: TreeContext = { ...tree.context, collection: next.collection }
    const loaded = treeReducer(loading, { type: 'loadSucceeded', key: 'archive' }, ctx).state
    expect(treeRows(loaded, ctx).map((r) => r.key)).toContain('old')
    expect(treeRows(loaded, ctx).find((r) => r.key === 'archive')!.loadStatus).toBe('loaded')

    const empty = tree.reduce(loading, { type: 'loadSucceeded', key: 'archive' }).state
    expect(tree.rows(empty).find((r) => r.key === 'archive')).toMatchObject({ branch: false, expanded: null })
  })

  test('TRE-27 loadFailed collapses the branch, marks it error, and expanding again retries', () => {
    const tree = createTree(NODES)
    const loading = tree.reduce(tree.initial, { type: 'expand', key: 'archive' }).state
    const failed = tree.reduce(loading, { type: 'loadFailed', key: 'archive' }).state
    expect(tree.rows(failed).find((r) => r.key === 'archive')).toMatchObject({ expanded: false, loadStatus: 'error' })
    expect(tree.reduce(failed, { type: 'expand', key: 'archive' }).effects).toEqual([{ type: 'load', key: 'archive' }])
    // A late or duplicate answer for a node that is not loading is ignored.
    expect(tree.reduce(failed, { type: 'loadSucceeded', key: 'archive' }).state).toBe(failed)
  })
})

describe('tree — rows, sync and data errors', () => {
  test('TRE-28 rows carry aria-level, posinset, setsize and exactly one tab stop', () => {
    const tree = createTree(NODES, { defaultExpanded: ['docs', 'invoices'] })
    const rows = tree.rows(tree.initial)
    expect(rows.find((r) => r.key === 'inv-2')).toMatchObject({ level: 3, posInSet: 2, setSize: 2, parent: 'invoices' })
    expect(rows.find((r) => r.key === 'contracts')).toMatchObject({ level: 2, posInSet: 2, setSize: 2 })
    expect(rows.find((r) => r.key === 'ibrahim')).toMatchObject({ level: 1, posInSet: 6, setSize: 6 })
    expect(rows.filter((r) => r.tabStop).map((r) => r.key)).toEqual(['docs'])
    const selected = run(tree, [{ type: 'selectOnly', key: 'ahmad' }])
    expect(tree.rows(selected).filter((r) => r.tabStop).map((r) => r.key)).toEqual(['ahmad'])
  })

  test('TRE-29 sync drops expanded, focused and selected keys that left the collection', () => {
    const tree = createTree(NODES, { defaultExpanded: ['docs'] })
    const state = run(tree, [{ type: 'focus', key: 'contracts' }, { type: 'selectOnly', key: 'contracts' }])
    const smaller = buildTreeCollection(NODES.filter((n) => n.key !== 'docs'))
    const ctx: TreeContext = { ...tree.context, collection: smaller.collection }
    const synced = treeReducer(state, { type: 'sync' }, ctx).state
    expect(synced.focused).toBeNull()
    expect(synced.expanded.size).toBe(0)
    expect((synced.selection.selected as ReadonlySet<string>).size).toBe(0)
    expect(treeReducer(synced, { type: 'sync' }, ctx).state).toBe(synced)
  })

  test('TRE-30 duplicate keys are a typed error from the collection engine, and inputs are never mutated', () => {
    expect(() => createTree([{ key: 'a', textValue: 'أ' }, { key: 'a', textValue: 'ب' }])).toThrowError(/Duplicate key/)
    const frozen = Object.freeze(NODES.map((n) => Object.freeze({ ...n })))
    const tree = createTree(frozen)
    const state = run(tree, [{ type: 'expandAll' }, { type: 'move', to: 'last' }, { type: 'collapseAll' }])
    expect(state.focused).toBe('ibrahim')
    expect(EMPTY_TREE.expanded.size).toBe(0)
    expect(EMPTY_TREE.focused).toBeNull()
  })

  test('TRE-31 seed 0x71ee, 800 random actions: focus is always a visible enabled row and rows match a naive walk', () => {
    const random = mulberry32(0x71ee)
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!
    const tree = createTree(NODES, { selectionMode: 'multiple', dir: random() < 0.5 ? 'rtl' : 'ltr' })
    const allKeys = tree.collection.keys()
    const naive = (expanded: ReadonlySet<string>): string[] => {
      const out: string[] = []
      const walk = (nodes: readonly TreeNode[]) => {
        for (const node of nodes) {
          out.push(node.key)
          if (node.children && expanded.has(node.key)) walk(node.children)
        }
      }
      walk(NODES)
      return out
    }
    const keyNames = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', ' ', '*', 'Enter']
    let state = tree.initial
    for (let i = 0; i < 800; i++) {
      const roll = random()
      if (roll < 0.6) state = tree.key(state, { key: pick(keyNames), shift: random() < 0.2 }).state
      else if (roll < 0.75) state = tree.reduce(state, { type: 'toggleExpanded', key: pick(allKeys) }).state
      else if (roll < 0.9) state = tree.reduce(state, { type: 'focus', key: pick(allKeys) }).state
      else state = tree.reduce(state, { type: pick(['collapseAll', 'expandAll'] as const) }).state

      const rows = tree.rows(state)
      expect(rows.map((r) => r.key)).toEqual(naive(state.expanded))
      if (state.focused !== null) {
        const row = rows.find((r) => r.key === state.focused)
        expect(row, `focused ${state.focused} must be visible at step ${i}`).toBeDefined()
        expect(row!.disabled).toBe(false)
      }
      expect(rows.filter((r) => r.tabStop)).toHaveLength(1)
      for (const key of state.selection.selected as ReadonlySet<string>) expect(key).not.toBe('locked')
    }
  })

  test('TRE-32 budget: 5,000 flat nodes, 200 ArrowDown presses in well under two seconds', () => {
    const nodes: TreeNode[] = Array.from({ length: 5000 }, (_, i) => ({ key: `n${i}`, textValue: `عنصر ${i}` }))
    const tree = createTree(nodes)
    const started = performance.now()
    let state = tree.initial
    for (let i = 0; i < 200; i++) state = tree.key(state, { key: 'ArrowDown' }).state
    expect(state.focused).toBe('n199')
    expect(performance.now() - started).toBeLessThan(2000)
  })
})
