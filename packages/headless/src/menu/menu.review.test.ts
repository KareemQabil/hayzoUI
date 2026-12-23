/**
 * Review tests for the menu engine: inputs the first test file did not reach.
 * Unit-verified only — nothing here ran in a browser, with a mouse or with a real keyboard.
 */
import { describe, expect, test } from 'vitest'
import {
  createMenu,
  createMenuState,
  menuLevels,
  menuReducer,
  toMenuCollection,
  type MenuContext,
  type MenuEffect,
  type MenuEvent,
  type MenuItemInput,
  type MenuScheduler,
  type MenuState,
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

interface FakeScheduler extends MenuScheduler {
  readonly pending: Map<number, () => void>
  fireOne(): boolean
}

function fakeScheduler(): FakeScheduler {
  let id = 0
  const pending = new Map<number, () => void>()
  return {
    pending,
    setTimeout(callback) {
      pending.set(++id, callback)
      return id
    },
    clearTimeout(handle) {
      pending.delete(handle as number)
    },
    fireOne() {
      const first = pending.entries().next()
      if (first.done) return false
      pending.delete(first.value[0])
      first.value[1]()
      return true
    },
  }
}

type Mods = { shift?: boolean; ctrl?: boolean; meta?: boolean; alt?: boolean; composing?: boolean }
const key = (k: string, mods: Mods = {}): MenuEvent => ({ type: 'key', key: k, ...mods })

const RLM = '\u200f'
const LRM = '\u200e'
const ZWNJ = '\u200c'

const EDIT: MenuItemInput[] = [
  { key: 'copy', textValue: 'نسخ' },
  { key: 'paste', textValue: 'لصق' },
  { key: 'wrap', textValue: 'التفاف النص', kind: 'checkbox' },
  { key: 'share', textValue: 'مشاركة', children: [{ key: 'mail', textValue: 'بريد' }, { key: 'link', textValue: 'رابط' }] },
  { key: 'export', textValue: 'تصدير', children: [{ key: 'pdf', textValue: 'PDF' }] },
]

describe('menu — review: zero-configuration typeahead', () => {
  test('MNU-47 without an injected clock, Space after a type-to-select jump activates the item it landed on', () => {
    const effects: MenuEffect[] = []
    const menu = createMenu({ items: EDIT, onEffect: (effect) => effects.push(effect) })
    menu.send(key('ArrowDown'))
    menu.send(key('ل'))
    expect(menu.state.activeKey).toBe('paste')
    const space = menu.send(key(' '))
    expect(space.handled).toBe(true)
    expect(effects).toContainEqual({ type: 'select', key: 'paste' })
    expect(menu.open).toBe(false)

    // A checkbox item: the jump, then Space toggles and keeps the menu open (APG).
    const boxes = createMenu({ items: EDIT })
    boxes.send(key('ArrowDown'))
    boxes.send(key('ا'))
    expect(boxes.state.activeKey).toBe('wrap')
    boxes.send(key(' '))
    expect(boxes.state.checked.has('wrap')).toBe(true)
    expect(boxes.open).toBe(true)
    boxes.send(key(' '))
    expect(boxes.state.checked.has('wrap')).toBe(false)
  })

  test('MNU-48 with an injected clock, Space inside the timeout continues the buffer and after it activates', () => {
    let t = 0
    const menu = createMenu({ items: [{ key: 'save', textValue: 'حفظ' }, { key: 'saveas', textValue: 'حفظ باسم' }], now: () => t })
    menu.send(key('ArrowDown'))
    for (const ch of ['ح', 'ف', 'ظ', ' ', 'ب']) menu.send(key(ch))
    expect(menu.open).toBe(true)
    expect(menu.state.activeKey).toBe('saveas')
    t += 501
    menu.send(key(' '))
    expect(menu.open).toBe(false)
  })
})

describe('menu — review: invisible characters and unusual text', () => {
  test('MNU-49 RLM, LRM and ZWNJ keystrokes are ignored, and labels that start with a bidi mark are found by their first letter', () => {
    const items: MenuItemInput[] = [
      { key: 'a', textValue: `${RLM}نسخ` },
      { key: 'b', textValue: `${LRM}Ctrl+V لصق` },
      { key: 'c', textValue: 'نشر' },
    ]
    let t = 0
    const menu = createMenu({ items, now: () => t })
    menu.send({ type: 'open', focus: 'none' })
    const mark = menu.send(key(RLM))
    expect(mark.handled).toBe(true)
    expect(menu.state.typeahead.text).toBe('')
    menu.send(key('ن'))
    expect(menu.state.activeKey).toBe('a')
    menu.send(key(ZWNJ))
    menu.send(key('ش'))
    expect(menu.state.typeahead.text).toBe('نش')
    expect(menu.state.activeKey).toBe('c')
    t += 1000
    menu.send(key('c'))
    expect(menu.state.activeKey).toBe('b')
    // The rows still carry the original text, marks included.
    expect(menu.levels[0]?.rows.map((row) => row.textValue)).toEqual(items.map((item) => (typeof item === 'string' ? item : item.textValue)))
  })

  test('MNU-50 a surrogate-pair key cycles as one character; blank and very long committed text are harmless', () => {
    const menu = createMenu({ items: ['😀 وجه', '😀 ضحك', 'نص'], now: () => 0 })
    menu.send({ type: 'open', focus: 'none' })
    menu.send(key('😀'))
    expect(menu.state.activeKey).toBe('😀 وجه')
    menu.send(key('😀'))
    expect(menu.state.activeKey).toBe('😀 ضحك')
    menu.send(key('😀'))
    expect(menu.state.activeKey).toBe('😀 وجه')

    const plain = createMenu({ items: ['😀 وجه', 'نص'], now: () => 0 })
    plain.send({ type: 'open', focus: 'none' })
    expect(plain.send({ type: 'text', text: '' }).handled).toBe(false)
    expect(plain.send({ type: 'text', text: '   ' }).effects).toEqual([])
    const started = Date.now()
    expect(() => plain.send({ type: 'text', text: 'نص'.repeat(50_000) })).not.toThrow()
    expect(Date.now() - started).toBeLessThan(3000)
    expect(plain.state.activeKey).toBeNull()
    expect(plain.open).toBe(true)
  })
})

describe('menu — review: close reasons and positioning', () => {
  test('MNU-51 opening a sibling submenu closes the open one with the reason of the gesture: navigate for keys, pointer for a press', () => {
    for (const dir of ['rtl', 'ltr'] as const) {
      const menu = createMenu({ items: EDIT, dir, now: () => 0, scheduler: fakeScheduler() })
      menu.send({ type: 'open' })
      menu.send({ type: 'press', key: 'share' })
      expect(menu.state.path).toEqual(['share'])
      menu.send({ type: 'pointerEnter', key: 'export' })
      expect(menu.state.activeKey).toBe('export')
      const byKey = menu.send(key(dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'))
      expect(byKey.effects).toContainEqual({ type: 'close', scope: 'one', key: 'share', reason: 'navigate' })
      expect(byKey.effects).toContainEqual({ type: 'openSubmenu', key: 'export', via: 'keyboard' })
      expect(menu.state.path).toEqual(['export'])
      expect(menu.state.activeKey).toBe('pdf')

      const byPress = menu.send({ type: 'press', key: 'share' })
      expect(byPress.effects).toContainEqual({ type: 'close', scope: 'one', key: 'export', reason: 'pointer' })
      expect(byPress.effects).toContainEqual({ type: 'openSubmenu', key: 'share', via: 'pointer' })
      expect(menu.state.path).toEqual(['share'])
    }
  })

  test('MNU-52 context-menu coordinates are passed through untouched: negative, fractional, huge and non-finite, in both directions', () => {
    for (const dir of ['rtl', 'ltr'] as const) {
      for (const [x, y] of [
        [-40.5, 0],
        [0, -0],
        [1e9, 3.25],
        [Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER],
        [Number.NaN, Number.POSITIVE_INFINITY],
      ] as const) {
        const menu = createMenu({ items: EDIT, dir })
        const opened = menu.send({ type: 'contextMenu', x, y, pointerType: 'touch' })
        const effect = opened.effects.find((candidate) => candidate.type === 'open')
        expect(effect).toBeDefined()
        if (effect?.type === 'open' && effect.anchor.kind === 'point') {
          expect(Object.is(effect.anchor.x, x)).toBe(true)
          expect(Object.is(effect.anchor.y, y)).toBe(true)
          expect(effect.anchor.pointerType).toBe('touch')
        } else throw new Error('expected a point anchor')
        expect(menu.state.anchor).toEqual(effect.anchor)
        menu.send({ type: 'close' })
        expect(menu.state.anchor).toBeNull()
      }
    }
  })

  test('MNU-53 a chain of 150 nested submenus opens level by level and Escape unwinds it one level at a time', () => {
    const depth = 150
    let items: MenuItemInput[] = [{ key: 'leaf', textValue: 'ورقة' }]
    for (let i = depth - 1; i >= 0; i--) items = [{ key: `n${i}`, textValue: `مستوى ${i}`, children: items }]
    const menu = createMenu({ items, dir: 'rtl' })
    menu.send(key('ArrowDown'))
    for (let i = 0; i < depth; i++) expect(menu.send(key('ArrowLeft')).handled).toBe(true)
    expect(menu.state.path.length).toBe(depth)
    expect(menu.state.activeKey).toBe('leaf')
    expect(menu.levels.length).toBe(depth + 1)
    // At the leaf the inline-end arrow has nothing to open: not ours.
    expect(menu.send(key('ArrowLeft')).handled).toBe(false)
    for (let i = depth - 1; i >= 0; i--) {
      menu.send(key('Escape'))
      expect(menu.state.path.length).toBe(i)
      expect(menu.state.activeKey).toBe(`n${i}`)
      expect(menu.open).toBe(true)
    }
    menu.send(key('Escape'))
    expect(menu.open).toBe(false)
  })
})

describe('menu — review: repeated operations', () => {
  test('MNU-54 repeating an event that already took effect changes nothing the second time', () => {
    const ctx: MenuContext = { collection: toMenuCollection(EDIT), dir: 'rtl', now: () => 0 }
    const repeatable: MenuEvent[] = [
      { type: 'open' },
      { type: 'pointerEnter', key: 'share' },
      { type: 'pointerEnter', key: 'copy' },
      { type: 'pointerLeave' },
      { type: 'setChecked', keys: ['wrap', 'copy', 'ghost'] },
      key('End'),
      key('Home'),
      { type: 'sync' },
      { type: 'timer', token: 99 },
      { type: 'close' },
      { type: 'outsidePress' },
      { type: 'blur' },
      key('Tab'),
      key('Escape'),
    ]
    let state: MenuState = createMenuState(ctx)
    for (const event of repeatable) {
      state = menuReducer(state, event, ctx).state
      const again = menuReducer(state, event, ctx)
      expect(again.state).toBe(state)
      expect(again.effects).toEqual([])
    }
  })
})

describe('menu — review: checked state when the items change', () => {
  test('MNU-56 replacing the items never leaves two checked radios in one group or a checked plain item, and says nothing', () => {
    const menu = createMenu({
      items: [
        { key: 'bold', textValue: 'عريض', kind: 'checkbox', checked: true },
        { key: 'small', textValue: 'صغير', kind: 'radio', radioGroup: 'size', checked: true },
        { key: 'large', textValue: 'كبير', kind: 'radio', radioGroup: 'size' },
        { key: 'gone', textValue: 'مؤقت', kind: 'checkbox', checked: true },
      ],
    })
    expect([...menu.state.checked].sort()).toEqual(['bold', 'gone', 'small'])
    // «bold» becomes a radio of the same group as «small»; «small» stays; «gone» disappears; a plain «large».
    const updated = menu.update({
      items: [
        { key: 'small', textValue: 'صغير', kind: 'radio', radioGroup: 'size' },
        { key: 'bold', textValue: 'عريض', kind: 'radio', radioGroup: 'size' },
        { key: 'large', textValue: 'كبير' },
      ],
    })
    expect(updated.effects).toEqual([])
    menu.send({ type: 'open' })
    const rows = menu.levels[0]?.rows ?? []
    expect(rows.filter((row) => row.kind === 'radio' && row.checked === true).length).toBe(1)
    expect(rows.find((row) => row.key === 'large')?.checked).toBeNull()
    // The item that disappeared is remembered and is checked again when it comes back as a checkbox.
    expect(menu.state.checked.has('gone')).toBe(true)
    menu.update({ items: [{ key: 'gone', textValue: 'مؤقت', kind: 'checkbox' }, { key: 'small', textValue: 'صغير', kind: 'item' }] })
    expect(menu.levels[0]?.rows.map((row) => [row.key, row.checked])).toEqual([
      ['gone', true],
      ['small', null],
    ])
    expect(menu.state.checked.has('small')).toBe(false)
    // A state with nothing to repair keeps its identity.
    const steady = menu.state
    expect(menu.send({ type: 'sync' }).state).toBe(steady)
  })
})

describe('menu — review: properties', () => {
  const LABELS = ['نسخ', 'لصق', 'قص', 'حفظ', 'حفظ باسم', 'تصدير', 'Print', 'إعدادات', '😀 رموز', `${RLM}خروج`]

  function randomItems(rand: () => number, depth = 0, prefix = 'i'): MenuItemInput[] {
    const count = 1 + Math.floor(rand() * 6)
    const out: MenuItemInput[] = []
    for (let i = 0; i < count; i++) {
      const id = `${prefix}${i}`
      const roll = rand()
      const disabled = rand() < 0.2
      const textValue = LABELS[Math.floor(rand() * LABELS.length)] ?? 'x'
      if (roll < 0.1) out.push({ key: id, kind: 'separator' })
      else if (roll < 0.15) out.push({ key: id, kind: 'label', textValue })
      else if (roll < 0.3) out.push({ key: id, kind: 'checkbox', textValue, disabled, checked: rand() < 0.5 })
      else if (roll < 0.45) out.push({ key: id, kind: 'radio', textValue, disabled, radioGroup: rand() < 0.5 ? 'g' : 'h', checked: rand() < 0.3 })
      else if (roll < 0.7 && depth < 3) out.push({ key: id, textValue, disabled, children: randomItems(rand, depth + 1, `${id}-`) })
      else out.push({ key: id, textValue, disabled })
    }
    return out
  }

  function allKeys(items: readonly MenuItemInput[], out: string[] = []): string[] {
    for (const item of items) {
      if (typeof item === 'string') out.push(item)
      else {
        if (item.key !== undefined) out.push(item.key)
        if (item.children !== undefined) allKeys(item.children, out)
      }
    }
    return out
  }

  const KEYS = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ', 'Escape', 'Tab', 'ن', 'ح', 'p']

  test('MNU-55 seed 0x7e57ab1e, 500 random sessions × 50 steps through the controller with a scheduler, timers fired at random and items replaced under the state: timers, path, focus and checks stay consistent', () => {
    const rand = mulberry32(0x7e57ab1e)
    let steps = 0
    for (let session = 0; session < 500; session++) {
      let items = randomItems(rand)
      let keys = allKeys(items)
      const scheduler = fakeScheduler()
      const started = new Set<number>()
      const ended = new Set<number>()
      const menu = createMenu({
        items,
        dir: rand() < 0.5 ? 'rtl' : 'ltr',
        now: () => 0,
        scheduler,
        submenuOpenDelayMs: rand() < 0.2 ? 0 : 100,
        submenuCloseDelayMs: rand() < 0.2 ? 0 : 300,
        escape: rand() < 0.3 ? 'all' : 'one',
        closeOnSelect: rand() < 0.7,
        onEffect: (effect) => {
          if (effect.type === 'startTimer') started.add(effect.token)
          if (effect.type === 'cancelTimer') {
            expect(started.has(effect.token)).toBe(true)
            expect(ended.has(effect.token)).toBe(false)
            ended.add(effect.token)
          }
        },
      })

      for (let step = 0; step < 50; step++) {
        const pick = (): string => keys[Math.floor(rand() * (keys.length + 1))] ?? 'ghost'
        const roll = rand()
        const before = menu.state
        if (roll < 0.35) menu.send(key(KEYS[Math.floor(rand() * KEYS.length)] ?? 'Home', { ctrl: rand() < 0.05, alt: rand() < 0.05 }))
        else if (roll < 0.55) menu.send({ type: 'pointerEnter', key: pick(), safe: rand() < 0.2 })
        else if (roll < 0.62) menu.send({ type: 'press', key: pick() })
        else if (roll < 0.66) menu.send({ type: 'pointerLeave' })
        else if (roll < 0.78) {
          const token = before.timer?.token
          if (scheduler.fireOne()) {
            expect(token).toBeDefined()
            if (token !== undefined) ended.add(token)
          }
        } else if (roll < 0.84) menu.send(rand() < 0.5 ? { type: 'open' } : { type: 'contextMenu', x: rand() * 800, y: rand() * 600 })
        else if (roll < 0.87) menu.send({ type: 'toggle' })
        else if (roll < 0.9) menu.send(rand() < 0.5 ? { type: 'outsidePress' } : { type: 'blur' })
        else if (roll < 0.93) menu.send({ type: 'setChecked', keys: [pick(), pick(), pick()] })
        else if (roll < 0.97) {
          items = randomItems(rand)
          keys = allKeys(items)
          menu.update({ items })
        } else menu.update({ disabledKeys: new Set(keys.filter(() => rand() < 0.3)) })
        steps++

        const state = menu.state
        const ctx = menu.context
        const levels = menuLevels(state, ctx)
        const collection = ctx.collection

        // Exactly one scheduled callback while a timer is running, none otherwise; no orphan handle.
        expect(scheduler.pending.size).toBe(state.timer === null ? 0 : 1)
        if (state.timer !== null) {
          expect(state.open).toBe(true)
          expect(started.has(state.timer.token)).toBe(true)
          expect(ended.has(state.timer.token)).toBe(false)
          expect(state.timer.token).toBeLessThanOrEqual(state.timerSeq)
        }
        expect(state.timerSeq).toBeGreaterThanOrEqual(before.timerSeq)

        if (!state.open) {
          expect(state.path).toEqual([])
          expect(state.activeKey).toBeNull()
          expect(state.anchor).toBeNull()
          expect(levels).toEqual([])
        } else {
          expect(state.anchor).not.toBeNull()
          expect(levels.length).toBe(state.path.length + 1)
          // The path is a chain of enabled submenu triggers, each inside the previous one.
          state.path.forEach((trigger, index) => {
            const row = levels[index]?.rows.find((candidate) => candidate.key === trigger)
            expect(row).toBeDefined()
            expect(row?.hasSubmenu).toBe(true)
            expect(row?.disabled).toBe(false)
            expect(row?.expanded).toBe(true)
          })
          // The focused item is an enabled, focusable row of an open menu.
          if (state.activeKey !== null) {
            const rows = levels.flatMap((level) => level.rows)
            const row = rows.find((candidate) => candidate.key === state.activeKey)
            expect(row).toBeDefined()
            expect(row?.disabled).toBe(false)
            expect(row?.kind === 'separator' || row?.kind === 'label').toBe(false)
            expect(rows.filter((candidate) => candidate.active).length).toBe(1)
          }
        }
        // A checked key that is an item of the current collection is a checkbox or radio item (a key whose
        // item is gone is remembered, like a listbox selection); at most one radio per group and menu.
        const groups = new Set<string>()
        for (const checked of state.checked) {
          const item = collection.get(checked)
          if (item === undefined) continue
          const kind = item.value?.kind
          expect(item.children === undefined && (kind === 'checkbox' || kind === 'radio')).toBe(true)
        }
        const visit = (nodes: typeof collection.items, parent: string): void => {
          for (const node of nodes) {
            if (node.children !== undefined) visit(node.children, node.key)
            else if (node.value?.kind === 'radio' && state.checked.has(node.key)) {
              const group = `${parent}\u0000${node.value.radioGroup ?? ''}`
              expect(groups.has(group)).toBe(false)
              groups.add(group)
            }
          }
        }
        visit(collection.items, '')
      }
      menu.dispose()
      expect(scheduler.pending.size).toBe(0)
    }
    expect(steps).toBe(25000)
  })
})
