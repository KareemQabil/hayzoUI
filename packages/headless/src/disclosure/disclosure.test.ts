import { describe, expect, test } from 'vitest'
import { listKeyAction } from '../keyboard/index'
import {
  NO_PANELS,
  disclosureItems,
  disclosureKeyTarget,
  disclosureReducer,
  initialTabs,
  rovingMove,
  rovingTargetIndex,
  rovingTargetKey,
  tabItems,
  tabsKey,
  tabsReducer,
  toggleDisclosure,
  type DisclosureAction,
  type RovingMove,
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

/**
 * Reference model: the algorithm of packages/react/src/behavior/roving.ts as it stood on 2026-12-23, copied here
 * because a headless test may not import from the React package. If that file changes, this copy must follow.
 */
function referenceRovingTargetIndex(disabled: readonly boolean[], current: number, move: RovingMove, wrap = true): number {
  const n = disabled.length
  const enabled = (i: number) => i >= 0 && i < n && !disabled[i]
  if (move === 'first' || move === 'last') {
    const order = [...Array(n).keys()]
    if (move === 'last') order.reverse()
    return order.find(enabled) ?? -1
  }
  const step = move === 'next' ? 1 : -1
  for (let k = 1; k <= n; k++) {
    let i = current + step * k
    if (wrap) i = ((i % n) + n) % n
    else if (i < 0 || i >= n) break
    if (enabled(i)) return i
  }
  return enabled(current) ? current : referenceRovingTargetIndex(disabled, current, move === 'next' ? 'first' : 'last', wrap)
}

describe('disclosure — smallest usage', () => {
  test('DSC-01 the README snippet: one call toggles a panel, one call handles a tab key (RTL by default)', () => {
    expect(toggleDisclosure([], 'shipping')).toEqual(['shipping']) // one panel open at a time
    expect(toggleDisclosure(['shipping'], 'returns')).toEqual(['returns'])

    const next = tabsKey({ selected: 'a', focused: 'a' }, { key: 'ArrowLeft' }, { keys: ['a', 'b', 'c'] })
    expect(next.state).toEqual({ selected: 'b', focused: 'b' }) // RTL: ArrowLeft is the next tab
  })
})

describe('disclosure — accordion', () => {
  test('DSC-02 single (default): opening a panel closes the other, toggling the open one closes it', () => {
    let open: readonly string[] = NO_PANELS
    open = toggleDisclosure(open, 'a')
    open = toggleDisclosure(open, 'b')
    expect(open).toEqual(['b'])
    expect(toggleDisclosure(open, 'b')).toEqual([])
  })

  test('DSC-03 multiple: panels open independently, in opening order', () => {
    const options = { multiple: true }
    let open: readonly string[] = []
    for (const key of ['c', 'a', 'b', 'a']) open = toggleDisclosure(open, key, options)
    expect(open).toEqual(['c', 'b'])
  })

  test('DSC-04 collapsible false: the last open panel cannot be closed, but it can be replaced', () => {
    const single = { collapsible: false }
    const open = ['a'] as const
    expect(toggleDisclosure(open, 'a', single)).toBe(open)
    expect(toggleDisclosure(open, 'b', single)).toEqual(['b'])
    const many = { collapsible: false, multiple: true }
    const two = toggleDisclosure(['a'], 'b', many)
    expect(toggleDisclosure(two, 'a', many)).toEqual(['b'])
    expect(toggleDisclosure(['b'], 'b', many)).toEqual(['b'])
    expect(disclosureReducer(['a', 'b'], { type: 'closeAll' }, many)).toEqual(['a'])
  })

  test('DSC-05 a disabled panel can be neither opened nor closed by the user, and blocks replacement in single mode', () => {
    const options = { disabled: ['locked'] }
    const closed: readonly string[] = []
    expect(toggleDisclosure(closed, 'locked', options)).toBe(closed)
    const open = ['locked'] as const
    expect(toggleDisclosure(open, 'locked', options)).toBe(open)
    expect(toggleDisclosure(open, 'other', options)).toBe(open)
    expect(disclosureReducer(['locked', 'x'], { type: 'closeAll' }, { multiple: true, disabled: new Set(['locked']) })).toEqual(['locked'])
  })

  test('DSC-06 actions that change nothing return the same array', () => {
    const open = ['a'] as const
    expect(disclosureReducer(open, { type: 'open', key: 'a' })).toBe(open)
    expect(disclosureReducer(open, { type: 'close', key: 'zzz' })).toBe(open)
    expect(disclosureReducer(open, { type: 'set', keys: ['a'] })).toBe(open)
    expect(disclosureReducer(open, { type: 'openAll', keys: ['b', 'c'] })).toBe(open) // single mode: not applicable
    expect(disclosureReducer(NO_PANELS, { type: 'closeAll' })).toBe(NO_PANELS)
  })

  test('DSC-07 set is programmatic: de-duplicated, cut to one key in single mode, not stopped by disabled', () => {
    expect(disclosureReducer([], { type: 'set', keys: ['b', 'a', 'b'] }, { multiple: true })).toEqual(['b', 'a'])
    expect(disclosureReducer([], { type: 'set', keys: ['b', 'a'] })).toEqual(['b'])
    expect(disclosureReducer([], { type: 'set', keys: ['locked'] }, { disabled: ['locked'] })).toEqual(['locked'])
    expect(disclosureReducer(['a'], { type: 'openAll', keys: ['a', 'b', 'locked', 'b'] }, { multiple: true, disabled: ['locked'] })).toEqual(['a', 'b'])
  })

  test('DSC-08 items give aria-expanded data and mark the locked header of a non-collapsible group', () => {
    const keys = ['a', 'b', 'c']
    expect(disclosureItems(['b'], keys, { collapsible: false, disabled: ['c'] })).toEqual([
      { key: 'a', open: false, disabled: false, locked: false },
      { key: 'b', open: true, disabled: false, locked: true },
      { key: 'c', open: false, disabled: true, locked: false },
    ])
    expect(disclosureItems(['b'], keys).every((item) => !item.locked)).toBe(true)
  })

  test('DSC-09 header keys: ArrowDown / ArrowUp / Home / End wrap and skip disabled; horizontal arrows are not ours in either direction', () => {
    const keys = ['a', 'b', 'c', 'd']
    const options = { disabled: ['c'] }
    expect(disclosureKeyTarget({ key: 'ArrowDown' }, keys, 'b', options)).toBe('d')
    expect(disclosureKeyTarget({ key: 'ArrowDown' }, keys, 'd', options)).toBe('a')
    expect(disclosureKeyTarget({ key: 'ArrowUp' }, keys, 'a', options)).toBe('d')
    expect(disclosureKeyTarget({ key: 'Home' }, keys, 'd', options)).toBe('a')
    expect(disclosureKeyTarget({ key: 'End' }, keys, 'a', options)).toBe('d')
    expect(disclosureKeyTarget({ key: 'ArrowLeft' }, keys, 'a', options)).toBeNull()
    expect(disclosureKeyTarget({ key: 'ArrowRight' }, keys, 'a', options)).toBeNull()
    expect(disclosureKeyTarget({ key: 'ArrowDown', alt: true }, keys, 'a', options)).toBeNull()
  })

  test('DSC-10 seed 0xacc0, 800 random actions: open keys stay unique and obey single / collapsible / disabled', () => {
    const random = mulberry32(0xacc0)
    const keys = ['a', 'b', 'c', 'd', 'e']
    for (let round = 0; round < 40; round++) {
      const multiple = random() < 0.5
      const collapsible = random() < 0.5
      const disabled = new Set(keys.filter(() => random() < 0.2))
      const options = { multiple, collapsible, disabled }
      let open: readonly string[] = []
      for (let step = 0; step < 20; step++) {
        const key = keys[Math.floor(random() * keys.length)]!
        const type = (['toggle', 'open', 'close', 'closeAll'] as const)[Math.floor(random() * 4)]!
        const action: DisclosureAction = type === 'closeAll' ? { type } : { type, key }
        const before = open
        open = disclosureReducer(open, action, options)
        const where = `multiple=${multiple} collapsible=${collapsible} ${type} ${key} from [${before.join(',')}]`
        expect(new Set(open).size, where).toBe(open.length)
        if (!multiple) expect(open.length, where).toBeLessThanOrEqual(1)
        if (!collapsible && before.length > 0) expect(open.length, where).toBeGreaterThan(0)
        for (const k of disabled) expect(open.includes(k), where).toBe(false) // nothing started open
        // Naive model for toggle in multiple + collapsible mode: plain set membership flip.
        if (type === 'toggle' && multiple && collapsible && !disabled.has(key)) {
          expect(open.includes(key), where).toBe(!before.includes(key))
        }
      }
    }
  })
})

describe('disclosure — roving, compatible with behavior/roving.ts', () => {
  test('DSC-11 horizontal: ArrowRight is next in LTR and previous in RTL; ArrowLeft the reverse; vertical arrows are ignored', () => {
    expect(rovingMove('ArrowRight', { orientation: 'horizontal', dir: 'ltr' })).toBe('next')
    expect(rovingMove('ArrowLeft', { orientation: 'horizontal', dir: 'ltr' })).toBe('prev')
    expect(rovingMove('ArrowRight', { orientation: 'horizontal', dir: 'rtl' })).toBe('prev')
    expect(rovingMove('ArrowLeft', { orientation: 'horizontal', dir: 'rtl' })).toBe('next')
    expect(rovingMove('ArrowDown', { orientation: 'horizontal', dir: 'rtl' })).toBeNull()
    expect(rovingMove('ArrowUp', { orientation: 'horizontal', dir: 'ltr' })).toBeNull()
  })

  test('DSC-12 vertical: ArrowDown / ArrowUp in both directions; horizontal arrows are ignored; Home / End never mirror', () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      expect(rovingMove('ArrowDown', { orientation: 'vertical', dir })).toBe('next')
      expect(rovingMove('ArrowUp', { orientation: 'vertical', dir })).toBe('prev')
      expect(rovingMove('ArrowLeft', { orientation: 'vertical', dir })).toBeNull()
      expect(rovingMove('ArrowRight', { orientation: 'vertical', dir })).toBeNull()
      for (const orientation of ['horizontal', 'vertical'] as const) {
        expect(rovingMove('Home', { orientation, dir })).toBe('first')
        expect(rovingMove('End', { orientation, dir })).toBe('last')
        expect(rovingMove('Tab', { orientation, dir })).toBeNull()
      }
    }
  })

  test('DSC-13 for unmodified arrows and Home / End, rovingMove agrees with the keyboard engine’s listKeyAction', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'a', 'Enter']) {
      for (const orientation of ['horizontal', 'vertical'] as const) {
        for (const dir of ['ltr', 'rtl'] as const) {
          expect(rovingMove(key, { orientation, dir }), `${key} ${orientation} ${dir}`).toBe(listKeyAction({ key }, { orientation, dir }))
        }
      }
    }
  })

  test('DSC-14 target index: wraps by default, skips disabled, and reports -1 when nothing is enabled', () => {
    const disabled = [false, true, false, false]
    expect(rovingTargetIndex(disabled, 0, 'next')).toBe(2)
    expect(rovingTargetIndex(disabled, 3, 'next')).toBe(0)
    expect(rovingTargetIndex(disabled, 0, 'prev')).toBe(3)
    expect(rovingTargetIndex(disabled, 3, 'next', false)).toBe(3)
    expect(rovingTargetIndex(disabled, -1, 'next')).toBe(0)
    expect(rovingTargetIndex([true, false, true], 0, 'first')).toBe(1)
    expect(rovingTargetIndex([true, true], 0, 'next')).toBe(-1)
    expect(rovingTargetIndex([], -1, 'first')).toBe(-1)
    expect(rovingTargetKey(['a', 'b', 'c'], ['b'], 'a', 'next')).toBe('c')
    expect(rovingTargetKey(['a', 'b'], ['a', 'b'], null, 'first')).toBeNull()
  })

  test('DSC-15 seed 0x0f0c, 2000 cases: rovingTargetIndex equals the reference copy of roving.ts', () => {
    const random = mulberry32(0x0f0c)
    const moves: RovingMove[] = ['next', 'prev', 'first', 'last']
    for (let i = 0; i < 2000; i++) {
      const n = Math.floor(random() * 8)
      const disabled = Array.from({ length: n }, () => random() < 0.35)
      const current = Math.floor(random() * (n + 3)) - 2 // also -2, -1 and past the end
      const move = moves[Math.floor(random() * 4)]!
      const wrap = random() < 0.5
      expect(rovingTargetIndex(disabled, current, move, wrap), `[${disabled.join(',')}] from ${current} ${move} wrap=${wrap}`).toBe(
        referenceRovingTargetIndex(disabled, current, move, wrap),
      )
    }
  })
})

describe('disclosure — tabs', () => {
  const keys = ['overview', 'invoices', 'settings', 'audit']
  const base: TabsOptions = { keys, disabled: ['settings'] }
  const press = (state: TabsState, key: string, options: TabsOptions = base) => tabsKey(state, { key }, options)

  test('DSC-16 the initial tab is the requested one when usable, otherwise the first enabled tab', () => {
    expect(initialTabs(base)).toEqual({ selected: 'overview', focused: null })
    expect(initialTabs(base, 'audit').selected).toBe('audit')
    expect(initialTabs(base, 'settings').selected).toBe('overview') // disabled
    expect(initialTabs(base, 'nope').selected).toBe('overview')
    expect(initialTabs({ keys: ['x'], disabled: ['x'] }).selected).toBeNull()
  })

  test('DSC-17 automatic activation, RTL: ArrowLeft focuses and selects the next enabled tab, with both effects', () => {
    const start: TabsState = { selected: 'invoices', focused: 'invoices' }
    const moved = press(start, 'ArrowLeft')
    expect(moved.state).toEqual({ selected: 'audit', focused: 'audit' }) // «settings» is disabled
    expect(moved.effects).toEqual([{ type: 'focus', key: 'audit' }, { type: 'select', key: 'audit' }])
    expect(moved.handled).toBe(true)
    expect(press(start, 'ArrowRight').state.selected).toBe('overview')
  })

  test('DSC-18 LTR mirrors the arrows; Home and End mean first and last in both directions; wrap is on by default', () => {
    const ltr: TabsOptions = { ...base, dir: 'ltr' }
    const start: TabsState = { selected: 'invoices', focused: 'invoices' }
    expect(press(start, 'ArrowRight', ltr).state.selected).toBe('audit')
    expect(press(start, 'ArrowLeft', ltr).state.selected).toBe('overview')
    for (const options of [base, ltr]) {
      expect(press(start, 'Home', options).state.selected).toBe('overview')
      expect(press(start, 'End', options).state.selected).toBe('audit')
    }
    const last: TabsState = { selected: 'audit', focused: 'audit' }
    expect(press(last, 'ArrowLeft').state.selected).toBe('overview') // wraps
    const still = press(last, 'ArrowLeft', { ...base, wrap: false })
    expect(still.state).toBe(last)
    expect(still.handled).toBe(true)
  })

  test('DSC-19 manual activation: arrows move focus only; Enter or Space selects the focused tab', () => {
    const manual: TabsOptions = { ...base, activation: 'manual' }
    const start: TabsState = { selected: 'overview', focused: 'overview' }
    const moved = press(start, 'ArrowLeft', manual)
    expect(moved.state).toEqual({ selected: 'overview', focused: 'invoices' })
    expect(moved.effects).toEqual([{ type: 'focus', key: 'invoices' }])
    const entered = press(moved.state, 'Enter', manual)
    expect(entered.state.selected).toBe('invoices')
    expect(entered.effects).toEqual([{ type: 'select', key: 'invoices' }])
    expect(press(moved.state, ' ', manual).state.selected).toBe('invoices')
  })

  test('DSC-20 vertical tabs use ArrowDown / ArrowUp and ignore the horizontal arrows', () => {
    const vertical: TabsOptions = { ...base, orientation: 'vertical' }
    const start: TabsState = { selected: 'overview', focused: 'overview' }
    expect(press(start, 'ArrowDown', vertical).state.selected).toBe('invoices')
    expect(press(start, 'ArrowUp', vertical).state.selected).toBe('audit')
    const ignored = press(start, 'ArrowLeft', vertical)
    expect(ignored.handled).toBe(false)
    expect(ignored.state).toBe(start)
  })

  test('DSC-21 keys with Alt, Ctrl or Meta and unrelated keys are not ours and change nothing', () => {
    const start: TabsState = { selected: 'overview', focused: 'overview' }
    for (const key of [{ key: 'ArrowLeft', alt: true }, { key: 'ArrowLeft', ctrl: true }, { key: 'Home', meta: true }, { key: 'x' }, { key: 'Tab' }]) {
      const result = tabsKey(start, key, base)
      expect(result.handled).toBe(false)
      expect(result.state).toBe(start)
      expect(result.effects).toEqual([])
    }
    // Enter with nothing focused is not ours either.
    expect(tabsKey({ selected: 'overview', focused: null }, { key: 'Enter' }, base).handled).toBe(false)
  })

  test('DSC-22 select and focus ignore disabled or unknown tabs; selecting the selected tab emits nothing', () => {
    const start: TabsState = { selected: 'overview', focused: null }
    expect(tabsReducer(start, { type: 'select', key: 'settings' }, base).state).toBe(start)
    expect(tabsReducer(start, { type: 'focus', key: 'nope' }, base).state).toBe(start)
    const same = tabsReducer(start, { type: 'select', key: 'overview' }, base)
    expect(same.state).toBe(start)
    expect(same.effects).toEqual([])
    const clicked = tabsReducer(start, { type: 'select', key: 'audit' }, base)
    expect(clicked.state.selected).toBe('audit')
    expect(clicked.effects).toEqual([{ type: 'select', key: 'audit' }])
  })

  test('DSC-23 the tab stop is always the selected tab, also while focus roams in manual mode and after blur', () => {
    const manual: TabsOptions = { ...base, activation: 'manual' }
    const roaming = press({ selected: 'overview', focused: 'overview' }, 'ArrowLeft', manual).state
    const stops = (state: TabsState) => tabItems(state, manual).filter((t) => t.tabStop).map((t) => t.key)
    expect(stops(roaming)).toEqual(['overview'])
    const blurred = tabsReducer(roaming, { type: 'blur' }, manual).state
    expect(blurred).toEqual({ selected: 'overview', focused: null })
    expect(stops(blurred)).toEqual(['overview'])
    expect(tabItems(roaming, manual)).toContainEqual({ key: 'invoices', selected: false, focused: true, tabStop: false, disabled: false })
    expect(tabItems(roaming, manual)).toContainEqual({ key: 'settings', selected: false, focused: false, tabStop: false, disabled: true })
  })

  test('DSC-24 sync repairs a selected tab that was removed or disabled and reports the new selection', () => {
    const state: TabsState = { selected: 'audit', focused: 'audit' }
    const fewer: TabsOptions = { keys: ['overview', 'invoices'] }
    const synced = tabsReducer(state, { type: 'sync' }, fewer)
    expect(synced.state).toEqual({ selected: 'overview', focused: null })
    expect(synced.effects).toEqual([{ type: 'select', key: 'overview' }])
    const fine: TabsState = { selected: 'invoices', focused: null }
    expect(tabsReducer(fine, { type: 'sync' }, fewer).state).toBe(fine)
  })

  test('DSC-25 seed 0x7ab5, 1000 key presses: automatic tabs follow a naive "walk the enabled list" model in RTL and LTR', () => {
    const random = mulberry32(0x7ab5)
    for (let round = 0; round < 50; round++) {
      const n = 1 + Math.floor(random() * 7)
      const all = Array.from({ length: n }, (_, i) => `t${i}`)
      const disabled = all.filter(() => random() < 0.3)
      const dir = random() < 0.5 ? 'rtl' : 'ltr'
      const options: TabsOptions = { keys: all, disabled, dir }
      const enabled = all.filter((key) => !disabled.includes(key))
      let state = initialTabs(options)
      for (let step = 0; step < 20; step++) {
        const key = (['ArrowLeft', 'ArrowRight', 'Home', 'End'] as const)[Math.floor(random() * 4)]!
        const before = state.selected
        state = tabsKey(state, { key }, options).state
        if (enabled.length === 0) {
          expect(state.selected).toBeNull()
          continue
        }
        const at = enabled.indexOf(before!)
        const forward = (key === 'ArrowLeft') === (dir === 'rtl')
        const expected =
          key === 'Home' ? enabled[0] : key === 'End' ? enabled[enabled.length - 1] : enabled[(at + (forward ? 1 : -1) + enabled.length) % enabled.length]
        expect(state.selected, `${dir} ${key} from ${String(before)} in [${enabled.join(',')}]`).toBe(expected)
        expect(state.focused).toBe(state.selected)
      }
    }
  })
})
