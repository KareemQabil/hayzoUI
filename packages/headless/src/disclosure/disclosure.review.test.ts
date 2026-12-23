/**
 * Adversarial tests added by the independent review of @hayzo/headless/disclosure.
 * Same conventions as disclosure.test.ts; IDs continue from DSC-25.
 */
import { describe, expect, test } from 'vitest'
import {
  NO_PANELS,
  disclosureItems,
  disclosureKeyTarget,
  disclosureReducer,
  initialTabs,
  rovingTargetIndex,
  rovingTargetKey,
  tabItems,
  tabsKey,
  tabsReducer,
  toggleDisclosure,
  type DisclosureAction,
  type TabsOptions,
  type TabsState,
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

const KEYS = ['a', 'b', 'c', 'd']

describe('disclosure — review: starting from nowhere', () => {
  test('DSC-26 with no current key, "prev" starts at the last enabled item and "next" at the first, wrapping or not', () => {
    for (const wrap of [true, false]) {
      expect(rovingTargetKey(KEYS, undefined, null, 'prev', wrap)).toBe('d')
      expect(rovingTargetKey(KEYS, undefined, null, 'next', wrap)).toBe('a')
      expect(rovingTargetKey(KEYS, ['d', 'a'], null, 'prev', wrap)).toBe('c')
      expect(rovingTargetKey(KEYS, ['d', 'a'], null, 'next', wrap)).toBe('b')
      // A key that is not in the list is no position either.
      expect(rovingTargetKey(KEYS, undefined, 'gone', 'prev', wrap)).toBe('d')
      expect(rovingTargetKey(KEYS, undefined, 'gone', 'next', wrap)).toBe('a')
      expect(rovingTargetKey(KEYS, KEYS, null, 'prev', wrap)).toBeNull()
      expect(rovingTargetKey([], undefined, null, 'prev', wrap)).toBeNull()
    }
    // Header keys of an accordion that has no focused header yet.
    expect(disclosureKeyTarget({ key: 'ArrowUp' }, KEYS, null)).toBe('d')
    expect(disclosureKeyTarget({ key: 'ArrowDown' }, KEYS, null)).toBe('a')
    expect(disclosureKeyTarget({ key: 'ArrowUp' }, KEYS, 'gone', { disabled: ['d'] })).toBe('c')
    // From a real position nothing changed: prev of the first wraps to the last.
    expect(rovingTargetKey(KEYS, undefined, 'a', 'prev')).toBe('d')
    expect(rovingTargetKey(KEYS, undefined, 'a', 'prev', false)).toBe('a')
    // The index function stays the reference copy of roving.ts (DSC-15), including its -1 behaviour.
    expect(rovingTargetIndex([false, false, false, false], -1, 'next')).toBe(0)
  })

  test('DSC-27 a focused tab that left the list is no origin: arrows start from the selected tab, in RTL and LTR', () => {
    const stale: TabsState = { selected: 'b', focused: 'gone' }
    const rtl = tabsKey(stale, { key: 'ArrowLeft' }, { keys: KEYS }) // RTL: left = next
    expect(rtl.state).toEqual({ selected: 'c', focused: 'c' })
    expect(rtl.effects).toEqual([{ type: 'focus', key: 'c' }, { type: 'select', key: 'c' }])
    expect(tabsKey(stale, { key: 'ArrowRight' }, { keys: KEYS }).state).toEqual({ selected: 'a', focused: 'a' })
    expect(tabsKey(stale, { key: 'ArrowRight' }, { keys: KEYS, dir: 'ltr' }).state).toEqual({ selected: 'c', focused: 'c' })
    // Neither key is usable: previous lands on the last tab, next on the first.
    const lost: TabsState = { selected: 'x', focused: 'y' }
    expect(tabsReducer(lost, { type: 'move', move: 'prev' }, { keys: KEYS }).state.focused).toBe('d')
    expect(tabsReducer(lost, { type: 'move', move: 'next' }, { keys: KEYS }).state.focused).toBe('a')
  })

  test('DSC-28 no tabs, or only disabled tabs: selection is null, keys are handled without effect, items stay consistent', () => {
    for (const options of [{ keys: [] as string[] }, { keys: KEYS, disabled: KEYS }] satisfies TabsOptions[]) {
      const state = initialTabs(options, 'b')
      expect(state).toEqual({ selected: null, focused: null })
      for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
        const result = tabsKey(state, { key }, options)
        expect(result.state).toBe(state)
        expect(result.effects).toEqual([])
      }
      expect(tabsKey(state, { key: 'Enter' }, options).handled).toBe(false)
      expect(tabsReducer(state, { type: 'sync' }, options).state).toBe(state)
      expect(tabItems(state, options).filter((item) => item.tabStop)).toEqual([])
    }
  })
})

describe('disclosure — review: symmetry, odd keys and repetition', () => {
  test('DSC-29 seed 0x7ab6, 800 presses: an RTL tab list and an LTR one fed the mirrored arrows stay in identical states', () => {
    const random = mulberry32(0x7ab6)
    const mirror: Record<string, string> = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }
    const pool = ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'Enter', ' ']
    for (const activation of ['automatic', 'manual'] as const) {
      for (const orientation of ['horizontal', 'vertical'] as const) {
        const keys = ['t1', 't2', 't3', 't4', 't5', 't6']
        const base = { keys, disabled: ['t3'], activation, orientation, wrap: random() < 0.5 }
        let rtl = initialTabs(base)
        let ltr = initialTabs(base)
        for (let i = 0; i < 100; i++) {
          const key = pool[Math.floor(random() * pool.length)]!
          const a = tabsKey(rtl, { key }, { ...base, dir: 'rtl' })
          const b = tabsKey(ltr, { key: mirror[key] ?? key }, { ...base, dir: 'ltr' })
          expect(a.state, `${activation} ${orientation} ${key}`).toEqual(b.state)
          expect(a.effects).toEqual(b.effects)
          expect(a.handled).toBe(b.handled)
          rtl = a.state
          ltr = b.state
          // Never on a disabled tab, whatever was pressed.
          expect(rtl.selected).not.toBe('t3')
          expect(rtl.focused).not.toBe('t3')
        }
      }
    }
  })

  test('DSC-30 panel and tab keys are opaque strings: empty, "__proto__", Arabic with tashkeel, emoji and look-alikes stay distinct', () => {
    const keys = ['', '__proto__', 'constructor', 'عَلَم', 'علم', 'عـلم', '١', '1', '👨‍👩‍👧', 'a\u200fb']
    let open: readonly string[] = NO_PANELS
    for (const key of keys) open = disclosureReducer(open, { type: 'open', key }, { multiple: true })
    expect(open).toEqual(keys)
    expect(disclosureItems(open, keys).every((item) => item.open)).toBe(true)
    // «عَلَم» with tashkeel, without, and with tatweel are three panels: keys are never normalised.
    open = disclosureReducer(open, { type: 'close', key: 'علم' }, { multiple: true })
    expect(open).toContain('عَلَم')
    expect(open).toContain('عـلم')
    expect(open).not.toContain('علم')
    open = disclosureReducer(open, { type: 'close', key: '1' }, { multiple: true, disabled: ['1'] })
    expect(open).toContain('1')

    let tabs = initialTabs({ keys }, '__proto__')
    expect(tabs.selected).toBe('__proto__')
    tabs = tabsKey(tabs, { key: 'ArrowLeft' }, { keys }).state
    expect(tabs).toEqual({ selected: 'constructor', focused: 'constructor' })
    tabs = tabsKey(tabs, { key: 'Home' }, { keys }).state
    expect(tabs.selected).toBe('')
    expect(tabItems(tabs, { keys }).filter((item) => item.tabStop).map((item) => item.key)).toEqual([''])
  })

  test('DSC-31 doing the same thing twice changes nothing the second time and returns the same array', () => {
    const random = mulberry32(0xacc1)
    const keys = ['p1', 'p2', 'p3', 'p4', 'p5']
    for (let i = 0; i < 400; i++) {
      const options = { multiple: random() < 0.5, collapsible: random() < 0.5, disabled: random() < 0.3 ? ['p2'] : [] }
      const open = keys.filter(() => random() < 0.4).slice(0, options.multiple ? 5 : 1)
      const key = keys[Math.floor(random() * keys.length)]!
      const actions: DisclosureAction[] = [
        { type: 'open', key },
        { type: 'close', key },
        { type: 'set', keys: keys.filter(() => random() < 0.5) },
        { type: 'openAll', keys },
        { type: 'closeAll' },
      ]
      const action = actions[Math.floor(random() * actions.length)]!
      const once = disclosureReducer(open, action, options)
      expect(disclosureReducer(once, action, options), JSON.stringify({ open, action, options })).toBe(once)
      expect(new Set(once).size).toBe(once.length)
    }
    // Toggling twice comes back to the same content when the group is collapsible.
    const start = ['p1']
    expect(toggleDisclosure(toggleDisclosure(start, 'p1'), 'p1')).toEqual(start)
    // ... and a non-collapsible group refuses the first toggle outright.
    expect(toggleDisclosure(start, 'p1', { collapsible: false })).toBe(start)
  })

  test('DSC-32 a one-shot iterable of disabled keys (a generator) is honoured, and inputs are never mutated', () => {
    function* off(): Generator<string> {
      yield 'b'
    }
    const open = Object.freeze(['a']) as readonly string[]
    expect(disclosureReducer(open, { type: 'open', key: 'b' }, { multiple: true, disabled: off() })).toBe(open)
    expect(disclosureItems(open, KEYS, { disabled: off() }).map((item) => item.disabled)).toEqual([false, true, false, false])
    expect(disclosureKeyTarget({ key: 'ArrowDown' }, KEYS, 'a', { disabled: off() })).toBe('c')
    const frozenKeys = Object.freeze([...KEYS]) as readonly string[]
    const state = Object.freeze(initialTabs({ keys: frozenKeys, disabled: off() }, 'b'))
    expect(state.selected).toBe('a')
    expect(tabsKey(state, { key: 'End' }, { keys: frozenKeys, disabled: new Set(['d']) }).state.selected).toBe('c')
  })
})
