import { describe, expect, test } from 'vitest'
import { isolate, visualOrder } from './bidi'
import { isNumberRange } from './bidi-numbers'
import { countStrong, dominantDir, scriptRuns, wordDir } from './bidi-runs'

const shape = (text: string) => {
  const r = scriptRuns(text)
  return { dir: r.dir, runs: r.runs.map((x) => (x.isolate ? `[${x.isolate}:${x.text}]` : x.text)).join('') }
}

describe('scriptRuns — dominant script, isolated islands', () => {
  test('BD-01 Latin-first Arabic name is RTL with «Dr.» isolated, period attached', () => {
    expect(shape('Dr. سامي الحلبي')).toEqual({ dir: 'rtl', runs: '[ltr:Dr.] سامي الحلبي' })
  })

  test('BD-02 «3M مصر» is RTL with «3M» isolated', () => {
    expect(shape('3M مصر')).toEqual({ dir: 'rtl', runs: '[ltr:3M] مصر' })
  })

  test('BD-03 parentheses stay outside the island around «Mido»', () => {
    expect(shape('محمد (Mido) السيد')).toEqual({ dir: 'rtl', runs: 'محمد ([ltr:Mido]) السيد' })
  })

  test('BD-04 Arabic-dominant name with a Latin word: RTL, «Khaled» isolated', () => {
    expect(shape('أحمد Khaled')).toEqual({ dir: 'rtl', runs: 'أحمد [ltr:Khaled]' })
  })

  test('BD-05 all-Latin is LTR with no isolates; all-Arabic is RTL with no isolates', () => {
    expect(shape('Sara Haddad')).toEqual({ dir: 'ltr', runs: 'Sara Haddad' })
    expect(shape('سامي الحلبي')).toEqual({ dir: 'rtl', runs: 'سامي الحلبي' })
  })

  test('BD-06 consecutive Latin words form one island, spaces between them included', () => {
    expect(shape('Ahmed K. الحلبي محمود')).toEqual({ dir: 'rtl', runs: '[ltr:Ahmed K.] الحلبي محمود' })
    expect(shape('شركة iPhone 15 Pro مصر')).toEqual({ dir: 'rtl', runs: 'شركة [ltr:iPhone 15 Pro] مصر' })
  })

  test('BD-07 Latin-dominant text isolates the Arabic words RTL', () => {
    expect(shape('Mohamed Ali Hassan سامي')).toEqual({ dir: 'ltr', runs: 'Mohamed Ali Hassan [rtl:سامي]' })
  })

  test('BD-08 words vote (a tie goes RTL); no strong letters keeps the surrounding direction', () => {
    expect(dominantDir('ab سم')).toBe('rtl')
    expect(dominantDir('Mohamed Abdelrahman سم')).toBe('ltr')
    expect(dominantDir('Abdelrahman سم سم')).toBe('rtl')
    expect(scriptRuns('123 - 456')).toEqual({ dir: null, runs: [{ text: '123 - 456', isolate: null }] })
    expect(scriptRuns('')).toEqual({ dir: null, runs: [] })
    // Arabic-Indic digits and Arabic punctuation are not strong letters.
    expect(dominantDir('٣، ٤')).toBeNull()
  })
})

// Seeded property tests.
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const ARABIC = ['سامي', 'الحلبي', 'محمد', 'أحمد', 'مصر', 'شركة', 'عبد', 'الله']
const LATIN = ['Dr.', 'Sara', 'Haddad', '3M', 'K.', 'iPhone', 'Mido', 'Ltd,', "O'Neil"]
const NEUTRAL = ['15', '-', '٣', '&', '/', '2026']
const WRAP = [(w: string) => w, (w: string) => w, (w: string) => w, (w: string) => `(${w})`, (w: string) => `«${w}»`, (w: string) => `"${w}`]
const SPACE = [' ', ' ', ' ', '  ', ' ']

function randomText(r: () => number, pools: string[][]) {
  const n = 1 + Math.floor(r() * 7)
  const parts: string[] = []
  for (let i = 0; i < n; i++) {
    const pool = pools[Math.floor(r() * pools.length)] ?? []
    const w = pool[Math.floor(r() * pool.length)] ?? ''
    const wrap = WRAP[Math.floor(r() * WRAP.length)]
    parts.push(wrap ? wrap(w) : w)
    if (i < n - 1) parts.push(SPACE[Math.floor(r() * SPACE.length)] ?? ' ')
  }
  return parts.join('')
}
const WORD_CHAR = /[\p{L}\p{N}\p{M}.,'&/-]/u

describe('scriptRuns — properties', () => {
  test('BD-09 over 600 random mixed strings: runs reproduce the input and isolates never split a word', () => {
    const r = rng(20261107)
    for (let i = 0; i < 600; i++) {
      const text = randomText(r, [ARABIC, LATIN, NEUTRAL])
      const { dir, runs } = scriptRuns(text)
      expect(runs.map((x) => x.text).join('')).toBe(text)
      let at = 0
      for (const run of runs) {
        if (run.isolate) {
          expect(run.isolate).not.toBe(dir)
          const before = text[at - 1]
          const after = text[at + run.text.length]
          if (before !== undefined) expect(WORD_CHAR.test(before), `split before «${run.text}» in «${text}»`).toBe(false)
          if (after !== undefined) expect(WORD_CHAR.test(after), `split after «${run.text}» in «${text}»`).toBe(false)
          expect(run.text).toBe(run.text.trim())
        }
        at += run.text.length
      }
      expect(runs.every((x) => x.text.length > 0)).toBe(true)
    }
  })

  test('BD-10 over 500 random single-script strings: no isolates, direction of the script', () => {
    const r = rng(7)
    for (let i = 0; i < 250; i++) {
      const ar = scriptRuns(randomText(r, [ARABIC, NEUTRAL]))
      if (ar.dir !== null) expect(ar.dir).toBe('rtl')
      expect(ar.runs.some((x) => x.isolate)).toBe(false)
      const la = scriptRuns(randomText(r, [LATIN, NEUTRAL]))
      if (la.dir !== null) expect(la.dir).toBe('ltr')
      expect(la.runs.some((x) => x.isolate)).toBe(false)
    }
  })
})

// Defects found by running docs/arabic/BLIND_SPOTS.md, section (c), against this module.
describe('scriptRuns — blind-spot regressions', () => {
  test('FIX-10 B7: an IBAN written in groups is one isolate, not its first group alone', () => {
    expect(shape('رقم EG38 0019 0005').runs).toBe('رقم [ltr:EG38 0019 0005]')
    expect(shape('الحساب SA03 8000 0000 6080 1016 7519، شكرا').runs).toBe('الحساب [ltr:SA03 8000 0000 6080 1016 7519]، شكرا')
    expect(shape('حساب GB82 WEST 1234 5698 7654 32 بنك').runs).toBe('حساب [ltr:GB82 WEST 1234 5698 7654 32] بنك')
    expect(shape('(EG38\u00a00019\u00a00005) رقم الحساب').runs).toBe('([ltr:EG38\u00a00019\u00a00005]) رقم الحساب')
    expect(shape('انقل المبلغ إلى "EG38 0019 0005".').runs).toBe('انقل المبلغ إلى "[ltr:EG38 0019 0005]".')
    expect(shape('انقل المبلغ إلى EG38-0019-0005.').runs).toBe('انقل المبلغ إلى [ltr:EG38-0019-0005.]')
    // A count after a Latin word or a short code is not part of it.
    expect(shape('اشترى Khaled 3 كتب').runs).toBe('اشترى [ltr:Khaled] 3 كتب')
    expect(shape('شركة 3M 15 موظفا').runs).toBe('شركة [ltr:3M] 15 موظفا')
    expect(shape('ورق A4 500 قطعة').runs).toBe('ورق [ltr:A4] 500 قطعة')
    expect(shape('حساب EG38 0019 0005 3 مرات').runs).toBe('حساب [ltr:EG38 0019 0005] 3 مرات')
  })

  test('FIX-11 B2: a phone number in free text is one isolate, with its plus, spaces and brackets, in any numeral system', () => {
    expect(shape('اتصل +20 10 1234').runs).toBe('اتصل [ltr:+20 10 1234]')
    expect(shape('اتصل على +201012345678 الآن').runs).toBe('اتصل على [ltr:+201012345678] الآن')
    expect(shape('هاتف 010 1234 5678.').runs).toBe('هاتف [ltr:010 1234 5678].')
    expect(shape('هاتف: 010-1234-5678، بعد الظهر').runs).toBe('هاتف: [ltr:010-1234-5678]، بعد الظهر')
    expect(shape('المكتب (02) 2345 6789').runs).toBe('المكتب [ltr:(02) 2345 6789]')
    expect(shape('المكتب (+20 2 2345 6789) صباحا').runs).toBe('المكتب ([ltr:+20 2 2345 6789]) صباحا')
    expect(shape('هاتف ٠١٠\u00a0١٢٣٤\u00a0٥٦٧٨').runs).toBe('هاتف [ltr:٠١٠\u00a0١٢٣٤\u00a0٥٦٧٨]')
    // Alone, it has no script to vote but still one direction of its own.
    expect(scriptRuns('+20 10 1234 5678')).toEqual({ dir: null, runs: [{ text: '+20 10 1234 5678', isolate: 'ltr' }] })
    // In a Latin line it needs no isolate, and it never enters the isolate of the Arabic words around it.
    expect(shape('Please call the office of سامي +20 10 1234 5678 سعيد')).toEqual({ dir: 'ltr', runs: 'Please call the office of [rtl:سامي] +20 10 1234 5678 [rtl:سعيد]' })
  })

  test('FIX-12 numbers the browser already draws in order stay in the flow of the line: counts, dates with slashes, times, prices', () => {
    for (const text of ['لديك 3 رسائل', 'التاريخ 01/02/2026', 'من 09:00 إلى 10:30', 'السعر 1,234.50 جنيه', 'من 100 200 300', 'عام 2026 15 3', 'القيمة 0.123456789', 'رقم 0101234567م']) {
      expect(scriptRuns(text).runs, text).toEqual([{ text, isolate: null }])
    }
  })

  test('BD-11 a signed number, a percentage, a sum and an ISO date in an Arabic line are one ltr isolate each', () => {
    for (const value of ['2026-12-23', '٢٠٢٦-١٢-٢٣', '۲۰۲۶-۱۲-۲۳', '01-02-2026', '2026-12', '+5', '-5', '25%', '$5', '2+3=5', '٢ + ٣ = ٥', '7 - 2 = 5', '010-1234']) {
      expect(shape(`القيمة ${value} هنا`).runs, value).toBe(`القيمة [ltr:${value}] هنا`)
      expect(shape(`the value ${value} here`).runs, value).toBe(`the value ${value} here`)
    }
    // A code, a path or a name keeps its number.
    for (const text of ['ملف أ-5', 'الرصيد -٥', 'خصم ٢٥٪', 'الفصل 3 - 5 طلاب', 'الأسعار 3 – 5']) expect(shape(text).runs, text).toBe(text)
    expect(shape('مرض COVID-19 و10-20').runs).toBe('مرض [ltr:COVID-19] و10-20')
  })

  test('BD-12 a range starts from the side the line starts from: in Arabic the first number is on the right, in every digit system, with either dash and after any word', () => {
    for (const [from, to] of [['10', '20'], ['١٠', '٢٠'], ['۱۰', '۲۰'], ['9:30', '11:00'], ['1,000', '2,500'], ['2026', '2027'], ['10%', '20%']] as const) {
      for (const dash of ['-', '–']) {
        const range = `${from}${dash}${to}`
        expect(isNumberRange(range), range).toBe(true)
        for (const text of [`من ${range} طلبًا`, `${range} طلبًا`, `طلبات (${range})`]) {
          expect(shape(text).runs, text).toBe(text.replace(range, `[ltr:${from}]${dash}[ltr:${to}]`))
          const drawn = visualOrder(scriptRuns(text).runs.map((run) => (run.isolate ? isolate(run.text, run.isolate) : run.text)).join(''), 'rtl').replace(/[\u2066-\u2069]/g, '')
          expect(drawn, text).toContain(`${to}${dash}${from}`)
        }
        // Alone it has no line of its own: the two numbers are isolated and the caller's direction decides.
        expect(scriptRuns(range).runs.map((run) => run.isolate), range).toEqual(['ltr', null, 'ltr'])
        expect(shape(`from ${range} orders`).runs).toBe(`from ${range} orders`)
      }
    }
    for (const text of ['2026-12', '010-1234', '01-02', '1-2-3', '10-٢٠', '-10', '10', '10-', '10 - 20', 'أ-ب', '']) expect(isNumberRange(text), text).toBe(false)
  })

  test('FIX-13 B1: a file name with a bracketed number is one isolate; brackets around a word still stay outside', () => {
    expect(shape('ملف report (1).pdf جديد').runs).toBe('ملف [ltr:report (1).pdf] جديد')
    expect(shape('ملف report(1).pdf جديد').runs).toBe('ملف [ltr:report(1).pdf] جديد')
    expect(shape('أرسل خالد أمس ملف Annual Report (final copy) v2.pdf جديد').runs).toBe('أرسل خالد أمس ملف [ltr:Annual Report (final copy) v2.pdf] جديد')
    expect(shape('الملف (report (1).pdf) جديد').runs).toBe('الملف ([ltr:report (1).pdf]) جديد')
    expect(shape('دالة f(x) هنا').runs).toBe('دالة [ltr:f(x)] هنا')
    expect(shape('استدع trim(). شكرا').runs).toBe('استدع [ltr:trim().] شكرا')
    expect(shape('نفذ الدالة f(x, y) هنا').runs).toBe('نفذ الدالة [ltr:f(x, y)] هنا')
    expect(shape('اكتب القيمة `"ab"` هنا').runs).toBe('اكتب القيمة [ltr:`"ab"`] هنا')
    expect(shape('محمد (Mido). السيد').runs).toBe('محمد ([ltr:Mido]). السيد')
    expect(shape('أحمد Khaled (Mido) السيد').runs).toBe('أحمد [ltr:Khaled] ([ltr:Mido]) السيد')
    expect(shape('لغة C++ سهلة').runs).toBe('لغة [ltr:C++] سهلة')
  })

  test('FIX-14 a closing quotation mark is not pulled into a Latin run by the punctuation after it, and Arabic punctuation and the full stop after an address stay outside', () => {
    expect(shape('قرأت كتاب "Clean Code".').runs).toBe('قرأت كتاب "[ltr:Clean Code]".')
    expect(shape('كتاب «Clean Code»، جيد').runs).toBe('كتاب «[ltr:Clean Code]»، جيد')
    expect(shape('قال “Hello”!').runs).toBe('قال “[ltr:Hello]”!')
    expect(shape('مكتبة React، و Vue؟').runs).toBe('مكتبة [ltr:React]، و [ltr:Vue]؟')
    expect(shape('راسلنا على info@hayzo.com. شكرا').runs).toBe('راسلنا على [ltr:info@hayzo.com]. شكرا')
    expect(shape('تابع @hayzo_ui، شكرا').runs).toBe('تابع [ltr:@hayzo_ui]، شكرا')
    // The other way round they belong to the Arabic phrase, which stays whole.
    expect(shape('The label on the first screen says نعم، شكرا (جدا) لك').runs).toBe('The label on the first screen says [rtl:نعم، شكرا (جدا) لك]')
    // An abbreviation keeps its own full stop.
    expect(shape('Dr. سامي الحلبي').runs).toBe('[ltr:Dr.] سامي الحلبي')
  })

  test('FIX-15 tatweel is not a letter of either script: alone it forces no direction, and it does not vote', () => {
    for (const text of ['ـ', 'ــــ', 'ـ ـ', '\u0640\u064e']) {
      expect(dominantDir(text), text).toBeNull()
      expect(scriptRuns(text)).toEqual({ dir: null, runs: [{ text, isolate: null }] })
    }
    expect(countStrong('مـــن')).toEqual({ rtl: 2, ltr: 0 })
    expect(wordDir('مــــabc')).toBe('ltr')
    expect(wordDir('مـــن')).toBe('rtl')
  })

  test('FIX-16 property (seed 20261225, 800 lines of Arabic words with one identifier): the runs give the text back and the identifier is exactly one ltr isolate', () => {
    const r = rng(20261225)
    const identifiers = ['EG38 0019 0005 0000 0000 2631 8000 2', 'SA03 8000 0000 6080 1016 7519', '+20 10 1234 5678', '+966501234567', '010 1234 5678', 'report (1).pdf', 'my file (2) final.docx', 'a.b@hayzo.com']
    const after = ['', '،', '؛', '؟', ' ', '\n']
    for (let i = 0; i < 800; i++) {
      const word = () => ARABIC[Math.floor(r() * ARABIC.length)] as string
      const words = (n: number) => Array.from({ length: n }, word).join(' ')
      const id = identifiers[Math.floor(r() * identifiers.length)] as string
      const text = `${words(6 + Math.floor(r() * 4))} ${id}${after[Math.floor(r() * after.length)] as string}${r() < 0.7 ? ' ' + words(3) : ''}`
      const { dir, runs } = scriptRuns(text)
      expect(dir).toBe('rtl')
      expect(runs.map((x) => x.text).join('')).toBe(text)
      expect(runs.filter((x) => x.isolate), text).toEqual([{ text: id, isolate: 'ltr' }])
    }
  })

  test('FIX-17 budget: a line of 200 000 words, brackets and digits is split in linear time, under 2 s', () => {
    for (const unit of ['سامي (Mido ', 'a ', '(1 ', '+20 ', '0 ', '(', '"', '12 (', 'EG38 0019 ']) {
      const text = 'سامي ' + unit.repeat(200000)
      const t0 = performance.now()
      const { runs } = scriptRuns(text)
      expect(performance.now() - t0, unit).toBeLessThan(2000)
      expect(runs.reduce((n, x) => n + x.text.length, 0)).toBe(text.length)
    }
  })

  test('FIX-18 W8: a phone or an IBAN with an Arabic conjunction or preposition attached is isolated whole, and the attached letters stay in the line', () => {
    expect(shape('اتصل على 010 1234 5678 و+20 11 1234 5678 الآن').runs).toBe('اتصل على [ltr:010 1234 5678] و[ltr:+20 11 1234 5678] الآن')
    expect(shape('أو و010 2222 3333').runs).toBe('أو و[ltr:010 2222 3333]')
    expect(shape('اتصل بـ+201012345678').runs).toBe('اتصل بـ[ltr:+201012345678]')
    expect(shape('الحساب الأول وEG38 0019 0005، شكرا').runs).toBe('الحساب الأول و[ltr:EG38 0019 0005]، شكرا')
    expect(shape('حول المبلغ لـEG38 0019 0005 الآن').runs).toBe('حول المبلغ لـ[ltr:EG38 0019 0005] الآن')
    // A Latin letter before the digits still makes them a code.
    expect(shape('المنتج رقم X010 1234 5678').runs).toBe('المنتج رقم [ltr:X010] 1234 5678')
  })

  test('FIX-44 Arabic letters attached to a Latin word stay in the Arabic line, and only the word is isolated', () => {
    const isolated = (text: string) => scriptRuns(text).runs.filter((r) => r.isolate).map((r) => r.text)
    expect(scriptRuns('السهم يعيد، وTab يكمل.').runs).toEqual([{ text: 'السهم يعيد، و', isolate: null }, { text: 'Tab', isolate: 'ltr' }, { text: ' يكمل.', isolate: null }])
    expect(isolated('نكتبه بـReact هذه المرة')).toEqual(['React'])
    expect(isolated('يعمل مع React وTypeScript في كل مشروع')).toEqual(['React', 'TypeScript'])
    expect(isolated('اتصل بـ«Khaled» الآن')).toEqual(['Khaled'])
    expect(isolated('المفاتيح (Enter وTab) تعمل هنا')).toEqual(['Enter', 'Tab'])
    expect(isolated('يعمل مع Visual Studio Code اليوم')).toEqual(['Visual Studio Code'])
  })
  test('FIX-19 B2: a single-digit area code between hyphens is part of the phone number', () => {
    expect(shape('فاكس +20-2-2345-6789').runs).toBe('فاكس [ltr:+20-2-2345-6789]')
    expect(shape('فاكس ٠٠٢٠-٢-٢٣٤٥-٦٧٨٩').runs).toBe('فاكس [ltr:٠٠٢٠-٢-٢٣٤٥-٦٧٨٩]')
    // Not phones: a date is isolated as a date, and a pair follows the line (BD-11, BD-12).
    expect(shape('التاريخ 01-2-2026').runs).toBe('التاريخ [ltr:01-2-2026]')
    expect(shape('التاريخ 2026-1-03').runs).toBe('التاريخ [ltr:2026-1-03]')
    expect(shape('النتيجة 3-1').runs).toBe('النتيجة [ltr:3]-[ltr:1]')
  })

  test('FIX-22 a number longer than the 15 digits a phone can have is not a phone', () => {
    expect(shape('اتصل +123456789012345').runs).toBe('اتصل [ltr:+123456789012345]')
    expect(scriptRuns('القيمة 0123 4567 8901 2345').runs).toEqual([{ text: 'القيمة 0123 4567 8901 2345', isolate: null }])
    // Isolated for its sign, as any signed number; its groups are not joined to it.
    expect(shape('القيمة +1234567890123456 0123 4567').runs).toBe('القيمة [ltr:+1234567890123456] 0123 4567')
  })
})
