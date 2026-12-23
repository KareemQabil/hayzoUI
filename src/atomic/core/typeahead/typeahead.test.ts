import { describe, it, expect } from 'vitest'
import { normalizeForSearch } from '../../../arabic/search'
import { DEFAULT_TYPEAHEAD_TIMEOUT_MS, createTypeahead, normalizeTypeaheadText } from './index'

/** Test harness: a manual clock plus a label table keyed by string. */
function setup(labels: Readonly<Record<string, string>>, timeoutMs?: number) {
  const clock = { t: 1000 }
  const keys: readonly string[] = Object.freeze(Object.keys(labels))
  const textOf = (key: string): string => labels[key] ?? ''
  const ta = createTypeahead(timeoutMs === undefined ? { now: () => clock.t } : { timeoutMs, now: () => clock.t })
  /** Type one input `gap` ms after the previous one. */
  const type = (char: string, from: string | null, gap = 10): string | null => {
    clock.t += gap
    return ta.search(char, keys, textOf, from)
  }
  return { ta, clock, keys, textOf, type }
}

const NAMES = {
  ahmad: 'أحمد',
  ibrahim: 'إبراهيم',
  adam: 'آدم',
  ismail: 'اسماعيل',
  muhammad: 'محمد',
  mahmoud: 'محمود',
  mona: 'منى',
  fatima: 'فاطمة',
} as const

describe('typeahead — buffer and prefix', () => {
  it('TA-01 a single character selects the first matching label in document order when nothing is focused', () => {
    const { type } = setup(NAMES)
    expect(type('م', null)).toBe('muhammad')
  })

  it('TA-02 keystrokes inside the timeout accumulate into one prefix', () => {
    const { type } = setup(NAMES)
    expect(type('م', null)).toBe('muhammad')
    expect(type('ن', 'muhammad')).toBe('mona')
    expect(type('ى', 'mona')).toBe('mona')
  })

  it('TA-03 a longer prefix stays on the focused item while it still matches', () => {
    const { type } = setup(NAMES)
    expect(type('م', 'ahmad')).toBe('muhammad')
    expect(type('ح', 'muhammad')).toBe('muhammad')
    expect(type('م', 'muhammad')).toBe('muhammad')
  })

  it('TA-04 a longer prefix leaves the focused item as soon as it stops matching', () => {
    const { type } = setup(NAMES)
    expect(type('م', null)).toBe('muhammad')
    expect(type('ح', 'muhammad')).toBe('muhammad')
    expect(type('م', 'muhammad')).toBe('muhammad')
    expect(type('و', 'muhammad')).toBe('mahmoud')
  })

  it('TA-05 multi-character input (an IME commit) is appended as a whole', () => {
    const { type } = setup(NAMES)
    expect(type('محمو', null)).toBe('mahmoud')
    expect(type('د', 'mahmoud')).toBe('mahmoud')
    const again = setup(NAMES)
    expect(again.type('م', null)).toBe('muhammad')
    expect(again.type('حمو', 'muhammad')).toBe('mahmoud')
  })

  it('TA-06 whitespace is ignored on an empty buffer and is a real character inside one', () => {
    const { type } = setup({ a: 'عبد الله', b: 'عبد الرحمن', c: 'عبدالله', d: 'عبير' })
    expect(type(' ', null)).toBeNull()
    expect(type('ع', null)).toBe('a')
    expect(type('ب', 'a')).toBe('a')
    expect(type('د', 'a')).toBe('a')
    expect(type(' ', 'a')).toBe('a')
    expect(type('ا', 'a')).toBe('a')
    expect(type('ل', 'a')).toBe('a')
    expect(type('ر', 'a')).toBe('b')
  })

  it('TA-07 leading whitespace in a label, and a leading space in the first input, do not block a match', () => {
    const { type } = setup({ a: '  محمد', b: '\tمنى' })
    expect(type(' م', null)).toBe('a')
    expect(type('ن', 'a')).toBe('b')
  })
})

describe('typeahead — whitespace runs', () => {
  it('TA-48 consecutive spaces collapse to one, in labels and across keystrokes', () => {
    const { type } = setup({ a: 'عبد  الله', b: 'عبد\u00a0الرحمن', c: 'عبدالله' })
    expect(type('عبد', null)).toBe('a')
    expect(type(' ', 'a')).toBe('a')
    expect(type(' ', 'a')).toBe('a') // second space adds nothing → ignored, match unchanged
    expect(type('ا', 'a')).toBe('a')
    expect(type('ل', 'a')).toBe('a')
    expect(type('ر', 'a')).toBe('b') // «عبد الر» — a no-break space in the label is a space too
  })
})

describe('typeahead — timeout (injected clock, no timers)', () => {
  it('TA-08 the default timeout is 500 ms', () => {
    expect(DEFAULT_TYPEAHEAD_TIMEOUT_MS).toBe(500)
    const { type } = setup(NAMES)
    expect(type('م', null)).toBe('muhammad')
    expect(type('ن', 'muhammad', 500)).toBe('mona')
    expect(type('ف', 'mona', 501)).toBe('fatima')
  })

  it('TA-09 a keystroke exactly timeoutMs after the previous one continues the buffer', () => {
    const { type } = setup(NAMES, 300)
    expect(type('م', null)).toBe('muhammad')
    expect(type('ن', 'muhammad', 300)).toBe('mona')
  })

  it('TA-10 a keystroke just before the timeout continues the buffer', () => {
    const { type } = setup(NAMES, 300)
    expect(type('م', null)).toBe('muhammad')
    expect(type('ن', 'muhammad', 299)).toBe('mona')
  })

  it('TA-11 a keystroke just after the timeout starts a new buffer', () => {
    const { type } = setup(NAMES, 300)
    expect(type('م', null)).toBe('muhammad')
    // «ن» alone matches nothing; had the buffer survived it would have been «من» → mona.
    expect(type('ن', 'muhammad', 301)).toBeNull()
    expect(type('ف', 'muhammad', 301)).toBe('fatima')
  })

  it('TA-12 the timeout is measured from the previous accepted keystroke, not from the first', () => {
    const { type } = setup(NAMES, 300)
    expect(type('م', null)).toBe('muhammad')
    expect(type('ح', 'muhammad', 250)).toBe('muhammad')
    expect(type('م', 'muhammad', 250)).toBe('muhammad')
    expect(type('و', 'muhammad', 250)).toBe('mahmoud')
  })

  it('TA-13 the clock is read exactly once per search and never otherwise', () => {
    let reads = 0
    const ta = createTypeahead({ now: () => (reads++, 0) })
    expect(reads).toBe(0)
    const keys = ['a', 'b']
    ta.search('x', keys, (k) => k, null)
    ta.search('\u064e', keys, (k) => k, null)
    ta.search('', keys, (k) => k, null)
    expect(reads).toBe(3)
    ta.reset()
    expect(reads).toBe(3)
  })

  it('TA-14 odd timeoutMs values: NaN uses the default, a negative clamps to 0, Infinity never expires', () => {
    const nan = setup(NAMES, Number.NaN)
    expect(nan.type('م', null)).toBe('muhammad')
    expect(nan.type('ن', 'muhammad', 500)).toBe('mona')
    expect(nan.type('ف', 'mona', 501)).toBe('fatima')

    const neg = setup(NAMES, -50)
    expect(neg.type('م', null)).toBe('muhammad')
    expect(neg.type('ن', 'muhammad', 0)).toBe('mona') // same instant still continues
    expect(neg.type('ف', 'mona', 1)).toBe('fatima')

    const inf = setup(NAMES, Number.POSITIVE_INFINITY)
    expect(inf.type('م', null)).toBe('muhammad')
    expect(inf.type('ن', 'muhammad', 10_000_000)).toBe('mona')
  })
})

describe('typeahead — cycling and wrap', () => {
  it('TA-15 repeating the same character cycles through the items that start with it', () => {
    const { type } = setup(NAMES)
    expect(type('م', null)).toBe('muhammad')
    expect(type('م', 'muhammad')).toBe('mahmoud')
    expect(type('م', 'mahmoud')).toBe('mona')
  })

  it('TA-16 cycling wraps from the last match back to the first', () => {
    const { type } = setup(NAMES)
    expect(type('م', 'mahmoud')).toBe('mona')
    expect(type('م', 'mona')).toBe('muhammad')
    expect(type('م', 'muhammad')).toBe('mahmoud')
  })

  it('TA-17 «أأأ» cycles on «أ» across every hamza/alef spelling, typed in any of those spellings', () => {
    const { type } = setup(NAMES)
    expect(type('أ', null)).toBe('ahmad')
    expect(type('ا', 'ahmad')).toBe('ibrahim')
    expect(type('إ', 'ibrahim')).toBe('adam')
    expect(type('آ', 'adam')).toBe('ismail')
    expect(type('أ', 'ismail')).toBe('ahmad')
  })

  it('TA-18 a single character starts after the focused item and wraps over the whole list', () => {
    const { type } = setup(NAMES)
    expect(type('أ', 'muhammad')).toBe('ahmad') // nothing after muhammad starts with alef → wraps
    const second = setup(NAMES)
    expect(second.type('ا', 'ibrahim')).toBe('adam') // not ibrahim itself, not ahmad before it
  })

  it('TA-19 when the focused item is the only match, the wrap lands back on it', () => {
    const { type } = setup(NAMES)
    expect(type('ف', 'fatima')).toBe('fatima')
    expect(type('ف', 'fatima')).toBe('fatima')
  })

  it('TA-20 a different character after a repeated one turns the buffer back into a prefix', () => {
    const { type } = setup({ a: 'aardvark', b: 'aab', c: 'abacus', d: 'aabb' })
    expect(type('a', null)).toBe('a')
    expect(type('a', 'a')).toBe('b') // cycling on «a»
    expect(type('b', 'b')).toBe('b') // buffer «aab»: stays, b still matches
    expect(type('b', 'b')).toBe('d') // buffer «aabb»
  })
})

describe('typeahead — from', () => {
  it('TA-21 from = null scans from the top and nothing is excluded', () => {
    const { type } = setup(NAMES)
    expect(type('أ', null)).toBe('ahmad')
    expect(type('أ', null)).toBe('ahmad') // caller never moved focus → same answer
  })

  it('TA-22 an unknown from key behaves like null', () => {
    const { type } = setup(NAMES)
    expect(type('م', 'no-such-key')).toBe('muhammad')
    expect(type('ح', 'no-such-key')).toBe('muhammad')
    expect(type('م', 'no-such-key')).toBe('muhammad')
    expect(type('و', 'no-such-key')).toBe('mahmoud')
  })

  it('TA-23 an empty key list always returns null and does not call textOf', () => {
    let calls = 0
    const ta = createTypeahead({ now: () => 0 })
    const empty: readonly string[] = []
    const textOf = (k: string) => (calls++, k)
    expect(ta.search('م', empty, textOf, null)).toBeNull()
    expect(ta.search('م', empty, textOf, 'ghost')).toBeNull()
    expect(ta.search('', empty, textOf, null)).toBeNull()
    expect(calls).toBe(0)
  })
})

describe('typeahead — no match and reset', () => {
  it('TA-24 no match returns null and keeps the buffer, so later typing cannot match a shorter prefix', () => {
    const { type } = setup(NAMES)
    expect(type('م', null)).toBe('muhammad')
    expect(type('ز', 'muhammad')).toBeNull() // buffer «مز»
    expect(type('ح', 'muhammad')).toBeNull() // buffer «مزح», not «مح»
    expect(type('م', 'muhammad')).toBeNull()
  })

  it('TA-25 after a no-match the timeout clears the dead buffer', () => {
    const { type } = setup(NAMES)
    expect(type('ز', null)).toBeNull()
    expect(type('م', null, 500)).toBeNull() // still «زم»
    expect(type('م', null, 501)).toBe('muhammad')
  })

  it('TA-26 reset() clears the buffer immediately', () => {
    const { ta, type } = setup(NAMES)
    expect(type('م', null)).toBe('muhammad')
    expect(type('ز', 'muhammad')).toBeNull()
    ta.reset()
    expect(type('ف', 'muhammad')).toBe('fatima')
    ta.reset()
    ta.reset() // idempotent
    expect(type('م', 'fatima')).toBe('muhammad')
  })
})

describe('typeahead — label cache', () => {
  it('TA-27 labels are normalised once per keys identity, not once per keystroke', () => {
    const clock = { t: 0 }
    const ta = createTypeahead({ now: () => clock.t })
    const keys = Object.keys(NAMES)
    const seen: string[] = []
    const textOf = (k: string): string => (seen.push(k), NAMES[k as keyof typeof NAMES])
    for (const ch of ['م', 'ح', 'م', 'و', 'د', 'x']) ta.search(ch, keys, textOf, 'muhammad')
    clock.t += 10_000 // a timeout drops the buffer, not the cache
    ta.search('ف', keys, textOf, null)
    expect(seen).toEqual(keys)
  })

  it('TA-28 a different array identity rebuilds the cache, even with equal contents', () => {
    const clock = { t: 0 }
    const ta = createTypeahead({ now: () => clock.t })
    const labels: Record<string, string> = { a: 'محمد', b: 'فاطمة' }
    let calls = 0
    const textOf = (k: string): string => (calls++, labels[k] ?? '')
    const first = ['a', 'b']
    expect(ta.search('ف', first, textOf, null)).toBe('b')
    expect(calls).toBe(2)
    labels.a = 'فريد'
    clock.t += 1000
    expect(ta.search('ف', [...first], textOf, null)).toBe('a')
    expect(calls).toBe(4)
  })

  it('TA-29 documented limit: labels changed under the same keys identity are stale until reset()', () => {
    const clock = { t: 0 }
    const ta = createTypeahead({ now: () => clock.t })
    const labels: Record<string, string> = { a: 'محمد', b: 'فاطمة' }
    const keys = ['a', 'b']
    const textOf = (k: string): string => labels[k] ?? ''
    expect(ta.search('ف', keys, textOf, null)).toBe('b')
    labels.a = 'فريد'
    clock.t += 1000
    expect(ta.search('ف', keys, textOf, null)).toBe('b') // stale: still the old label for «a»
    ta.reset()
    expect(ta.search('ف', keys, textOf, null)).toBe('a')
  })

  it('TA-30 a keys array grown in place is re-indexed (length guard), and inputs are never mutated', () => {
    const clock = { t: 0 }
    const ta = createTypeahead({ now: () => clock.t })
    const keys = ['a']
    const textOf = (k: string): string => (k === 'a' ? 'محمد' : 'فاطمة')
    expect(ta.search('ف', keys, textOf, null)).toBeNull()
    keys.push('b')
    clock.t += 1000
    expect(ta.search('ف', keys, textOf, null)).toBe('b')

    const frozen = Object.freeze(['x', 'y', 'z'])
    const snapshot = [...frozen]
    const other = createTypeahead({ now: () => 0 })
    expect(other.search('y', frozen, (k) => k, 'x')).toBe('y')
    expect(frozen).toEqual(snapshot)
  })
})

describe('typeahead — Arabic tolerance (src/arabic normalisation)', () => {
  it('TA-31 hamza and alef forms أ إ آ ا ٱ are one letter, in the label and in what is typed', () => {
    for (const typed of ['أ', 'إ', 'آ', 'ا', 'ٱ']) {
      for (const label of ['أحمد', 'إحمد', 'آحمد', 'احمد', 'ٱحمد']) {
        const { type } = setup({ x: 'زيد', k: label })
        expect(type(typed, null), `${typed} → ${label}`).toBe('k')
        expect(type('ح', 'k'), `${typed}ح → ${label}`).toBe('k')
      }
    }
  })

  it('TA-32 seated hamza: ؤ ≈ و and ئ ≈ ي; a bare ء is dropped from labels and ignored when typed', () => {
    const { type } = setup({ a: 'مؤمن', b: 'مئة', c: 'ماء', d: 'ءامن' })
    expect(type('م', null)).toBe('a')
    expect(type('و', 'a')).toBe('a')
    const second = setup({ a: 'مؤمن', b: 'مئة', c: 'ماء', d: 'ءامن' })
    expect(second.type('م', null)).toBe('a')
    expect(second.type('ي', 'a')).toBe('b')
    const third = setup({ a: 'مؤمن', b: 'مئة', c: 'ماء', d: 'ءامن' })
    expect(third.type('ء', null)).toBeNull() // normalises to nothing → ignored
    expect(third.type('ا', null)).toBe('d')
  })

  it('TA-33 taa marbuta ة and haa ه are interchangeable', () => {
    const { type } = setup({ a: 'هبة', b: 'فاطمة', c: 'فاطمه الزهراء' })
    expect(type('ة', null)).toBe('a')
    const second = setup({ a: 'هبة', b: 'فاطمة', c: 'فاطمه الزهراء' })
    expect(second.type('فاطمه', null)).toBe('b')
    expect(second.type(' ', 'b')).toBe('c')
    const third = setup({ a: 'هبة', b: 'فاطمة', c: 'فاطمه الزهراء' })
    expect(third.type('فاطمة ا', null)).toBe('c')
  })

  it('TA-34 alef maqsura ى and yaa ي are interchangeable', () => {
    const { type } = setup({ a: 'يحيى', b: 'منى', c: 'مني', d: 'ىوسف' })
    expect(type('ى', null)).toBe('a')
    expect(type('ي', 'a')).toBe('d') // cycling on the same normalised letter
    const second = setup({ a: 'يحيى', b: 'منى', c: 'مني', d: 'ىوسف' })
    expect(second.type('مني', null)).toBe('b')
    const third = setup({ a: 'يحيى', b: 'منى', c: 'مني', d: 'ىوسف' })
    expect(third.type('منى', 'b')).toBe('b')
    expect(third.type('م', 'b', 600)).toBe('c')
  })

  it('TA-35 diacritics are ignored in labels and in typed text', () => {
    const { type } = setup({ a: 'مُحَمَّد', b: 'محمود' })
    expect(type('محمد', null)).toBe('a')
    const second = setup({ a: 'محمد', b: 'محمود' })
    expect(second.type('مُحَمَّد', null)).toBe('a')
  })

  it('TA-36 tatweel is ignored in labels and in typed text', () => {
    const { type } = setup({ a: 'محـــمد', b: 'محمود' })
    expect(type('محمد', null)).toBe('a')
    const second = setup({ a: 'محمد', b: 'محمود' })
    expect(second.type('مـحـمـد', null)).toBe('a')
  })

  it('TA-37 a bare diacritic or tatweel keystroke is ignored and leaves the current match unchanged', () => {
    const { type } = setup(NAMES)
    expect(type('\u064e', null)).toBeNull() // empty buffer → null
    expect(type('\u0640', null)).toBeNull()
    expect(type('', null)).toBeNull()
    expect(type('م', null)).toBe('muhammad')
    expect(type('\u064f', 'muhammad')).toBe('muhammad') // does not cycle to mahmoud
    expect(type('\u0640', 'muhammad')).toBe('muhammad')
    expect(type('', 'muhammad')).toBe('muhammad')
    expect(type('م', 'muhammad')).toBe('mahmoud') // buffer is still «م» → now it cycles
  })

  it('TA-38 an ignored keystroke does not refresh the timeout, and an expired buffer is dropped by it', () => {
    const { type } = setup(NAMES, 300)
    expect(type('م', null)).toBe('muhammad')
    expect(type('\u064e', 'muhammad', 200)).toBe('muhammad')
    // 200 + 200 = 400 ms since «م» → expired, so «ن» is a fresh buffer with no match.
    expect(type('ن', 'muhammad', 200)).toBeNull()
    const second = setup(NAMES, 300)
    expect(second.type('م', null)).toBe('muhammad')
    expect(second.type('\u064e', 'muhammad', 301)).toBeNull()
  })

  it('TA-39 Arabic-Indic digits ٠-٩ equal Latin digits in both directions', () => {
    const { type } = setup({ a: 'غرفة ١٢', b: '١٢ شارع النيل', c: '15 مايو', d: '٢٠٢٦' })
    expect(type('1', null)).toBe('b')
    expect(type('2', 'b')).toBe('b')
    const second = setup({ a: 'غرفة ١٢', b: '١٢ شارع النيل', c: '15 مايو', d: '٢٠٢٦' })
    expect(second.type('١', null)).toBe('b')
    expect(second.type('٥', 'b')).toBe('c')
    const third = setup({ a: 'غرفة ١٢', b: '١٢ شارع النيل', c: '15 مايو', d: '٢٠٢٦' })
    expect(third.type('2026', null)).toBe('d')
  })

  it('TA-40 Extended Arabic-Indic digits ۰-۹ equal Latin and Arabic-Indic digits', () => {
    const { type } = setup({ a: '۴۵ متر', b: '45 kg', c: '٤٥ كيلو' })
    expect(type('4', null)).toBe('a')
    expect(type('٤', 'a')).toBe('b') // «44» is cycling on «4»
    expect(type('۴', 'b')).toBe('c')
    const second = setup({ a: 'x', b: '45 kg' })
    expect(second.type('۴', null)).toBe('b')
    expect(second.type('۵', 'b')).toBe('b')
  })

  it('TA-41 mixed Arabic/Latin labels match across the script boundary', () => {
    const { type } = setup({ a: 'iPhone ١٥ برو', b: 'آيفون 15 Pro', c: 'Samsung جالاكسي', d: 'سامسونج Galaxy' })
    expect(type('iphone 15 ب', null)).toBe('a')
    const second = setup({ a: 'iPhone ١٥ برو', b: 'آيفون 15 Pro', c: 'Samsung جالاكسي', d: 'سامسونج Galaxy' })
    expect(second.type('ايفون ١٥ p', null)).toBe('b')
    const third = setup({ a: 'iPhone ١٥ برو', b: 'آيفون 15 Pro', c: 'Samsung جالاكسي', d: 'سامسونج Galaxy' })
    expect(third.type('s', null)).toBe('c')
    expect(third.type('س', 'c', 600)).toBe('d')
    expect(third.type('ا', 'd')).toBe('d')
  })

  it('TA-42 Latin matching is case-insensitive in both directions', () => {
    const { type } = setup({ a: 'Cairo', b: 'casablanca', c: 'CAIRO WEST' })
    expect(type('c', null)).toBe('a')
    expect(type('C', 'a')).toBe('b')
    expect(type('c', 'b')).toBe('c')
    const second = setup({ a: 'Cairo', b: 'casablanca', c: 'CAIRO WEST' })
    expect(second.type('CAIRO ', null)).toBe('c')
    const third = setup({ a: 'Cairo', b: 'casablanca', c: 'CAIRO WEST' })
    expect(third.type('cAs', 'a')).toBe('b')
  })

  it('TA-43 normalizeTypeaheadText is the src/arabic normalisation with the typeahead profile', () => {
    expect(normalizeTypeaheadText('أَحْمَـد  ١٢ Ab')).toBe('احمد 12 ab')
    expect(normalizeTypeaheadText('فاطمة منى')).toBe('فاطمه مني')
    expect(normalizeTypeaheadText('\u064e\u0640')).toBe('')
  })
})

describe('typeahead — direction', () => {
  it('TA-44 order is document order, independent of RTL: there is no direction input and "next" is the next key', () => {
    // The same keys rendered in an RTL listbox or an LTR one produce the same sequence: the engine
    // only ever sees the keys array, whose order is DOM/document order (inline-start → inline-end).
    const rtl = setup({ k1: 'سارة', k2: 'سلمى', k3: 'سمير', k4: 'علي' })
    const sequence = [rtl.type('س', null), rtl.type('س', 'k1'), rtl.type('س', 'k2'), rtl.type('س', 'k3')]
    expect(sequence).toEqual(['k1', 'k2', 'k3', 'k1'])

    const ltr = setup({ k1: 'Sara', k2: 'Salma', k3: 'Samir', k4: 'Ali' })
    const same = [ltr.type('s', null), ltr.type('s', 'k1'), ltr.type('s', 'k2'), ltr.type('s', 'k3')]
    expect(same).toEqual(sequence)
    expect(createTypeahead.length).toBe(1) // one options object; nothing in it is a direction
  })
})

describe('typeahead — isolation', () => {
  it('TA-45 instances do not share buffer or cache, and equal inputs give equal outputs', () => {
    const run = (): (string | null)[] => {
      const { type } = setup(NAMES)
      return [type('م', null), type('ح', 'muhammad'), type('م', 'muhammad'), type('و', 'muhammad'), type('ز', 'mahmoud')]
    }
    expect(run()).toEqual(run())

    const clock = { t: 0 }
    const keys = Object.keys(NAMES)
    const textOf = (k: string): string => NAMES[k as keyof typeof NAMES]
    const one = createTypeahead({ now: () => clock.t })
    const two = createTypeahead({ now: () => clock.t })
    expect(one.search('م', keys, textOf, null)).toBe('muhammad')
    expect(two.search('ن', keys, textOf, null)).toBeNull() // would be «من» → mona if the buffer were shared
    one.reset()
    expect(two.search('م', keys, textOf, null)).toBeNull() // two still holds «نم»
  })
})

// ---------------------------------------------------------------------------------------------------
// Seeded property test against a naive model.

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

const MODEL_PROFILE = { hamza: true, alefMaqsura: true, taaMarbuta: true, ignoreSpaces: false }
const modelNorm = (s: string): string => normalizeForSearch(s, MODEL_PROFILE).text

/** Deliberately slow and literal: re-normalises every label on every call and builds the visit order as a list. */
function createModel(timeoutMs: number) {
  let buf = ''
  let last = 0
  return {
    search(char: string, keys: readonly string[], textOf: (k: string) => string, from: string | null, t: number) {
      if (buf !== '' && t - last > timeoutMs) buf = ''
      let typed = modelNorm(char)
      if (buf === '') typed = typed.replace(/^ +/, '')
      else if (buf.endsWith(' ') && typed.startsWith(' ')) typed = typed.slice(1)
      const ignored = typed === ''
      if (!ignored) {
        buf += typed
        last = t
      }
      if (buf === '') return null
      const points = Array.from(buf)
      const allSame = points.every((p) => p === points[0])
      const needle = allSame ? (points[0] ?? '') : buf
      const indices = keys.map((_, i) => i)
      const at = from === null ? -1 : keys.indexOf(from)
      let order: number[]
      if (at < 0) order = indices
      else {
        const rotated = [...indices.slice(at + 1), ...indices.slice(0, at)]
        order = allSame && !ignored ? [...rotated, at] : [at, ...rotated]
      }
      for (const i of order) {
        const key = keys[i]
        if (key !== undefined && modelNorm(textOf(key)).replace(/^ +/, '').startsWith(needle)) return key
      }
      return null
    },
    reset() {
      buf = ''
      last = 0
    },
  }
}

describe('typeahead — property', () => {
  it('TA-46 seeded property: 650 random sessions agree with the naive model at every step', () => {
    const rand = mulberry32(0x7a11ead)
    const int = (n: number): number => Math.floor(rand() * n)
    const pick = <T>(xs: readonly T[]): T => xs[int(xs.length)] as T
    const ALPHABET = ['ا', 'أ', 'إ', 'آ', 'م', 'ح', 'د', 'ة', 'ه', 'ى', 'ي', 'ء', 'a', 'A', 'b', 'B', '1', '١', '۱', ' ', '\u064e', '\u0640']
    const GAPS = [0, 1, 10, 299, 300, 301, 302, 900, 1500]
    const TIMEOUT = 300
    const word = (max: number): string => {
      let s = ''
      for (let i = int(max + 1); i > 0; i--) s += pick(ALPHABET)
      return s
    }
    const label = (): string => pick(ALPHABET) + word(3) // rarely empty after normalisation
    const makeList = (): { keys: string[]; labels: Map<string, string> } => {
      const keys: string[] = []
      const labels = new Map<string, string>()
      for (let i = int(9); i > 0; i--) {
        const key = `k${keys.length}`
        keys.push(key)
        labels.set(key, label())
      }
      return { keys, labels }
    }

    const CASES = 650
    let steps = 0
    let hits = 0
    let cycled = 0
    for (let c = 0; c < CASES; c++) {
      let t = int(10_000)
      const real = createTypeahead({ timeoutMs: TIMEOUT, now: () => t })
      const model = createModel(TIMEOUT)
      let list = makeList()
      let lastResult: string | null = null
      for (let op = 10 + int(8); op > 0; op--) {
        const roll = rand()
        if (roll < 0.06) {
          real.reset()
          model.reset()
          continue
        }
        if (roll < 0.14) {
          list = makeList() // new identity → the real engine must re-index
          lastResult = null
        }
        t += pick(GAPS)
        const fromRoll = rand()
        const from: string | null =
          fromRoll < 0.5 ? lastResult : fromRoll < 0.65 ? null : fromRoll < 0.9 ? (list.keys.length ? pick(list.keys) : null) : 'ghost'
        const charRoll = rand()
        const char = charRoll < 0.04 ? '' : charRoll < 0.16 ? word(3) : pick(ALPHABET)
        const labels = list.labels
        const textOf = (k: string): string => labels.get(k) ?? ''
        const frozenKeys = list.keys
        const before = frozenKeys.join('|')
        const expected = model.search(char, frozenKeys, textOf, from, t)
        const actual = real.search(char, frozenKeys, textOf, from)
        if (actual !== expected) {
          throw new Error(
            `case ${c}: char=${JSON.stringify(char)} from=${String(from)} t=${t} keys=${JSON.stringify([...labels])} → ${String(actual)}, model ${String(expected)}`,
          )
        }
        expect(frozenKeys.join('|')).toBe(before)
        if (actual !== null) {
          hits++
          expect(frozenKeys).toContain(actual)
          if (actual !== from && from !== null && from !== 'ghost') cycled++
        }
        lastResult = actual
        steps++
      }
    }
    expect(CASES).toBeGreaterThanOrEqual(600)
    expect(steps).toBeGreaterThan(CASES * 8)
    // Guard against a vacuous run: a healthy share of steps must actually match and move.
    expect(hits).toBeGreaterThan(steps * 0.15)
    expect(cycled).toBeGreaterThan(200)
  })
})

describe('typeahead — budget', () => {
  it('TA-47 budget: index + first query over 100,000 labels < 5000 ms; later keystrokes reuse the index', () => {
    const COUNT = 100_000
    const keys: string[] = new Array<string>(COUNT)
    const labels = new Map<string, string>()
    for (let i = 0; i < COUNT; i++) {
      const key = `row-${i}`
      keys[i] = key
      labels.set(key, i === COUNT - 1 ? 'يُوسُف الأخير' : `عَمِيل رقم ${i} — Customer ${i}`)
    }
    let calls = 0
    const textOf = (k: string): string => (calls++, labels.get(k) ?? '')
    let t = 0
    const ta = createTypeahead({ now: () => t })

    const start = performance.now()
    const first = ta.search('ي', keys, textOf, null) // worst case: the only match is the last key
    const elapsed = performance.now() - start
    expect(first).toBe(`row-${COUNT - 1}`)
    expect(elapsed).toBeLessThan(5000)
    expect(calls).toBe(COUNT)

    const again = performance.now()
    for (const ch of ['و', 'س', 'ف', ' ', 'ا', 'ل', 'ا', 'خ']) {
      t += 5
      expect(ta.search(ch, keys, textOf, 'row-0')).toBe(`row-${COUNT - 1}`)
    }
    expect(performance.now() - again).toBeLessThan(5000)
    expect(calls).toBe(COUNT) // no label was normalised a second time
  })
})
