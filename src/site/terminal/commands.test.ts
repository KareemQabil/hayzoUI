import { describe, expect, test } from 'vitest'
import { answer, COMMANDS, complete, run, splitSteps, type Context } from './commands'

const ar: Context = { language: 'ar', numerals: 'latn', today: '2026-12-24' }
const stored = (line: string, context = ar) => run(line, context).lines.flatMap((l) => (l.kind === 'pair' && l.stored ? [l.value] : []))
const said = (line: string) => run(line, ar).lines.flatMap((l) => (l.kind === 'text' ? [l.text.ar] : []))

describe('terminal commands', () => {
  test('TRM-01 «ثم» carries an amount through a discount and a split, and no piastre is lost', () => {
    expect(stored('مبلغ ١٢٥٠٫٥٠ ثم خصم ١٠')).toEqual(['112545 EGP'])
    expect(stored('مبلغ ١٠٠ ثم قسّم على ٣')).toEqual(['10000 EGP'])
    expect(stored('money 1250.50 then discount 10')).toEqual(['112545 EGP'])
    expect(stored('مبلغ ١٠٠ ريال ثم خصم ٥ ريال')).toEqual(['9500 SAR'])
  })
  test('TRM-02 a phrase with two readings is asked about, stores nothing, and each answer finishes the whole line', () => {
    const { choices } = run('مبلغ ألف ونص ثم خصم ١٠', ar)
    expect(stored('مبلغ ألف ونص ثم خصم ١٠')).toEqual([])
    expect(choices.map((c) => stored(c))).toEqual([['135000 EGP'], ['90045 EGP']])
    expect([answer('١', choices), answer('2', choices), answer('3', choices), answer('0', choices), answer('مبلغ ١', choices)]).toEqual([choices[0], choices[1], null, null, null])
  })
  test('TRM-03 an ambiguous comma is offered as a reading, never taken', () => {
    const { choices } = run('مبلغ 1,250', ar)
    expect(stored('مبلغ 1,250')).toEqual([])
    expect(stored(choices[0]!)).toEqual(['125000 EGP'])
  })
  test('TRM-04 «ثم» inside a pasted message does not cut it', () => {
    expect(splitSteps('رسالة اتصل بي ثم أرسل الطلب ثم مساعدة')).toEqual(['رسالة اتصل بي ثم أرسل الطلب', 'مساعدة'])
  })
  test('TRM-05 command names ignore tashkeel, hamza seats and final ة or ه', () => {
    expect(run('مساعده', ar)).toEqual(run('مساعدة', ar))
    expect(stored('مبلغ ١٠٠ ثم قسم ٢')).toEqual(['10000 EGP'])
  })
  test('TRM-06 a mistyped command is suggested, not run', () => {
    expect(run('مبلغغ ٥٠', ar).choices).toEqual(['مبلغ ٥٠'])
    expect(stored('مبلغغ ٥٠')).toEqual([])
    expect(run('xyz', ar).choices).toEqual([])
  })
  test('TRM-07 stored values are the same in every language and numeral choice', () => {
    for (const { example } of COMMANDS) {
      const all = (['ar', 'en'] as const).flatMap((language) => (['arab', 'latn'] as const).map((numerals) => stored(example.ar, { ...ar, language, numerals })))
      expect(new Set(all.map((v) => JSON.stringify(v))).size, example.ar).toBe(1)
    }
  })
  test('TRM-08 every example of every command answers, in both languages', () => {
    for (const { id, example } of COMMANDS) {
      if (id === 'clear') continue
      for (const line of [example.ar, example.en]) {
        const { lines } = run(line, ar)
        expect(lines.length, line).toBeGreaterThan(0)
        if (id !== 'check') expect(lines.filter((l) => l.kind === 'text' && l.tone === 'bad'), line).toEqual([])
      }
    }
  })
  test('TRM-09 the engines answer the examples the page shows', () => {
    expect(stored('تاريخ بكرة')).toEqual(['2026-12-25'])
    expect(stored('كمية خمسة ونص كيلو')).toEqual(['5.5 kg'])
    expect(said('قارن علاء حسن مع علا حسن')[0]).toBe('شخصان مختلفان.')
    expect(run('ابحث فاطمه', ar).lines).toEqual([{ kind: 'match', text: 'فاطمة الزهراء', ranges: [[0, 5]] }])
    expect(stored('افحص invoice\u202Efdp.exe')).toEqual(['invoice[U+202E]fdp.exe'])
  })
  test('TRM-10 a discount above the amount, in another currency, or with no amount before it is refused', () => {
    for (const line of ['خصم ١٠', 'مبلغ ٥٠ ثم خصم ١٠١', 'مبلغ ٥٠ ثم خصم ٦٠ جنيه', 'مبلغ ٥٠ ثم خصم ١٠ ريال', 'مبلغ ٥٠ ثم قسّم على ١']) {
      expect(stored(line), line).toEqual([])
      expect(run(line, ar).lines.at(-1), line).toMatchObject({ kind: 'text', tone: 'bad' })
    }
  })
  test('TRM-11 Tab completes a name only when one command fits', () => {
    expect(complete('كم', 'ar')).toBe('كمية ')
    expect(complete('مبلغ ٥٠ ثم خص', 'ar')).toBe('مبلغ ٥٠ ثم خصم ')
    expect([complete('م', 'ar'), complete('كمية', 'ar'), complete('كمية خم', 'ar'), complete('', 'ar')]).toEqual([null, null, null, null])
  })
  test('TRM-12 600 random lines (seed 20261224) never throw, and splitting always adds back up', () => {
    let s = 20261224
    const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const words = [...COMMANDS.flatMap((c) => c.names.ar), 'ثم', 'ثم', '١٢٫٥', '1,250', '٠', '-٣', 'ألف', 'ونص', 'ريال', 'جنيه', '٪', '\u202E', 'مع', 'علاء', 'بكرة', '٣٠/٢/٢٠٢٦', '؟', '|', 'ـ', 'َ']
    for (let i = 0; i < 600; i++) {
      const line = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => words[Math.floor(rnd() * words.length)]).join(' ')
      expect(() => run(line, ar), JSON.stringify(line)).not.toThrow()
      const minor = Math.floor(rnd() * 1e7)
      const n = 2 + Math.floor(rnd() * 11)
      expect(stored(`مبلغ ${(minor / 100).toFixed(2)} ثم قسّم على ${n}`)).toEqual([`${minor} EGP`])
    }
  })
})
