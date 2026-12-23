// @hayzo/arabic/security — bidi controls, mixed digit systems, invisible characters, a safe view for display.
// Unit tests under node. Evidence level: unit-verified only; how a browser draws these strings is not tested here.
import { describe, expect, test } from 'vitest'
import { NAMES } from '../text/fixtures/names.fixture'
import { TEXT_STRESS } from '../text/fixtures/text-stress.fixture'
import { MAX_BIDI_DEPTH, sanitizeForDisplay, scanBidiControls, scanInvisibles, scanMixedDigits, scanText, SecurityError, type BidiControlName } from './index'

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

const LRM = '\u200e'
const RLM = '\u200f'
const ALM = '\u061c'
const LRE = '\u202a'
const RLE = '\u202b'
const PDF = '\u202c'
const LRO = '\u202d'
const RLO = '\u202e'
const LRI = '\u2066'
const RLI = '\u2067'
const FSI = '\u2068'
const PDI = '\u2069'
const ZWNJ = '\u200c'
const ZWJ = '\u200d'
const ALL_BIDI = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu

const BIDI_CASES = TEXT_STRESS.filter((c) => c.unbalanced !== null)

describe('smallest usage', () => {
  test('SEC-01 the README snippet: one call to check, one call to display safely', () => {
    const fileName = 'invoice\u202efdp.exe' // drawn as «invoiceexe.pdf»
    expect(scanText(fileName).safe).toBe(false)
    expect(scanText(fileName).findings.map((f) => f.code)).toEqual(['bidi-override', 'bidi-unclosed'])
    expect(sanitizeForDisplay(fileName, 'strip')).toBe('invoicefdp.exe')

    // A display name that ends in an unclosed override: closed, so it cannot reverse what follows it.
    expect(sanitizeForDisplay('سامي\u202e')).toBe('سامي\u202e\u202c')
    // Legitimate characters are left alone: the ZWNJ of a Persian name, a trailing RLM.
    expect(scanText('علی\u200cرضا').safe).toBe(true)
    expect(sanitizeForDisplay('علی\u200cرضا\u200f')).toBe('علی\u200cرضا\u200f')
  })
})

describe('scanBidiControls', () => {
  test('SEC-02 corpus text-stress (needs-review): every bidi control of the 10 cases is reported at its index with its name, and the balance verdict is the recorded one', () => {
    expect(BIDI_CASES.map((c) => c.id)).toEqual(['TS-070', 'TS-071', 'TS-072', 'TS-073', 'TS-074', 'TS-075', 'TS-076', 'TS-077', 'TS-078', 'TS-079'])
    for (const c of BIDI_CASES) {
      const scan = scanBidiControls(c.text)
      expect(scan.unbalanced, c.id).toBe(c.unbalanced)
      expect(scan.count, c.id).toBe(c.bidiControlCount)
      if (c.bidiControls) expect(scan.controls.map((k) => [k.index, k.name]), c.id).toEqual(c.bidiControls)
      for (const k of scan.controls) expect(k.codePoint, c.id).toBe('U+' + c.text.charCodeAt(k.index).toString(16).toUpperCase().padStart(4, '0'))
    }
    // Every other corpus string has no bidi control at all, except the name pasted with a trailing RLM.
    for (const c of [...TEXT_STRESS.filter((t) => t.unbalanced === null), ...NAMES]) expect(scanBidiControls(c.text).count, c.id).toBe(c.id === 'NM-124' ? 1 : 0)
  })

  test('SEC-03 all twelve controls are known by name and kind; plain text has none', () => {
    const all = ALM + LRM + RLM + LRE + RLE + PDF + LRO + RLO + LRI + RLI + FSI + PDI
    const scan = scanBidiControls(all)
    const names: BidiControlName[] = ['ALM', 'LRM', 'RLM', 'LRE', 'RLE', 'PDF', 'LRO', 'RLO', 'LRI', 'RLI', 'FSI', 'PDI']
    expect(scan.controls.map((c) => c.name)).toEqual(names)
    expect(scan.controls.map((c) => c.kind)).toEqual(['mark', 'mark', 'mark', 'embedding', 'embedding', 'pop-embedding', 'override', 'override', 'isolate', 'isolate', 'isolate', 'pop-isolate'])
    expect(scan.controls.map((c) => c.codePoint)).toEqual(['U+061C', 'U+200E', 'U+200F', 'U+202A', 'U+202B', 'U+202C', 'U+202D', 'U+202E', 'U+2066', 'U+2067', 'U+2068', 'U+2069'])
    expect(scanBidiControls('نص عربي with English ١٢٣ 😀')).toEqual({ controls: [], count: 0, unbalanced: false, unclosed: 0, orphans: 0, overrides: 0, maxDepth: 0, depthExceeded: false, verdict: 'none' })
    expect(scanBidiControls('')).toMatchObject({ count: 0, verdict: 'none' })
  })

  test('SEC-04 pairing follows UAX #9: PDF closes the last embedding inside the current isolate, PDI closes the isolate and the embeddings opened inside it', () => {
    const status = (text: string) => scanBidiControls(text).controls.map((c) => `${c.name}:${c.status}${c.pairIndex === null ? '' : `→${c.pairIndex}`}`)
    expect(status(`${RLE}a${PDF}`)).toEqual(['RLE:ok→2', 'PDF:ok→0'])
    expect(status(`${RLI}a${PDI}`)).toEqual(['RLI:ok→2', 'PDI:ok→0'])
    // An embedding left open inside an isolate ends with the isolate.
    expect(status(`${LRI}${RLE}a${PDI}`)).toEqual(['LRI:ok→3', 'RLE:ok→3', 'PDI:ok→0'])
    expect(scanBidiControls(`${LRI}${RLE}a${PDI}`).unbalanced).toBe(false)
    // A PDF inside an isolate cannot close an embedding opened outside it.
    expect(status(`${RLE}${LRI}${PDF}${PDI}`)).toEqual(['RLE:unclosed', 'LRI:ok→3', 'PDF:orphan', 'PDI:ok→1'])
    // A PDI does not close an embedding when there is no isolate.
    expect(status(`${RLE}a${PDI}`)).toEqual(['RLE:unclosed', 'PDI:orphan'])
    expect(status(`${PDF}${PDI}`)).toEqual(['PDF:orphan', 'PDI:orphan'])
    expect(status(`${RLO}${LRO}x${PDF}${PDF}`)).toEqual(['RLO:ok→4', 'LRO:ok→3', 'PDF:ok→1', 'PDF:ok→0'])
    expect(scanBidiControls(`${RLI}${LRI}${FSI}x${PDI}${PDI}${PDI}`).maxDepth).toBe(3)
  })

  test('SEC-05 a paragraph break ends every embedding and isolate: an opener on one line is not closed by a closer on the next', () => {
    const scan = scanBidiControls(`a${RLI}b\nc${PDI}d`)
    expect(scan.controls.map((c) => c.status)).toEqual(['unclosed', 'orphan'])
    expect(scan.unbalanced).toBe(true)
    for (const separator of ['\n', '\r', '\r\n', '\u2029', '\u0085', '\u001c']) expect(scanBidiControls(`${RLE}a${separator}b${PDF}`).unbalanced, JSON.stringify(separator)).toBe(true)
    // U+2028 LINE SEPARATOR is whitespace, not a paragraph separator: the embedding continues.
    expect(scanBidiControls(`${RLE}a\u2028b${PDF}`).unbalanced).toBe(false)
    expect(scanBidiControls(`${RLI}a${PDI}\n${RLI}b${PDI}`).unbalanced).toBe(false)
  })

  test('SEC-06 the verdict: none, marks, balanced, override, unbalanced — and nesting deeper than 125 is flagged', () => {
    expect(scanBidiControls('أحمد').verdict).toBe('none')
    expect(scanBidiControls(`${RLM}1234.50${LRM}${ALM}`).verdict).toBe('marks')
    expect(scanBidiControls(`${LRI}+20 10${PDI}`).verdict).toBe('balanced')
    expect(scanBidiControls(`${RLO}abc${PDF}`).verdict).toBe('override')
    expect(scanBidiControls(`${RLO}abc`).verdict).toBe('unbalanced')
    expect(scanBidiControls(`abc${PDI}`).verdict).toBe('unbalanced')
    expect(MAX_BIDI_DEPTH).toBe(125)
    const deep = scanBidiControls(RLI.repeat(126) + 'ا' + PDI.repeat(126))
    expect([deep.maxDepth, deep.depthExceeded, deep.unbalanced]).toEqual([126, true, false])
    expect(scanBidiControls(RLI.repeat(125) + 'ا' + PDI.repeat(125)).depthExceeded).toBe(false)
  })

  test('SEC-07 property (seed 2029, 1500 strings of controls and text): `unbalanced` equals a naive model that deletes matched pairs until nothing changes', () => {
    const rand = mulberry32(2029)
    const alphabet = [LRE, RLE, LRO, RLO, PDF, PDF, LRI, RLI, FSI, PDI, PDI, LRM, RLM, 'a', 'ب', ' ', '\n']
    let unbalancedCount = 0
    for (let n = 0; n < 1500; n++) {
      let text = ''
      for (let k = Math.floor(rand() * 12); k > 0; k--) text += alphabet[Math.floor(rand() * alphabet.length)]
      // Naive model, paragraph by paragraph: e = embedding or override opener, f = PDF, i = isolate opener, p = PDI.
      let naive = false
      for (const paragraph of text.split('\n')) {
        let shape = ''
        for (const ch of paragraph) {
          if (ch === LRE || ch === RLE || ch === LRO || ch === RLO) shape += 'e'
          else if (ch === PDF) shape += 'f'
          else if (ch === LRI || ch === RLI || ch === FSI) shape += 'i'
          else if (ch === PDI) shape += 'p'
        }
        for (;;) {
          const next = shape.replace(/ef/g, '').replace(/ie*p/g, '')
          if (next === shape) break
          shape = next
        }
        if (shape !== '') naive = true
      }
      const scan = scanBidiControls(text)
      expect(scan.unbalanced, JSON.stringify(text)).toBe(naive)
      expect(scan.unclosed + scan.orphans > 0).toBe(naive)
      if (naive) unbalancedCount++
    }
    expect(unbalancedCount).toBeGreaterThan(400)
    expect(unbalancedCount).toBeLessThan(1400)
  })
})

describe('sanitizeForDisplay', () => {
  test('SEC-08 corpus text-stress: after the default policy none of the 10 cases is unbalanced, and only bidi controls were added or removed', () => {
    for (const c of BIDI_CASES) {
      const out = sanitizeForDisplay(c.text)
      expect(scanBidiControls(out).unbalanced, c.id).toBe(false)
      expect(out.replace(ALL_BIDI, ''), c.id).toBe(c.text.replace(ALL_BIDI, ''))
      if (!c.unbalanced) expect(out, c.id).toBe(c.text)
    }
    expect(sanitizeForDisplay('سامي\u202e')).toBe('سامي\u202e\u202c')
    expect(sanitizeForDisplay('\u202babc')).toBe('\u202babc\u202c')
    expect(sanitizeForDisplay('abc\u202c\u2069')).toBe('abc')
    expect(sanitizeForDisplay(RLI.repeat(130) + 'ا')).toBe(RLI.repeat(130) + 'ا' + PDI.repeat(130))
  })

  test('SEC-09 the default deletes nothing legitimate: marks, balanced isolates and embeddings, ZWNJ, ZWJ and emoji sequences come back as the same string', () => {
    for (const keep of [
      'أحمد\u200f',
      '\u200f1234.50\u200e',
      '\u061c١٢٣',
      '\u202a+20 10 1234 5678\u202c',
      `الرقم ${LRI}SA03 8000${PDI} صحيح`,
      `${FSI}Sara (admin)${PDI}`,
      'علی\u200cرضا',
      'می\u200cخواهم',
      '١٤٤٦ ه\u200d',
      '👨\u200d👩\u200d👧 ❤\ufe0f',
      'نص عادي بلا أي شيء',
      '',
    ]) {
      const out = sanitizeForDisplay(keep)
      expect(out, JSON.stringify(keep)).toBe(keep)
    }
  })

  test('SEC-10 closers are added innermost first at the end of the paragraph the opener is in; orphan closers are dropped', () => {
    expect(sanitizeForDisplay(`${RLE}a${LRI}b`)).toBe(`${RLE}a${LRI}b${PDI}${PDF}`)
    expect(sanitizeForDisplay(`${LRI}a${RLO}b`)).toBe(`${LRI}a${RLO}b${PDF}${PDI}`)
    expect(sanitizeForDisplay(`x${RLI}سطر\nسطر${PDI} ثان`)).toBe(`x${RLI}سطر${PDI}\nسطر ثان`)
    expect(sanitizeForDisplay(`${RLE}${LRI}${PDF}${PDI}`)).toBe(`${RLE}${LRI}${PDI}${PDF}`)
    expect(sanitizeForDisplay(`a${RLO}b\r\nc`)).toBe(`a${RLO}b${PDF}\r\nc`)
  })

  test('SEC-11 "strip" removes all twelve bidi controls — the corpus `withoutBidiControls` of the 10 cases — and the invisible characters that are not legitimate', () => {
    for (const c of BIDI_CASES) {
      expect(sanitizeForDisplay(c.text, 'strip'), c.id).toBe(c.withoutBidiControls)
      expect(sanitizeForDisplay(c.text, { bidi: 'strip' }), c.id).toBe(c.withoutBidiControls)
    }
    expect(sanitizeForDisplay('invoice\u202efdp.exe', 'strip')).toBe('invoicefdp.exe')
    expect(sanitizeForDisplay('ad\u200bmin', 'strip')).toBe('admin')
    expect(sanitizeForDisplay('pay\u200cpal\u2060.com\ufeff', 'strip')).toBe('paypal.com')
    expect(sanitizeForDisplay('\ufeffأحمد', 'strip')).toBe('أحمد')
    // Legitimate join controls and variation selectors survive even "strip".
    expect(sanitizeForDisplay('علی\u200cرضا', 'strip')).toBe('علی\u200cرضا')
    expect(sanitizeForDisplay('👨\u200d👩\u200d👧 ❤\ufe0f', 'strip')).toBe('👨\u200d👩\u200d👧 ❤\ufe0f')
    // A line separator is whitespace a reader relies on: it is not removed.
    expect(sanitizeForDisplay('سطر أول\u2028سطر ثان', 'strip')).toBe('سطر أول\u2028سطر ثان')
  })

  test('SEC-12 "reveal" shows what was hidden as a visible tag, so a reviewer sees it', () => {
    expect(sanitizeForDisplay('invoice\u202efdp.exe', 'reveal')).toBe('invoice[U+202E]fdp.exe')
    expect(sanitizeForDisplay(`${RLI}a${PDI}${RLM}`, 'reveal')).toBe('[U+2067]a[U+2069][U+200F]')
    expect(sanitizeForDisplay('ad\u200bmin\u{e0041}', 'reveal')).toBe('ad[U+200B]min[U+E0041]')
    expect(sanitizeForDisplay('علی\u200cرضا', 'reveal')).toBe('علی\u200cرضا')
    expect(sanitizeForDisplay('a\u2028b', 'reveal')).toBe('a[U+2028]b')
  })

  test('SEC-13 a policy object: overrides can be stripped or revealed while everything else is only balanced; "keep" leaves bidi controls untouched', () => {
    const text = `${LRI}SA03${PDI} ${RLO}fdp${PDF} سامي${RLO}`
    expect(sanitizeForDisplay(text, { overrides: 'strip' })).toBe(`${LRI}SA03${PDI} fdp سامي`)
    expect(sanitizeForDisplay(text, { overrides: 'reveal' })).toBe(`${LRI}SA03${PDI} [U+202E]fdp[U+202C] سامي[U+202E]`)
    expect(sanitizeForDisplay(text)).toBe(`${text}${PDF}`)
    // An override that an isolate's PDI ended: the override goes, the PDI stays with its isolate.
    expect(sanitizeForDisplay(`${LRI}a${RLO}b${PDI}c`, { overrides: 'strip' })).toBe(`${LRI}ab${PDI}c`)
    expect(sanitizeForDisplay(`${RLO}a`, { bidi: 'keep', invisible: 'strip' })).toBe(`${RLO}a`)
    expect(sanitizeForDisplay(`a\u200bb${RLM}`, { invisible: 'strip' })).toBe(`ab${RLM}`)
  })

  test('SEC-14 property (seed 4096, 1500 strings): the default result is balanced, differs from the input only in bidi controls, keeps every mark, and applying it twice changes nothing', () => {
    const rand = mulberry32(4096)
    const alphabet = [LRE, RLE, LRO, RLO, PDF, PDF, LRI, RLI, FSI, PDI, PDI, LRM, RLM, ALM, ZWNJ, 'a', 'ب', 'م', ' ', '\n', '\r\n', '😀', '١']
    for (let n = 0; n < 1500; n++) {
      let text = ''
      for (let k = Math.floor(rand() * 14); k > 0; k--) text += alphabet[Math.floor(rand() * alphabet.length)]
      const out = sanitizeForDisplay(text)
      const where = JSON.stringify(text)
      expect(scanBidiControls(out).unbalanced, where).toBe(false)
      expect(out.replace(ALL_BIDI, ''), where).toBe(text.replace(ALL_BIDI, ''))
      expect(out.replace(/[^\u200e\u200f\u061c]/gu, ''), where).toBe(text.replace(/[^\u200e\u200f\u061c]/gu, ''))
      expect(sanitizeForDisplay(out), where).toBe(out)
      if (!scanBidiControls(text).unbalanced) expect(out, where).toBe(text)
      // "strip" leaves no bidi control at all; "reveal" leaves none either, only tags.
      expect(ALL_BIDI.test(sanitizeForDisplay(text, 'strip')), where).toBe(false)
      ALL_BIDI.lastIndex = 0
      expect(ALL_BIDI.test(sanitizeForDisplay(text, 'reveal')), where).toBe(false)
      ALL_BIDI.lastIndex = 0
    }
  })

  test('SEC-15 failure case: an unknown policy name is an error with a code and a fix in Arabic and English', () => {
    let caught: unknown
    try {
      sanitizeForDisplay('نص', 'remove-everything' as never)
    } catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(SecurityError)
    const error = caught as SecurityError
    expect(error.code).toBe('security/unknown-policy')
    expect(error.message).toContain('[security/unknown-policy]')
    expect(error.fix.en).toContain("'balance'")
    expect(error.fix.ar).toContain("'strip'")
    expect(error.messages.ar).toContain('remove-everything')
  })
})

describe('scanMixedDigits', () => {
  test('SEC-16 a number written with digits from two systems is reported with its range, its systems and its ASCII reading', () => {
    const text = 'المبلغ ١٢3٤ ريال'
    expect(scanMixedDigits(text)).toEqual([{ start: 7, end: 11, text: '١٢3٤', systems: ['arab', 'latn'], lookalike: false, ascii: '1234' }])
    expect(scanMixedDigits('۴۵٦')).toEqual([{ start: 0, end: 3, text: '۴۵٦', systems: ['arabext', 'arab'], lookalike: false, ascii: '456' }])
    expect(scanMixedDigits('2026/١٢/٠١')[0]).toMatchObject({ systems: ['latn', 'arab'], ascii: '2026/12/01' })
    expect(scanMixedDigits('١٬٢٣٤٫5')[0]).toMatchObject({ text: '١٬٢٣٤٫5', ascii: '1٬234٫5' })
    expect(scanMixedDigits('1０')[0]).toMatchObject({ systems: ['latn', 'other'], ascii: null })
  })

  test('SEC-17 Arabic-Indic and Extended Arabic-Indic digits share the shapes of 0 1 2 3 7 8 9: a mix of those cannot be seen and is marked lookalike', () => {
    expect(scanMixedDigits('١٢۳')[0]).toMatchObject({ systems: ['arab', 'arabext'], lookalike: true, ascii: '123' })
    expect(scanMixedDigits('۰١٠')[0]?.lookalike).toBe(true)
    // 4, 5 and 6 are drawn differently in the two systems (٤٥٦ / ۴۵۶): that mix is visible.
    expect(scanMixedDigits('١٢۴')[0]?.lookalike).toBe(false)
    expect(scanMixedDigits('١٢۳4')[0]?.lookalike).toBe(false)
  })

  test('SEC-18 one system per number is fine, and so are two numbers in two systems side by side', () => {
    for (const clean of ['', '1234', '١٢٣٤', '۱۲۳۴', '12 ١٢', '٤٥٦ ۴۵۶', 'غرفة 12 - ١٢', '١٬٢٣٤٫٥٠', '1,234.50', '+20 10 1234 5678', '١٢:٣٠', 'v1.2.3', 'رقم١ و2']) {
      expect(scanMixedDigits(clean), JSON.stringify(clean)).toEqual([])
    }
    // Corpus look-alike case TS-086 is two numbers, one per system.
    expect(scanMixedDigits(TEXT_STRESS.find((c) => c.id === 'TS-086')!.text)).toEqual([])
  })

  test('SEC-19 invisible characters inside a number do not hide the mix, and an ordinary space ends a number', () => {
    expect(scanMixedDigits('١٢\u200f3٤')[0]).toMatchObject({ start: 0, end: 5, ascii: '1234' })
    expect(scanMixedDigits('١٢\u200b\u200c3')[0]).toMatchObject({ ascii: '123' })
    expect(scanMixedDigits('١٢ 34')).toEqual([])
    expect(scanMixedDigits('١٢..3')).toEqual([])
    expect(scanMixedDigits('١٢.')).toEqual([])
  })

  test('SEC-20 property (seed 77, 1000 strings): a run is reported exactly when a naive split on non-number characters finds two systems in one piece', () => {
    const rand = mulberry32(77)
    const alphabet = [...'0123', ...'٠١٢٤', ...'۰۱۴۵', '.', ',', '٫', ' ', ' ', 'a', 'ب', '-']
    let reported = 0
    for (let n = 0; n < 1000; n++) {
      let text = ''
      for (let k = Math.floor(rand() * 12); k > 0; k--) text += alphabet[Math.floor(rand() * alphabet.length)]
      // Naive model: digits joined by single separators form one number.
      const numbers = text.match(/\p{Nd}+(?:[.,٫\-]\p{Nd}+)*/gu) ?? []
      const naive = numbers.filter((num) => [/[0-9]/.test(num), /[٠-٩]/.test(num), /[۰-۹]/.test(num)].filter(Boolean).length > 1)
      const got = scanMixedDigits(text)
      expect(got.map((g) => g.text), JSON.stringify(text)).toEqual(naive)
      for (const g of got) expect(text.slice(g.start, g.end)).toBe(g.text)
      reported += got.length
    }
    expect(reported).toBeGreaterThan(300)
  })
})

describe('scanInvisibles', () => {
  const verdicts = (text: string) => scanInvisibles(text).map((i) => `${i.codePoint} ${i.verdict} ${i.reason}`)

  test('SEC-21 ZWNJ is correct spelling in Persian and Arabic-script text: legitimate where it keeps two joining letters apart', () => {
    expect(verdicts('علی\u200cرضا')).toEqual(['U+200C legitimate breaks-a-join'])
    expect(verdicts('می\u200cخواهم')).toEqual(['U+200C legitimate breaks-a-join'])
    expect(verdicts('خانه\u200cها')).toEqual(['U+200C legitimate breaks-a-join'])
    // After tashkeel the letter before the marks is what counts.
    expect(verdicts('مِ\u200cن')).toEqual(['U+200C legitimate breaks-a-join'])
    // After a letter that never joins forward (ا د ر و) it changes nothing: redundant, not hostile.
    expect(verdicts('دانا\u200cتر')).toEqual(['U+200C redundant no-join-to-break'])
    expect(verdicts('كتاب\u200c ')).toEqual(['U+200C redundant no-join-to-break'])
    // In Latin text, in a number or alone nothing explains it.
    expect(verdicts('pay\u200cpal')).toEqual(['U+200C suspicious outside-a-joining-script'])
    expect(verdicts('12\u200c34')).toEqual(['U+200C suspicious outside-a-joining-script'])
    expect(verdicts('\u200c')).toEqual(['U+200C suspicious outside-a-joining-script'])
    expect(verdicts('क्\u200cष')).toEqual(['U+200C legitimate indic-conjunct-control'])
  })

  test('SEC-22 ZWJ is legitimate in an emoji sequence and where it gives an Arabic letter its joined shape; suspicious elsewhere', () => {
    expect(verdicts('👨\u200d👩\u200d👧')).toEqual(['U+200D legitimate emoji-sequence', 'U+200D legitimate emoji-sequence'])
    expect(verdicts('👩\u{1f3fd}\u200d💻')).toEqual(['U+200D legitimate emoji-sequence'])
    expect(verdicts('❤\ufe0f\u200d🔥')).toEqual(['U+FE0F legitimate follows-its-base', 'U+200D legitimate emoji-sequence'])
    // «ه‍» for the Hijri year: without the ZWJ an isolated heh reads like the digit ٥.
    expect(verdicts('١٤٤٦ ه\u200d')).toEqual(['U+200D legitimate requests-a-joining-form'])
    expect(verdicts('\u200dة')).toEqual(['U+200D legitimate requests-a-joining-form'])
    expect(verdicts('م\u200dح')).toEqual(['U+200D redundant letters-join-anyway'])
    expect(verdicts('ad\u200dmin')).toEqual(['U+200D suspicious outside-a-joining-script'])
    expect(verdicts('a\u200d😀')).toEqual(['U+200D suspicious outside-a-joining-script'])
  })

  test('SEC-23 the other invisible characters: zero-width space, BOM, soft hyphen, word joiner, tags, fillers, controls — each with a verdict for where it stands', () => {
    expect(verdicts('ad\u200bmin')).toEqual(['U+200B suspicious no-reason-here'])
    expect(verdicts('ภาษา\u200bไทย')).toEqual(['U+200B legitimate line-break-opportunity'])
    expect(verdicts('\ufeffأحمد')).toEqual(['U+FEFF redundant leading-byte-order-mark'])
    expect(verdicts('أح\ufeffمد')).toEqual(['U+FEFF suspicious stray-byte-order-mark'])
    expect(verdicts('hyphen\u00adation')).toEqual(['U+00AD legitimate hyphenation-hint'])
    expect(verdicts('عبد\u00adالله')).toEqual(['U+00AD suspicious arabic-is-not-hyphenated'])
    expect(verdicts('12\u00ad34')).toEqual(['U+00AD suspicious no-word-to-hyphenate'])
    expect(verdicts('a\u2060b')).toEqual(['U+2060 redundant formatting-only'])
    expect(verdicts('a\u2028b')).toEqual(['U+2028 redundant formatting-only'])
    expect(verdicts('x\u{e0041}\u{e0042}')).toEqual(['U+E0041 suspicious no-reason-here', 'U+E0042 suspicious no-reason-here'])
    expect(verdicts('🏴\u{e0067}\u{e0062}\u{e007f}').every((v) => v.endsWith('legitimate emoji-tag-sequence'))).toBe(true)
    expect(verdicts('\u3164')).toEqual(['U+3164 suspicious blank-that-looks-empty'])
    expect(verdicts('a\u0000b\u0007\u007f\u009f')).toEqual(['U+0000 suspicious control-character', 'U+0007 suspicious control-character', 'U+007F suspicious control-character', 'U+009F suspicious control-character'])
    expect(verdicts('\ufe0fx')).toEqual(['U+FE0F suspicious no-base'])
    expect(verdicts('a\u2062b\u206a')).toEqual(['U+2062 suspicious no-reason-here', 'U+206A suspicious no-reason-here'])
    // Ordinary whitespace and bidi controls are not this scanner's subject.
    expect(verdicts('أحمد\tمحمد\nعلي\r\n\u00a0\u202f\u200f\u202e')).toEqual([])
  })

  test('SEC-24 corpus text-stress and names: the invisible characters of the 168 strings, with the verdict each gets', () => {
    const found: Record<string, string[]> = {}
    for (const c of [...NAMES, ...TEXT_STRESS]) {
      const v = verdicts(c.text)
      if (v.length > 0) found[c.id] = v
    }
    expect(found).toEqual({
      'NM-123': ['U+200C legitimate breaks-a-join'],
      'TS-040': ['U+200C legitimate breaks-a-join'],
      'TS-041': ['U+200D legitimate requests-a-joining-form'],
      'TS-042': ['U+200D legitimate requests-a-joining-form', 'U+200D legitimate requests-a-joining-form'],
      'TS-043': ['U+200C legitimate breaks-a-join'],
      'TS-044': ['U+200B suspicious no-reason-here'],
      'TS-063': ['U+200D legitimate emoji-sequence', 'U+200D legitimate emoji-sequence'],
      'TS-065': ['U+FE0F legitimate follows-its-base'],
      'TS-066': ['U+FE0F legitimate follows-its-base'],
      'TS-087': ['U+FEFF redundant leading-byte-order-mark'],
      'TS-088': ['U+00AD suspicious arabic-is-not-hyphenated'],
      'TS-089': ['U+2028 redundant formatting-only'],
    })
  })
})

describe('scanText', () => {
  test('SEC-25 every finding has a code, a range, the subject, and a message and a fix in Arabic and English', () => {
    const text = `user${LRO}name ١٢3 ad\u200bmin${PDI}`
    const scan = scanText(text)
    expect(scan.safe).toBe(false)
    expect(scan.findings.map((f) => [f.code, f.start, f.end, f.subject])).toEqual([
      ['bidi-override', 4, 5, 'U+202D LRO'],
      ['bidi-unclosed', 4, 5, 'U+202D LRO'],
      ['mixed-digits', 10, 13, '١٢3'],
      ['invisible-suspicious', 16, 17, 'U+200B'],
      ['bidi-orphan', 20, 21, 'U+2069 PDI'],
    ])
    for (const f of scan.findings) {
      expect(f.message.ar.length, f.code).toBeGreaterThan(10)
      expect(f.message.en.length, f.code).toBeGreaterThan(10)
      expect(f.message.en).toContain(f.subject)
      expect(f.message.ar).toContain(f.subject)
      expect(f.fix.ar.length, f.code).toBeGreaterThan(10)
      expect(f.fix.en.length, f.code).toBeGreaterThan(10)
      expect(f.message.en).not.toContain('{subject}')
    }
    expect(scanText(RLI.repeat(126) + PDI.repeat(126)).findings.map((f) => f.code)).toEqual(['bidi-depth'])
    expect(scan.bidi.count).toBe(2)
    expect(scan.mixedDigits).toHaveLength(1)
    expect(scan.invisibles).toHaveLength(1)
  })

  test('SEC-26 ordinary Arabic, Persian and mixed text is safe: all 102 corpus names, numbers in one system, marks, balanced isolates, emoji', () => {
    for (const c of NAMES) expect(scanText(c.text).findings, c.id).toEqual([])
    for (const fine of ['', 'مُحَمَّد عبد الله', 'المبلغ ١٬٢٣٤٫٥٠ ج.م', 'Order #123 — طلب ١٢٣', `${LRI}+20 10 1234 5678${PDI}`, '\u200f1234.50\u200e', 'می\u200cخواهم', '👨\u200d👩\u200d👧', 'سطر\nسطر\tآخر']) {
      expect(scanText(fine).safe, JSON.stringify(fine)).toBe(true)
    }
    // What "strip" produces is safe to compare and to show as an identifier.
    for (const c of BIDI_CASES) expect(scanText(sanitizeForDisplay(c.text, 'strip')).findings.filter((f) => f.code.startsWith('bidi')), c.id).toEqual([])
  })

  test('SEC-27 budget: a megabyte of mixed text is scanned in well under two seconds', () => {
    const unit = 'مرحبا بالعالم Hello world ١٢٣ 456 علی\u200cرضا 😀\n'
    const big = unit.repeat(Math.ceil(1_000_000 / unit.length))
    expect(big.length).toBeGreaterThanOrEqual(1_000_000)
    const t0 = performance.now()
    const scan = scanText(big)
    const took = performance.now() - t0
    expect(scan.safe).toBe(true)
    expect(scan.invisibles.length).toBe(Math.ceil(1_000_000 / unit.length))
    expect(took).toBeLessThan(2000)
    const t1 = performance.now()
    expect(sanitizeForDisplay(big)).toBe(big)
    expect(performance.now() - t1).toBeLessThan(2000)
  })
})
