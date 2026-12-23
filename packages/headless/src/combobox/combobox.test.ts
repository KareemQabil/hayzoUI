import { describe, expect, test } from 'vitest'
import { normalizeForSearch } from '@hayzo/arabic'
import {
  COMBOBOX_CREATE_KEY,
  COMBOBOX_SEARCH,
  EngineInputError,
  cleanQuery,
  comboboxReducer,
  comboboxView,
  createCombobox,
  createComboboxState,
  defaultComboboxMatcher,
  isCurrentRequest,
  toCollection,
  type Combobox,
  type ComboboxContext,
  type ComboboxEffect,
  type ComboboxEvent,
  type ComboboxMatcher,
  type ComboboxState,
  type HighlightRange,
  type ItemInput,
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

type Mods = { alt?: boolean; shift?: boolean; ctrl?: boolean; meta?: boolean; composing?: boolean }
const key = (k: string, mods: Mods = {}): ComboboxEvent => ({ type: 'key', key: k, ...mods })
const input = (text: string, composing?: boolean): ComboboxEvent =>
  composing === undefined ? { type: 'input', text } : { type: 'input', text, composing }
const types = (effects: readonly ComboboxEffect[]): string[] => effects.map((effect) => effect.type)
const optionKeys = (cb: Combobox): string[] => cb.view.rows.filter((row) => row.kind === 'option').map((row) => row.key)

const CITIES = ['القاهرة', 'الإسكندرية', 'أسوان', 'الأقصر'] as const

// ---------------------------------------------------------------------------
// Smallest usage
// ---------------------------------------------------------------------------

describe('combobox — smallest usage', () => {
  test('CBX-01 the README snippet works with zero configuration', () => {
    const city = createCombobox({ items: ['القاهرة', 'الإسكندرية', 'أسوان'] })
    city.send({ type: 'input', text: 'اسك' }) // no hamza typed
    city.send({ type: 'key', key: 'Enter' })

    expect(city.value).toEqual({ key: 'الإسكندرية', text: 'الإسكندرية' })
    expect(city.inputValue).toBe('الإسكندرية')
    expect(city.open).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Text, value, filtering
// ---------------------------------------------------------------------------

describe('combobox — text, value and filtering', () => {
  test('CBX-02 typing opens the popup, filters tolerantly and passes highlight ranges through', () => {
    const cb = createCombobox({ items: CITIES })
    const result = cb.send(input('اس'))
    expect(cb.open).toBe(true)
    expect(result.handled).toBe(false) // the input keeps its own event
    expect(types(result.effects)).toEqual(['inputChange', 'open', 'announce'])
    expect(result.effects[1]).toEqual({ type: 'open', reason: 'input' })
    expect(cb.view.rows.map((row) => [row.key, row.ranges])).toEqual([
      ['الإسكندرية', [[2, 4]]],
      ['أسوان', [[0, 2]]],
    ])
    expect(cb.state.activeKey).toBe('الإسكندرية')
  })

  test('CBX-03 highlight ranges are offsets into the original text and cover trailing tashkeel', () => {
    const cb = createCombobox({ items: ['مُحَمَّد', 'أحمد'] })
    cb.send(input('محم'))
    const row = cb.view.rows[0]
    expect(row?.key).toBe('مُحَمَّد')
    expect(row?.ranges).toEqual([[0, 7]]) // «مُحَمَّ»: the shadda and fatha after the last matched letter are inside
    expect('مُحَمَّد'.slice(0, 7)).toBe('مُحَمَّ')
  })

  test('CBX-04 the text in the input and the committed value are separate until a commit', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send(input('الق'))
    expect(cb.inputValue).toBe('الق')
    expect(cb.value).toBeNull()
    const enter = cb.send(key('Enter'))
    expect(enter.handled).toBe(true)
    expect(enter.effects).toEqual([
      { type: 'inputChange', text: 'القاهرة', reason: 'commit' },
      { type: 'commit', value: { key: 'القاهرة', text: 'القاهرة' }, reason: 'enter' },
      { type: 'close', reason: 'commit' },
    ])
    expect(cb.state.query).toBe('')
    cb.send(input('القاهر'))
    expect(cb.value).toEqual({ key: 'القاهرة', text: 'القاهرة' }) // editing does not touch the value
  })

  test('CBX-05 an empty combobox has the value null: emptying the text clears the value at once', () => {
    const cb = createCombobox({ items: CITIES, value: 'أسوان' })
    expect(cb.inputValue).toBe('أسوان')
    const cleared = cb.send(input(''))
    expect(cb.value).toBeNull()
    expect(cleared.effects).toContainEqual({ type: 'commit', value: null, reason: 'clear' })
    expect(cb.open).toBe(false)

    const locked = createCombobox({ items: CITIES, value: 'أسوان', clearable: false })
    locked.send(input(''))
    expect(locked.value).toEqual({ key: 'أسوان', text: 'أسوان' })
    locked.send({ type: 'blur' })
    expect(locked.inputValue).toBe('أسوان')
  })

  test('CBX-06 strict values highlight the first match; free text does not, so Enter keeps what was typed', () => {
    const strict = createCombobox({ items: CITIES })
    strict.send(input('ال'))
    expect(strict.state.activeKey).toBe('القاهرة')

    const free = createCombobox({ items: CITIES, allowsCustomValue: true })
    free.send(input('ال'))
    expect(free.state.activeKey).toBeNull()
    const enter = free.send(key('Enter'))
    expect(enter.handled).toBe(true)
    expect(free.value).toEqual({ key: null, text: 'ال' })
    expect(free.open).toBe(false)
  })

  test('CBX-07 free text that is exactly an option commits that option; near matches are not silently corrected', () => {
    const cb = createCombobox({ items: CITIES, allowsCustomValue: true })
    cb.send(input('أسوان'))
    cb.send(key('Enter'))
    expect(cb.value).toEqual({ key: 'أسوان', text: 'أسوان' })
    cb.send(input('اسوان')) // typed without the hamza
    cb.send(key('Enter'))
    expect(cb.value).toEqual({ key: null, text: 'اسوان' })
    expect(cb.inputValue).toBe('اسوان')
  })

  test('CBX-08 strict values: Enter with no match changes nothing and is swallowed only while open', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send(input('zzz'))
    expect(cb.view.status).toBe('empty')
    const before = cb.state
    const enter = cb.send(key('Enter'))
    expect(enter.handled).toBe(true)
    expect(cb.state).toBe(before)
    cb.send(key('Escape'))
    expect(cb.send(key('Enter')).handled).toBe(false) // closed: the form may submit
  })

  test('CBX-09 Arabic tolerance: ة≈ه, ى≈ي, tashkeel and tatweel in the query, digits in any numeral system', () => {
    const cb = createCombobox({ items: ['فاطمة', 'مصطفى', 'مُنى', 'شقة 3', 'شقة ١٢', 'طابق ۷'] })
    cb.send(input('فاطمه'))
    expect(optionKeys(cb)).toEqual(['فاطمة'])
    cb.send(input('مصطفي'))
    expect(optionKeys(cb)).toEqual(['مصطفى'])
    cb.send(input('مـــنى'))
    expect(optionKeys(cb)).toEqual(['مُنى'])
    cb.send(input('مَنَي'))
    expect(optionKeys(cb)).toEqual(['مُنى'])
    cb.send(input('شقه ٣'))
    expect(optionKeys(cb)).toEqual(['شقة 3'])
    cb.send(input('12'))
    expect(optionKeys(cb)).toEqual(['شقة ١٢'])
    cb.send(input('7'))
    expect(optionKeys(cb)).toEqual(['طابق ۷'])
  })

  test('CBX-10 invisible characters typed by a keyboard (RLM, LRM, ZWNJ) do not break the match or alter the text', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send(input('اس\u200f'))
    expect(optionKeys(cb)).toEqual(['الإسكندرية', 'أسوان'])
    expect(cb.inputValue).toBe('اس\u200f')
    cb.send(input('ا\u200cس\u200e'))
    expect(optionKeys(cb)).toEqual(['الإسكندرية', 'أسوان'])
    expect(cleanQuery('\u200fاس\u200c')).toBe('اس')
    cb.send(input('\u200f'))
    expect(optionKeys(cb)).toEqual([...CITIES]) // nothing visible was typed: show everything
  })

  test('CBX-48 a query pasted in Arabic presentation forms (from a PDF) matches ordinary letters', () => {
    const cb = createCombobox({ items: ['بلال', 'عبد الله', 'خالد'], allowsCreate: true })
    const pasted = '\ufe91\ufefc\ufedd' // ﺑ + ﻼ + ﻝ: three code points that read «بلال»
    cb.send(input(pasted))
    expect(optionKeys(cb)).toEqual(['بلال'])
    expect(cb.view.rows.some((row) => row.kind === 'create')).toBe(false) // it IS «بلال»: no duplicate offered
    expect(cb.inputValue).toBe(pasted) // the text itself is untouched
    cb.send(input('عبد \ufdf2')) // the single-character ligature «ﷲ»
    expect(optionKeys(cb)).toEqual(['عبد الله'])
  })

  test('CBX-11 a supplied matcher decides visibility and its ranges are passed through by identity', () => {
    const RANGES: readonly HighlightRange[] = Object.freeze([[1, 2]] as const)
    const calls: [string, string, string][] = []
    const matcher: ComboboxMatcher = (query, text, k) => {
      calls.push([query, text, k])
      return { match: text.endsWith(query), ranges: RANGES }
    }
    const cb = createCombobox({ items: [{ key: 'cai', textValue: 'القاهرة' }, { key: 'alx', textValue: 'الإسكندرية' }], matcher })
    cb.send(input('ية'))
    expect(calls).toEqual([
      ['ية', 'القاهرة', 'cai'],
      ['ية', 'الإسكندرية', 'alx'],
    ])
    expect(cb.view.rows.map((row) => row.key)).toEqual(['alx'])
    expect(cb.view.rows[0]?.ranges).toBe(RANGES)
    const before = calls.length
    void cb.view
    cb.send(key('ArrowDown'))
    expect(calls.length).toBe(before) // one pass per query, not per event
  })

  test('CBX-12 the default matcher is the tolerant match of @hayzo/arabic with the full profile', () => {
    expect(COMBOBOX_SEARCH).toEqual({ hamza: true, alefMaqsura: true, taaMarbuta: true, ignoreSpaces: false })
    expect(defaultComboboxMatcher('ESK', 'Eskandria', 'k')).toEqual({ match: true, ranges: [[0, 3]] })
    expect(defaultComboboxMatcher('قاهره', 'القاهرة', 'k')).toEqual({ match: true, ranges: [[2, 7]] })
    expect(defaultComboboxMatcher('رياض', 'القاهرة', 'k').match).toBe(false)
  })

  test('CBX-13 sections are shown only while one of their options is visible', () => {
    const cb = createCombobox({
      items: [
        { key: 'eg', textValue: 'مصر', children: [{ key: 'cai', textValue: 'القاهرة' }, { key: 'alx', textValue: 'الإسكندرية' }] },
        { key: 'sa', textValue: 'السعودية', children: [{ key: 'ruh', textValue: 'الرياض' }, { key: 'jed', textValue: 'جدة' }] },
      ],
    })
    cb.send(input('جد'))
    expect(cb.view.rows.map((row) => [row.key, row.kind, row.section])).toEqual([
      ['sa', 'section', null],
      ['jed', 'option', 'sa'],
    ])
    expect(cb.view.count).toBe(1)
    cb.send(key('ArrowDown'))
    expect(cb.state.activeKey).toBe('jed') // a section header is never highlighted
  })
})

// ---------------------------------------------------------------------------
// Keyboard and open/close rules
// ---------------------------------------------------------------------------

describe('combobox — keyboard and popup', () => {
  test('CBX-14 ArrowDown opens a closed popup and highlights the first option, or the selected one', () => {
    const cb = createCombobox({ items: CITIES })
    const down = cb.send(key('ArrowDown'))
    expect(down.handled).toBe(true)
    expect(down.effects).toEqual([
      { type: 'open', reason: 'arrow' },
      { type: 'scrollIntoView', key: 'القاهرة' },
    ])
    expect(cb.state.activeKey).toBe('القاهرة')

    const chosen = createCombobox({ items: CITIES, value: 'أسوان' })
    chosen.send(key('ArrowDown'))
    expect(optionKeys(chosen)).toEqual([...CITIES]) // not narrowed by the committed text
    expect(chosen.state.activeKey).toBe('أسوان')
  })

  test('CBX-15 Alt+ArrowDown opens without highlighting; Alt+ArrowUp closes without committing', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send(key('ArrowDown', { alt: true }))
    expect(cb.open).toBe(true)
    expect(cb.state.activeKey).toBeNull()
    cb.send(key('ArrowDown'))
    const up = cb.send(key('ArrowUp', { alt: true }))
    expect(up.effects).toEqual([{ type: 'close', reason: 'alt-arrow' }])
    expect(cb.value).toBeNull()
    expect(cb.state.activeKey).toBeNull()
  })

  test('CBX-16 ArrowUp on a closed popup opens it on the last option', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send(key('ArrowUp'))
    expect(cb.open).toBe(true)
    expect(cb.state.activeKey).toBe('الأقصر')
  })

  test('CBX-17 arrows wrap by default, skip disabled options, and stop at the ends when wrap is off', () => {
    const items: ItemInput[] = ['a', { key: 'b', disabled: true }, 'c']
    const cb = createCombobox({ items })
    cb.send(key('ArrowDown'))
    cb.send(key('ArrowDown'))
    expect(cb.state.activeKey).toBe('c')
    cb.send(key('ArrowDown'))
    expect(cb.state.activeKey).toBe('a')
    cb.send(key('ArrowUp'))
    expect(cb.state.activeKey).toBe('c')

    const flat = createCombobox({ items, wrap: false })
    flat.send(key('ArrowUp'))
    flat.send(key('ArrowDown'))
    expect(flat.state.activeKey).toBe('c')
  })

  test('CBX-18 PageDown and PageUp move by a page while open and are not ours while closed', () => {
    const cb = createCombobox({ items: Array.from({ length: 30 }, (_, i) => `k${i}`) })
    expect(cb.send(key('PageDown')).handled).toBe(false)
    cb.send(key('ArrowDown'))
    cb.send(key('PageDown'))
    expect(cb.state.activeKey).toBe('k10')
    cb.send(key('PageDown'))
    cb.send(key('PageDown'))
    expect(cb.state.activeKey).toBe('k29')
    cb.send(key('PageUp'))
    expect(cb.state.activeKey).toBe('k19')
  })

  test('CBX-19 Home, End, ArrowLeft, ArrowRight and Tab belong to the input caret in both directions of text', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send(input('ال'))
    const before = cb.state
    for (const caret of ['Home', 'End', 'ArrowLeft', 'ArrowRight', 'Tab', 'a', 'ض']) {
      expect(cb.send(key(caret)).handled).toBe(false)
    }
    expect(cb.send(key('ArrowDown', { ctrl: true })).handled).toBe(false)
    expect(cb.state).toBe(before)
  })

  test('CBX-20 the first Escape closes and keeps the text; the second clears text and value; the third is not ours', () => {
    const cb = createCombobox({ items: CITIES, value: 'أسوان' })
    cb.send(input('أسو'))
    const first = cb.send(key('Escape'))
    expect(first.handled).toBe(true)
    expect(first.effects).toEqual([{ type: 'close', reason: 'escape' }])
    expect(cb.inputValue).toBe('أسو')
    expect(cb.value).toEqual({ key: 'أسوان', text: 'أسوان' })

    const second = cb.send(key('Escape'))
    expect(second.handled).toBe(true)
    expect(second.effects).toEqual([
      { type: 'inputChange', text: '', reason: 'clear' },
      { type: 'commit', value: null, reason: 'escape' },
    ])
    const third = cb.send(key('Escape'))
    expect(third.handled).toBe(false) // an enclosing dialog may now close
    expect(third.effects).toEqual([])
  })

  test('CBX-21 the second Escape does nothing when clearing is not allowed', () => {
    for (const options of [{ clearOnEscape: false }, { clearable: false }]) {
      const cb = createCombobox({ items: CITIES, value: 'أسوان', ...options })
      cb.send(key('ArrowDown'))
      expect(cb.send(key('Escape')).handled).toBe(true)
      const second = cb.send(key('Escape'))
      expect(second.handled).toBe(false)
      expect(cb.value).toEqual({ key: 'أسوان', text: 'أسوان' })
    }
  })

  test('CBX-22 a click commits the option and hands focus back to the input; disabled and hidden rows are ignored', () => {
    const cb = createCombobox({ items: ['a', { key: 'b', disabled: true }, 'c'] })
    cb.send(key('ArrowDown'))
    expect(cb.send({ type: 'press', key: 'b' }).handled).toBe(false)
    const hover = cb.send({ type: 'pointerMove', key: 'c' })
    expect(cb.state.activeKey).toBe('c')
    expect(hover.effects).toEqual([]) // hovering never scrolls
    const press = cb.send({ type: 'press', key: 'c' })
    expect(types(press.effects)).toEqual(['inputChange', 'commit', 'focusInput', 'close'])
    expect(cb.value).toEqual({ key: 'c', text: 'c' })
    expect(cb.send({ type: 'press', key: 'a' }).handled).toBe(false) // closed
  })

  test('CBX-23 the trigger button shows every option whatever the text, highlights the selected one, and toggles', () => {
    const cb = createCombobox({ items: CITIES, value: 'أسوان' })
    cb.send(input('zzz'))
    cb.send(key('Escape'))
    const open = cb.send({ type: 'toggle' })
    expect(optionKeys(cb)).toEqual([...CITIES])
    expect(cb.state.activeKey).toBe('أسوان')
    expect(open.effects).toEqual([{ type: 'focusInput' }, { type: 'open', reason: 'toggle' }])
    const close = cb.send({ type: 'toggle' })
    expect(close.effects).toEqual([{ type: 'focusInput' }, { type: 'close', reason: 'toggle' }])
  })

  test('CBX-24 open and close events carry their reasons; openOnFocus opens on focus', () => {
    const cb = createCombobox({ items: CITIES, openOnFocus: true })
    expect(cb.send({ type: 'focus' }).effects).toEqual([{ type: 'open', reason: 'focus' }])
    expect(cb.send({ type: 'close', reason: 'outside' }).effects).toEqual([{ type: 'close', reason: 'outside' }])
    expect(cb.send({ type: 'open' }).effects).toEqual([{ type: 'open', reason: 'programmatic' }])
    expect(cb.send({ type: 'open' }).effects).toEqual([])
    expect(cb.send({ type: 'close' }).effects).toEqual([{ type: 'close', reason: 'programmatic' }])
  })

  test('CBX-25 result counts are announced when the filter changes, including the empty result', () => {
    const cb = createCombobox({ items: CITIES })
    expect(cb.send(input('ال')).effects).toContainEqual({ type: 'announce', code: 'results', count: 3 })
    expect(cb.send(input('الق')).effects).toContainEqual({ type: 'announce', code: 'results', count: 1 })
    expect(cb.send(input('القx')).effects).toContainEqual({ type: 'announce', code: 'empty', count: 0 })
    expect(types(cb.send(key('ArrowDown')).effects)).not.toContain('announce')
  })
})

// ---------------------------------------------------------------------------
// Blur policy
// ---------------------------------------------------------------------------

describe('combobox — blur', () => {
  test('CBX-26 strict values revert the text to the committed value on blur by default', () => {
    const cb = createCombobox({ items: CITIES, value: 'أسوان' })
    cb.send({ type: 'focus' })
    cb.send(input('الق'))
    const blur = cb.send({ type: 'blur' })
    expect(blur.effects).toEqual([
      { type: 'inputChange', text: 'أسوان', reason: 'revert' },
      { type: 'close', reason: 'blur' },
    ])
    expect(cb.value).toEqual({ key: 'أسوان', text: 'أسوان' })
    expect(cb.state.focused).toBe(false)
    expect(cb.state.query).toBe('')
  })

  test('CBX-27 blurBehavior commit: the highlighted option, else the one option the text names, else revert', () => {
    const cb = createCombobox({ items: CITIES, blurBehavior: 'commit' })
    cb.send(input('ال'))
    expect(cb.send({ type: 'blur' }).effects).toContainEqual({
      type: 'commit',
      value: { key: 'القاهرة', text: 'القاهرة' },
      reason: 'blur',
    })

    const named = createCombobox({ items: CITIES, blurBehavior: 'commit', autoHighlight: false })
    named.send(input('اسوان'))
    named.send({ type: 'blur' })
    expect(named.value).toEqual({ key: 'أسوان', text: 'أسوان' })
    expect(named.inputValue).toBe('أسوان')

    const none = createCombobox({ items: CITIES, blurBehavior: 'commit', autoHighlight: false })
    none.send(input('ال')) // names three options: ambiguous
    none.send({ type: 'blur' })
    expect(none.value).toBeNull()
    expect(none.inputValue).toBe('')
  })

  test('CBX-28 free text is committed on blur by default and reverted when asked', () => {
    const cb = createCombobox({ items: CITIES, allowsCustomValue: true })
    cb.send(input('حي الزمالك'))
    const blur = cb.send({ type: 'blur' })
    expect(cb.value).toEqual({ key: null, text: 'حي الزمالك' })
    expect(blur.effects).toContainEqual({ type: 'commit', value: { key: null, text: 'حي الزمالك' }, reason: 'blur' })

    const revert = createCombobox({ items: CITIES, allowsCustomValue: true, blurBehavior: 'revert' })
    revert.send(input('حي الزمالك'))
    revert.send({ type: 'blur' })
    expect(revert.value).toBeNull()
    expect(revert.inputValue).toBe('')
  })
})

// ---------------------------------------------------------------------------
// IME composition
// ---------------------------------------------------------------------------

describe('combobox — IME composition', () => {
  test('CBX-29 while composing the text updates but nothing is filtered or opened; the end of the composition filters', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send({ type: 'compositionStart' })
    const mid = cb.send(input('ا', true))
    cb.send(input('اس', true))
    expect(mid.effects).toEqual([{ type: 'inputChange', text: 'ا', reason: 'input' }])
    expect(cb.inputValue).toBe('اس')
    expect(cb.open).toBe(false)
    expect(cb.state.query).toBe('')
    const end = cb.send({ type: 'compositionEnd' })
    expect(cb.state.composing).toBe(false)
    expect(cb.open).toBe(true)
    expect(cb.state.query).toBe('اس')
    expect(types(end.effects)).toEqual(['open', 'announce'])
    // Browsers that fire `input` after `compositionend` repeat the same text: nothing more happens.
    const before = cb.state
    cb.send(input('اس', false))
    expect(cb.state).toBe(before)
  })

  test('CBX-30 keys pressed during a composition belong to the IME: Enter does not commit, Escape does not close', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send(input('ال'))
    cb.send({ type: 'compositionStart' })
    const before = cb.state
    for (const k of ['Enter', 'Escape', 'ArrowDown', 'ArrowUp']) expect(cb.send(key(k)).handled).toBe(false)
    expect(cb.state).toBe(before)
    cb.send({ type: 'compositionEnd' })
    // The flag on the key event alone is enough (keyCode 229 before compositionstart).
    expect(cb.send(key('Enter', { composing: true })).handled).toBe(false)
    expect(cb.value).toBeNull()
    expect(cb.send(key('Enter')).handled).toBe(true)
    expect(cb.value).toEqual({ key: 'القاهرة', text: 'القاهرة' })
  })

  test('CBX-31 the composing flag on input events works without composition events, and false ends it', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send(input('اس', true))
    expect(cb.state.composing).toBe(true)
    expect(cb.open).toBe(false)
    cb.send(input('اسو', false))
    expect(cb.state.composing).toBe(false)
    expect(optionKeys(cb)).toEqual(['أسوان'])
  })

  test('CBX-32 filterWhileComposing filters on every input but still never commits mid-composition', () => {
    const cb = createCombobox({ items: CITIES, filterWhileComposing: true })
    cb.send({ type: 'compositionStart' })
    cb.send(input('اسو', true))
    expect(cb.open).toBe(true)
    expect(optionKeys(cb)).toEqual(['أسوان'])
    expect(cb.send(key('Enter')).handled).toBe(false)
    expect(cb.value).toBeNull()
    cb.send({ type: 'compositionEnd', text: 'اسو' })
    cb.send(key('Enter'))
    expect(cb.value).toEqual({ key: 'أسوان', text: 'أسوان' })
  })

  test('CBX-33 a cancelled composition leaves a committed value alone; blur ends a composition and applies the blur policy', () => {
    const cb = createCombobox({ items: CITIES, value: 'أسوان' })
    cb.send({ type: 'compositionStart' })
    const end = cb.send({ type: 'compositionEnd' })
    expect(end.effects).toEqual([])
    expect(cb.open).toBe(false)

    const free = createCombobox({ items: CITIES, allowsCustomValue: true })
    free.send({ type: 'compositionStart' })
    free.send(input('مدينتي', true))
    free.send({ type: 'blur' })
    expect(free.state.composing).toBe(false)
    expect(free.value).toEqual({ key: null, text: 'مدينتي' })
  })

  test('CBX-34 a controlled text sync never rewrites the input in the middle of a composition', () => {
    const cb = createCombobox({ items: CITIES })
    cb.send({ type: 'compositionStart' })
    cb.send(input('اس', true))
    cb.send({ type: 'setInputValue', text: 'أسوان' })
    expect(cb.inputValue).toBe('اس')
    cb.send({ type: 'compositionEnd' })
    expect(cb.send({ type: 'setInputValue', text: 'أسوان' }).effects).toEqual([])
    expect(cb.inputValue).toBe('أسوان')
  })
})

// ---------------------------------------------------------------------------
// Create, async, controlled
// ---------------------------------------------------------------------------

describe('combobox — create, async options, controlled syncs', () => {
  test('CBX-35 the create row appears only when no option equals the text under the tolerant comparison', () => {
    const cb = createCombobox({ items: ['أحمد', 'محمد'], allowsCreate: true })
    cb.send(input('احمد')) // «أحمد» exists: offering «احمد» would create a duplicate
    expect(cb.view.rows.map((row) => row.kind)).toEqual(['option'])
    cb.send(input('حمد'))
    expect(cb.view.rows.map((row) => [row.key, row.kind])).toEqual([
      ['أحمد', 'option'],
      ['محمد', 'option'],
      [COMBOBOX_CREATE_KEY, 'create'],
    ])
    cb.send(input('أَحْمَد'))
    expect(cb.view.rows.some((row) => row.kind === 'create')).toBe(false)
  })

  test('CBX-36 choosing the create row emits create with the text as typed and commits nothing', () => {
    const cb = createCombobox({ items: ['أحمد', 'محمد'], allowsCreate: true })
    cb.send(input('سارة '))
    expect(cb.state.activeKey).toBe(COMBOBOX_CREATE_KEY)
    expect(cb.view.rows[0]?.textValue).toBe('سارة ')
    const enter = cb.send(key('Enter'))
    expect(enter.effects).toEqual([
      { type: 'create', text: 'سارة ' },
      { type: 'close', reason: 'commit' },
    ])
    expect(cb.value).toBeNull()
    expect(cb.inputValue).toBe('سارة ')
    // The application adds the option, then syncs the value.
    cb.update({ items: ['أحمد', 'محمد', 'سارة'] })
    expect(cb.send({ type: 'setValue', value: 'سارة' }).effects).toEqual([])
    expect(cb.value).toEqual({ key: 'سارة', text: 'سارة' })
  })

  test('CBX-37 remote filtering: each query issues a load with a growing id and aborts the one it replaces', () => {
    const cb = createCombobox({ items: [], filter: 'remote' })
    const first = cb.send(input('ا'))
    expect(first.effects).toEqual([
      { type: 'inputChange', text: 'ا', reason: 'input' },
      { type: 'load', requestId: 1, query: 'ا' },
      { type: 'announce', code: 'loading', count: 0 },
      { type: 'open', reason: 'input' },
    ])
    expect(cb.view.status).toBe('loading')
    const second = cb.send(input('اس'))
    expect(second.effects.slice(1, 3)).toEqual([
      { type: 'abort', requestId: 1 },
      { type: 'load', requestId: 2, query: 'اس' },
    ])
    expect(cb.state.pending).toEqual({ id: 2, query: 'اس' })
  })

  test('CBX-38 a stale answer is ignored and cannot replace the options; the current one is accepted', () => {
    const cb = createCombobox({ items: [], filter: 'remote' })
    cb.send(input('ا'))
    cb.send(input('اس'))
    const before = cb.state
    const collection = cb.context.collection
    expect(isCurrentRequest(cb.state, 1)).toBe(false)
    expect(cb.resolve(1, ['أحمد', 'أسوان'])).toBe(false) // the answer to «ا» arrives late
    expect(cb.send({ type: 'loaded', requestId: 1 }).handled).toBe(false)
    expect(cb.state).toBe(before)
    expect(cb.context.collection).toBe(collection)
    expect(cb.view.loading).toBe(true)

    expect(cb.resolve(2, ['أسوان'])).toBe(true)
    expect(cb.view.loading).toBe(false)
    expect(optionKeys(cb)).toEqual(['أسوان'])
    expect(cb.state.activeKey).toBe('أسوان')
    expect(cb.state.loadedQuery).toBe('اس')
    expect(cb.resolve(2, ['x'])).toBe(false) // answered twice
  })

  test('CBX-39 remote filtering shows every returned option and uses the matcher for highlighting only', () => {
    const cb = createCombobox({ items: [], filter: 'remote' })
    cb.send(input('اس'))
    cb.resolve(1, ['أسوان', 'Aswan'])
    expect(cb.view.rows.map((row) => [row.key, row.ranges])).toEqual([
      ['أسوان', [[0, 2]]],
      ['Aswan', []],
    ])
  })

  test('CBX-40 a failed load reports error and is retried the next time the popup needs the same query', () => {
    const effects: ComboboxEffect[] = []
    const cb = createCombobox({ items: [], filter: 'remote', onEffect: (effect) => effects.push(effect) })
    cb.send(input('ا'))
    expect(cb.reject(1)).toBe(true)
    expect(cb.view.status).toBe('error')
    expect(effects).toContainEqual({ type: 'announce', code: 'error', count: 0 })
    expect(cb.reject(1)).toBe(false)
    cb.send(key('Escape'))
    const reopen = cb.send(key('ArrowDown'))
    expect(reopen.effects).toContainEqual({ type: 'load', requestId: 2, query: 'ا' })
    cb.resolve(2, [])
    expect(cb.view.status).toBe('empty')
    // Answered queries are not requested again.
    cb.send(key('Escape'))
    expect(types(cb.send(key('ArrowDown')).effects)).not.toContain('load')
  })

  test('CBX-41 setValue and setInputValue are silent controlled syncs; the text follows the value unless being edited', () => {
    const cb = createCombobox({ items: [{ key: 'cai', textValue: 'القاهرة' }, { key: 'asw', textValue: 'أسوان' }] })
    expect(cb.send({ type: 'setValue', value: 'cai' }).effects).toEqual([])
    expect(cb.value).toEqual({ key: 'cai', text: 'القاهرة' })
    expect(cb.inputValue).toBe('القاهرة')
    cb.send({ type: 'setValue', value: { key: null, text: 'نص حر' } })
    expect(cb.inputValue).toBe('نص حر')
    cb.send({ type: 'setValue', value: null })
    expect(cb.value).toBeNull()
    expect(cb.inputValue).toBe('')

    cb.send({ type: 'focus' })
    cb.send(input('اس'))
    cb.send({ type: 'setValue', value: 'cai' })
    expect(cb.inputValue).toBe('اس') // the user is typing: do not pull the text away
    expect(cb.value).toEqual({ key: 'cai', text: 'القاهرة' })
  })

  test('CBX-42 disabled and readOnly comboboxes ignore user events', () => {
    for (const options of [{ disabled: true }, { readOnly: true }]) {
      const cb = createCombobox({ items: CITIES, value: 'أسوان', ...options })
      const before = cb.state
      cb.send(input('ال'))
      cb.send(key('ArrowDown'))
      cb.send({ type: 'toggle' })
      cb.send({ type: 'clear' })
      cb.send(key('Escape'))
      expect(cb.state).toBe(before)
      cb.send({ type: 'focus' })
      cb.send({ type: 'blur' })
      expect(cb.value).toEqual({ key: 'أسوان', text: 'أسوان' })
    }
  })

  test('CBX-43 the clear button empties text and value and keeps focus in the input', () => {
    const cb = createCombobox({ items: CITIES, value: 'أسوان' })
    const clear = cb.send({ type: 'clear' })
    expect(clear.effects).toEqual([
      { type: 'inputChange', text: '', reason: 'clear' },
      { type: 'commit', value: null, reason: 'clear' },
      { type: 'focusInput' },
    ])
    expect(createCombobox({ items: CITIES, value: 'أسوان', clearable: false }).send({ type: 'clear' }).handled).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Contract, properties, budget
// ---------------------------------------------------------------------------

describe('combobox — contract and properties', () => {
  test('CBX-44 the reducer is pure: frozen inputs are untouched, equal calls give equal results, no-ops keep identity', () => {
    const ctx: ComboboxContext = Object.freeze({ collection: toCollection([...CITIES]) })
    const state = Object.freeze(createComboboxState(ctx))
    const event = Object.freeze({ type: 'input', text: 'ال' }) as ComboboxEvent
    const one = comboboxReducer(state, event, ctx)
    expect(comboboxReducer(state, event, ctx)).toEqual(one)
    expect(state.inputValue).toBe('')
    expect(comboboxReducer(state, { type: 'sync' }, ctx).state).toBe(state)
    expect(comboboxReducer(state, { type: 'close' }, ctx).state).toBe(state)
    expect(comboboxReducer(state, { type: 'setValue', value: null }, ctx).state).toBe(state)
    expect(comboboxView(one.state, ctx).rows).toBe(comboboxView(one.state, ctx).rows)
  })

  test('CBX-45 duplicate keys fail with a code and a fix in Arabic and English', () => {
    let caught: unknown
    try {
      createCombobox({ items: ['أسوان', 'أسوان'] })
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(EngineInputError)
    expect((caught as EngineInputError).code).toBe('DUPLICATE_KEY')
    expect((caught as EngineInputError).message).toContain('Fix:')
    expect((caught as EngineInputError).messageAr).toContain('الحل:')
  })

  const TEXTS = ['', 'ا', 'اس', 'مح', 'القاهرة', 'zz', 'احمد', ' ', 'ال\u200f', 'أحم', 'مُ', '١']
  const LABELS = ['القاهرة', 'الإسكندرية', 'أسوان', 'أحمد', 'محمد', 'مُحَمَّد علي', 'شقة ١', 'Aswan', 'فاطمة']
  const KEYS = ['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'PageDown', 'PageUp', 'Home', 'Tab', 'a']

  function naiveVisible(labels: readonly string[], query: string): string[] {
    const fold = (text: string): string => normalizeForSearch(text.replace(/[\u200b-\u200f\u061c]/g, ''), COMBOBOX_SEARCH).text
    const wanted = fold(query).trim()
    return labels.filter((label) => wanted === '' || fold(label).includes(wanted))
  }

  test('CBX-46 seed 0xc0b0b0c5, 600 random sessions × 40 events: popup, highlight, value, effects and request ids never become inconsistent', () => {
    const rand = mulberry32(0xc0b0b0c5)
    const pickFrom = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)] as T
    let events = 0
    for (let session = 0; session < 600; session++) {
      const labels = LABELS.filter(() => rand() < 0.7)
      const disabledLabels = new Set(labels.filter(() => rand() < 0.2))
      const items: ItemInput[] = labels.map((label) => ({ key: label, disabled: disabledLabels.has(label) }))
      const remote = rand() < 0.3
      const custom = rand() < 0.4
      const ctx: ComboboxContext = {
        collection: toCollection(items),
        filter: remote ? 'remote' : 'local',
        allowsCustomValue: custom,
        allowsCreate: rand() < 0.3,
        wrap: rand() < 0.5,
        clearOnEscape: rand() < 0.7,
        clearable: rand() < 0.8,
        openOnFocus: rand() < 0.2,
      }
      if (rand() < 0.3) ctx.autoHighlight = rand() < 0.5
      if (rand() < 0.4) ctx.blurBehavior = rand() < 0.5 ? 'commit' : 'revert'
      const enabled = labels.filter((label) => !disabledLabels.has(label))
      let state: ComboboxState = createComboboxState(ctx)
      let lastLoadId = 0

      for (let step = 0; step < 40; step++) {
        const roll = rand()
        let event: ComboboxEvent
        if (roll < 0.3) event = rand() < 0.2 ? input(pickFrom(TEXTS), rand() < 0.7) : input(pickFrom(TEXTS))
        else if (roll < 0.6) event = key(pickFrom(KEYS), { alt: rand() < 0.1, composing: rand() < 0.05 })
        else if (roll < 0.64) event = { type: 'compositionStart' }
        else if (roll < 0.68) event = rand() < 0.5 ? { type: 'compositionEnd' } : { type: 'compositionEnd', text: pickFrom(TEXTS) }
        else if (roll < 0.74) event = { type: 'press', key: rand() < 0.2 ? COMBOBOX_CREATE_KEY : (pickFrom([...LABELS, 'ghost'])) }
        else if (roll < 0.78) event = { type: 'pointerMove', key: pickFrom([...LABELS, 'ghost']) }
        else if (roll < 0.82) event = { type: 'toggle' }
        else if (roll < 0.85) event = { type: 'blur' }
        else if (roll < 0.88) event = { type: 'focus' }
        else if (roll < 0.9) event = { type: 'clear' }
        else if (roll < 0.94) event = { type: rand() < 0.8 ? 'loaded' : 'loadFailed', requestId: state.requestSeq - Math.floor(rand() * 2) }
        else if (roll < 0.96) event = { type: 'setValue', value: rand() < 0.3 || enabled.length === 0 ? null : pickFrom(enabled) }
        else if (roll < 0.98) event = rand() < 0.5 ? { type: 'open' } : { type: 'close', reason: 'outside' }
        else event = { type: 'sync' }

        const result = comboboxReducer(state, event, ctx)
        const next = result.state
        const view = comboboxView(next, ctx)
        events++

        // The popup and the highlight.
        if (!next.open) expect(next.activeKey).toBeNull()
        if (next.activeKey !== null) {
          const row = view.rows.find((candidate) => candidate.key === next.activeKey)
          expect(row).toBeDefined()
          expect(row?.disabled).toBe(false)
          expect(row?.kind === 'option' || row?.kind === 'create').toBe(true)
        }
        expect(result.effects.filter((effect) => effect.type === 'open').length).toBe(!state.open && next.open ? 1 : 0)
        expect(result.effects.filter((effect) => effect.type === 'close').length).toBe(state.open && !next.open ? 1 : 0)

        // Visible options against a naive model (local filtering, default matcher).
        const shown = view.rows.filter((row) => row.kind === 'option').map((row) => row.key)
        expect(shown).toEqual(remote ? labels : naiveVisible(labels, next.query))
        expect(view.count).toBe(shown.length)

        // The value: null, an enabled option with its own text, or free text when allowed.
        const valueChanged = JSON.stringify(next.value) !== JSON.stringify(state.value)
        if (next.value !== null && valueChanged && event.type !== 'setValue') {
          if (next.value.key === null) expect(custom).toBe(true)
          else {
            expect(enabled).toContain(next.value.key)
            expect(next.value.text).toBe(next.value.key)
          }
          expect(next.value.text).not.toBe('')
        }
        expect(next.value?.key).not.toBe(COMBOBOX_CREATE_KEY)
        const commits = result.effects.filter((effect) => effect.type === 'commit')
        expect(commits.length).toBe(valueChanged && event.type !== 'setValue' ? 1 : 0)
        const textEffects = result.effects.filter((effect) => effect.type === 'inputChange')
        const silent = event.type === 'setValue' || event.type === 'setInputValue'
        expect(textEffects.length).toBe(next.inputValue !== state.inputValue && !silent ? 1 : 0)
        if (!valueChanged) expect(next.value).toBe(state.value)

        // Composition: a pre-edit never filters, opens, commits or reacts to keys.
        if (event.type === 'input' && next.composing) {
          expect(next.query).toBe(state.query)
          expect(next.open).toBe(state.open)
          expect(valueChanged).toBe(false)
        }
        if (event.type === 'key' && (state.composing || event.composing === true)) {
          expect(next).toBe(state)
          expect(result.handled).toBe(false)
        }

        // Requests.
        expect(next.requestSeq).toBeGreaterThanOrEqual(state.requestSeq)
        if (next.pending !== null) {
          expect(remote).toBe(true)
          expect(next.pending.id).toBeLessThanOrEqual(next.requestSeq)
        }
        for (const effect of result.effects) {
          if (effect.type === 'load') {
            expect(effect.requestId).toBeGreaterThan(lastLoadId)
            expect(next.pending).toEqual({ id: effect.requestId, query: effect.query })
            lastLoadId = effect.requestId
          }
          if (effect.type === 'abort') expect(effect.requestId).toBeLessThan(next.requestSeq + 1)
          if (effect.type === 'scrollIntoView') expect(effect.key).toBe(next.activeKey)
        }
        if ((event.type === 'loaded' || event.type === 'loadFailed') && (state.pending === null || state.pending.id !== event.requestId)) {
          expect(next).toBe(state)
          expect(result.effects).toEqual([])
        }

        state = next
      }
    }
    expect(events).toBe(24000)
  })

  test('CBX-47 budget: filtering 20,000 Arabic options five times stays under 3 s', () => {
    const items: ItemInput[] = Array.from({ length: 20000 }, (_, i) => ({ key: `k${i}`, textValue: `شارع رقم ${i} — حي الزمالك` }))
    const started = performance.now()
    const cb = createCombobox({ items })
    for (const text of ['ش', 'شارع', 'رقم ١٩', 'رقم 199', 'رقم ١٩٩٩٩']) cb.send(input(text))
    expect(optionKeys(cb)).toEqual(['k19999'])
    cb.send(key('Enter'))
    expect(cb.value?.key).toBe('k19999')
    expect(performance.now() - started).toBeLessThan(3000)
  })
})
