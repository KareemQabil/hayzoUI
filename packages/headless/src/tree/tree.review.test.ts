/**
 * Adversarial tests added by the independent review of @hayzo/headless/tree.
 * Same conventions as tree.test.ts; IDs continue from TRE-33.
 */
import { describe, expect, test } from 'vitest'
import { createTree, type TreeNode, type TreeState } from './index'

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

/** Disabled branches that hold enabled rows: the shape the first suite does not have. */
const GUARDED: readonly TreeNode[] = [
  { key: 'open', textValue: 'مفتوح', children: [{ key: 'open-1', textValue: 'أول' }] },
  {
    key: 'vault',
    textValue: 'خزنة',
    disabled: true,
    children: [
      { key: 'vault-1', textValue: 'سند' },
      { key: 'inner', textValue: 'داخلي', disabled: true, children: [{ key: 'inner-1', textValue: 'عميق' }] },
    ],
  },
  { key: 'tail', textValue: 'ذيل' },
]

const focusedRow = (tree: ReturnType<typeof createTree>, state: TreeState) => tree.rows(state).find((row) => row.key === state.focused)

describe('tree — review: focus never stays on a hidden row', () => {
  test('TRE-34 collapsing a disabled branch that holds focus moves focus to the nearest enabled visible row and says so', () => {
    const tree = createTree(GUARDED, { defaultExpanded: ['vault', 'inner'] })
    const inside = tree.reduce(tree.initial, { type: 'focus', key: 'inner-1' }).state
    expect(inside.focused).toBe('inner-1')

    // «inner» is disabled and cannot take focus: the row above it that is still visible does.
    const closedInner = tree.reduce(inside, { type: 'collapse', key: 'inner' })
    expect(closedInner.state.focused).toBe('vault-1')
    expect(closedInner.effects).toEqual([{ type: 'focus', key: 'vault-1' }])

    // «vault» is disabled too, and nothing above it inside is left: focus goes up to «مفتوح».
    const closedVault = tree.reduce(inside, { type: 'collapse', key: 'vault' })
    expect(closedVault.state.focused).toBe('open')
    expect(closedVault.effects).toEqual([{ type: 'focus', key: 'open' }])
    expect(focusedRow(tree, closedVault.state)).toMatchObject({ key: 'open', tabStop: true, disabled: false })

    // Toggling it shut is the same transition.
    expect(tree.reduce(inside, { type: 'toggleExpanded', key: 'vault' }).state.focused).toBe('open')
  })

  test('TRE-35 collapseAll from inside a disabled root lands on an enabled root; with none above, on the next one below', () => {
    const tree = createTree(GUARDED, { defaultExpanded: ['open', 'vault', 'inner'] })
    const inside = tree.reduce(tree.initial, { type: 'focus', key: 'inner-1' }).state
    const all = tree.reduce(inside, { type: 'collapseAll' })
    expect(all.state.expanded.size).toBe(0)
    expect(all.state.focused).toBe('open')
    expect(all.effects).toEqual([{ type: 'focus', key: 'open' }])

    const first = createTree(
      [
        { key: 'vault', textValue: 'خزنة', disabled: true, children: [{ key: 'vault-1', textValue: 'سند' }] },
        { key: 'tail', textValue: 'ذيل' },
      ],
      { defaultExpanded: ['vault'] },
    )
    const below = first.reduce(first.reduce(first.initial, { type: 'focus', key: 'vault-1' }).state, { type: 'collapse', key: 'vault' })
    expect(below.state.focused).toBe('tail')
    expect(below.effects).toEqual([{ type: 'focus', key: 'tail' }])

    // Nothing enabled remains on screen: focus is cleared rather than left on a hidden row.
    const alone = createTree([{ key: 'vault', textValue: 'خزنة', disabled: true, children: [{ key: 'vault-1', textValue: 'سند' }] }], { defaultExpanded: ['vault'] })
    const cleared = alone.reduce(alone.reduce(alone.initial, { type: 'focus', key: 'vault-1' }).state, { type: 'collapseAll' })
    expect(cleared.state.focused).toBeNull()
    expect(alone.rows(cleared.state).filter((row) => row.tabStop)).toEqual([])
  })

  test('TRE-36 seed 0x71ef, 900 random actions on a tree with disabled branches: focus is null or a visible enabled row', () => {
    const random = mulberry32(0x71ef)
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!
    for (const dir of ['rtl', 'ltr'] as const) {
      const tree = createTree(GUARDED, { selectionMode: 'multiple', dir, selectionFollowsFocus: false })
      const allKeys = tree.collection.keys()
      const keyNames = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', ' ', '*', 'Enter', 'س', 'ع']
      let state = tree.initial
      for (let i = 0; i < 450; i++) {
        const roll = random()
        const before = state
        let effects
        if (roll < 0.45) ({ state, effects } = tree.key(state, { key: pick(keyNames), shift: random() < 0.2 }))
        else if (roll < 0.7) ({ state, effects } = tree.reduce(state, { type: pick(['toggleExpanded', 'expand', 'collapse'] as const), key: pick(allKeys) }))
        else if (roll < 0.88) ({ state, effects } = tree.reduce(state, { type: 'focus', key: pick(allKeys) }))
        else ({ state, effects } = tree.reduce(state, { type: pick(['collapseAll', 'expandAll'] as const) }))

        const rows = tree.rows(state)
        if (state.focused !== null) {
          const row = rows.find((r) => r.key === state.focused)
          expect(row, `${dir} step ${i}: focused ${state.focused} must be visible`).toBeDefined()
          expect(row!.disabled).toBe(false)
        }
        // Whenever the focused key changes to a row, the binding is told to move DOM focus there.
        if (state.focused !== before.focused && state.focused !== null) {
          expect(effects).toContainEqual({ type: 'focus', key: state.focused })
        }
        expect(rows.filter((r) => r.tabStop)).toHaveLength(1)
        expect(rows.find((r) => r.tabStop)!.disabled).toBe(false)
        for (const key of state.selection.selected as ReadonlySet<string>) expect(['vault', 'inner']).not.toContain(key)
      }
    }
  })
})

describe('tree — review: Arabic text in typeahead', () => {
  const NAMES: readonly TreeNode[] = [
    { key: 'basem', textValue: 'بَـــاسِم' }, // tashkeel and tatweel
    { key: 'rtl-mark', textValue: '\u200fمُحَمَّد' }, // a leading RLM, as labels built for mixed-direction rows have
    { key: 'isolate', textValue: '\u2068سارة\u2069' }, // wrapped in FSI … PDI
    { key: 'number', textValue: '١٢٣ رقم' },
    { key: 'omar', textValue: 'عُمَر' },
    { key: 'ola', textValue: 'عُلا' },
    { key: 'emoji', textValue: '😀 وجه' },
    { key: 'amna', textValue: 'آمنة' },
  ]

  test('TRE-37 a label that starts with an invisible bidi mark or isolate is still found by its first letter', () => {
    const tree = createTree(NAMES)
    expect(tree.key(tree.initial, { key: 'م' }).state.focused).toBe('rtl-mark')
    expect(tree.key(tree.initial, { key: 'س' }).state.focused).toBe('isolate')
    // Tashkeel and tatweel in the label do not get in the way either.
    expect(tree.key(tree.initial, { key: 'ب' }).state.focused).toBe('basem')
    expect(tree.key(tree.initial, { key: 'ا' }).state.focused).toBe('amna') // آ folds to ا
    expect(tree.key(tree.initial, { key: 'أ' }).state.focused).toBe('amna')
  })

  test('TRE-38 a direction mark typed from the keyboard is not search text: the key is not ours and nothing moves', () => {
    const tree = createTree(NAMES, { now: () => 0 })
    for (const key of ['\u200f', '\u200e', '\u061c', '\u2067', '\u2069', '\u200f\u200f']) {
      const result = tree.key(tree.initial, { key })
      expect(result.handled, key.codePointAt(0)!.toString(16)).toBe(false)
      expect(result.state).toBe(tree.initial)
      expect(result.effects).toEqual([])
    }
    // Dispatched directly it still cannot match the label that begins with that very mark.
    expect(tree.reduce(tree.initial, { type: 'typeahead', char: '\u200f' }).state.focused).toBeNull()
  })

  test('TRE-39 digits match across numeral systems, and a key outside the BMP is one text key', () => {
    const tree = createTree(NAMES)
    for (const digit of ['1', '١', '۱']) expect(tree.key(tree.initial, { key: digit }).state.focused, digit).toBe('number')
    const emoji = tree.key(tree.initial, { key: '😀' })
    expect(emoji.handled).toBe(true)
    expect(emoji.state.focused).toBe('emoji')
    // Named keys stay out, whatever their length; a lone accented letter is text.
    for (const key of ['Dead', 'Process', 'Unidentified', 'F12', 'Escape', 'Tab', 'CapsLock', '']) {
      expect(tree.key(tree.initial, { key }).handled, key).toBe(false)
    }
    expect(tree.key(tree.initial, { key: 'é' }).handled).toBe(true)
  })

  test('TRE-40 a repeated letter cycles through the rows that start with it, in RTL and LTR alike', () => {
    for (const dir of ['rtl', 'ltr'] as const) {
      let t = 0
      const tree = createTree(NAMES, { dir, now: () => t })
      let state = tree.initial
      const seen: (string | null)[] = []
      for (let i = 0; i < 3; i++) {
        t += 100
        state = tree.key(state, { key: 'ع' }).state
        seen.push(state.focused)
      }
      expect(seen, dir).toEqual(['omar', 'ola', 'omar'])
      t += 100
      // «عل» after a pause is a prefix: only «عُلا» starts with it, tashkeel ignored.
      t += 1000
      state = tree.key(state, { key: 'ع' }).state
      t += 100
      state = tree.key(state, { key: 'ل' }).state
      expect(state.focused).toBe('ola')
    }
  })
})

describe('tree — review: extremes and repetition', () => {
  test('TRE-41 an empty tree answers every key and action without throwing or inventing a row', () => {
    const tree = createTree([])
    expect(tree.rows(tree.initial)).toEqual([])
    for (const key of ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'ا', '*', ' ', 'Enter']) {
      const result = tree.key(tree.initial, { key })
      expect(result.state, key).toBe(tree.initial)
      expect(result.effects).toEqual([])
    }
    for (const type of ['expandAll', 'collapseAll', 'sync', 'blur', 'selectAllVisible', 'clearSelection', 'into', 'out'] as const) {
      expect(tree.reduce(tree.initial, { type }).state, type).toBe(tree.initial)
    }
    expect(tree.reduce(tree.initial, { type: 'focus', key: 'ghost' }).state).toBe(tree.initial)
    expect(tree.reduce(tree.initial, { type: 'activate', key: 'ghost' })).toEqual({ state: tree.initial, effects: [] })
  })

  test('TRE-42 a chain 2,000 levels deep expands, walks to the bottom and collapses without overflowing the stack', () => {
    let node: TreeNode = { key: 'k0', textValue: 'ورقة' }
    for (let i = 1; i < 2000; i++) node = { key: `k${i}`, textValue: `فرع ${i}`, children: [node] }
    const tree = createTree([node])
    let state = tree.reduce(tree.initial, { type: 'expandAll' }).state
    const rows = tree.rows(state)
    expect(rows).toHaveLength(2000)
    expect(rows.at(-1)).toMatchObject({ key: 'k0', level: 2000, posInSet: 1, setSize: 1, branch: false, expanded: null })
    state = tree.key(state, { key: 'End' }).state
    expect(state.focused).toBe('k0')
    const collapsed = tree.reduce(state, { type: 'collapseAll' })
    expect(collapsed.state.focused).toBe('k1999')
    expect(tree.rows(collapsed.state)).toHaveLength(1)
  })

  test('TRE-43 expanding, collapsing, focusing or syncing twice is the same as once: the second call returns the same state', () => {
    const tree = createTree(GUARDED, { selectionMode: 'multiple' })
    const steps = [
      { type: 'expandAll' },
      { type: 'expand', key: 'open' },
      { type: 'focus', key: 'open-1' },
      { type: 'selectOnly', key: 'open-1' },
      { type: 'selectAllVisible' },
      { type: 'sync' },
      { type: 'collapse', key: 'open' },
      { type: 'collapseAll' },
      { type: 'clearSelection' },
      { type: 'blur' },
    ] as const
    let state = tree.initial
    for (const action of steps) {
      const once = tree.reduce(state, action)
      const twice = tree.reduce(once.state, action)
      expect(twice.state, action.type).toBe(once.state)
      expect(twice.effects).toEqual([])
      state = once.state
    }
  })
})

describe('tree — review: sync after the data changed', () => {
  test('TRE-44 sync drops a focus whose row became disabled or is no longer on screen, and keeps one that is still there', () => {
    const before = createTree(
      [
        { key: 'a', textValue: 'ألف', children: [{ key: 'a1', textValue: 'ألف ١' }] },
        { key: 'b', textValue: 'باء', children: [{ key: 'b1', textValue: 'باء ١' }] },
      ],
      { defaultExpanded: ['a'] },
    )
    const focused = before.reduce(before.initial, { type: 'focus', key: 'a1' }).state

    // Same shape: nothing to repair, same state object.
    expect(before.reduce(focused, { type: 'sync' }).state).toBe(focused)

    // «a1» is now disabled.
    const disabled = createTree([{ key: 'a', textValue: 'ألف', children: [{ key: 'a1', textValue: 'ألف ١', disabled: true }] }])
    expect(disabled.reduce(focused, { type: 'sync' }).state.focused).toBeNull()

    // «a1» moved under «b», which is collapsed: it exists but is not on screen.
    const moved = createTree([
      { key: 'a', textValue: 'ألف' },
      { key: 'b', textValue: 'باء', children: [{ key: 'a1', textValue: 'ألف ١' }, { key: 'b1', textValue: 'باء ١' }] },
    ])
    const synced = moved.reduce(focused, { type: 'sync' }).state
    expect(synced.focused).toBeNull()
    expect(moved.rows(synced).filter((row) => row.tabStop).map((row) => row.key)).toEqual(['a'])

    // «a1» moved to the root: still visible, focus stays.
    const lifted = createTree([{ key: 'a', textValue: 'ألف' }, { key: 'a1', textValue: 'ألف ١' }])
    expect(lifted.reduce(focused, { type: 'sync' }).state.focused).toBe('a1')
  })
})
