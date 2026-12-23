// @hayzo/arabic/names — match key, parts, initials, script. Unit tests under node.
// Evidence level: unit-verified only. How a name divides is a heuristic; the corpus records no expected split.
import { describe, expect, test } from 'vitest'
import { DUPLICATE_CHECK } from '../search'
import { scanInvisibles } from '../security'
import { NAME_GROUPS, NAMES } from '../text/fixtures/names.fixture'
import { graphemes } from '../text/grapheme'
import { detectNameScript, initials, NAME_MATCH, normalizeNameForMatch, splitName } from './index'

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

const ZWNJ = '\u200c'
const partsOf = (name: string): string[] => splitName(name).parts.map((p) => p.text)

describe('smallest usage', () => {
  test('NAM-01 the README snippet: initials, parts and a match key from one import', () => {
    expect(initials('د. سامي الحلبي')).toBe('س\u200cح')
    expect(initials('Sara Haddad')).toBe('SH')
    expect(splitName('خالد بن ماجد العتيبي').parts.map((p) => p.text)).toEqual(['خالد', 'بن ماجد', 'العتيبي'])
    expect(normalizeNameForMatch('إيمان عبد الرحمن')).toBe(normalizeNameForMatch('ايمان عبدالرحمن'))
  })
})

describe('normalizeNameForMatch', () => {
  test('NAM-02 corpus names (needs-review): with the plain v1 level the key is the recorded duplicate-check key of all 102 names', () => {
    for (const c of NAMES) expect(normalizeNameForMatch(c.text, { search: DUPLICATE_CHECK, punctuation: 'keep' }), c.id).toBe(c.duplicateCheck)
  })

  test('NAM-03 the default key never separates two names the corpus key joins — except «آل حمدان» from «الحمدان» — and it joins the Persian-keyboard spelling too', () => {
    // The corpus key (needs-review) reads the family «آل حمدان» as the name «الحمدان»; blind spot N4 (a fixed fact)
    // says they are two names. FIX-40 holds the rule.
    const article = 'NM-024'
    const family = ['NM-022', 'NM-023']
    for (const a of NAMES) {
      for (const b of NAMES) {
        if ((a.id === article && family.includes(b.id)) || (b.id === article && family.includes(a.id))) expect(normalizeNameForMatch(a.text), `${a.id} ≠ ${b.id}`).not.toBe(normalizeNameForMatch(b.text))
        else if (a.duplicateCheck === b.duplicateCheck) expect(normalizeNameForMatch(a.text), `${a.id} ~ ${b.id}`).toBe(normalizeNameForMatch(b.text))
      }
    }
    for (const [group, [members, duplicateKeys]] of Object.entries(NAME_GROUPS)) {
      const keys = new Set(members.map((id) => normalizeNameForMatch(NAMES.find((c) => c.id === id)!.text)))
      expect(keys.size, group).toBeLessThanOrEqual(group === 'aal-hamdan' ? 2 : duplicateKeys)
    }
    // علي / على / علی (U+06CC): two keys in arabic.search.v1, one here.
    expect(new Set(['علي', 'على', 'علی'].map((n) => normalizeNameForMatch(n))).size).toBe(1)
    // Different names stay different: عُمَر and عَمْرو, سارة and سارا.
    expect(normalizeNameForMatch('عُمَر')).not.toBe(normalizeNameForMatch('عَمْرو'))
    expect(normalizeNameForMatch('سارة')).not.toBe(normalizeNameForMatch('سارا'))
  })

  test('NAM-04 what the key folds: hamza, tashkeel, tatweel, spaces, case, digits, bidi controls, zero-width characters, forms and punctuation', () => {
    const same = (a: string, b: string) => expect(normalizeNameForMatch(a), `${a} ~ ${b}`).toBe(normalizeNameForMatch(b))
    same('أحمد', 'احمد\u200f')
    same('مُحَمَّد', 'مـحـمـد')
    same('عبد الله', 'عبدالله')
    same('عبد\u00a0الله', '  عبد  الله ')
    same('علی\u200cرضا', 'علي رضا')
    same('د.سامي', 'د. سامي')
    same('Sami Al-Halabi', 'sami al halabi')
    same("Nour El-Din O'Brien", 'Nour Eldin OBrien')
    same('\ufefb\ufedf', 'لال')
    same('مكتب ١٢', 'مكتب 12')
    expect(normalizeNameForMatch('د. سامي', { punctuation: 'keep' })).toBe('د.سامي')
    expect(normalizeNameForMatch('')).toBe('')
    expect(normalizeNameForMatch('  \u200f ')).toBe('')
    expect(NAME_MATCH).toMatchObject({ ...DUPLICATE_CHECK, foldPersian: true, foldForms: true, ignoreZeroWidth: true })
  })

  test('NAM-05 a view only: the name is not changed, and the key is not a display string', () => {
    const name = 'مُحَمَّد عَبْدُ اللَّهِ\u200f'
    const before = Array.from(name).map((ch) => ch.codePointAt(0))
    const key = normalizeNameForMatch(name)
    expect(Array.from(name).map((ch) => ch.codePointAt(0))).toEqual(before)
    expect(key).toBe('محمدعبدالله')
  })

  test('NAM-06 kind "business" drops legal-form words in Arabic and English; a name made only of them is kept', () => {
    const business = (n: string) => normalizeNameForMatch(n, { kind: 'business' })
    expect(business('شركة النور للتجارة ش.م.م')).toBe(business('النور للتجارة'))
    expect(business('مؤسسة الأمل')).toBe(business('الامل'))
    expect(business('Al Noor Trading LLC')).toBe(business('al noor trading'))
    expect(business('Al Noor Co.')).toBe(business('Al Noor'))
    expect(business('شركة')).toBe('شركه')
    // For a person the same words are part of the name.
    expect(normalizeNameForMatch('شركة النور')).not.toBe(normalizeNameForMatch('النور'))
  })
})

describe('splitName', () => {
  test('NAM-07 compound names stay whole: عبد, kunya, lineage, family, الدين / الله, and three-word names', () => {
    expect(partsOf('عبد الله')).toEqual(['عبد الله'])
    expect(partsOf('محمد عبد الرحمن')).toEqual(['محمد', 'عبد الرحمن'])
    expect(partsOf('عبد رب النبي حسن')).toEqual(['عبد رب النبي', 'حسن'])
    expect(partsOf('عبد ربه منصور')).toEqual(['عبد ربه', 'منصور'])
    expect(partsOf('أبو بكر الصديق')).toEqual(['أبو بكر', 'الصديق'])
    expect(partsOf('ابو بكر')).toEqual(['ابو بكر'])
    expect(partsOf('أم كلثوم إبراهيم')).toEqual(['أم كلثوم', 'إبراهيم'])
    expect(partsOf('بو خالد')).toEqual(['بو خالد'])
    expect(partsOf('خالد بن ماجد العتيبي')).toEqual(['خالد', 'بن ماجد', 'العتيبي'])
    expect(partsOf('ابن حازم')).toEqual(['ابن حازم'])
    expect(partsOf('فاطمة بنت علي الهاشمي')).toEqual(['فاطمة', 'بنت علي', 'الهاشمي'])
    expect(partsOf('محمد ولد أحمد')).toEqual(['محمد', 'ولد أحمد'])
    expect(partsOf('سالم آل حمدان')).toEqual(['سالم', 'آل حمدان'])
    expect(partsOf('سالم ال حمدان')).toEqual(['سالم', 'ال حمدان'])
    expect(partsOf('سالم الحمدان')).toEqual(['سالم', 'الحمدان'])
    expect(partsOf('ذو الفقار علي')).toEqual(['ذو الفقار', 'علي'])
    expect(partsOf('نور الدين محمود')).toEqual(['نور الدين', 'محمود'])
    expect(partsOf('محيي الدين')).toEqual(['محيي الدين'])
    expect(partsOf('جاد الله')).toEqual(['جاد الله'])
    expect(partsOf('سيف الإسلام')).toEqual(['سيف الإسلام'])
    expect(partsOf('نور الهدى مصطفى')).toEqual(['نور الهدى', 'مصطفى'])
    expect(partsOf('زين العابدين بن علي')).toEqual(['زين العابدين', 'بن علي'])
    // Chains: a lineage particle followed by a compound.
    expect(partsOf('عائشة بنت عبد الله بن سعيد')).toEqual(['عائشة', 'بنت عبد الله', 'بن سعيد'])
    expect(partsOf('عبد العزيز بن عبد الرحمن بن عبد اللطيف بن إبراهيم الدوسري')).toEqual(['عبد العزيز', 'بن عبد الرحمن', 'بن عبد اللطيف', 'بن إبراهيم', 'الدوسري'])
    expect(partsOf('محمد عبد الرحمن إبراهيم عبد اللطيف السيد أبو النجا الشرقاوي')).toEqual(['محمد', 'عبد الرحمن', 'إبراهيم', 'عبد اللطيف', 'السيد', 'أبو النجا', 'الشرقاوي'])
  })

  test('NAM-08 tashkeel, tatweel, double spaces and joined spellings do not break compounds, and the part keeps the text exactly as written', () => {
    expect(partsOf('عَبْدُ اللَّهِ مُحَمَّد')).toEqual(['عَبْدُ اللَّهِ', 'مُحَمَّد'])
    expect(partsOf('عبد  الرحمن علي')).toEqual(['عبد  الرحمن', 'علي'])
    expect(partsOf('عبد\u00a0الله علي')).toEqual(['عبد\u00a0الله', 'علي'])
    expect(partsOf('عبدالله محمد')).toEqual(['عبدالله', 'محمد'])
    expect(partsOf('أبـو بكر')).toEqual(['أبـو بكر'])
    expect(partsOf('  أحمد  ')).toEqual(['أحمد'])
    expect(partsOf('علی\u200cرضا کریمی')).toEqual(['علی\u200cرضا', 'کریمی'])
    // A particle at the very end has nothing to bind to: it is a part by itself.
    expect(partsOf('محمد بن')).toEqual(['محمد', 'بن'])
    expect(partsOf('عبد')).toEqual(['عبد'])
  })

  test('NAM-09 Latin spellings of the same particles, and European ones', () => {
    expect(partsOf('Mohamed Abdel Rahman')).toEqual(['Mohamed', 'Abdel Rahman'])
    expect(partsOf('Abu Bakr Ali')).toEqual(['Abu Bakr', 'Ali'])
    expect(partsOf('Khalid bin Majid Al Otaibi')).toEqual(['Khalid', 'bin Majid', 'Al Otaibi'])
    expect(partsOf('Ahmed El Sayed')).toEqual(['Ahmed', 'El Sayed'])
    expect(partsOf("Nour El-Din O'Brien")).toEqual(['Nour El-Din', "O'Brien"])
    expect(partsOf('Ludwig van der Rohe')).toEqual(['Ludwig', 'van der Rohe'])
    expect(partsOf('Sara Haddad')).toEqual(['Sara', 'Haddad'])
    expect(partsOf('Mohamed Abdelrahman Ibrahim')).toEqual(['Mohamed', 'Abdelrahman', 'Ibrahim'])
  })

  test('NAM-10 leading titles are honorifics, not parts: abbreviations with a dot or a slash, glued ones, and whole words', () => {
    const titled = (name: string) => {
      const s = splitName(name)
      return [s.honorifics.map((p) => p.text), s.parts.map((p) => p.text)]
    }
    expect(titled('د. سامي الحلبي')).toEqual([['د.'], ['سامي', 'الحلبي']])
    expect(titled('د/ سامي الحلبي')).toEqual([['د/'], ['سامي', 'الحلبي']])
    expect(titled('د.سامي الحلبي')).toEqual([['د.'], ['سامي', 'الحلبي']])
    expect(titled('م. خالد منصور')).toEqual([['م.'], ['خالد', 'منصور']])
    expect(titled('أ. منى عبد الفتاح')).toEqual([['أ.'], ['منى', 'عبد الفتاح']])
    expect(titled('أ.د. هالة مؤمن')).toEqual([['أ.د.'], ['هالة', 'مؤمن']])
    expect(titled('الدكتور محمد علي')).toEqual([['الدكتور'], ['محمد', 'علي']])
    expect(titled('الحاج محمود')).toEqual([['الحاج'], ['محمود']])
    expect(titled('الشيخ/ ناصر')).toEqual([['الشيخ/'], ['ناصر']])
    expect(titled('السيدة/ ليلى حسن')).toEqual([['السيدة/'], ['ليلى', 'حسن']])
    expect(titled('Dr. سامي الحلبي')).toEqual([['Dr.'], ['سامي', 'الحلبي']])
    expect(titled('Prof Dr. Sara Haddad')).toEqual([['Prof', 'Dr.'], ['Sara', 'Haddad']])
    expect(titled('اللواء أحمد')).toEqual([[], ['اللواء', 'أحمد']])
    expect(splitName('اللواء أحمد', { honorifics: ['اللواء'] }).parts.map((p) => p.text)).toEqual(['أحمد'])
  })

  test('NAM-11 what is NOT taken for a title: «السيد» as a name, initials, a title with nothing after it, a title in the middle', () => {
    expect(partsOf('السيد أحمد البدوي')).toEqual(['السيد', 'أحمد', 'البدوي'])
    expect(splitName('السيد/ أحمد').honorifics.map((p) => p.text)).toEqual(['السيد/'])
    // «م. ع. السيد» is three initials, not "Engineer A. …".
    expect(partsOf('م. ع. السيد')).toEqual(['م.', 'ع.', 'السيد'])
    expect(partsOf('م.ع. السيد')).toEqual(['م.ع.', 'السيد'])
    expect(partsOf('ع. م.')).toEqual(['ع.', 'م.'])
    expect(partsOf('A. M. Hassan')).toEqual(['A.', 'M.', 'Hassan'])
    expect(partsOf('د.')).toEqual(['د.'])
    expect(partsOf('الدكتور')).toEqual(['الدكتور'])
    expect(partsOf('محمد الشيخ')).toEqual(['محمد', 'الشيخ'])
    // «م» without a dot is not an abbreviation.
    expect(partsOf('م خالد')).toEqual(['م', 'خالد'])
  })

  test('NAM-12 text in parentheses is an alias, with offsets into the name; first and last are the outer parts', () => {
    const a = splitName('محمد (Mido) السيد')
    expect(a.parts.map((p) => p.text)).toEqual(['محمد', 'السيد'])
    expect(a.aliases).toEqual([{ text: 'Mido', start: 6, end: 10 }])
    expect([a.first, a.last, a.script]).toEqual(['محمد', 'السيد', 'mixed'])
    const b = splitName('سامي الحلبي (Sami Al-Halabi)')
    expect(b.parts.map((p) => p.text)).toEqual(['سامي', 'الحلبي'])
    expect(b.aliases.map((p) => p.text)).toEqual(['Sami Al-Halabi'])
    expect(splitName('أحمد')).toMatchObject({ first: 'أحمد', last: null, script: 'arabic' })
    expect(splitName('')).toEqual({ script: 'none', honorifics: [], parts: [], aliases: [], first: null, last: null })
    expect(splitName('   ')).toMatchObject({ parts: [], first: null, last: null })
  })

  test('NAM-13 corpus names: every part, honorific and alias of the 102 names is a slice of the name, in order, never overlapping, never empty or padded', () => {
    for (const c of NAMES) {
      const s = splitName(c.text)
      const spans = [...s.honorifics, ...s.parts, ...s.aliases].sort((x, y) => x.start - y.start)
      let cursor = 0
      for (const span of spans) {
        expect(c.text.slice(span.start, span.end), c.id).toBe(span.text)
        expect(span.start, c.id).toBeGreaterThanOrEqual(cursor)
        expect(span.text.length, c.id).toBeGreaterThan(0)
        expect(span.text, c.id).toBe(span.text.trim())
        cursor = span.end
      }
      // Nothing but whitespace and parentheses is left outside the spans.
      let rest = ''
      cursor = 0
      for (const span of spans) {
        rest += c.text.slice(cursor, span.start)
        cursor = span.end
      }
      rest += c.text.slice(cursor)
      expect(rest.replace(/[\s()]/gu, ''), c.id).toBe('')
      expect(s.parts.length, c.id).toBeGreaterThan(0)
    }
  })

  test('NAM-14 property (seed 1446, 800 names built from words and particles): parts are the words in order, a binding particle is never left at the end of a part that has a next word, and no part mixes two unbound plain words', () => {
    const rand = mulberry32(1446)
    const plain = ['محمد', 'أحمد', 'عليّ', 'سارة', 'مُنى', 'خالد', 'الحلبي', 'العتيبي', 'حسن', 'Sara', 'Ali', 'Haddad']
    const prefix = ['عبد', 'أبو', 'ابو', 'بن', 'ابن', 'بنت', 'آل', 'ولد', 'أم', 'Abdel', 'bin', 'Al']
    const suffix = ['الدين', 'الله', 'الإسلام']
    const prefixKeys = new Set(['عبد', 'ابو', 'بن', 'ابن', 'بنت', 'ال', 'ولد', 'ام', 'abdel', 'bin', 'al'])
    const fold = (w: string) => w.replace(/[أإآ]/g, 'ا').toLowerCase()
    for (let n = 0; n < 800; n++) {
      const words: string[] = []
      for (let k = 1 + Math.floor(rand() * 6); k > 0; k--) {
        const r = rand()
        words.push(r < 0.6 ? plain[Math.floor(rand() * plain.length)]! : r < 0.9 ? prefix[Math.floor(rand() * prefix.length)]! : suffix[Math.floor(rand() * suffix.length)]!)
      }
      const name = words.join(rand() < 0.2 ? '  ' : ' ')
      const s = splitName(name)
      expect(s.honorifics, name).toEqual([])
      const flat = s.parts.flatMap((p) => p.text.split(/\s+/u))
      expect(flat, name).toEqual(words)
      s.parts.forEach((p, index) => {
        const inner = p.text.split(/\s+/u)
        const isLast = index === s.parts.length - 1
        // Naive model of the rule: a part ends on a prefix particle only when the name ends there.
        if (!isLast) expect(prefixKeys.has(fold(inner[inner.length - 1]!)), `${name} → ${p.text}`).toBe(false)
        // Inside a part, every word but the last is a particle, or the next word is a suffix element.
        for (let k = 0; k + 1 < inner.length; k++) {
          const bound = prefixKeys.has(fold(inner[k]!)) || suffix.includes(inner[k + 1]!) || (fold(inner[k]!) === 'رب' && k > 0)
          expect(bound, `${name} → ${p.text}`).toBe(true)
        }
      })
    }
  })
})

describe('initials', () => {
  test('NAM-15 Arabic: the first letter of the first and of the last part, kept apart by ZWNJ only where the two would join', () => {
    expect(initials('سامي الحلبي')).toBe(`س${ZWNJ}ح`)
    expect(initials('محمد علي')).toBe(`م${ZWNJ}ع`)
    // «و», «ر», «د», «ا» do not join the letter after them: no ZWNJ is needed.
    expect(initials('وليد حسن')).toBe('وح')
    expect(initials('رامي سعيد')).toBe('رس')
    expect(initials('أحمد محمود')).toBe('أم')
    expect(initials('داليا رضا')).toBe('در')
    // The second letter must be able to join backwards: «ء» cannot.
    expect(initials('أحمد')).toBe('أ')
    expect(initials('محمد')).toBe('م')
    // Without the separator «م» + «ع» would read as the word «مع».
    expect(initials('محمد علي').replace(ZWNJ, '')).toBe('مع')
    expect(initials('محمد علي', { separator: ' ' })).toBe('م ع')
    expect(initials('محمد علي', { separator: '.' })).toBe('م.ع')
    expect(initials('محمد علي', { max: 1 })).toBe('م')
  })

  test('NAM-16 the ZWNJ we add is one our own invisible-character scanner calls legitimate, for every pair of Arabic letters', () => {
    const letters = [...'ابتثجحخدذرزسشصضطظعغفقكلمنهوي', 'أ', 'إ', 'آ']
    let withZwnj = 0
    for (const a of letters) {
      for (const b of letters) {
        const out = initials(`${a}امي ${b}ريم`)
        expect(out.replace(ZWNJ, ''), `${a}+${b}`).toBe(a + b)
        const invisible = scanInvisibles(out)
        if (out.includes(ZWNJ)) {
          withZwnj++
          expect(invisible.map((i) => [i.codePoint, i.verdict, i.reason]), `${a}+${b}`).toEqual([['U+200C', 'legitimate', 'breaks-a-join']])
        } else expect(invisible).toEqual([])
      }
    }
    // 22 of the 31 first letters join forward; every second letter here joins backward.
    expect(withZwnj).toBe(22 * 31)
  })

  test('NAM-17 titles are skipped, compounds count once, lineage and family particles are not the name, the article is skipped, harakat are dropped', () => {
    expect(initials('د. سامي الحلبي')).toBe(`س${ZWNJ}ح`)
    expect(initials('الحاج محمود')).toBe('م')
    expect(initials('عبد الله محمد')).toBe(`ع${ZWNJ}م`)
    expect(initials('محمد عبد الرحمن')).toBe(`م${ZWNJ}ع`)
    expect(initials('أبو بكر الصديق')).toBe('أص')
    expect(initials('خالد بن ماجد العتيبي')).toBe(`خ${ZWNJ}ع`)
    expect(initials('يوسف بن علي')).toBe(`ي${ZWNJ}ع`)
    expect(initials('سالم آل حمدان')).toBe(`س${ZWNJ}ح`)
    expect(initials('سالم الحمدان')).toBe(`س${ZWNJ}ح`)
    expect(initials('الـمنصور')).toBe('م')
    expect(initials('مُحَمَّد الشَّيخ')).toBe(`م${ZWNJ}ش`)
    expect(initials('عُمَر')).toBe('ع')
    // Hamza and madda are part of the letter, composed or not: they stay.
    expect(initials('آمنة')).toBe('آ')
    expect(initials('ا\u0653منة')).toBe('آ')
    expect(initials('إيمان')).toBe('إ')
    // Names that begin with «ال» which is not the article, and a hamza that rules the article out.
    expect(initials('الياس خوري')).toBe('اخ')
    expect(initials('ألفت عمر')).toBe('أع')
    expect(initials('إلهام شاهين')).toBe('إش')
    expect(initials('العتيبي', { skipArticle: false })).toBe('ا')
    expect(initials('محمد (Mido) السيد')).toBe(`م${ZWNJ}س`)
    expect(initials('م. ع. السيد')).toBe(`م${ZWNJ}س`)
  })

  test('NAM-18 Latin, mixed scripts and other scripts: upper case, one script per avatar', () => {
    expect(initials('Sara Haddad')).toBe('SH')
    expect(initials('sara haddad')).toBe('SH')
    expect(initials('Mohamed Abdelrahman Ibrahim Elsharkawy')).toBe('ME')
    expect(initials("Nour El-Din O'Brien")).toBe('NO')
    expect(initials('Khalid bin Majid')).toBe('KM')
    expect(initials('A. M. Hassan')).toBe('AH')
    expect(initials('Dr. Sara')).toBe('S')
    expect(initials('Élodie Dupont')).toBe('ÉD')
    expect(initials('أحمد Khaled')).toBe('أ')
    expect(initials('Sara حداد')).toBe('S')
    expect(initials('پریسا کریمی')).toBe(`پ${ZWNJ}ک`)
    expect(initials('Мария Иванова')).toBe('МИ')
  })

  test('NAM-19 failure and edge cases: nothing to read gives an empty string, never a mark, a digit or a symbol', () => {
    for (const empty of ['', '   ', '123', '٤٥٦', '😀', '(…)', '\u064e\u0651', '\u200f', 'ـــ', '. / -']) expect(initials(empty), JSON.stringify(empty)).toBe('')
    expect(initials('٣ أحمد')).toBe('أ')
    expect(initials('😀 Sara')).toBe('S')
    expect(initials('ـمحمد')).toBe('م')
  })

  test('NAM-20 kind "business": legal-form words are skipped and the first two words that remain are read', () => {
    expect(initials('شركة النور للتجارة', { kind: 'business' })).toBe(`ن${ZWNJ}ت`)
    expect(initials('مؤسسة الأمل', { kind: 'business' })).toBe('أ')
    expect(initials('Al Noor Trading LLC', { kind: 'business' })).toBe('AN')
    expect(initials('Hayzo Co.', { kind: 'business' })).toBe('H')
    expect(initials('شركة', { kind: 'business' })).toBe('ش')
    expect(initials('3M Company', { kind: 'business' })).toBe('M')
  })

  test('NAM-21 corpus names (rule R-CNT-006, needs-review): for all 102 names the initials are at most two letters of one script with no harakat, tatweel or space, and max 1 gives one grapheme cluster', () => {
    for (const c of NAMES) {
      const out = initials(c.text)
      const letters = Array.from(out.replace(ZWNJ, ''))
      expect(letters.length, c.id).toBeGreaterThanOrEqual(1)
      expect(letters.length, c.id).toBeLessThanOrEqual(2)
      for (const letter of letters) expect(/^\p{L}$/u.test(letter), `${c.id} ${JSON.stringify(out)}`).toBe(true)
      expect(/[\u064b-\u0652\u0670\u0640\s]/u.test(out), c.id).toBe(false)
      expect(new Set(letters.map((l) => /\p{Script=Arabic}/u.test(l))).size, c.id).toBe(1)
      expect(scanInvisibles(out).every((i) => i.verdict === 'legitimate'), c.id).toBe(true)
      expect(graphemes(initials(c.text, { max: 1 })), c.id).toHaveLength(1)
    }
  })
})

describe('detectNameScript', () => {
  test('NAM-22 Arabic, Latin, mixed, other and none — letters only; the corpus tags agree', () => {
    expect(detectNameScript('مُحَمَّد')).toBe('arabic')
    expect(detectNameScript('پریسا')).toBe('arabic')
    expect(detectNameScript('Sara Haddad')).toBe('latin')
    expect(detectNameScript('أحمد Khaled')).toBe('mixed')
    expect(detectNameScript('Мария')).toBe('other')
    expect(detectNameScript('李雷')).toBe('other')
    for (const none of ['', '123', '١٢٣', '😀', 'ـــ', '\u064e', '. -']) expect(detectNameScript(none), JSON.stringify(none)).toBe('none')
    for (const c of NAMES) {
      const script = detectNameScript(c.text)
      if (c.tags.includes('mixed')) expect(script, c.id).toBe('mixed')
      else if (c.tags.includes('latin')) expect(script, c.id).toBe('latin')
      else expect(script, c.id).toBe('arabic')
    }
  })
})

describe('everyday titles', () => {
  test('NAM-29 كابتن, مدام, باشمهندس and a bare «د» before a name are titles', () => {
    for (const [name, title, first] of [['كابتن هاني رمزي', 'كابتن', 'هاني'], ['مدام سعاد حسن', 'مدام', 'سعاد'], ['الباشمهندس شريف نجيب', 'الباشمهندس', 'شريف'], ['مستر عادل فهمي', 'مستر', 'عادل'], ['د سامي الحلبي', 'د', 'سامي'], ['Captain Hany Ramzy', 'Captain', 'Hany']] as const) {
      const s = splitName(name)
      expect([s.honorifics.map((h) => h.text), s.first]).toEqual([[title], first])
    }
    expect(splitName('باش مهندس شريف نجيب').first).toBe('شريف')
  })

  test('NAM-30 a title does not eat a name: alone, as a last name, as an initial or as a word that is a name too', () => {
    for (const name of ['كابتن', 'مدام', 'محمد كابتن', 'د ع السيد', 'د', 'م خالد', 'حاج محمود', 'عم حسن', 'رائد سمير', 'ميس محمد', 'اللواء أحمد']) expect([name, splitName(name).honorifics]).toEqual([name, []])
  })
})
