/**
 * Review tests for the listbox engine: inputs the first test file did not reach.
 * Unit-verified only — nothing here ran in a browser or with a real keyboard.
 */
import { describe, expect, test } from 'vitest'
import {
  createListbox,
  createListboxState,
  getOptionModel,
  listboxReducer,
  toCollection,
  type ItemInput,
  type ListboxContext,
  type ListboxEvent,
  type ListboxState,
} from './index'
import { EMPTY_TYPEAHEAD, extendsLogicalBuffer, typeaheadStep } from './typeahead-buffer'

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

type Mods = { shift?: boolean; ctrl?: boolean; meta?: boolean; alt?: boolean; code?: string }
const key = (k: string, mods: Mods = {}): ListboxEvent => ({ type: 'key', key: k, ...mods })

const RLM = '\u200f'
const LRM = '\u200e'
const ZWNJ = '\u200c'
const RLE = '\u202b'
const PDF = '\u202c'
const FSI = '\u2068'
const PDI = '\u2069'

describe('listbox — review: zero-configuration typeahead', () => {
  test('LBX-54 without an injected clock, Space after a type-to-select jump selects the option it landed on', () => {
    const cities = createListbox({ items: ['القاهرة', 'الرياض', 'جدة'] })
    cities.send(key('ج'))
    expect(cities.state.activeKey).toBe('جدة')
    const space = cities.send(key(' '))
    expect(space.handled).toBe(true)
    expect(space.effects).toContainEqual({ type: 'activate', key: 'جدة', via: 'space' })
    expect(cities.value).toBe('جدة')
    expect(cities.state.typeahead).toBe(EMPTY_TYPEAHEAD)

    // Multiple selection: the jump, then Space toggles on, and Space again toggles off.
    const many = createListbox({ items: ['محمد', 'مريم', 'سارة'], selectionMode: 'multiple' })
    many.send(key('س'))
    many.send(key(' '))
    expect(many.selectedKeys).toEqual(['سارة'])
    many.send(key(' '))
    expect(many.selectedKeys).toEqual([])
  })

  test('LBX-55 the logical clock treats committed text and text keys as buffer input, and Space, chords and named keys as its end', () => {
    expect(extendsLogicalBuffer({ type: 'text' })).toBe(true)
    expect(extendsLogicalBuffer({ type: 'key', key: 'م' })).toBe(true)
    expect(extendsLogicalBuffer({ type: 'key', key: 'لا' })).toBe(true)
    expect(extendsLogicalBuffer({ type: 'key', key: ' ' })).toBe(false)
    expect(extendsLogicalBuffer({ type: 'key', key: 'م', ctrl: true })).toBe(false)
    expect(extendsLogicalBuffer({ type: 'key', key: 'م', alt: true })).toBe(false)
    expect(extendsLogicalBuffer({ type: 'key', key: 'ArrowDown' })).toBe(false)
    expect(extendsLogicalBuffer({ type: 'key' })).toBe(false)
    expect(extendsLogicalBuffer({ type: 'blur' })).toBe(false)

    // A multi-word name still arrives whole through a text event (IME commit) under the logical clock.
    const names = createListbox({ items: ['عبد الرحمن', 'عبد الله', 'علي'] })
    names.send({ type: 'text', text: 'عبد ال' })
    names.send(key('ل'))
    expect(names.state.activeKey).toBe('عبد الله')
  })

  test('LBX-56 with an injected clock, Space inside the timeout still continues the buffer and after it activates', () => {
    let t = 0
    const names = createListbox({ items: ['عبد الرحمن', 'عبد الله', 'علي'], now: () => t })
    for (const ch of ['ع', 'ب', 'د']) names.send(key(ch))
    t += 100
    expect(names.send(key(' ')).effects.some((effect) => effect.type === 'activate')).toBe(false)
    for (const ch of ['ا', 'ل', 'ل']) names.send(key(ch))
    expect(names.state.activeKey).toBe('عبد الله')
    t += 501
    expect(names.send(key(' ')).effects).toContainEqual({ type: 'activate', key: 'عبد الله', via: 'space' })
    expect(names.value).toBe('عبد الله')
  })
})

describe('listbox — review: invisible characters, digits, astral text', () => {
  test('LBX-57 RLM, LRM and ZWNJ keystrokes are ignored, never stored, and do not break the buffer around them', () => {
    let t = 0
    const lb = createListbox({ items: ['محمد', 'مصر', 'حسن'], now: () => t })
    const mark = lb.send(key(RLM))
    expect(mark.handled).toBe(true)
    expect(lb.state.typeahead).toBe(EMPTY_TYPEAHEAD)
    expect(lb.state.activeKey).toBeNull()
    lb.send(key('م'))
    lb.send(key(ZWNJ))
    lb.send(key(LRM))
    lb.send(key('ص'))
    expect(lb.state.typeahead.text).toBe('مص')
    expect(lb.state.activeKey).toBe('مصر')

    // The step itself: an invisible keystroke neither appends nor refreshes the timeout.
    const running = { text: 'م', at: 100 }
    expect(typeaheadStep(running, RLM, 400, 500)).toEqual({ buffer: running, ignored: true })
    expect(typeaheadStep(running, `${RLE}ص${PDF}`, 400, 500)).toEqual({ buffer: { text: 'مص', at: 400 }, ignored: false })
    // After the timeout an ignored keystroke leaves an empty buffer, not the expired one.
    expect(typeaheadStep(running, ZWNJ, 5000, 500)).toEqual({ buffer: EMPTY_TYPEAHEAD, ignored: true })
  })

  test('LBX-58 labels that start with a bidi mark, an embedding, an isolate, tatweel or a space are still found by their first letter', () => {
    const items = [`${RLM}محمد`, `${RLE}سارة${PDF}`, `${FSI}خالد${PDI}`, 'ـــحسن', ' ليلى', `${LRM}+20 100`]
    for (const [typed, found] of [
      ['م', items[0]],
      ['س', items[1]],
      ['خ', items[2]],
      ['ح', items[3]],
      ['ل', items[4]],
      ['+', items[5]],
    ] as const) {
      const lb = createListbox({ items, now: () => 0 })
      lb.send(key(typed))
      expect(lb.state.activeKey).toBe(found)
      // The key and the text of the option are the originals, marks included.
      expect(lb.rows.find((row) => row.key === found)?.textValue).toBe(found)
    }
  })

  test('LBX-59 one buffer may mix Latin, Arabic-Indic and Extended Arabic-Indic digits', () => {
    const items = ['١٩٩٩ قديم', '٢٠٢٤ تقرير', '2025 report', '۲۰۳۰ رؤية']
    const typeAll = (text: string): string | null => {
      const lb = createListbox({ items, now: () => 0 })
      for (const ch of Array.from(text)) lb.send(key(ch))
      return lb.state.activeKey
    }
    expect(typeAll('2٠۲4')).toBe('٢٠٢٤ تقرير')
    expect(typeAll('٢۰2٥')).toBe('2025 report')
    expect(typeAll('20۳')).toBe('۲۰۳۰ رؤية')
    expect(typeAll('۱٩')).toBe('١٩٩٩ قديم')
    expect(typeAll('٢٠٢٤ ت')).toBe('٢٠٢٤ تقرير')
  })

  test('LBX-60 a surrogate-pair key is one character: repeating it cycles, and a pair is never split', () => {
    const items = ['😀 فرح', '😀 سرور', '𝒜lpha', 'عادي']
    const lb = createListbox({ items, now: () => 0 })
    lb.send(key('😀'))
    expect(lb.state.activeKey).toBe('😀 فرح')
    lb.send(key('😀'))
    expect(lb.state.activeKey).toBe('😀 سرور')
    lb.send(key('😀'))
    expect(lb.state.activeKey).toBe('😀 فرح')
    expect(lb.state.typeahead.text).toBe('😀😀😀')

    const astral = createListbox({ items, now: () => 0 })
    astral.send(key('𝒜'))
    expect(astral.state.activeKey).toBe('𝒜lpha')
    // A lone surrogate is not something a keyboard reports; it must only be harmless.
    const lone = createListbox({ items, now: () => 0 })
    expect(() => lone.send(key('\ud83d'))).not.toThrow()
    expect(() => lone.send(key('\ude00'))).not.toThrow()
  })

  test('LBX-61 empty, whitespace-only and very long committed text never throws and never moves to a wrong option', () => {
    const lb = createListbox({ items: ['a b', 'b', 'ب'], now: () => 0 })
    expect(lb.send({ type: 'text', text: '' }).handled).toBe(false)
    const spaces = lb.send({ type: 'text', text: '   ' })
    expect(spaces.effects).toEqual([])
    expect(lb.state.typeahead).toBe(EMPTY_TYPEAHEAD)
    const nbsp = lb.send(key('\u00a0'))
    expect(nbsp.effects).toEqual([])
    expect(lb.state.activeKey).toBeNull()

    const started = Date.now()
    const long = lb.send({ type: 'text', text: 'ب'.repeat(100_000) })
    expect(long.handled).toBe(true)
    expect(lb.state.activeKey).toBe('ب') // one repeated character cycles; the only match is «ب»
    expect(Date.now() - started).toBeLessThan(3000)
  })

  test('LBX-62 named and placeholder keys are never text: empty, Dead, Process, Unidentified, AltGraph, F12', () => {
    for (const name of ['', 'Dead', 'Process', 'Unidentified', 'AltGraph', 'F12', 'CapsLock', 'Backspace']) {
      const lb = createListbox({ items: ['Dead sea', 'Process', 'F12'], now: () => 0 })
      const result = lb.send(key(name))
      expect(result.handled).toBe(false)
      expect(lb.state.activeKey).toBeNull()
      expect(lb.state.typeahead.text).toBe('')
    }
  })
})

describe('listbox — review: grid and ranges', () => {
  const grid = (items: readonly ItemInput[], dir: 'ltr' | 'rtl'): ReturnType<typeof createListbox> =>
    createListbox({ items, orientation: 'grid', columns: 3, dir })

  test('LBX-63 grid Ctrl+Home and Ctrl+End reach the first and last enabled option from any column, in both directions', () => {
    const firstOff: ItemInput[] = [{ key: 'a', disabled: true }, 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']
    const lastOff: ItemInput[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', { key: 'i', disabled: true }]
    for (const dir of ['ltr', 'rtl'] as const) {
      for (const from of ['g', 'h', 'i', 'd', 'b']) {
        const lb = grid(firstOff, dir)
        lb.send({ type: 'setActive', key: from })
        expect(lb.send(key('Home', { ctrl: true })).handled).toBe(true)
        expect(lb.state.activeKey).toBe('b')
      }
      for (const from of ['c', 'a', 'b', 'f', 'h']) {
        const lb = grid(lastOff, dir)
        lb.send({ type: 'setActive', key: from })
        expect(lb.send(key('End', { meta: true })).handled).toBe(true)
        expect(lb.state.activeKey).toBe('h')
      }
    }
    // Plain Home / End still stay inside the row.
    const row = grid(firstOff, 'ltr')
    row.send({ type: 'setActive', key: 'h' })
    row.send(key('Home'))
    expect(row.state.activeKey).toBe('g')
    row.send(key('End'))
    expect(row.state.activeKey).toBe('i')
  })

  test('LBX-64 a grid whose every option is disabled keeps its keys and moves nowhere', () => {
    const lb = grid([{ key: 'a', disabled: true }, { key: 'b', disabled: true }], 'rtl')
    for (const name of ['ArrowDown', 'ArrowLeft', 'Home', 'End', 'PageDown']) {
      const result = lb.send(key(name))
      expect(result.handled).toBe(true)
      expect(result.effects).toEqual([])
      expect(lb.state.activeKey).toBeNull()
    }
    expect(lb.send(key('End', { ctrl: true })).effects).toEqual([])
    expect(lb.send(key(' ')).handled).toBe(false)
  })

  test('LBX-65 Shift+Ctrl+End in a grid extends the range in document order across rows, skipping disabled cells', () => {
    const lb = createListbox({
      items: ['a', 'b', { key: 'c', disabled: true }, 'd', 'e', 'f', 'g'],
      orientation: 'grid',
      columns: 3,
      dir: 'rtl',
      selectionMode: 'multiple',
    })
    lb.send({ type: 'press', key: 'b' })
    lb.send(key('End', { ctrl: true, shift: true }))
    expect(lb.state.activeKey).toBe('g')
    expect(lb.selectedKeys).toEqual(['b', 'd', 'e', 'f', 'g'])
  })

  test('LBX-66 a range whose anchor left the collection restarts from the pressed option instead of guessing', () => {
    const lb = createListbox({ items: ['a', 'b', 'c', 'd'], selectionMode: 'multiple' })
    lb.send({ type: 'press', key: 'b' })
    lb.update({ items: ['a', 'c', 'd', 'e'] })
    const shift = lb.send({ type: 'press', key: 'd', shift: true })
    expect(lb.selectedKeys).toEqual(['d'])
    expect(lb.state.anchorKey).toBe('d')
    expect(shift.effects).toContainEqual({ type: 'selectionChange', selectedKeys: ['d'], value: 'd' })
    lb.send({ type: 'press', key: 'a', shift: true })
    expect(lb.selectedKeys).toEqual(['a', 'c', 'd'])
  })
})

describe('listbox — review: repeated operations', () => {
  test('LBX-67 repeating focus, blur, sync, clear, setSelected or setActive changes nothing the second time', () => {
    const ctx: ListboxContext = {
      collection: toCollection(['a', { key: 'b', disabled: true }, 'c']),
      dir: 'rtl',
      now: () => 0,
      selectionMode: 'multiple',
    }
    const repeatable: ListboxEvent[] = [
      { type: 'focus' },
      { type: 'focus', strategy: 'last' },
      { type: 'setSelected', keys: ['c', 'a', 'b', 'ghost'] },
      { type: 'setActive', key: 'c' },
      { type: 'selectAll' },
      { type: 'sync' },
      { type: 'clear' },
      { type: 'blur' },
      key('End'),
      key('Home', { shift: true }),
    ]
    let state = createListboxState(ctx)
    for (const event of repeatable) {
      state = listboxReducer(state, event, ctx).state
      const again = listboxReducer(state, event, ctx)
      expect(again.state).toBe(state)
      expect(again.effects).toEqual([])
    }
  })
})

describe('listbox — review: properties', () => {
  const NAV = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageDown', 'PageUp', ' ', 'Enter'] as const
  const swap = (name: string): string => (name === 'ArrowLeft' ? 'ArrowRight' : name === 'ArrowRight' ? 'ArrowLeft' : name)

  test('LBX-68 seed 0x51de5, 600 random sessions × 25 keys: horizontal and grid lists in RTL with ArrowLeft/ArrowRight swapped behave exactly like LTR', () => {
    const rand = mulberry32(0x51de5)
    let compared = 0
    for (let session = 0; session < 600; session++) {
      const count = Math.floor(rand() * 14)
      const items: ItemInput[] = []
      for (let i = 0; i < count; i++) items.push({ key: `k${i}`, textValue: `خيار ${i}`, disabled: rand() < 0.25 })
      const shared = {
        collection: toCollection(items),
        now: () => 0,
        orientation: rand() < 0.5 ? ('horizontal' as const) : ('grid' as const),
        columns: 1 + Math.floor(rand() * 4),
        pageSize: 1 + Math.floor(rand() * 3),
        wrap: rand() < 0.5,
        selectionMode: (['single', 'multiple'] as const)[Math.floor(rand() * 2)] ?? 'single',
        selectOnFocus: rand() < 0.4,
      }
      const ltr: ListboxContext = { ...shared, dir: 'ltr' }
      const rtl: ListboxContext = { ...shared, dir: 'rtl' }
      let a: ListboxState = createListboxState(ltr)
      let b: ListboxState = createListboxState(rtl)
      for (let step = 0; step < 25; step++) {
        const name = NAV[Math.floor(rand() * NAV.length)] ?? 'Home'
        const mods = { shift: rand() < 0.25, ctrl: rand() < 0.15 }
        const left = listboxReducer(a, key(name, mods), ltr)
        const right = listboxReducer(b, key(swap(name), mods), rtl)
        expect(right.state.activeKey).toBe(left.state.activeKey)
        expect([...right.state.selectedKeys]).toEqual([...left.state.selectedKeys])
        expect(right.effects).toEqual(left.effects)
        expect(right.handled).toBe(left.handled)
        a = left.state
        b = right.state
        compared++
      }
    }
    expect(compared).toBe(15000)
  })

  test('LBX-69 seed 0x5a9b0c, 500 random sessions × 30 events with the collection, disabled keys and mode changing under the state: the active option is always enabled now, and no disabled or unknown key is ever added', () => {
    const rand = mulberry32(0x5a9b0c)
    const KEYS = [...NAV, 'م', 'ا', 'a', 'Escape']
    const LABELS = ['أحمد', 'محمد', 'مريم', 'apple', 'آمنة', 'سارة']
    const randomContext = (previous?: ListboxContext): ListboxContext => {
      const count = Math.floor(rand() * 10)
      const items: ItemInput[] = []
      let section: { key: string; textValue: string; disabled: boolean; children: ItemInput[] } | null = null
      for (let i = 0; i < count; i++) {
        const option = { key: `k${Math.floor(rand() * 12)}-${i}`, textValue: LABELS[Math.floor(rand() * LABELS.length)] ?? 'x', disabled: rand() < 0.25 }
        if (rand() < 0.2) {
          section = { key: `s${i}`, textValue: 'قسم', disabled: rand() < 0.3, children: [] }
          items.push(section)
        }
        if (section !== null && rand() < 0.7) section.children.push(option)
        else items.push(option)
      }
      const collection = previous !== undefined && rand() < 0.3 ? previous.collection : toCollection(items)
      const keys = collection.keys()
      const ctx: ListboxContext = {
        collection,
        dir: rand() < 0.5 ? 'rtl' : 'ltr',
        now: () => 0,
        selectionMode: (['none', 'single', 'multiple'] as const)[Math.floor(rand() * 3)] ?? 'single',
        orientation: (['vertical', 'horizontal', 'grid'] as const)[Math.floor(rand() * 3)] ?? 'vertical',
        columns: 1 + Math.floor(rand() * 3),
        wrap: rand() < 0.5,
        selectOnFocus: rand() < 0.4,
        focusOnHover: rand() < 0.5,
        disabled: rand() < 0.1,
        loading: rand() < 0.2,
      }
      if (rand() < 0.5) ctx.disabledKeys = new Set(keys.filter(() => rand() < 0.3))
      return ctx
    }

    let events = 0
    for (let session = 0; session < 500; session++) {
      let ctx = randomContext()
      let state: ListboxState = createListboxState(ctx)
      for (let step = 0; step < 30; step++) {
        if (rand() < 0.25) ctx = randomContext(ctx)
        const model = getOptionModel(ctx.collection, ctx.disabledKeys)
        const keys = ctx.collection.keys()
        const pick = (): string => keys[Math.floor(rand() * (keys.length + 1))] ?? 'ghost'
        const roll = rand()
        let event: ListboxEvent
        if (roll < 0.5) event = key(KEYS[Math.floor(rand() * KEYS.length)] ?? 'Home', { shift: rand() < 0.3, ctrl: rand() < 0.2 })
        else if (roll < 0.65) event = { type: 'press', key: pick(), shift: rand() < 0.3, ctrl: rand() < 0.3 }
        else if (roll < 0.72) event = { type: 'pointerMove', key: pick() }
        else if (roll < 0.78) event = { type: 'setActive', key: pick() }
        else if (roll < 0.84) event = { type: 'setSelected', keys: [pick(), pick()] }
        else if (roll < 0.88) event = { type: 'focus', strategy: (['auto', 'selected', 'first', 'last'] as const)[Math.floor(rand() * 4)] }
        else if (roll < 0.92) event = { type: 'selectAll' }
        else if (roll < 0.95) event = { type: 'text', text: 'م' }
        else event = { type: 'sync' }

        const result = listboxReducer(state, event, ctx)
        const next = result.state
        events++

        if (next.activeKey !== null) expect(model.enabled.has(next.activeKey)).toBe(true)
        for (const selected of next.selectedKeys) {
          // A key the state already held may have become disabled (documented); a new one never is.
          if (!state.selectedKeys.has(selected)) expect(model.enabled.has(selected)).toBe(true)
        }
        if (ctx.selectionMode === 'none') expect(next.selectedKeys.size).toBe(0)
        if (ctx.selectionMode === 'single') expect(next.selectedKeys.size).toBeLessThanOrEqual(1)
        expect(next.status).toBe(model.optionKeys.length > 0 ? 'ready' : ctx.loading === true ? 'loading' : 'empty')
        for (const effect of result.effects) {
          if (effect.type === 'focus' || effect.type === 'scrollIntoView') expect(effect.key).toBe(next.activeKey)
          if (effect.type === 'activate') expect(model.enabled.has(effect.key)).toBe(true)
          if (effect.type === 'selectionChange') expect(effect.value).toBe(effect.selectedKeys[0] ?? null)
        }
        // A disabled listbox never activates or adds to its selection through a user event
        // (a mode change may still shrink the selection: that is the repair, not the user).
        if (ctx.disabled === true && (event.type === 'key' || event.type === 'press' || event.type === 'text' || event.type === 'selectAll')) {
          expect(result.effects.some((effect) => effect.type === 'activate')).toBe(false)
          for (const selected of next.selectedKeys) expect(state.selectedKeys.has(selected)).toBe(true)
        }
        // Idempotent repair: a sync straight after any event finds nothing left to fix.
        expect(listboxReducer(next, { type: 'sync' }, ctx).state).toBe(next)
        state = next
      }
    }
    expect(events).toBe(15000)
  })
})
