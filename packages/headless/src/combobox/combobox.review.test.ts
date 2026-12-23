/**
 * Review tests for the combobox engine: inputs the first test file did not reach.
 * Unit-verified only — nothing here ran in a browser, with an IME or against a real server.
 */
import { describe, expect, test } from 'vitest'
import {
  COMBOBOX_CREATE_KEY,
  comboboxReducer,
  comboboxView,
  createCombobox,
  createComboboxState,
  toCollection,
  type Combobox,
  type ComboboxContext,
  type ComboboxEffect,
  type ComboboxEvent,
  type ComboboxState,
  type ItemInput,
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

type Mods = { alt?: boolean; shift?: boolean; ctrl?: boolean; meta?: boolean; composing?: boolean }
const key = (k: string, mods: Mods = {}): ComboboxEvent => ({ type: 'key', key: k, ...mods })
const input = (text: string, composing?: boolean): ComboboxEvent =>
  composing === undefined ? { type: 'input', text } : { type: 'input', text, composing }
const optionKeys = (cb: Combobox): string[] => cb.view.rows.filter((row) => row.kind === 'option').map((row) => row.key)

const RLM = '\u200f'
const LRM = '\u200e'
const NBSP = '\u00a0'

describe('combobox — review: the empty value', () => {
  test('CBX-49 an empty key or empty free text is null, at creation and through setValue', () => {
    expect(createCombobox({ items: ['a'], value: '' }).value).toBeNull()
    expect(createCombobox({ items: ['a'], value: { key: null, text: '' } }).value).toBeNull()
    expect(createComboboxState({ collection: toCollection(['a']) }, { value: '' }).value).toBeNull()

    const cb = createCombobox({ items: ['a'], value: 'a' })
    cb.send({ type: 'setValue', value: '' })
    expect(cb.value).toBeNull()
    expect(cb.inputValue).toBe('')
    cb.send({ type: 'setValue', value: 'a' })
    cb.send({ type: 'setValue', value: { key: null, text: '' } })
    expect(cb.value).toBeNull()
    expect(cb.inputValue).toBe('')
    // Free text with content is still a value, exactly as given.
    cb.send({ type: 'setValue', value: { key: null, text: ' نص ' } })
    expect(cb.value).toEqual({ key: null, text: ' نص ' })
  })

  test('CBX-50 free text made only of spaces, NBSP or bidi marks commits null on Enter and on blur, never an invisible value', () => {
    for (const blank of ['   ', NBSP, RLM, `${LRM} ${RLM}`, '\t']) {
      const onEnter = createCombobox({ items: ['القاهرة'], allowsCustomValue: true })
      onEnter.send({ type: 'focus' })
      onEnter.send(input(blank))
      onEnter.send(key('Enter'))
      expect(onEnter.value).toBeNull()
      expect(onEnter.inputValue).toBe('')

      const effects: ComboboxEffect[] = []
      const onBlur = createCombobox({ items: ['القاهرة'], allowsCustomValue: true, value: 'القاهرة', onEffect: (effect) => effects.push(effect) })
      onBlur.send({ type: 'focus' })
      onBlur.send(input(blank))
      onBlur.send({ type: 'blur' })
      expect(onBlur.value).toBeNull()
      expect(onBlur.inputValue).toBe('')
      expect(effects).toContainEqual({ type: 'commit', value: null, reason: 'blur' })
      expect(effects.filter((effect) => effect.type === 'commit').length).toBe(1)
    }
    // Visible characters are kept as typed, edge spaces included: nothing is silently corrected.
    const kept = createCombobox({ items: ['القاهرة'], allowsCustomValue: true })
    kept.send({ type: 'focus' })
    kept.send(input(' طنطا '))
    kept.send({ type: 'blur' })
    expect(kept.value).toEqual({ key: null, text: ' طنطا ' })
  })

  test('CBX-51 when the value may not be cleared, blank free text reverts to the committed value and says so', () => {
    const effects: ComboboxEffect[] = []
    const cb = createCombobox({
      items: ['القاهرة'],
      allowsCustomValue: true,
      clearable: false,
      value: 'القاهرة',
      onEffect: (effect) => effects.push(effect),
    })
    cb.send({ type: 'focus' })
    cb.send(input('   '))
    effects.length = 0
    cb.send({ type: 'blur' })
    expect(cb.value).toEqual({ key: 'القاهرة', text: 'القاهرة' })
    expect(cb.inputValue).toBe('القاهرة')
    expect(effects).toEqual([
      { type: 'inputChange', text: 'القاهرة', reason: 'revert' },
      { type: 'close', reason: 'blur' },
    ])
  })
})

describe('combobox — review: asynchronous options', () => {
  test('CBX-52 while an answer is awaited nothing is highlighted, so Enter cannot commit a row of the previous query', () => {
    const cb = createCombobox({ items: ['ألف', 'باء', 'جيم'], filter: 'remote' })
    cb.send({ type: 'focus' })
    cb.send(input('x'))
    expect(cb.state.pending).toEqual({ id: 1, query: 'x' })
    expect(optionKeys(cb)).toEqual(['ألف', 'باء', 'جيم']) // the old rows are still shown
    expect(cb.state.activeKey).toBeNull()
    const enter = cb.send(key('Enter'))
    expect(enter.effects).toEqual([])
    expect(enter.handled).toBe(true) // swallowed: the form is not submitted with text that is not a value
    expect(cb.value).toBeNull()
    expect(cb.inputValue).toBe('x')

    // The answer arrives: now the first real row is highlighted and Enter picks it.
    expect(cb.resolve(1, ['xenon', 'xylophone'])).toBe(true)
    expect(cb.state.activeKey).toBe('xenon')
    cb.send(key('Enter'))
    expect(cb.value).toEqual({ key: 'xenon', text: 'xenon' })
  })

  test('CBX-53 a row the user moved to by hand while loading survives the answer if it is still there, and is replaced by the first row if not', () => {
    const stays = createCombobox({ items: ['ألف', 'باء', 'جيم'], filter: 'remote' })
    stays.send(input('ب'))
    stays.send(key('ArrowDown'))
    stays.send(key('ArrowDown'))
    expect(stays.state.activeKey).toBe('باء')
    stays.resolve(1, ['بيت', 'باء'])
    expect(stays.state.activeKey).toBe('باء')

    const gone = createCombobox({ items: ['ألف', 'باء', 'جيم'], filter: 'remote' })
    gone.send(input('ب'))
    gone.send(key('ArrowDown'))
    expect(gone.state.activeKey).toBe('ألف')
    gone.resolve(1, ['بيت', 'باب'])
    expect(gone.state.activeKey).toBe('بيت')

    // With autoHighlight off nothing is highlighted after the answer either.
    const off = createCombobox({ items: ['ألف'], filter: 'remote', autoHighlight: false })
    off.send(input('ب'))
    off.send(key('ArrowDown'))
    off.resolve(1, ['بيت'])
    expect(off.state.activeKey).toBeNull()
  })

  test('CBX-54 going back to a query the collection already answers highlights at once and issues no load', () => {
    const cb = createCombobox({ items: [], filter: 'remote' })
    cb.send(input('اس'))
    cb.resolve(1, ['أسوان', 'أسيوط'])
    const longer = cb.send(input('اسو'))
    expect(longer.effects).toContainEqual({ type: 'load', requestId: 2, query: 'اسو' })
    expect(cb.state.activeKey).toBeNull()
    const back = cb.send(input('اس'))
    expect(back.effects).toContainEqual({ type: 'abort', requestId: 2 })
    expect(back.effects.some((effect) => effect.type === 'load')).toBe(false)
    expect(cb.state.pending).toBeNull()
    expect(cb.state.activeKey).toBe('أسوان')
    // The aborted answer can no longer replace the options.
    expect(cb.resolve(2, ['x'])).toBe(false)
    expect(optionKeys(cb)).toEqual(['أسوان', 'أسيوط'])
  })

  test('CBX-55 local options replaced under an open popup: the highlight is repaired to the first match, not dropped', () => {
    const cb = createCombobox({ items: ['aa', 'ab', 'ac'] })
    cb.send(input('a'))
    cb.send(key('ArrowDown'))
    expect(cb.state.activeKey).toBe('ab')
    cb.update({ items: ['ax', 'ay'] })
    expect(cb.state.activeKey).toBe('ax')
    // The highlighted option becomes disabled: same repair.
    cb.update({ disabledKeys: new Set(['ax']) })
    expect(cb.state.activeKey).toBe('ay')
    // Nothing left to highlight.
    cb.update({ disabledKeys: new Set(['ax', 'ay']) })
    expect(cb.state.activeKey).toBeNull()
    expect(cb.send(key('Enter')).effects).toEqual([])
  })
})

describe('combobox — review: create row', () => {
  test('CBX-56 a query with nothing comparable in it (bare diacritic, tatweel, lone hamza) offers no create row', () => {
    for (const query of ['\u064e', 'ـ', 'ـ\u0651', 'ء', ' ', RLM]) {
      const cb = createCombobox({ items: ['القاهرة', 'أسوان'], allowsCreate: true })
      cb.send(input(query))
      // «ء» and tatweel are looked for as written (FIX-07) and neither option has one; the other queries are empty.
      const literal = /[\u0640\u0621]/.test(query)
      expect(cb.view.rows.map((row) => row.kind), JSON.stringify(query)).toEqual(literal ? [] : ['option', 'option'])
      expect(cb.send({ type: 'press', key: COMBOBOX_CREATE_KEY }).effects).toEqual([])
    }
    // One real letter is enough.
    const real = createCombobox({ items: ['القاهرة', 'أسوان'], allowsCreate: true })
    real.send(input('طـ'))
    expect(real.view.rows.map((row) => row.kind)).toEqual(['create'])
  })

  test('CBX-57 choosing the create row ends the edit: the next value sync rewrites the text even though the input has focus', () => {
    const cb = createCombobox({ items: ['أحمد'], allowsCreate: true })
    cb.send({ type: 'focus' })
    cb.send(input('سارة '))
    cb.send(key('Enter'))
    expect(cb.state.query).toBe('')
    expect(cb.inputValue).toBe('سارة ')
    cb.update({ items: ['أحمد', 'سارة'] })
    cb.send({ type: 'setValue', value: 'سارة' })
    expect(cb.inputValue).toBe('سارة')
    // Reopening shows every option with the new value highlighted, as after any commit.
    cb.send(key('ArrowDown'))
    expect(optionKeys(cb)).toEqual(['أحمد', 'سارة'])
    expect(cb.state.activeKey).toBe('سارة')
  })
})

describe('combobox — review: matching', () => {
  test('CBX-58 a query may mix digit systems, and ranges point into the original text', () => {
    const cb = createCombobox({ items: ['شقة 20', 'شقة ٢١', 'شقة ۲۲', 'فيلا 3'] })
    const shown = (query: string): [string, string[]][] => {
      cb.send(input(query))
      return cb.view.rows.map((row) => [row.key, row.ranges.map(([start, end]) => row.textValue.slice(start, end))])
    }
    expect(shown('٢0')).toEqual([['شقة 20', ['20']]])
    expect(shown('2۱')).toEqual([['شقة ٢١', ['٢١']]])
    expect(shown('۲2')).toEqual([['شقة ۲۲', ['۲۲']]])
    expect(shown('شقه ٢')).toEqual([
      ['شقة 20', ['شقة 2']],
      ['شقة ٢١', ['شقة ٢']],
      ['شقة ۲۲', ['شقة ۲']],
    ])
    // The option texts were never rewritten.
    expect(cb.context.collection.keys()).toEqual(['شقة 20', 'شقة ٢١', 'شقة ۲۲', 'فيلا 3'])
  })

  test('CBX-59 ranges never split a surrogate pair and skip a leading bidi mark in the option text', () => {
    const cb = createCombobox({ items: ['😀 فرح', 'حزن 😢', `${RLM}القاهرة`, 'مُحَمَّد'] })
    const slices = (query: string): string[][] => {
      cb.send(input(query))
      return cb.view.rows.map((row) => row.ranges.map(([start, end]) => row.textValue.slice(start, end)))
    }
    expect(slices('😢')).toEqual([['😢']])
    expect(slices('فرح')).toEqual([['فرح']])
    expect(slices('القاهره')).toEqual([['القاهرة']])
    expect(optionKeys(cb)).toEqual([`${RLM}القاهرة`])
    expect(slices('محمد')).toEqual([['مُحَمَّد']])
    for (const row of cb.view.rows) {
      for (const [start, end] of row.ranges) {
        expect(start).toBeGreaterThanOrEqual(0)
        expect(end).toBeLessThanOrEqual(row.textValue.length)
        expect(start).toBeLessThan(end)
      }
    }
  })

  test('CBX-60 an extremely long query filters to nothing quickly and the text is kept as typed', () => {
    const cb = createCombobox({ items: ['القاهرة', 'أسوان'] })
    const long = 'ب'.repeat(100_000)
    const started = Date.now()
    cb.send(input(long))
    expect(Date.now() - started).toBeLessThan(3000)
    expect(cb.inputValue).toBe(long)
    expect(cb.view.status).toBe('empty')
    expect(cb.state.activeKey).toBeNull()
  })
})

describe('combobox — review: repeated operations', () => {
  test('CBX-61 repeating an event that already took effect changes nothing the second time', () => {
    const ctx: ComboboxContext = { collection: toCollection(['القاهرة', 'أسوان', { key: 'off', textValue: 'الأقصر', disabled: true }]) }
    const repeatable: ComboboxEvent[] = [
      { type: 'focus' },
      input('ا'),
      { type: 'pointerMove', key: 'أسوان' },
      { type: 'compositionStart' },
      { type: 'compositionEnd' },
      { type: 'press', key: 'أسوان' },
      { type: 'setValue', value: 'القاهرة' },
      { type: 'setInputValue', text: 'القاهرة' },
      { type: 'open' },
      { type: 'close' },
      { type: 'sync' },
      { type: 'clear' },
      { type: 'blur' },
      { type: 'loaded', requestId: 1 },
    ]
    let state: ComboboxState = createComboboxState(ctx)
    for (const event of repeatable) {
      state = comboboxReducer(state, event, ctx).state
      const again = comboboxReducer(state, event, ctx)
      expect(again.state).toBe(state)
      expect(again.effects.filter((effect) => effect.type !== 'focusInput')).toEqual([])
    }
  })
})

describe('combobox — review: properties', () => {
  const TEXTS = ['', 'ا', 'اس', 'مح', 'القاهرة', 'zz', ' ', `ال${RLM}`, '\u064e', '١', 'ـ', NBSP, '😀']
  const LABELS = ['القاهرة', 'الإسكندرية', 'أسوان', 'أحمد', 'محمد', 'مُحَمَّد علي', 'شقة ١', 'Aswan', '😀 فرح', `${RLM}طنطا`]
  const KEYS = ['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'PageDown', 'PageUp', 'Tab']

  test('CBX-62 seed 0x5eed0a7, 500 random sessions × 40 events through the controller with options replaced and answered at random: no stale highlight, no empty value, no orphan request', () => {
    const rand = mulberry32(0x5eed0a7)
    const pickFrom = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)] as T
    const randomItems = (): ItemInput[] =>
      LABELS.filter(() => rand() < 0.6).map((label) => ({ key: label, disabled: rand() < 0.2 }))
    let events = 0
    for (let session = 0; session < 500; session++) {
      const remote = rand() < 0.5
      const custom = rand() < 0.4
      const autoHighlight = rand() < 0.3 ? rand() < 0.5 : undefined
      const loads: number[] = []
      const options: Parameters<typeof createCombobox>[0] = {
        items: randomItems(),
        filter: remote ? 'remote' : 'local',
        allowsCustomValue: custom,
        allowsCreate: rand() < 0.3,
        clearable: rand() < 0.8,
        openOnFocus: rand() < 0.2,
        filterWhileComposing: rand() < 0.3,
        onEffect: (effect) => {
          if (effect.type === 'load') loads.push(effect.requestId)
        },
      }
      if (autoHighlight !== undefined) options.autoHighlight = autoHighlight
      if (rand() < 0.4) options.blurBehavior = rand() < 0.5 ? 'commit' : 'revert'
      const cb = createCombobox(options)

      for (let step = 0; step < 40; step++) {
        const before = cb.state
        const roll = rand()
        let sent: ComboboxEvent | null = null
        let effects: readonly ComboboxEffect[] = []
        if (roll < 0.3) sent = rand() < 0.2 ? input(pickFrom(TEXTS), rand() < 0.7) : input(pickFrom(TEXTS))
        else if (roll < 0.55) sent = key(pickFrom(KEYS), { alt: rand() < 0.1 })
        else if (roll < 0.58) sent = { type: 'compositionStart' }
        else if (roll < 0.62) sent = rand() < 0.5 ? { type: 'compositionEnd' } : { type: 'compositionEnd', text: pickFrom(TEXTS) }
        else if (roll < 0.68) sent = { type: 'press', key: rand() < 0.2 ? COMBOBOX_CREATE_KEY : pickFrom([...LABELS, 'ghost']) }
        else if (roll < 0.72) sent = { type: 'pointerMove', key: pickFrom([...LABELS, 'ghost']) }
        else if (roll < 0.76) sent = { type: 'toggle' }
        else if (roll < 0.8) sent = rand() < 0.5 ? { type: 'blur' } : { type: 'focus' }
        else if (roll < 0.82) sent = { type: 'clear' }
        else if (roll < 0.9) {
          // Answer a request: the current one, or a stale one.
          const id = rand() < 0.7 && before.pending !== null ? before.pending.id : Math.max(0, before.requestSeq - 1 - Math.floor(rand() * 2))
          const current = before.pending !== null && before.pending.id === id
          const accepted = rand() < 0.85 ? cb.resolve(id, randomItems()) : cb.reject(id)
          expect(accepted).toBe(current)
          if (!current) expect(cb.state).toBe(before)
        } else if (roll < 0.96) effects = cb.update(rand() < 0.5 ? { items: randomItems() } : { disabledKeys: new Set(LABELS.filter(() => rand() < 0.3)) }).effects
        else sent = { type: 'setValue', value: rand() < 0.3 ? null : rand() < 0.2 ? '' : pickFrom(LABELS) }
        if (sent !== null) effects = cb.send(sent).effects
        events++

        const state = cb.state
        const view = cb.view
        // Popup and highlight against the options as they are now.
        if (!state.open) expect(state.activeKey).toBeNull()
        if (state.activeKey !== null) {
          const row = view.rows.find((candidate) => candidate.key === state.activeKey)
          expect(row).toBeDefined()
          expect(row?.disabled).toBe(false)
          expect(row?.kind === 'option' || row?.kind === 'create').toBe(true)
        }
        // A text change that starts a request never leaves an automatic highlight on the old rows.
        if (sent !== null && (sent.type === 'input' || sent.type === 'compositionEnd' || sent.type === 'clear') && effects.some((effect) => effect.type === 'load')) {
          expect(state.activeKey).toBeNull()
        }
        // The value is null or has content; it is never the create row and never an empty shell.
        if (state.value !== null) {
          expect(state.value.key).not.toBe(COMBOBOX_CREATE_KEY)
          expect(state.value.key).not.toBe('')
          expect(state.value.key === null && state.value.text.trim() === '').toBe(false)
          if (state.value.key === null && state.value !== before.value && sent?.type !== 'setValue') expect(custom).toBe(true)
        }
        // Requests: local filtering has none; ids only grow; the pending one is the last load issued.
        if (!remote) {
          expect(state.pending).toBeNull()
          expect(loads).toEqual([])
        }
        expect(state.requestSeq).toBeGreaterThanOrEqual(before.requestSeq)
        if (state.pending !== null) expect(state.pending.id).toBe(loads[loads.length - 1])
        for (let i = 1; i < loads.length; i++) expect(loads[i]).toBeGreaterThan(loads[i - 1] ?? 0)
        // A commit effect is emitted exactly when the value changed by something other than a controlled sync.
        const changed = JSON.stringify(state.value) !== JSON.stringify(before.value)
        if (sent !== null) {
          expect(effects.filter((effect) => effect.type === 'commit').length).toBe(changed && sent.type !== 'setValue' ? 1 : 0)
        }
        // While composing without filterWhileComposing, an input never filters or opens.
        if (sent?.type === 'input' && state.composing && options.filterWhileComposing !== true) {
          expect(state.query).toBe(before.query)
          expect(state.open).toBe(before.open)
        }
        // The view is a pure function of state and context.
        expect(comboboxView(state, cb.context)).toEqual(view)
      }
    }
    expect(events).toBe(20000)
  })
})
