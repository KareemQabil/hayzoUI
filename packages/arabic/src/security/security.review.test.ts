// @hayzo/arabic/security — adversarial cases added in review: neighbours that disappear in the same pass, look-alike
// digits with no minority, thousands of unclosed openers, empty input. Unit tests under node.
// Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import { sanitizeForDisplay, scanBidiControls, scanInvisibles, scanMixedDigits, scanText } from './index'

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

const ZWSP = '\u200b'
const ZWNJ = '\u200c'
const ZWJ = '\u200d'
const RLI = '\u2067'
const LRI = '\u2066'
const PDI = '\u2069'
const RLE = '\u202b'
const PDF = '\u202c'

/** What 'strip' promises to leave: no bidi control, and no invisible character the scanner would still report. */
function leftovers(text: string): string[] {
  const bidi = scanBidiControls(text).controls.map((c) => c.codePoint)
  const invisible = scanInvisibles(text)
    .filter((i) => i.verdict !== 'legitimate' && i.kind !== 'separator')
    .map((i) => i.codePoint)
  return [...bidi, ...invisible]
}

describe('security — review', () => {
  test("SEC-28 'strip' leaves nothing the scanner still reports when a character's neighbour is removed in the same call", () => {
    // The ZWJ stands between a PDI and «ب»: legitimate there. Once the PDI is gone it joins two letters that join
    // anyway — redundant — and must go too.
    const a = `ب${ZWSP}${PDI}${ZWJ}ب`
    expect(sanitizeForDisplay(a, 'strip')).toBe('بب')
    // ZWJ ZWNJ ZWJ after a digit: each one's verdict depends on the two beside it.
    const b = `٢${RLI}${ZWJ}${ZWNJ}${ZWJ}ها`
    for (const text of [a, b, `${PDI}${ZWSP}ها${ZWJ}${ZWNJ}${ZWJ}\u200f\u200e1`, `pay${ZWNJ}${RLE}${ZWJ}pal`]) {
      const stripped = sanitizeForDisplay(text, 'strip')
      expect(leftovers(stripped), JSON.stringify(text)).toEqual([])
      expect(sanitizeForDisplay(stripped, 'strip'), JSON.stringify(text)).toBe(stripped)
      expect(scanText(stripped).findings.filter((f) => f.code !== 'mixed-digits'), JSON.stringify(text)).toEqual([])
      const revealed = sanitizeForDisplay(text, 'reveal')
      expect(leftovers(revealed), JSON.stringify(text)).toEqual([])
      expect(sanitizeForDisplay(revealed, 'reveal'), JSON.stringify(text)).toBe(revealed)
    }
    // Nothing legitimate is lost on the way: a Persian ZWNJ and an emoji family survive both policies.
    const fine = `می${ZWNJ}خواهم 👨${ZWJ}👩${ZWJ}👧`
    expect(sanitizeForDisplay(`${RLE}${fine}${ZWSP}`, 'strip')).toBe(fine)
  })

  test("SEC-29 property (seed 99, 3000 strings of controls, invisibles, separators and text): the three policies are fixed points, 'strip' and 'reveal' leave no control and no reportable invisible, and every result is balanced", () => {
    const rand = mulberry32(99)
    const parts = ['a', 'ب', '1', '٢', ' ', '\n', '\r\n', '\u2029', '\u0085', '\u001c', RLI, LRI, '\u2068', PDI, RLE, '\u202a', PDF, '\u202e', '\u202d', '\u200f', '\u200e', '\u061c', ZWSP, ZWNJ, ZWJ, '\ufeff', '\u00ad', '\u2060', '😀', '\ufe0f', '\u{e0041}', '\u2028', 'می', 'ها']
    for (let n = 0; n < 3000; n++) {
      let text = ''
      for (let k = 0, len = Math.floor(rand() * 16); k < len; k++) text += parts[Math.floor(rand() * parts.length)] as string
      const where = JSON.stringify(text)
      for (const policy of ['balance', 'strip', 'reveal'] as const) {
        const once = sanitizeForDisplay(text, policy)
        expect(sanitizeForDisplay(once, policy), `${policy} ${where}`).toBe(once)
        expect(scanBidiControls(once).unbalanced, `${policy} ${where}`).toBe(false)
        if (policy !== 'balance') expect(leftovers(once), `${policy} ${where}`).toEqual([])
      }
      const noOverride = sanitizeForDisplay(text, { overrides: 'strip' })
      const scan = scanBidiControls(noOverride)
      expect([scan.unbalanced, scan.overrides], where).toEqual([false, 0])
      expect(sanitizeForDisplay(noOverride, { overrides: 'strip' }), where).toBe(noOverride)
      // 'strip' only removes: what is left is the text in its order.
      const stripped = sanitizeForDisplay(text, 'strip')
      let at = 0
      for (const ch of stripped) {
        at = text.indexOf(ch, at)
        expect(at, where).toBeGreaterThanOrEqual(0)
        at += ch.length
      }
    }
  })

  test('SEC-30 with as many digits of one system as of the other there is no minority: «٤۳» and «٣۴» get the same answer, and two distinct shapes are a visible mix', () => {
    // Arabic-Indic 4 + Persian 3 reads «٤٣»; Arabic-Indic 3 + Persian 4 reads «۳۴». Neither mix can be seen.
    expect(scanMixedDigits('٤۳')[0]?.lookalike).toBe(true)
    expect(scanMixedDigits('٣۴')[0]?.lookalike).toBe(true)
    expect(scanMixedDigits('۴٣')[0]?.lookalike).toBe(true)
    expect(scanMixedDigits('۳٤')[0]?.lookalike).toBe(true)
    // Both systems show a shape of their own: the reader sees two kinds of digit.
    expect(scanMixedDigits('٤۵')[0]?.lookalike).toBe(false)
    expect(scanMixedDigits('٤٥۴۵')[0]?.lookalike).toBe(false)
    // Order never matters, with a minority or without one.
    for (const [x, y] of [['٤۳', '۳٤'], ['١٢۳', '۳١٢'], ['١٢۴', '۴١٢'], ['٤٤۳', '۳٤٤']] as const) {
      expect(scanMixedDigits(x)[0]?.lookalike, `${x} / ${y}`).toBe(scanMixedDigits(y)[0]?.lookalike)
    }
  })

  test('SEC-31 budget: 200 000 unclosed openers on one line are closed in linear time — under 5 s — and the result is balanced', () => {
    // Before the fix 20 000 openers took 1.2 s and the time grew with the square of the count.
    const hostile = `${RLI}a`.repeat(200000)
    const t0 = performance.now()
    const safe = sanitizeForDisplay(hostile)
    expect(performance.now() - t0).toBeLessThan(5000)
    expect(safe.length).toBe(hostile.length + 200000)
    expect(safe.endsWith(PDI.repeat(200000))).toBe(true)
    expect(scanBidiControls(safe).unbalanced).toBe(false)
  })

  test('SEC-32 closers land at the end of the paragraph each opener is in, innermost first, for every kind of paragraph break', () => {
    expect(sanitizeForDisplay(`${RLE}A${RLI}B\nC${LRI}D\r\nE`)).toBe(`${RLE}A${RLI}B${PDI}${PDF}\nC${LRI}D${PDI}\r\nE`)
    for (const separator of ['\n', '\r', '\r\n', '\u2029', '\u0085', '\u001c', '\u001d', '\u001e']) {
      const out = sanitizeForDisplay(`x${RLI}y${RLE}z${separator}${RLE}w`)
      expect(out, JSON.stringify(separator)).toBe(`x${RLI}y${RLE}z${PDF}${PDI}${separator}${RLE}w${PDF}`)
      expect(scanBidiControls(out).unbalanced, JSON.stringify(separator)).toBe(false)
    }
    // U+2028 and a tab are not paragraph breaks: the closers wait for the real end.
    expect(sanitizeForDisplay(`${RLI}a\u2028b\tc`)).toBe(`${RLI}a\u2028b\tc${PDI}`)
    // An opener that is the last character, and one that is alone.
    expect(sanitizeForDisplay(`abc${RLI}`)).toBe(`abc${RLI}${PDI}`)
    expect(sanitizeForDisplay(RLE)).toBe(`${RLE}${PDF}`)
  })

  test('SEC-33 empty and whitespace-only input is safe and comes back as the same string under every policy', () => {
    for (const text of ['', ' ', '\n', '\r\n\t ', '\u00a0']) {
      const scan = scanText(text)
      expect([scan.safe, scan.findings.length, scan.bidi.verdict, scan.mixedDigits.length, scan.invisibles.length], JSON.stringify(text)).toEqual([true, 0, 'none', 0, 0])
      for (const policy of ['balance', 'strip', 'reveal'] as const) expect(sanitizeForDisplay(text, policy), JSON.stringify(text)).toBe(text)
    }
  })

  test('SEC-34 a number hides nothing behind invisible characters or separators: every pair of the three systems is reported once, with its range in the original', () => {
    const systems = { latn: '12', arab: '٣٤', arabext: '۵۶' } as const
    const names = Object.keys(systems) as Array<keyof typeof systems>
    for (const a of names) {
      for (const b of names) {
        for (const glue of ['', '\u200f', ZWNJ, ZWJ, ',', '٫', '\u00a0', `\u200e.${ZWSP}`]) {
          const text = `س ${systems[a]}${glue}${systems[b]} ص`
          const found = scanMixedDigits(text)
          if (a === b) expect(found, JSON.stringify(text)).toEqual([])
          else {
            expect(found.length, JSON.stringify(text)).toBe(1)
            expect([found[0]?.start, found[0]?.end, found[0]?.systems], JSON.stringify(text)).toEqual([2, 2 + 4 + glue.length, [a, b]])
            expect(text.slice(found[0]?.start, found[0]?.end), JSON.stringify(text)).toBe(found[0]?.text)
          }
        }
        // An ordinary space, a letter or two separators in a row end the number.
        for (const gap of [' ', 'x', '..', '--']) expect(scanMixedDigits(`${systems[a]}${gap}${systems[b]}`), `${a} ${JSON.stringify(gap)} ${b}`).toEqual([])
      }
    }
  })
})
