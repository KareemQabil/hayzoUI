/**
 * @hayzo/arabic/names — helpers for the names of people and businesses. Pure: no DOM, no locale data.
 *
 * Everything here is a VIEW. A name is stored and shown as its owner wrote it; these functions never return
 * something to store. `splitName` and `initials` are heuristics for display (an avatar, a short greeting): how a
 * name divides into parts cannot be decided from the string alone, so no form should fill "first name" and
 * "family name" fields from them.
 */
import { JT_C, JT_D, JT_L, JT_R, joiningType } from '../shaping/data'
import { DUPLICATE_CHECK, normalizeForSearch, type SearchOptions } from '../search'
import { graphemes } from '../text/grapheme'
import { normalizeAroundAal } from './aal'

// ------------------------------------------------------------------------------------------------------------
// Script
// ------------------------------------------------------------------------------------------------------------

/** 'mixed' = Arabic and Latin letters together; 'other' = letters of another script; 'none' = no letters. */
export type NameScript = 'arabic' | 'latin' | 'mixed' | 'other' | 'none'

const ARABIC = /\p{Script=Arabic}/u
const LATIN = /\p{Script=Latin}/u
const LETTER = /\p{L}/u

/** Which script the letters of a name are in. Digits, marks and punctuation do not count. */
export function detectNameScript(name: string): NameScript {
  let arabic = 0
  let latin = 0
  let other = 0
  for (const ch of name) {
    if (ch === '\u0640' || !LETTER.test(ch)) continue
    if (ARABIC.test(ch)) arabic++
    else if (LATIN.test(ch)) latin++
    else other++
  }
  if (arabic > 0 && latin > 0) return 'mixed'
  if (arabic > 0) return 'arabic'
  if (latin > 0) return 'latin'
  return other > 0 ? 'other' : 'none'
}

// ------------------------------------------------------------------------------------------------------------
// Match key
// ------------------------------------------------------------------------------------------------------------

/**
 * The duplicate-check level plus the folds a pasted or foreign-keyboard name needs: Persian and Urdu letter
 * variants, Unicode forms, zero-width characters.
 */
export const NAME_MATCH: SearchOptions = { ...DUPLICATE_CHECK, foldPersian: true, foldForms: true, ignoreZeroWidth: true }

export interface NameMatchOptions {
  /**
   * Folds to apply. Default `NAME_MATCH`, with «آل» kept apart. Pass `DUPLICATE_CHECK` for the plain
   * arabic.search.v1 key, which also reads «آل سعود» as «السعود».
   */
  search?: SearchOptions
  /** Default 'drop': «Al-Halabi» = «Al Halabi», «د.سامي» = «د. سامي». */
  punctuation?: 'drop' | 'keep'
  /** 'business' also drops legal-form words («شركة», «ش.م.م», «LLC») so «شركة النور» matches «النور». Default 'person'. */
  kind?: 'person' | 'business'
}

const PUNCTUATION = /[\p{P}\p{S}]/gu

/**
 * A key for comparing two names: equal keys mean "show a similar-record warning", never "merge". It folds hamza
 * forms, alef maqsura, taa marbuta, tashkeel, tatweel, spaces, letter case, digits, bidi controls, Persian letter
 * variants and punctuation. The key is lossy and is not meant to be displayed or stored as the name.
 *
 * A standalone «آل» keeps its spaces in the key: «آل سعود» (the family) and «السعود» are different names.
 */
export function normalizeNameForMatch(name: string, options: NameMatchOptions = {}): string {
  let source = name
  if (options.kind === 'business') {
    const kept = tokenize(name).filter((t) => !isLegalForm(t.text))
    if (kept.length > 0) source = kept.map((t) => t.text).join(' ')
  }
  const keyOfPiece = (piece: string): string => {
    const key = normalizeForSearch(piece, options.search ?? NAME_MATCH).text.trim()
    return options.punctuation === 'keep' ? key : key.replace(PUNCTUATION, '')
  }
  return options.search ? keyOfPiece(source) : normalizeAroundAal(source, keyOfPiece)
}

// ------------------------------------------------------------------------------------------------------------
// Parts
// ------------------------------------------------------------------------------------------------------------

export interface NamePart {
  /** The original text of the part, exactly as written (marks, spacing and all). */
  text: string
  /** [start, end) UTF-16 offsets in the name. */
  start: number
  end: number
}

export interface NameSplit {
  script: NameScript
  /** Leading titles that are not part of the name: «د.», «م/», «الدكتور», «Dr.». */
  honorifics: NamePart[]
  /** The name's parts in order, compounds kept whole: «عبد الله», «أبو بكر», «بن ماجد», «آل حمدان», «نور الدين». */
  parts: NamePart[]
  /** Text in parentheses: a nickname or a transliteration. Not part of `parts`. */
  aliases: NamePart[]
  /** Text of the first part, or null for an empty name. */
  first: string | null
  /** Text of the last part, or null when there is only one. */
  last: string | null
}

export interface SplitNameOptions {
  /**
   * Extra titles to skip at the start, compared after search normalisation («اللواء», «Capt»).
   * Added to the built-in list.
   */
  honorifics?: readonly string[]
}

interface Token {
  text: string
  start: number
  end: number
  /** Normalised for comparison: no tashkeel, hamza forms folded, lower case, no trailing dot or slash. */
  key: string
}

const KEY_OPTIONS: SearchOptions = { hamza: true, alefMaqsura: true, taaMarbuta: false, ignoreSpaces: true, foldPersian: true, foldForms: true, ignoreBidiControls: true, ignoreZeroWidth: true }

function keyOf(text: string): string {
  return normalizeForSearch(text, KEY_OPTIONS).text.replace(/[./،,:]+$/u, '')
}

function tokenize(name: string, offset = 0): Token[] {
  const out: Token[] = []
  for (const m of name.matchAll(/\S+/gu)) {
    const start = (m.index ?? 0) + offset
    out.push({ text: m[0], start, end: start + m[0].length, key: keyOf(m[0]) })
  }
  return out
}

/** Bind to the word after them. Keys are post-normalisation (hamza folded, so «أبو» is «ابو»). */
const PREFIX_BINDERS = new Set([
  // عبد الله، عبد الرحمن، عبد رب النبي
  'عبد',
  // kunya: أبو بكر، أبي طالب، أبا الحسن، بو خالد، أم كلثوم
  'ابو',
  'ابي',
  'ابا',
  'بو',
  'ام',
  // lineage: بن ماجد، ابن حازم، بنت علي، ولد أحمد
  'بن',
  'ابن',
  'بنت',
  'ابنه',
  'ابنة',
  'ولد',
  // family: آل حمدان (also typed «ال حمدان»)
  'ال',
  // ذو الفقار
  'ذو',
  'ذي',
  // Latin spellings
  'abd',
  'abdel',
  'abdul',
  'abdal',
  'abu',
  'abou',
  'abo',
  'bin',
  'ibn',
  'ben',
  'bint',
  'bent',
  'ould',
  'al',
  'el',
  'aal',
  'um',
  'umm',
  'om',
  // European particles
  'de',
  'del',
  'della',
  'di',
  'da',
  'van',
  'von',
  'der',
  'den',
  'la',
  'le',
])

/** Lineage and family particles: not the name itself, so an initial is taken from the word after them. */
const RELATION_PARTICLES = new Set(['بن', 'ابن', 'بنت', 'ابنه', 'ابنة', 'ولد', 'ال', 'bin', 'ibn', 'ben', 'bint', 'bent', 'ould', 'aal'])

/** Bind to the word before them: نور الدين، جاد الله، سيف الإسلام، نور الهدى، زين العابدين، Nour El-Din. */
const SUFFIX_BINDERS = new Set([
  'الدين',
  'الله',
  'الاسلام',
  'الهدي',
  'الدوله',
  'الدولة',
  'الزمان',
  'العابدين',
  'النبي',
  'الرسول',
  'الحق',
  'eldin',
  'el-din',
  'aldin',
  'al-din',
  'eddin',
  'eddine',
  'uddin',
  'ud-din',
  'allah',
])

/** «عبد رب النبي», «عبد رب الرسول»: three words, one name. */
const ABD_MIDDLE = new Set(['رب'])

/** Written with a dot or a slash: «د.», «م/», «أ.د.», «Dr.». A single letter is a title only before a real word. */
const ABBREVIATED_HONORIFICS = new Set(['د', 'م', 'ا', 'ا.د', 'ا.م', 'ا.م.د', 'د.م', 'dr', 'mr', 'mrs', 'ms', 'prof', 'eng'])

/** Whole words that are titles wherever they lead a name. */
const WORD_HONORIFICS = new Set([
  'دكتور',
  'الدكتور',
  'دكتوره',
  'الدكتوره',
  'دكتورة',
  'الدكتورة',
  'مهندس',
  'المهندس',
  'مهندسه',
  'المهندسه',
  'مهندسة',
  'المهندسة',
  'استاذ',
  'الاستاذ',
  'استاذه',
  'الاستاذه',
  'استاذة',
  'الاستاذة',
  'السيده',
  'السيدة',
  'الانسه',
  'الانسة',
  'الحاج',
  'الحاجه',
  'الحاجة',
  // Spoken titles. None of these is a given name; the ones that are («حاج», «عم», «ميس», «رائد», «عميد») are left out.
  'كابتن',
  'الكابتن',
  'مدام',
  'المدام',
  'مستر',
  'المستر',
  'مسز',
  'انسه',
  'انسة',
  'بشمهندس',
  'البشمهندس',
  'باشمهندس',
  'الباشمهندس',
  'بشمهندسه',
  'بشمهندسة',
  'البشمهندسه',
  'البشمهندسة',
  'باشمهندسه',
  'باشمهندسة',
  'الباشمهندسه',
  'الباشمهندسة',
  'dr',
  'mr',
  'mrs',
  'ms',
  'miss',
  'prof',
  'professor',
  'eng',
  'captain',
  'capt',
  'madam',
  'madame',
  'mister',
  'doctor',
  'engineer',
])

/**
 * One letter that is a title without its dot. Only «د»: hardly anybody shortens a given name to it, while «م» is
 * Mohamed or Mahmoud as often as an engineer, and «أ» is Ahmed as often as «أستاذ».
 */
const BARE_LETTER_HONORIFICS = new Set(['د'])

/**
 * Titles that are also names («السيد» is a given name in Egypt, «الشيخ» a family name): a title only when written
 * «السيد/», «الشيخ/». Pass them in `honorifics` where the application knows better.
 */
const SLASH_ONLY_HONORIFICS = new Set(['السيد', 'الامير', 'الاميره', 'الاميرة', 'الشيخ', 'الشيخه', 'الشيخة', 'sheikh'])

const LEGAL_FORMS = new Set([
  'شركه',
  'شركة',
  'مؤسسه',
  'مؤسسة',
  'موسسه',
  'موسسة',
  'مجموعه',
  'مجموعة',
  'مكتب',
  'مصنع',
  'محل',
  'محلات',
  'معرض',
  'ش.م.م',
  'ذ.م.م',
  'ش.ذ.م.م',
  'ش.م.ع',
  'ش.م.ك',
  'ش.م.ل',
  'company',
  'co',
  'ltd',
  'llc',
  'inc',
  'corp',
  'corporation',
  'est',
  'establishment',
  'group',
  'limited',
  'plc',
  'gmbh',
])

function isLegalForm(text: string): boolean {
  return LEGAL_FORMS.has(keyOf(text)) || LEGAL_FORMS.has(normalizeForSearch(text, DUPLICATE_CHECK).text.replace(/[.،,]+$/u, ''))
}

function letterCount(text: string): number {
  let n = 0
  for (const ch of text) if (LETTER.test(ch)) n++
  return n
}

function part(name: string, start: number, end: number): NamePart {
  return { text: name.slice(start, end), start, end }
}

/**
 * Divides a name for DISPLAY purposes, keeping compound names whole. A heuristic: it reads only the string.
 *
 * - Leading titles go to `honorifics`: «د. سامي الحلبي», «د سامي», «م/ خالد منصور», «أ.د. هالة مؤمن», «كابتن هاني»,
 *   «مدام سعاد», «Dr. Sara».
 * - Text in parentheses goes to `aliases`: «محمد (Mido) السيد».
 * - Particles stay with the word they belong to: «عبد الله», «عبد رب النبي», «أبو بكر», «أم كلثوم»,
 *   «بن ماجد», «بنت علي», «ولد أحمد», «آل حمدان», «ذو الفقار», «نور الدين», «جاد الله», «سيف الإسلام»,
 *   and the Latin spellings «Abdel Rahman», «Abu Bakr», «bin Rashid», «El Sayed», «Nour El-Din».
 *
 * A compound typed without its space («عبدالله») is one word already. «السيد» is kept as a name unless it is
 * written «السيد/».
 */
export function splitName(name: string, options: SplitNameOptions = {}): NameSplit {
  const script = detectNameScript(name)
  const aliases: NamePart[] = []
  // Take out parenthesised text first, keeping offsets.
  const outside: Array<[number, number]> = []
  {
    const re = /[(（][^()（）]*[)）]/gu
    let last = 0
    for (const m of name.matchAll(re)) {
      const at = m.index ?? 0
      if (at > last) outside.push([last, at])
      const inner = m[0].slice(1, -1)
      const lead = inner.length - inner.trimStart().length
      const trimmed = inner.trim()
      if (trimmed) aliases.push(part(name, at + 1 + lead, at + 1 + lead + trimmed.length))
      last = at + m[0].length
    }
    if (last < name.length) outside.push([last, name.length])
  }
  let tokens: Token[] = []
  for (const [s, e] of outside) tokens = tokens.concat(tokenize(name.slice(s, e), s))

  const extra = new Set((options.honorifics ?? []).map(keyOf))
  const honorifics: NamePart[] = []

  // «د.سامي», «م/خالد»: a title glued to the name.
  const firstToken = tokens[0]
  if (firstToken) {
    const glued = /^(.+?[./])(?=[^./\s])/u.exec(firstToken.text)
    if (glued && glued[1] !== undefined) {
      const head = glued[1]
      const headKey = keyOf(head)
      const rest = firstToken.text.slice(head.length)
      if (ABBREVIATED_HONORIFICS.has(headKey) && letterCount(rest.split(/[./]/u)[0] ?? '') >= 2) {
        const cut = firstToken.start + head.length
        tokens.splice(0, 1, { text: head, start: firstToken.start, end: cut, key: headKey }, { text: rest, start: cut, end: firstToken.end, key: keyOf(rest) })
      }
    }
  }

  while (tokens.length > 1) {
    const t = tokens[0] as Token
    const next = tokens[1] as Token
    const marked = /[./]$/u.test(t.text)
    const slashed = t.text.endsWith('/')
    let isTitle = false
    if (extra.has(t.key)) isTitle = true
    else if (marked && ABBREVIATED_HONORIFICS.has(t.key)) {
      // «م. خالد» is a title; «م. ع. السيد» is three initials.
      isTitle = letterCount(t.key) > 1 || letterCount(next.text) >= 2
    } else if (WORD_HONORIFICS.has(t.key)) isTitle = true
    // «باش مهندس شريف»: one title in two words.
    else if (t.key === 'باش' && tokens.length > 2 && /^مهندس[هة]?$/.test(next.key)) isTitle = true
    // «د محمد علي»; «د ع السيد» is a row of initials.
    else if (!marked && BARE_LETTER_HONORIFICS.has(t.key)) isTitle = letterCount(next.text) >= 2
    else if (slashed && SLASH_ONLY_HONORIFICS.has(t.key)) isTitle = true
    if (!isTitle) break
    honorifics.push(part(name, t.start, t.end))
    tokens = tokens.slice(1)
  }

  const parts: NamePart[] = []
  let i = 0
  while (i < tokens.length) {
    const start = (tokens[i] as Token).start
    let j = i
    // Prefix particles pull in what follows, and chain: «بن عبد الرحمن», «van der Berg».
    while (j + 1 < tokens.length && PREFIX_BINDERS.has((tokens[j] as Token).key)) {
      const key = (tokens[j] as Token).key
      j++
      if ((key === 'عبد' || key === 'abd' || key === 'abdel') && j + 1 < tokens.length && ABD_MIDDLE.has((tokens[j] as Token).key)) j++
    }
    // «نور الدين», «جاد الله»: the second word belongs to the first.
    while (j + 1 < tokens.length && SUFFIX_BINDERS.has((tokens[j + 1] as Token).key)) j++
    parts.push(part(name, start, (tokens[j] as Token).end))
    i = j + 1
  }

  const first = parts[0]
  const last = parts.length > 1 ? parts[parts.length - 1] : undefined
  return { script, honorifics, parts, aliases, first: first ? first.text : null, last: last ? last.text : null }
}

// ------------------------------------------------------------------------------------------------------------
// Initials
// ------------------------------------------------------------------------------------------------------------

export interface InitialsOptions {
  /** 2 (default): first letter of the first and of the last part. 1: the first part only. */
  max?: 1 | 2
  /** 'business' skips legal-form words («شركة», «LLC») and takes the first two words that remain. Default 'person'. */
  kind?: 'person' | 'business'
  /**
   * Put between two Arabic initials. Default: U+200C (ZERO WIDTH NON-JOINER) when the two letters would join,
   * nothing otherwise — the letters stand side by side in their isolated shapes. Pass ' ' or '.' for a visible
   * separator.
   */
  separator?: string
  /** Skip the definite article «ال» so «العتيبي» gives «ع». Default true. */
  skipArticle?: boolean
}

/** Spelled with a bare alef, these begin with «ال» that is not the article. With their hamza (إلياس، ألفت) there is no doubt. */
const NOT_ARTICLE = new Set(['الياس', 'الهام', 'الفت', 'الطاف', 'الماس', 'الما', 'المي', 'الين', 'الينا', 'اليسا', 'اليسار', 'الفي', 'الفريد', 'البرت', 'الكسندر', 'اليكس', 'اليزابيث', 'الفونس', 'الن', 'الاء'])

/** Vowel marks, shadda, sukun, superscript alef and tatweel. Combining madda and hamza (U+0653–0655) are letters' parts and stay. */
const HARAKAT = /[\u064b-\u0652\u0656-\u065f\u0670\u0640]/gu
const PRESENTATION_FORMS = /[\ufb50-\ufdcf\ufdf0-\ufdff\ufe70-\ufefc]/
const PRESENTATION_FORMS_ALL = /[\ufb50-\ufdcf\ufdf0-\ufdff\ufe70-\ufefc]/g

/** A letter to read an initial from: tatweel is a letter to Unicode and is not one here. */
function hasLetter(text: string): boolean {
  for (const ch of text) if (ch !== '\u0640' && LETTER.test(ch)) return true
  return false
}

/** First letter of a word as one grapheme cluster, without Arabic harakat. '' when the word has no letter. */
function firstLetter(wordIn: string, skipArticle: boolean): string {
  // Presentation forms are glyphs with their joins drawn in: «ﺳ» would show a dangling connector and «ﻻ» is two
  // letters. Read the letters they stand for.
  const word = PRESENTATION_FORMS.test(wordIn) ? wordIn.replace(PRESENTATION_FORMS_ALL, (ch) => ch.normalize('NFKC')) : wordIn
  let text = word
  if (skipArticle) {
    const bare = keyOf(word)
    // The article is written with a bare alef (or alef wasla), never with a hamza: «ألبير» and «إلينا» keep theirs.
    const lead = word.replace(/^[\u200c-\u200f\u061c]+/u, '').charCodeAt(0)
    if ((lead === 0x0627 || lead === 0x0671) && bare.startsWith('ال') && bare.length >= 4 && !NOT_ARTICLE.has(bare)) {
      // Drop the first two letters of the original (alef + lam, with whatever marks or tatweel sit on them).
      let letters = 0
      let cut = 0
      for (const g of graphemes(word)) {
        if (letters === 2 && g !== '\u0640') break
        cut += g.length
        if (LETTER.test(g) && g !== '\u0640') letters++
      }
      text = word.slice(cut)
    }
  }
  // When nothing readable follows the «ال» that was skipped («ال😀», «ال-١»), the word itself is read.
  return leadingLetter(text) || (text === word ? '' : leadingLetter(word))
}

function leadingLetter(text: string): string {
  for (const g of graphemes(text)) {
    const cp = g.codePointAt(0) as number
    if (!LETTER.test(String.fromCodePoint(cp)) || cp === 0x0640) continue
    const letter = g.replace(HARAKAT, '').normalize('NFC')
    const upper = letter.toUpperCase()
    // «ß» and «ﬁ» become two letters in upper case: an initial is one.
    return graphemes(upper).length === 1 ? upper : letter
  }
  return ''
}

/** The word of a part an initial is read from: the part without its lineage or family particle. */
function headWord(partText: string): string {
  const words = partText.split(/\s+/u).filter(hasLetter)
  let k = 0
  while (k + 1 < words.length && RELATION_PARTICLES.has(keyOf(words[k] as string))) k++
  return words[k] ?? ''
}

function joinsForward(cp: number): boolean {
  const t = joiningType(cp)
  return t === JT_D || t === JT_L || t === JT_C
}

function joinsBackward(cp: number): boolean {
  const t = joiningType(cp)
  return t === JT_D || t === JT_R || t === JT_C
}

/**
 * Initials for an avatar. Latin: «Sara Haddad» → «SH». Arabic: «سامي الحلبي» → «س‌ح» — the first letter of the
 * first part and of the last part, each in its isolated shape: where the two would join into something that
 * reads as a word, a zero-width non-joiner keeps them apart.
 *
 * Titles are skipped («د. سامي» → «س»), compounds count as one part («عبد الله محمد» → «ع‌م»), lineage and
 * family particles are not the name («خالد بن ماجد» → «خ‌م»), the article is skipped («العتيبي» → «ع») and
 * harakat are dropped. A name in two scripts gives one initial, from the first part. '' for a name with no
 * letters.
 */
export function initials(name: string, options: InitialsOptions = {}): string {
  const max = options.max ?? 2
  const skipArticle = options.skipArticle !== false
  let words: string[]
  if (options.kind === 'business') {
    const all = tokenize(name)
      .map((t) => t.text)
      .filter(hasLetter)
    const kept = all.filter((w) => !isLegalForm(w))
    const chosen = kept.length > 0 ? kept : all
    // «للتجارة» → «التجارة»: the preposition is not the word.
    words = chosen.slice(0, 2).map((w) => (/^لل/u.test(keyOf(w)) && letterCount(w) >= 5 ? 'ا' + w.slice(1) : w))
  } else {
    const split = splitName(name)
    // A part with nothing to read (an emoji, a dash, a list number before or after the name) is not the first or
    // the last name: «🌹 سارة أحمد» is «س‌أ».
    const readable = split.parts.filter((p) => hasLetter(headWord(p.text)))
    const parts = readable.length > 0 ? readable : split.honorifics
    words = parts.length > 1 ? [headWord((parts[0] as NamePart).text), headWord((parts[parts.length - 1] as NamePart).text)] : parts.map((p) => headWord(p.text))
  }
  const a = words[0] !== undefined ? firstLetter(words[0], skipArticle) : ''
  if (a === '') {
    // No letter in the first word: try the others in order.
    for (const w of words.slice(1)) {
      const letter = firstLetter(w, skipArticle)
      if (letter) return letter
    }
    return ''
  }
  if (max === 1 || words.length < 2) return a
  const b = firstLetter(words[words.length - 1] as string, skipArticle)
  if (b === '') return a
  const aArabic = ARABIC.test(a)
  const bArabic = ARABIC.test(b)
  // One script per avatar: «أحمد Khaled» gives «أ».
  if (aArabic !== bArabic) return a
  if (options.separator !== undefined) return a + options.separator + b
  if (aArabic && joinsForward(a.codePointAt(0) as number) && joinsBackward(b.codePointAt(0) as number)) return a + '\u200c' + b
  return a + b
}
