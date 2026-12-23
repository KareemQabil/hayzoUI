import { describe, expect, test } from 'vitest'
import {
  EngineInputError,
  createMenu,
  createMenuState,
  menuLevels,
  menuReducer,
  submenuKeys,
  toMenuCollection,
  type Menu,
  type MenuContext,
  type MenuEffect,
  type MenuEvent,
  type MenuItemInput,
  type MenuOptions,
  type MenuScheduler,
  type MenuState,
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

interface FakeScheduler extends MenuScheduler {
  readonly pending: Map<number, { callback: () => void; ms: number }>
  readonly cleared: number[]
  /** Run every pending timer once. */
  fire(): void
}

function fakeScheduler(): FakeScheduler {
  let id = 0
  const pending = new Map<number, { callback: () => void; ms: number }>()
  const cleared: number[] = []
  return {
    pending,
    cleared,
    setTimeout(callback, ms) {
      pending.set(++id, { callback, ms })
      return id
    },
    clearTimeout(handle) {
      cleared.push(handle as number)
      pending.delete(handle as number)
    },
    fire() {
      const due = [...pending.entries()]
      pending.clear()
      for (const [, timer] of due) timer.callback()
    },
  }
}

type Mods = { shift?: boolean; ctrl?: boolean; meta?: boolean; alt?: boolean; composing?: boolean }
const key = (k: string, mods: Mods = {}): MenuEvent => ({ type: 'key', key: k, ...mods })
const types = (effects: readonly MenuEffect[]): string[] => effects.map((effect) => effect.type)

const FILE: MenuItemInput[] = [
  { key: 'new', textValue: 'جديد' },
  { key: 'open', textValue: 'فتح' },
  { key: 'sep1', kind: 'separator' },
  {
    key: 'recent',
    textValue: 'الأخيرة',
    children: [
      { key: 'r1', textValue: 'تقرير.docx' },
      { key: 'r2', textValue: 'ميزانية.xlsx', disabled: true },
      {
        key: 'more',
        textValue: 'المزيد',
        children: [
          { key: 'm1', textValue: 'أرشيف ٢٠٢٥' },
          { key: 'm2', textValue: 'أرشيف ٢٠٢٤' },
        ],
      },
    ],
  },
  { key: 'export', textValue: 'تصدير', children: [{ key: 'pdf', textValue: 'PDF' }, { key: 'csv', textValue: 'CSV' }] },
  { key: 'save', textValue: 'حفظ' },
  { key: 'saveas', textValue: 'حفظ باسم' },
  { key: 'print', textValue: 'طباعة', disabled: true },
  { key: 'wrap', textValue: 'التفاف النص', kind: 'checkbox', checked: true },
  { key: 'grid', textValue: 'إظهار الشبكة', kind: 'checkbox' },
  { key: 'lbl', textValue: 'الحجم', kind: 'label' },
  { key: 'small', textValue: 'صغير', kind: 'radio', radioGroup: 'size' },
  { key: 'large', textValue: 'كبير', kind: 'radio', radioGroup: 'size', checked: true },
  { key: 'quit', textValue: 'خروج' },
]

type Rig = Menu & { scheduler: FakeScheduler; advance: (ms: number) => void; seen: MenuEffect[] }

function make(options: Partial<MenuOptions> = {}): Rig {
  let t = 1000
  const scheduler = fakeScheduler()
  const seen: MenuEffect[] = []
  const menu = createMenu({ items: FILE, now: () => t, scheduler, onEffect: (effect) => seen.push(effect), ...options })
  return Object.assign(menu, { scheduler, seen, advance: (ms: number) => void (t += ms) })
}

/** Open with the keyboard and walk down to `target` in the root menu. */
function openAt(menu: Menu, target: string): void {
  menu.send(key('ArrowDown'))
  for (let guard = 0; guard < 40 && menu.state.activeKey !== target; guard++) menu.send(key('ArrowDown'))
  expect(menu.state.activeKey).toBe(target)
}

function type(menu: Menu, text: string): void {
  for (const ch of Array.from(text)) menu.send(key(ch))
}

// ---------------------------------------------------------------------------
// Smallest usage
// ---------------------------------------------------------------------------

describe('menu — smallest usage', () => {
  test('MNU-01 the README snippet works with zero configuration', () => {
    const chosen: string[] = []
    const menu = createMenu({
      items: ['نسخ', 'لصق', { key: 'more', textValue: 'المزيد', children: ['طباعة', 'تصدير'] }],
      onEffect: (effect) => {
        if (effect.type === 'select') chosen.push(effect.key)
      },
    })
    menu.send({ type: 'key', key: 'ArrowDown' }) // opens on «نسخ»
    menu.send({ type: 'key', key: 'End' }) // «المزيد»
    menu.send({ type: 'key', key: 'ArrowLeft' }) // RTL: ArrowLeft opens the submenu
    menu.send({ type: 'key', key: 'Enter' }) // chooses «طباعة» and closes everything

    expect(chosen).toEqual(['طباعة'])
    expect(menu.open).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

describe('menu — keyboard', () => {
  test('MNU-02 on a closed menu ArrowDown, Enter and Space open on the first item, ArrowUp on the last', () => {
    for (const k of ['ArrowDown', 'Enter', ' ']) {
      const menu = make()
      const result = menu.send(key(k))
      expect(result.handled).toBe(true)
      expect(result.effects).toEqual([
        { type: 'open', anchor: { kind: 'trigger' }, focus: 'first' },
        { type: 'focus', key: 'new', level: 0 },
        { type: 'scrollIntoView', key: 'new' },
      ])
    }
    const up = make()
    up.send(key('ArrowUp'))
    expect(up.state.activeKey).toBe('quit')
    const other = make()
    expect(other.send(key('ا')).handled).toBe(false)
    expect(other.open).toBe(false)
    const context = make({ triggerKeys: false })
    expect(context.send(key('ArrowDown')).handled).toBe(false)
    expect(context.open).toBe(false)
  })

  test('MNU-03 ArrowDown and ArrowUp wrap and skip separators, labels and disabled items', () => {
    const menu = make()
    menu.send(key('ArrowDown'))
    const visited: (string | null)[] = [menu.state.activeKey]
    for (let i = 0; i < 11; i++) {
      menu.send(key('ArrowDown'))
      visited.push(menu.state.activeKey)
    }
    expect(visited).toEqual(['new', 'open', 'recent', 'export', 'save', 'saveas', 'wrap', 'grid', 'small', 'large', 'quit', 'new'])
    menu.send(key('ArrowUp'))
    expect(menu.state.activeKey).toBe('quit')

    const flat = make({ wrap: false })
    flat.send(key('ArrowUp'))
    flat.send(key('ArrowDown'))
    expect(flat.state.activeKey).toBe('quit')
  })

  test('MNU-04 Home, End and the page keys move inside the focused menu', () => {
    const menu = make({ pageSize: 4 })
    menu.send(key('ArrowDown'))
    menu.send(key('End'))
    expect(menu.state.activeKey).toBe('quit')
    menu.send(key('Home'))
    expect(menu.state.activeKey).toBe('new')
    menu.send(key('PageDown'))
    expect(menu.state.activeKey).toBe('save')
    menu.send(key('PageUp'))
    expect(menu.state.activeKey).toBe('new')
  })

  test('MNU-05 RTL: ArrowLeft opens the submenu on its first item and ArrowRight closes it back to its trigger', () => {
    const menu = make({ dir: 'rtl' })
    openAt(menu, 'recent')
    const opened = menu.send(key('ArrowLeft'))
    expect(opened.handled).toBe(true)
    expect(opened.effects).toEqual([
      { type: 'openSubmenu', key: 'recent', via: 'keyboard' },
      { type: 'focus', key: 'r1', level: 1 },
      { type: 'scrollIntoView', key: 'r1' },
    ])
    expect(menu.state.path).toEqual(['recent'])
    const closed = menu.send(key('ArrowRight'))
    expect(closed.effects).toEqual([
      { type: 'close', scope: 'one', key: 'recent', reason: 'inline-start' },
      { type: 'focus', key: 'recent', level: 0 },
      { type: 'scrollIntoView', key: 'recent' },
    ])
    expect(menu.state.path).toEqual([])
    expect(menu.open).toBe(true)
  })

  test('MNU-06 LTR: the same keys do the opposite — ArrowRight opens, ArrowLeft closes', () => {
    const menu = make({ dir: 'ltr' })
    openAt(menu, 'recent')
    expect(menu.send(key('ArrowLeft')).handled).toBe(false) // root menu: nothing to close
    expect(menu.state.path).toEqual([])
    menu.send(key('ArrowRight'))
    expect(menu.state.path).toEqual(['recent'])
    expect(menu.state.activeKey).toBe('r1')
    menu.send(key('ArrowLeft'))
    expect(menu.state.path).toEqual([])
    expect(menu.state.activeKey).toBe('recent')
    expect(submenuKeys('ltr')).toEqual({ open: 'ArrowRight', close: 'ArrowLeft' })
    expect(submenuKeys('rtl')).toEqual({ open: 'ArrowLeft', close: 'ArrowRight' })
  })

  test('MNU-07 RTL: the inline arrows are not ours where they have nothing to do (the menubar hook)', () => {
    const menu = make({ dir: 'rtl' })
    menu.send(key('ArrowDown')) // «جديد», a plain item in the root menu
    const before = menu.state
    expect(menu.send(key('ArrowLeft')).handled).toBe(false) // inline-end on an item without a submenu
    expect(menu.send(key('ArrowRight')).handled).toBe(false) // inline-start in the root menu
    expect(menu.state).toBe(before)
  })

  test('MNU-08 Enter and Space on a submenu trigger open it and move into it', () => {
    for (const k of ['Enter', ' ']) {
      const menu = make()
      openAt(menu, 'export')
      menu.send(key(k))
      expect(menu.state.path).toEqual(['export'])
      expect(menu.state.activeKey).toBe('pdf')
      expect(menu.open).toBe(true)
    }
  })

  test('MNU-09 nested submenus form a path, and Escape closes one level at a time before the root', () => {
    const menu = make({ dir: 'rtl' })
    openAt(menu, 'recent')
    menu.send(key('ArrowLeft'))
    menu.send(key('ArrowDown')) // skips the disabled «ميزانية.xlsx»
    expect(menu.state.activeKey).toBe('more')
    menu.send(key('ArrowLeft'))
    expect(menu.state.path).toEqual(['recent', 'more'])
    expect(menu.state.activeKey).toBe('m1')

    const one = menu.send(key('Escape'))
    expect(one.effects[0]).toEqual({ type: 'close', scope: 'one', key: 'more', reason: 'escape' })
    expect(menu.state.path).toEqual(['recent'])
    expect(menu.state.activeKey).toBe('more')
    menu.send(key('Escape'))
    expect(menu.state.path).toEqual([])
    expect(menu.state.activeKey).toBe('recent')
    const all = menu.send(key('Escape'))
    expect(all.effects).toEqual([{ type: 'close', scope: 'all', reason: 'escape', restoreFocus: true }])
    expect(menu.open).toBe(false)
  })

  test('MNU-10 escape: all closes the whole tree from any depth', () => {
    const menu = make({ dir: 'rtl', escape: 'all' })
    openAt(menu, 'recent')
    menu.send(key('ArrowLeft'))
    const result = menu.send(key('Escape'))
    expect(result.effects).toEqual([{ type: 'close', scope: 'all', reason: 'escape', restoreFocus: true }])
    expect(menu.state.path).toEqual([])
  })

  test('MNU-11 Enter on an item reports select, then closes everything and asks to restore focus', () => {
    const menu = make({ dir: 'rtl' })
    openAt(menu, 'recent')
    menu.send(key('ArrowLeft'))
    const result = menu.send(key('Enter'))
    expect(result.effects).toEqual([
      { type: 'select', key: 'r1' },
      { type: 'close', scope: 'all', reason: 'select', restoreFocus: true },
    ])
    expect(menu.state).toMatchObject({ open: false, path: [], activeKey: null, anchor: null })
  })

  test('MNU-12 closeOnSelect can be turned off for the menu or for one item', () => {
    const menu = make({ closeOnSelect: false })
    menu.send(key('ArrowDown'))
    expect(menu.send(key('Enter')).effects).toEqual([{ type: 'select', key: 'new' }])
    expect(menu.open).toBe(true)

    const mixed = createMenu({ items: [{ key: 'pin', textValue: 'تثبيت', closeOnSelect: false }, 'إغلاق'] })
    mixed.send(key('ArrowDown'))
    mixed.send(key('Enter'))
    expect(mixed.open).toBe(true)
    mixed.send(key('ArrowDown'))
    mixed.send(key('Enter'))
    expect(mixed.open).toBe(false)
  })

  test('MNU-13 checkbox items: Space toggles and keeps the menu open, Enter toggles and closes', () => {
    const menu = make()
    expect([...menu.state.checked].sort()).toEqual(['large', 'wrap'])
    openAt(menu, 'wrap')
    const space = menu.send(key(' '))
    expect(space.effects).toEqual([{ type: 'checkedChange', key: 'wrap', checked: false }])
    expect(menu.open).toBe(true)
    expect(menu.state.checked.has('wrap')).toBe(false)
    const enter = menu.send(key('Enter'))
    expect(enter.effects).toEqual([
      { type: 'checkedChange', key: 'wrap', checked: true },
      { type: 'close', scope: 'all', reason: 'select', restoreFocus: true },
    ])
    expect(menu.state.checked.has('wrap')).toBe(true) // checked state outlives the popup
  })

  test('MNU-14 radio items: one per group, re-choosing the checked one changes nothing', () => {
    const menu = make()
    openAt(menu, 'small')
    const pick = menu.send(key(' '))
    expect(pick.effects).toEqual([{ type: 'radioChange', group: 'size', key: 'small' }])
    expect(menu.state.checked.has('small')).toBe(true)
    expect(menu.state.checked.has('large')).toBe(false)
    expect(menu.state.checked.has('wrap')).toBe(true)
    expect(menu.send(key(' ')).effects).toEqual([])
    expect(types(menu.send(key('Enter')).effects)).toEqual(['close'])
  })

  test('MNU-15 radio groups are scoped to their menu and name; setChecked is a silent, sanitised sync', () => {
    const menu = createMenu({
      items: [
        { key: 'a1', kind: 'radio', radioGroup: 'a' },
        { key: 'a2', kind: 'radio', radioGroup: 'a' },
        { key: 'b1', kind: 'radio', radioGroup: 'b' },
        { key: 'u1', kind: 'radio' },
        { key: 'u2', kind: 'radio' },
        { key: 'sub', children: [{ key: 's1', kind: 'radio', radioGroup: 'a' }, { key: 'c1', kind: 'checkbox' }] },
        'plain',
      ],
    })
    const sync = menu.send({ type: 'setChecked', keys: ['a1', 'a2', 'b1', 's1', 'u1', 'u2', 'c1', 'plain', 'ghost'] })
    expect(sync.effects).toEqual([])
    expect([...menu.state.checked].sort()).toEqual(['a2', 'b1', 'c1', 's1', 'u2'])
    const again = menu.state
    menu.send({ type: 'setChecked', keys: ['u2', 'c1', 's1', 'b1', 'a2'] })
    expect(menu.state).toBe(again)
  })

  test('MNU-16 disabled items are never focused, hovered into focus, pressed, or opened', () => {
    const menu = make({ dir: 'rtl', disabledKeys: new Set(['export']) })
    openAt(menu, 'saveas')
    menu.send(key('ArrowDown'))
    expect(menu.state.activeKey).toBe('wrap') // «طباعة» is disabled
    menu.send({ type: 'pointerEnter', key: 'print' })
    expect(menu.state.activeKey).toBeNull()
    expect(menu.send({ type: 'press', key: 'print' }).handled).toBe(false)
    expect(menu.send({ type: 'press', key: 'export' }).handled).toBe(false)
    menu.send({ type: 'pointerEnter', key: 'export' })
    expect(menu.scheduler.pending.size).toBe(0)
    expect(menu.state.path).toEqual([])
    expect(menu.open).toBe(true)
    expect(menu.levels[0]?.rows.find((row) => row.key === 'export')?.disabled).toBe(true)
  })

  test('MNU-17 Tab closes everything, lets the key through and does not pull focus back', () => {
    const menu = make({ dir: 'rtl' })
    openAt(menu, 'recent')
    menu.send(key('ArrowLeft'))
    const tab = menu.send(key('Tab', { shift: true }))
    expect(tab.handled).toBe(false)
    expect(tab.effects).toEqual([{ type: 'close', scope: 'all', reason: 'tab', restoreFocus: false }])
  })

  test('MNU-18 Enter and Space with no focused item are swallowed; chords and IME keys are not ours', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    expect(menu.state.activeKey).toBeNull()
    const before = menu.state
    expect(menu.send(key('Enter')).handled).toBe(true)
    expect(menu.send(key(' ')).handled).toBe(true)
    expect(menu.send(key('Enter', { composing: true })).handled).toBe(false)
    expect(menu.send(key('ArrowDown', { alt: true })).handled).toBe(false)
    expect(menu.send(key('s', { ctrl: true })).handled).toBe(false)
    expect(menu.state).toBe(before)
  })
})

// ---------------------------------------------------------------------------
// Typeahead
// ---------------------------------------------------------------------------

describe('menu — typeahead', () => {
  test('MNU-19 typing «ا» cycles through the items of the focused menu that start with any alef or hamza form', () => {
    const menu = make()
    menu.send(key('ArrowDown'))
    const visited: (string | null)[] = []
    for (const ch of ['ا', 'أ', 'إ', 'ا']) {
      menu.send(key(ch))
      visited.push(menu.state.activeKey)
    }
    expect(visited).toEqual(['recent', 'wrap', 'grid', 'recent']) // الأخيرة، التفاف النص، إظهار الشبكة
    expect(menu.state.path).toEqual([]) // typeahead never opens or activates
  })

  test('MNU-20 typeahead is scoped to the menu that has focus and skips disabled items', () => {
    const menu = make({ dir: 'rtl' })
    openAt(menu, 'recent')
    menu.send(key('ArrowLeft'))
    menu.send(key('ا'))
    expect(menu.state.activeKey).toBe('more') // «المزيد», not the root's «الأخيرة»
    menu.advance(1000)
    menu.send(key('م')) // «ميزانية.xlsx» is disabled; «المزيد» does not start with م
    expect(menu.state.activeKey).toBe('more')
    expect(menu.state.path).toEqual(['recent'])
  })

  test('MNU-21 Space continues a multi-word prefix instead of activating: «حفظ » reaches «حفظ باسم»', () => {
    const menu = make()
    menu.send(key('ArrowDown'))
    type(menu, 'حفظ')
    expect(menu.state.activeKey).toBe('save')
    const space = menu.send(key(' '))
    expect(menu.state.activeKey).toBe('saveas')
    expect(types(space.effects)).not.toContain('select')
    expect(menu.open).toBe(true)
    menu.advance(501)
    const activate = menu.send(key(' '))
    expect(activate.effects[0]).toEqual({ type: 'select', key: 'saveas' })
  })

  test('MNU-22 digits and tashkeel are folded: «٢٠٢٤» typed in Latin digits, a bare diacritic is ignored', () => {
    const menu = createMenu({
      items: ['تقرير ٢٠٢٥', 'تقرير ٢٠٢٤', '2023 أرشيف', 'مُسوَّدة'],
      now: () => 0,
    })
    menu.send(key('ArrowDown'))
    menu.send({ type: 'text', text: 'تقرير 2024' })
    expect(menu.state.activeKey).toBe('تقرير ٢٠٢٤')
    const buffer = menu.state.typeahead
    menu.send(key('\u064e'))
    expect(menu.state.typeahead).toBe(buffer)
    const other = createMenu({ items: ['تقرير ٢٠٢٥', '2023 أرشيف', 'مُسوَّدة'], now: () => 0 })
    other.send(key('ArrowDown'))
    other.send(key('٢'))
    expect(other.state.activeKey).toBe('2023 أرشيف')
    other.send({ type: 'text', text: 'مسو' })
    expect(other.state.activeKey).toBe('2023 أرشيف') // «٢مسو» matches nothing: the buffer is kept, focus stays
  })

  test('MNU-23 without an injected clock a logical clock is used: a navigation key ends the buffer', () => {
    const menu = createMenu({ items: ['حفظ', 'حذف', 'فتح'] })
    menu.send(key('ArrowDown'))
    menu.send(key('ح'))
    menu.send(key('ذ'))
    expect(menu.state.activeKey).toBe('حذف')
    menu.send(key('ArrowUp'))
    menu.send(key('ف'))
    expect(menu.state.activeKey).toBe('فتح')
  })
})

// ---------------------------------------------------------------------------
// Pointer and hover intent
// ---------------------------------------------------------------------------

describe('menu — pointer and hover intent', () => {
  test('MNU-24 hovering a submenu trigger starts the open timer; when it fires the submenu opens and focus stays on the trigger', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    const hover = menu.send({ type: 'pointerEnter', key: 'recent' })
    expect(hover.effects).toEqual([
      { type: 'focus', key: 'recent', level: 0 },
      { type: 'startTimer', token: 1, ms: 100, purpose: 'open' },
    ])
    expect(menu.state.path).toEqual([])
    expect([...menu.scheduler.pending.values()].map((timer) => timer.ms)).toEqual([100])
    menu.seen.length = 0
    menu.scheduler.fire()
    expect(menu.seen).toEqual([{ type: 'openSubmenu', key: 'recent', via: 'pointer' }])
    expect(menu.state.path).toEqual(['recent'])
    expect(menu.state.activeKey).toBe('recent')
    expect(menu.state.timer).toBeNull()
  })

  test('MNU-25 leaving the trigger before the timer fires cancels it, and a stale token changes nothing', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'recent' })
    const away = menu.send({ type: 'pointerEnter', key: 'new' })
    expect(away.effects).toEqual([
      { type: 'cancelTimer', token: 1 },
      { type: 'focus', key: 'new', level: 0 },
    ])
    expect(menu.scheduler.pending.size).toBe(0)
    expect(menu.scheduler.cleared).toHaveLength(1)
    const before = menu.state
    const stale = menu.send({ type: 'timer', token: 1 })
    expect(stale.handled).toBe(false)
    expect(menu.state).toBe(before)
  })

  test('MNU-26 moving onto the same trigger again does not restart its timer', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'recent' })
    const again = menu.send({ type: 'pointerEnter', key: 'recent' })
    expect(again.effects).toEqual([])
    expect(menu.state.timer).toEqual({ purpose: 'open', key: 'recent', token: 1 })
  })

  test('MNU-27 with a submenu open, a sibling item starts the close timer; entering the submenu cancels it', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'recent' })
    menu.scheduler.fire()
    const sibling = menu.send({ type: 'pointerEnter', key: 'open' })
    expect(sibling.effects).toEqual([
      { type: 'focus', key: 'open', level: 0 },
      { type: 'startTimer', token: 2, ms: 300, purpose: 'close' },
    ])
    const inside = menu.send({ type: 'pointerEnter', key: 'r1' })
    expect(inside.effects).toEqual([
      { type: 'cancelTimer', token: 2 },
      { type: 'focus', key: 'r1', level: 1 },
    ])
    expect(menu.state.path).toEqual(['recent'])

    menu.send({ type: 'pointerEnter', key: 'open' })
    menu.seen.length = 0
    menu.scheduler.fire()
    expect(menu.seen).toEqual([{ type: 'close', scope: 'one', key: 'recent', reason: 'pointer' }])
    expect(menu.state.path).toEqual([])
    expect(menu.state.activeKey).toBe('open')
  })

  test('MNU-28 the safe-triangle hook: a sibling hover marked safe is ignored while a submenu is open', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'recent' })
    menu.scheduler.fire()
    const before = menu.state
    const safe = menu.send({ type: 'pointerEnter', key: 'export', safe: true })
    expect(safe.effects).toEqual([])
    expect(menu.state).toBe(before)
    // The flag means nothing when there is no submenu to protect.
    const plain = make()
    plain.send({ type: 'toggle' })
    plain.send({ type: 'pointerEnter', key: 'open', safe: true })
    expect(plain.state.activeKey).toBe('open')
  })

  test('MNU-29 hovering another trigger replaces the open submenu when its timer fires', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'recent' })
    menu.scheduler.fire()
    menu.send({ type: 'pointerEnter', key: 'export' })
    expect(menu.state.path).toEqual(['recent'])
    menu.seen.length = 0
    menu.scheduler.fire()
    expect(menu.seen).toEqual([
      { type: 'close', scope: 'one', key: 'recent', reason: 'pointer' },
      { type: 'openSubmenu', key: 'export', via: 'pointer' },
    ])
    expect(menu.state.path).toEqual(['export'])
  })

  test('MNU-30 pointerLeave drops the focused item and a pending open, but keeps open submenus', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'recent' })
    const leave = menu.send({ type: 'pointerLeave' })
    expect(leave.effects).toEqual([
      { type: 'cancelTimer', token: 1 },
      { type: 'focus', key: null, level: 0 },
    ])
    menu.send({ type: 'pointerEnter', key: 'recent' })
    menu.scheduler.fire()
    menu.send({ type: 'pointerLeave' })
    expect(menu.state.path).toEqual(['recent'])
    expect(menu.state.activeKey).toBeNull()
    menu.send(key('ArrowDown')) // the keyboard continues in the deepest open menu
    expect(menu.state.activeKey).toBe('r1')
  })

  test('MNU-31 keyboard after a hover-open: a vertical move in the parent closes the submenu, the inline-end arrow enters it', () => {
    const menu = make({ dir: 'rtl' })
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'recent' })
    menu.scheduler.fire()
    const enter = menu.send(key('ArrowLeft'))
    expect(enter.effects).toEqual([
      { type: 'focus', key: 'r1', level: 1 },
      { type: 'scrollIntoView', key: 'r1' },
    ])
    menu.send(key('ArrowRight'))
    menu.send({ type: 'pointerEnter', key: 'recent' })
    menu.scheduler.fire()
    const down = menu.send(key('ArrowDown'))
    expect(down.effects).toEqual([
      { type: 'close', scope: 'one', key: 'recent', reason: 'navigate' },
      { type: 'focus', key: 'export', level: 0 },
      { type: 'scrollIntoView', key: 'export' },
    ])
  })

  test('MNU-32 a press opens a submenu at once without moving focus into it, and chooses a plain item', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    const trigger = menu.send({ type: 'press', key: 'recent' })
    expect(trigger.effects).toEqual([
      { type: 'openSubmenu', key: 'recent', via: 'pointer' },
      { type: 'focus', key: 'recent', level: 0 },
    ])
    expect(menu.send({ type: 'press', key: 'm1' }).handled).toBe(false) // its menu is not open
    const item = menu.send({ type: 'press', key: 'r1' })
    expect(item.effects).toEqual([
      { type: 'select', key: 'r1' },
      { type: 'close', scope: 'all', reason: 'select', restoreFocus: true },
    ])
    const box = make()
    box.send({ type: 'toggle' })
    box.send({ type: 'press', key: 'grid' })
    expect(box.state.checked.has('grid')).toBe(true)
    expect(box.open).toBe(false)
  })

  test('MNU-33 zero delays open and close on hover without any timer', () => {
    const menu = make({ submenuOpenDelayMs: 0, submenuCloseDelayMs: 0 })
    menu.send({ type: 'toggle' })
    const hover = menu.send({ type: 'pointerEnter', key: 'recent' })
    expect(types(hover.effects)).toEqual(['openSubmenu', 'focus'])
    expect(menu.state.path).toEqual(['recent'])
    const sibling = menu.send({ type: 'pointerEnter', key: 'open' })
    expect(sibling.effects[0]).toEqual({ type: 'close', scope: 'one', key: 'recent', reason: 'pointer' })
    expect(menu.state.timer).toBeNull()
    expect(menu.scheduler.pending.size).toBe(0)
  })

  test('MNU-34 without a scheduler the controller fires hover timers immediately and returns their effects', () => {
    const menu = createMenu({ items: FILE })
    menu.send({ type: 'toggle' })
    const hover = menu.send({ type: 'pointerEnter', key: 'recent' })
    expect(types(hover.effects)).toEqual(['focus', 'startTimer', 'openSubmenu'])
    expect(menu.state.path).toEqual(['recent'])
  })

  test('MNU-35 closing the menu cancels a running timer through the injected scheduler; dispose clears the rest', () => {
    const menu = make()
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'recent' })
    const close = menu.send({ type: 'outsidePress' })
    expect(close.effects).toEqual([
      { type: 'cancelTimer', token: 1 },
      { type: 'close', scope: 'all', reason: 'outside', restoreFocus: false },
    ])
    expect(menu.scheduler.pending.size).toBe(0)
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'export' })
    expect(menu.scheduler.pending.size).toBe(1)
    menu.dispose()
    expect(menu.scheduler.pending.size).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// Opening, closing, context menu
// ---------------------------------------------------------------------------

describe('menu — open, close and context menu', () => {
  test('MNU-36 a context menu opens at the given point with no focused item; the point is passed through untouched', () => {
    for (const dir of ['rtl', 'ltr'] as const) {
      const menu = make({ dir, triggerKeys: false })
      const result = menu.send({ type: 'contextMenu', x: 120, y: 48, pointerType: 'mouse' })
      expect(result.effects).toEqual([
        { type: 'open', anchor: { kind: 'point', x: 120, y: 48, pointerType: 'mouse' }, focus: 'none' },
        { type: 'focus', key: null, level: 0 },
      ])
      expect(menu.state.anchor).toEqual({ kind: 'point', x: 120, y: 48, pointerType: 'mouse' }) // x is physical: no RTL flip
      menu.send(key('ArrowDown'))
      expect(menu.state.activeKey).toBe('new')
    }
  })

  test('MNU-37 a second context-menu trigger re-opens at the new point and resets the submenu path', () => {
    const menu = make({ dir: 'rtl' })
    menu.send({ type: 'contextMenu', x: 10, y: 10 })
    openAt(menu, 'recent')
    menu.send(key('ArrowLeft'))
    const again = menu.send({ type: 'contextMenu', x: 300, y: 200 })
    expect(again.effects).toEqual([
      { type: 'close', scope: 'all', reason: 'reopen', restoreFocus: false },
      { type: 'open', anchor: { kind: 'point', x: 300, y: 200 }, focus: 'none' },
      { type: 'focus', key: null, level: 0 },
    ])
    expect(menu.state.path).toEqual([])
    expect(menu.state.anchor).toEqual({ kind: 'point', x: 300, y: 200 })
  })

  test('MNU-38 open, toggle, close, outside press and blur report distinct close-all reasons', () => {
    const menu = make()
    expect(menu.send({ type: 'open', focus: 'last' }).effects[0]).toEqual({ type: 'open', anchor: { kind: 'trigger' }, focus: 'last' })
    expect(menu.state.activeKey).toBe('quit')
    expect(menu.send({ type: 'open' }).effects).toEqual([]) // already open, no new anchor
    expect(menu.send({ type: 'toggle' }).effects).toEqual([{ type: 'close', scope: 'all', reason: 'trigger', restoreFocus: true }])
    menu.send({ type: 'toggle' })
    expect(menu.send({ type: 'blur' }).effects).toEqual([{ type: 'close', scope: 'all', reason: 'blur', restoreFocus: false }])
    menu.send({ type: 'toggle' })
    expect(menu.send({ type: 'close' }).effects).toEqual([{ type: 'close', scope: 'all', reason: 'programmatic', restoreFocus: true }])
    expect(menu.send({ type: 'close' }).effects).toEqual([])
    expect(menu.send({ type: 'outsidePress' }).effects).toEqual([])
  })

  test('MNU-39 menuLevels describes every open menu with expanded, checked and active rows', () => {
    const menu = make({ dir: 'rtl' })
    expect(menu.levels).toEqual([])
    openAt(menu, 'recent')
    menu.send(key('ArrowLeft'))
    const levels = menu.levels
    expect(levels.map((level) => [level.parent, level.level, level.rows.length])).toEqual([
      [null, 0, 14],
      ['recent', 1, 3],
    ])
    expect(levels[0]?.rows.find((row) => row.key === 'recent')).toEqual({
      key: 'recent',
      kind: 'item',
      textValue: 'الأخيرة',
      disabled: false,
      hasSubmenu: true,
      expanded: true,
      checked: null,
      active: false,
    })
    expect(levels[0]?.rows.find((row) => row.key === 'wrap')?.checked).toBe(true)
    expect(levels[0]?.rows.find((row) => row.key === 'sep1')?.kind).toBe('separator')
    expect(levels[1]?.rows.find((row) => row.key === 'r1')?.active).toBe(true)
  })

  test('MNU-40 sync repairs the path and the focused item when an open trigger becomes disabled', () => {
    const menu = make({ dir: 'rtl' })
    openAt(menu, 'recent')
    menu.send(key('ArrowLeft'))
    menu.send(key('ArrowDown'))
    menu.send(key('ArrowLeft'))
    expect(menu.state.path).toEqual(['recent', 'more'])
    const repaired = menu.update({ disabledKeys: new Set(['recent']) })
    expect(repaired.effects).toEqual([
      { type: 'close', scope: 'one', key: 'more', reason: 'programmatic' },
      { type: 'close', scope: 'one', key: 'recent', reason: 'programmatic' },
      { type: 'focus', key: null, level: 0 },
    ])
    expect(menu.state.path).toEqual([])
    expect(menu.state.activeKey).toBeNull()
    expect(menu.open).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Contract, properties, budget
// ---------------------------------------------------------------------------

describe('menu — contract and properties', () => {
  function context(extra: Partial<MenuContext> = {}): MenuContext {
    return { collection: toMenuCollection(FILE), dir: 'rtl', now: () => 0, ...extra }
  }

  test('MNU-41 the reducer is pure: frozen inputs are untouched, equal calls give equal results, no-ops keep identity', () => {
    const ctx = Object.freeze(context())
    const state = Object.freeze(createMenuState(ctx))
    const event = Object.freeze({ type: 'key', key: 'ArrowDown' }) as MenuEvent
    const one = menuReducer(state, event, ctx)
    expect(menuReducer(state, event, ctx)).toEqual(one)
    expect(state.open).toBe(false)
    for (const noop of [{ type: 'sync' }, { type: 'blur' }, { type: 'pointerLeave' }, { type: 'timer', token: 9 }, { type: 'press', key: 'new' }] as MenuEvent[]) {
      expect(menuReducer(state, noop, ctx).state).toBe(state)
    }
  })

  test('MNU-42 invalid items fail with a code and a fix in Arabic and English', () => {
    const attempt = (items: MenuItemInput[]): EngineInputError => {
      try {
        createMenu({ items })
      } catch (error) {
        if (error instanceof EngineInputError) return error
      }
      throw new Error('expected an EngineInputError')
    }
    const duplicate = attempt(['نسخ', { key: 'sub', children: ['نسخ'] }])
    expect(duplicate.code).toBe('DUPLICATE_KEY')
    expect(duplicate.subject).toBe('نسخ')
    expect(duplicate.message).toContain('Fix:')
    expect(duplicate.messageAr).toContain('الحل:')
    const checkbox = attempt([{ key: 'box', kind: 'checkbox', children: ['x'] }])
    expect(checkbox.code).toBe('INVALID_OPTION')
    expect(checkbox.messageAr).toContain('الحل:')
    expect(attempt([{ kind: 'item' }]).code).toBe('INVALID_ITEM')
    const ok = createMenu({ items: ['أ', { kind: 'separator' }, 'ب', { kind: 'separator' }] })
    ok.send(key('ArrowDown'))
    expect(ok.levels[0]?.rows.map((row) => row.key)).toEqual(['أ', 'separator-1', 'ب', 'separator-2'])
  })

  test('MNU-43 Node timers satisfy the scheduler type', () => {
    const scheduler: MenuScheduler = { setTimeout, clearTimeout }
    const menu = createMenu({ items: FILE, scheduler })
    menu.send({ type: 'toggle' })
    menu.send({ type: 'pointerEnter', key: 'recent' })
    expect(menu.state.timer).not.toBeNull()
    menu.dispose()
  })

  // A naive description of the fixture, built independently of the engine.
  interface Info { parent: string | null; kind: string; disabled: boolean; submenu: boolean; group: string | null }
  function describeItems(items: readonly MenuItemInput[], disabledKeys: ReadonlySet<string>): Map<string, Info> {
    const out = new Map<string, Info>()
    const walk = (list: readonly MenuItemInput[], parent: string | null, inherited: boolean): void => {
      for (const item of list) {
        if (typeof item === 'string') continue
        const k = item.key ?? ''
        const disabled = inherited || item.disabled === true || disabledKeys.has(k)
        const kind = item.kind ?? 'item'
        out.set(k, {
          parent,
          kind,
          disabled,
          submenu: item.children !== undefined,
          group: kind === 'radio' ? `${parent}/${item.radioGroup ?? ''}` : null,
        })
        if (item.children !== undefined) walk(item.children, k, disabled)
      }
    }
    walk(items, null, false)
    return out
  }

  const ALL_KEYS = ['new', 'open', 'sep1', 'recent', 'r1', 'r2', 'more', 'm1', 'm2', 'export', 'pdf', 'csv', 'save', 'saveas', 'print', 'wrap', 'grid', 'lbl', 'small', 'large', 'quit', 'ghost']
  const KEYS = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ', 'Escape', 'Tab', 'ا', 'ح', 'p', 'PageDown']

  function randomEvent(rand: () => number, state: MenuState): MenuEvent {
    const pick = (): string => ALL_KEYS[Math.floor(rand() * ALL_KEYS.length)] ?? 'ghost'
    const roll = rand()
    if (roll < 0.42) return key(KEYS[Math.floor(rand() * KEYS.length)] ?? 'Home', { ctrl: rand() < 0.04, alt: rand() < 0.04 })
    if (roll < 0.62) return { type: 'pointerEnter', key: pick(), safe: rand() < 0.15 }
    if (roll < 0.66) return { type: 'pointerLeave' }
    if (roll < 0.76) return { type: 'press', key: pick() }
    if (roll < 0.86) return { type: 'timer', token: rand() < 0.75 ? (state.timer?.token ?? 0) : state.timerSeq - 1 }
    if (roll < 0.89) return { type: 'toggle' }
    if (roll < 0.91) return { type: 'open', focus: (['first', 'last', 'none'] as const)[Math.floor(rand() * 3)] ?? 'none' }
    if (roll < 0.93) return { type: 'contextMenu', x: Math.floor(rand() * 500), y: Math.floor(rand() * 500) }
    if (roll < 0.94) return { type: 'close' }
    if (roll < 0.95) return { type: 'outsidePress' }
    if (roll < 0.96) return { type: 'blur' }
    if (roll < 0.98) return { type: 'setChecked', keys: [pick(), pick(), pick()] }
    if (roll < 0.99) return { type: 'text', text: 'حف' }
    return { type: 'sync' }
  }

  test('MNU-44 seed 0x0003e9a5, 600 random sessions × 50 events: open state, path, focus, checks, timers and effects never become inconsistent', () => {
    const rand = mulberry32(0x0003e9a5)
    let events = 0
    for (let session = 0; session < 600; session++) {
      const disabledKeys = new Set(ALL_KEYS.filter(() => rand() < 0.12))
      let t = 0
      const ctx: MenuContext = {
        collection: toMenuCollection(FILE),
        dir: rand() < 0.5 ? 'rtl' : 'ltr',
        now: () => t,
        disabledKeys,
        wrap: rand() < 0.5,
        escape: rand() < 0.5 ? 'one' : 'all',
        closeOnSelect: rand() < 0.5,
        submenuOpenDelayMs: rand() < 0.3 ? 0 : 100,
        submenuCloseDelayMs: rand() < 0.3 ? 0 : 300,
      }
      const info = describeItems(FILE, disabledKeys)
      let state: MenuState = createMenuState(ctx)
      let lastToken = 0

      for (let step = 0; step < 50; step++) {
        t += Math.floor(rand() * 400)
        const event = randomEvent(rand, state)
        const result = menuReducer(state, event, ctx)
        const next = result.state
        events++

        // Closed means completely closed.
        if (!next.open) {
          expect(next.path).toEqual([])
          expect(next.activeKey).toBeNull()
          expect(next.timer).toBeNull()
          expect(next.anchor).toBeNull()
        } else expect(next.anchor).not.toBeNull()

        // The path is a chain of enabled submenu triggers, each inside the previous one.
        next.path.forEach((k, i) => {
          const node = info.get(k)
          expect(node?.submenu).toBe(true)
          expect(node?.disabled).toBe(false)
          expect(node?.parent).toBe(i === 0 ? null : next.path[i - 1])
        })

        // The focused item is enabled, focusable, and lives in an open menu.
        if (next.activeKey !== null) {
          const node = info.get(next.activeKey)
          expect(node).toBeDefined()
          expect(node?.disabled).toBe(false)
          expect(node?.kind === 'separator' || node?.kind === 'label').toBe(false)
          expect(node?.parent === null || next.path.includes(node?.parent ?? '')).toBe(true)
        }

        // Checked items are checkboxes or radios, one radio per group.
        const groups = new Set<string>()
        for (const k of next.checked) {
          const node = info.get(k)
          expect(node?.kind === 'checkbox' || node?.kind === 'radio').toBe(true)
          if (node?.group != null) {
            expect(groups.has(node.group)).toBe(false)
            groups.add(node.group)
          }
        }

        // Timers: at most one, tokens only grow, the pending key makes sense.
        expect(next.timerSeq).toBeGreaterThanOrEqual(state.timerSeq)
        if (next.timer !== null) {
          expect(next.timer.token).toBeLessThanOrEqual(next.timerSeq)
          if (next.timer.purpose === 'close') expect(next.path).toContain(next.timer.key)
          else {
            expect(info.get(next.timer.key)?.submenu).toBe(true)
            expect(next.path).not.toContain(next.timer.key)
          }
        }

        // Effects describe exactly what changed.
        const count = (predicate: (effect: MenuEffect) => boolean): number => result.effects.filter(predicate).length
        const reopened = event.type === 'contextMenu' && state.open
        expect(count((e) => e.type === 'open')).toBe((!state.open && next.open) || reopened ? 1 : 0)
        expect(count((e) => e.type === 'close' && e.scope === 'all')).toBe((state.open && !next.open) || reopened ? 1 : 0)
        const stayedOpen = state.open && next.open && !reopened
        const closedKeys = stayedOpen ? state.path.filter((k, i) => next.path[i] !== k) : []
        const openedKeys = stayedOpen ? next.path.filter((k, i) => state.path[i] !== k) : []
        expect(result.effects.flatMap((e) => (e.type === 'close' && e.scope === 'one' ? [e.key] : [])).sort()).toEqual([...closedKeys].sort())
        expect(result.effects.flatMap((e) => (e.type === 'openSubmenu' ? [e.key] : [])).sort()).toEqual([...openedKeys].sort())
        const starts = result.effects.filter((e) => e.type === 'startTimer')
        expect(starts.length).toBeLessThanOrEqual(1)
        for (const effect of result.effects) {
          if (effect.type === 'startTimer') {
            expect(effect.token).toBe(next.timer?.token)
            expect(effect.token).toBeGreaterThan(lastToken)
            expect(effect.ms).toBeGreaterThan(0)
            lastToken = effect.token
          }
          if (effect.type === 'cancelTimer') expect(effect.token).toBe(state.timer?.token)
          if (effect.type === 'focus') expect(effect.key).toBe(next.activeKey)
          if (effect.type === 'select') {
            expect(info.get(effect.key)).toMatchObject({ kind: 'item', disabled: false, submenu: false })
          }
          if (effect.type === 'checkedChange') expect(next.checked.has(effect.key)).toBe(effect.checked)
          if (effect.type === 'radioChange') expect(next.checked.has(effect.key)).toBe(true)
        }
        if (state.timer !== null && next.timer?.token !== state.timer.token && !(event.type === 'timer' && event.token === state.timer.token)) {
          expect(count((e) => e.type === 'cancelTimer')).toBe(1)
        }
        if (event.type === 'timer' && event.token !== state.timer?.token) expect(next).toBe(state)

        state = next
      }
    }
    expect(events).toBe(30000)
  })

  test('MNU-45 seed 0x00b1d1, 500 random key sequences: RTL with ArrowLeft and ArrowRight swapped behaves exactly like LTR', () => {
    const rand = mulberry32(0x00b1d1)
    const swap: Record<string, string> = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }
    const collection = toMenuCollection(FILE)
    for (let round = 0; round < 500; round++) {
      const ltr: MenuContext = { collection, dir: 'ltr', now: () => 0 }
      const rtl: MenuContext = { collection, dir: 'rtl', now: () => 0 }
      let a = createMenuState(ltr)
      let b = createMenuState(rtl)
      for (let step = 0; step < 25; step++) {
        const k = KEYS[Math.floor(rand() * 9)] ?? 'Home' // navigation and activation keys only
        const one = menuReducer(a, key(k), ltr)
        const two = menuReducer(b, key(swap[k] ?? k), rtl)
        expect(two.state).toEqual(one.state)
        expect(two.effects).toEqual(one.effects)
        expect(two.handled).toBe(one.handled)
        a = one.state
        b = two.state
      }
    }
  })

  test('MNU-46 budget: 5,000 keys in a 2,000-item menu with 200 submenus stay under 3 s', () => {
    const items: MenuItemInput[] = Array.from({ length: 2000 }, (_, i) =>
      i % 10 === 0
        ? { key: `k${i}`, textValue: `قائمة ${i}`, children: [{ key: `k${i}-a`, textValue: 'أ' }, { key: `k${i}-b`, textValue: 'ب' }] }
        : { key: `k${i}`, textValue: `عنصر ${i}`, disabled: i % 7 === 3 },
    )
    const started = performance.now()
    const menu = createMenu({ items, dir: 'rtl' })
    menu.send(key('ArrowDown'))
    for (let i = 0; i < 5000; i++) menu.send(key(i % 5 === 0 ? 'ArrowLeft' : i % 5 === 1 ? 'ArrowRight' : 'ArrowDown'))
    menu.send({ type: 'text', text: 'عنصر ١٩٩٩' })
    expect(menu.state.activeKey).toBe('k1999')
    expect(performance.now() - started).toBeLessThan(3000)
  })
})
