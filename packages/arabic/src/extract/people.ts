/** Names, address parts and the labelled note: free words whose limits come from cue words around them. */
import { normalizeDigits, stripBidiControls } from '../digits'
import { normalizeNameForMatch } from '../names/index'
import { foldWord } from '../quantity/fold'
import { NUMBER_WORDS, OR_WORDS } from '../quantity/lexicon'
import { Scanner } from '../quantity/scan'
import { afterLabel, clauseBefore, endsAsQuestion, isStop, lineStart, phraseFrom, withoutAnd, type Context, type Hit, type Phrase } from './context'
import { AFTER_A_WORD, ASKED, ASKS_DELIVERY, BUSINESS, COUNTED, DELIVER_TO, GIVEN_NAMES, IF, NAME_OR_WORD, NAME_PARTICLES, NEGATION, NO_LONGER, NOT_A_NAME, NOT_LANDMARK, PLACE_NOUNS, QUESTION_WORD, SOMEONE_ELSE, THEIRS } from './lexicon'
import { SMALL } from './scope'
import type { PlaceEntry, TextKind } from './types'

type TextHit = Hit<string>
const set = (words: string): ReadonlySet<string> => new Set(words.trim().split(/\s+/).map(foldWord))

const tok = (ctx: Context, i: number): { a: number; b: number } => ctx.tokens[i] as { a: number; b: number }
const textHit = (ctx: Context, a: number, b: number, conf: TextHit['conf'], reason: TextHit['reason'], rank: number, label: [number, number] | null): TextHit => {
  const value = stripBidiControls(ctx.span(a, b).text).text.trim()
  return { value, key: ctx.text.slice(a, b), a, b, conf, reason, rank, label, alts: [] }
}

// ---------------------------------------------------------------------------------------------------------- note

const NOTE = /(?<!\p{L})(?:ملحوظه|ملاحظه|ملاحظات|ملحوظات|نوت|note|notes)(?!\p{L})[^\S\n]*[:/=.-]?[^\S\n]*([^\n]+)/gu

export function readNotes(ctx: Context): TextHit[] {
  const out: TextHit[] = []
  for (const m of ctx.text.matchAll(NOTE)) {
    const body = (m[1] as string).trimEnd()
    if (!/[\p{L}\d]/u.test(body) || /^(?:مفيش|لا ?يوجد|لا شي|بدون|مافي|none|no)[.!]*$/u.test(body)) continue
    const a = m.index + m[0].length - (m[1] as string).length
    out.push(textHit(ctx, a, a + body.length, 'certain', 'labelled', 1, [m.index, a]))
    ctx.take(m.index, a + body.length)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------- names

/** Labels that announce a person. The second set needs a colon, because each is also an ordinary subject. */
const NAME_LABEL = set('الاسم اسمي name')
const NAME_SUBJECT = set('العميل العميلة المستلم المستلمة الزبون الزبونة customer')
const NAME_TITLE = set('السيد السيدة الأستاذ الأستاذة أستاذ أستاذة مدام')
const NAME_OF = set('العميل العميلة المستلم المستلمة الزبون الزبونة صاحب المشتري المرسل')
const FULL = set('الكامل كامل بالكامل ثلاثي الثلاثي رباعي')
const SPEAKER = set('انا أنا معاك معاكي معك معكم معكي')
const BOOKED = set('الأوردر اوردر الطلب الحجز الفاتورة الشحنة يكون بيكون اكتبه اكتبها سجله سجلها')
/** Words that end a labelled name and are not in the common stop list. */
const NOT_NAME = set(`
  يا فندم كان كانت اللي انا أنا هو هي ده دي دا جاي جاية رايح بكلمك بكلم كلمتك كلمت مستني مستنية موجود موجودة بتاع بتاعة صاحب صاحبة جارك جارتك زبون زبونة عميل عميلة
  استلم استلمت دفع حول محول رد اسأل أسأل بسأل سألت حجزت مسافر مسافرة تعبان معاك معك جدا
`)

const typed = (ctx: Context, i: number): string => ctx.span(tok(ctx, i).a, tok(ctx, i).b).text

/**
 * Whether a word that folds to an ordinary word is a name here. `start`: where the name begins, when a label or «أنا»
 * says that one does; without it such a word counts only after a given name.
 */
const nameAllows = (ctx: Context, start = -1, labelled = false) => (word: string, i: number): boolean => {
  if (!NAME_OR_WORD.has(word)) return false
  const next = ctx.word(i + 1)
  if (AFTER_A_WORD.has(next)) return false
  const proof = NAME_OR_WORD.get(word) ?? null
  if (i !== start) {
    // «محمد خلف العدوي»: «خلف» and «إمام» after a given name are names, unless a landmark follows.
    if (!isGiven(ctx.word(i - 1)) && !NAME_PARTICLES.has(ctx.word(i - 1))) return false
    if (word === 'خلف' || word === 'امام') return next !== '' && !PLACE_NOUNS.has(next.replace(/^ال/, ''))
    // «أحمد على» with nothing after it can only be the name.
    return proof ? proof.test(typed(ctx, i)) || (word === 'علي' && next === '') : next === '' || isGiven(next)
  }
  if (next.startsWith('ال') && PLACE_NOUNS.has(next.slice(2))) return false
  if (proof?.test(typed(ctx, i))) return true
  // «الاسم خلف العتيبي»
  if (labelled && next.startsWith('ال') && next.length > 4 && !NOT_LANDMARK.has(next)) return true
  // «الاسم على حسن», «الاسم: صباح محمد»: written like the word, and followed by a name or by nothing.
  return next === '' ? word !== 'ولا' && word !== 'الا' : isGiven(next) && !NAME_OR_WORD.has(next)
}

/** The first word reads as a name only because of what stands around it, or an unknown word follows it. */
function doubtfulStart(ctx: Context, start: number): boolean {
  const word = ctx.word(start)
  if (!NAME_OR_WORD.has(word)) return false
  const next = ctx.word(start + 1)
  return !NAME_OR_WORD.get(word)?.test(typed(ctx, start)) || (next !== '' && !isGiven(next) && !NAME_PARTICLES.has(next))
}

/** «مدام سارة»: a title in front of a name says who is addressed or mentioned, not whose order it is. */
export function isTitled(ctx: Context, hit: TextHit): boolean {
  return hit.label !== null && NAME_TITLE.has(withoutAnd(ctx.word(ctx.tokenAt(hit.label[0])) || (ctx.tokens[ctx.tokenAt(hit.label[0])]?.text ?? '')))
}

const isGiven = (word: string): boolean => GIVEN_NAMES.has(word)

export function readNames(ctx: Context, isItem: (i: number) => boolean): TextHit[] {
  const out: TextHit[] = []
  let unread = false
  const stop = (word: string, i: number): boolean => phoneLetter(ctx, i) || NOT_NAME.has(word) || NOT_A_NAME.has(word) || /^(?:ابعت|ارسل|هات|وصل|كلم|اتصل)/.test(word) || NEGATION.has(word) || NUMBER_WORDS.has(word) || isItem(i)
  const stopUnlessName = (allow: (word: string, i: number) => boolean) => (word: string, i: number): boolean => stop(word, i) && !(NAME_OR_WORD.has(word) && !isItem(i) && allow(word, i))
  const add = (p: Phrase, conf: TextHit['conf'], reason: TextHit['reason'], rank: number, label: [number, number] | null): void => {
    const hit = textHit(ctx, p.a, p.b, conf, reason, rank, label)
    out.push({ ...hit, key: normalizeNameForMatch(hit.value) })
    ctx.take(label ? label[0] : p.a, p.b)
  }
  for (let i = 0; i < ctx.tokens.length; i++) {
    const raw = ctx.word(i)
    if (raw === '') continue
    const w = withoutAnd(raw)
    let k = i + 1
    let kind: 'label' | 'subject' | 'title' | 'speaker' | 'booked' | null = null
    // «اسم المرسل», «اسم صاحب الحساب»: a name, and not necessarily that of the person ordering.
    let another = NEGATION.has(ctx.before(i, 1)[0] ?? '')
    if (w === 'اسم' && NAME_OF.has(ctx.word(i + 1))) {
      kind = 'label'
      k = i + 2
      another ||= ctx.word(i + 1) === 'المرسل'
      if (ctx.word(i + 1) === 'صاحب') {
        k = i + 3
        another ||= !BOOKED.has(ctx.word(i + 2))
      }
    } else if (NAME_LABEL.has(w)) kind = 'label'
    else if (NAME_SUBJECT.has(w)) kind = 'subject'
    else if (NAME_TITLE.has(w)) kind = 'title'
    else if (SPEAKER.has(w)) {
      kind = 'speaker'
      if (ctx.word(k) === 'اسمي') {
        kind = 'label'
        k++
      }
    } else if (w === 'باسم') kind = 'booked'
    else if ((w === 'اوردر' || w === 'طلب') && lineStart(ctx, i) && isGiven(ctx.word(k)) && [1, 2].some((n) => ctx.free(k + n)?.text === ':')) kind = 'speaker'
    if (kind === null) continue
    if (kind === 'subject' && /^(?:ال)?(?:اول|تاني|ثاني|تالت|ثالث)$/.test(ctx.word(k))) k++
    if (kind === 'label' && FULL.has(ctx.word(k))) k++
    const gap = afterLabel(ctx, k, kind === 'label')
    if (kind === 'subject' && !gap.marked) continue
    if (NAME_TITLE.has(ctx.word(gap.next)) && kind !== 'speaker') gap.next++
    // «الاسم على الأوردر: سارة»
    if (kind === 'label' && ctx.word(gap.next) === 'علي' && AFTER_A_WORD.has(ctx.word(gap.next + 1))) {
      gap.next += 2
      another = true
    }
    const start = afterLabel(ctx, gap.next, false).next
    const label: [number, number] = [tok(ctx, i).a, tok(ctx, start - 1).b]
    const allow = nameAllows(ctx, start, kind === 'label' || kind === 'subject')
    const p = phraseFrom(ctx, start, 6, stopUnlessName(allow), allow)
    if (!p) {
      if (kind === 'label') unread = true
      continue
    }
    const plain = nameLike(p.words)
    const known = isGiven(p.words[0] as string) && (!NAME_OR_WORD.has(p.words[0] as string) || allow(p.words[0] as string, start))
    if (kind === 'label' || kind === 'subject') {
      // A label with nothing else on its line leaves no doubt; inside a sentence the end of the name is a guess.
      const end = ctx.tokens[p.next]
      const alone = !end || end.kind === 'nl' || end.kind === 'punct'
      // «سارة سمير الكود ٣٠»: the last word may be the label of that number.
      const tail = ctx.free(p.next)
      const labelled = p.words.length > 1 && tail?.kind === 'num' && !isGiven(p.words[p.words.length - 1] as string)
      const sure = p.closed && !labelled && !another && !doubtfulStart(ctx, start) && p.words.length <= 5 && (plain || (gap.marked && alone && !unknownLatin(ctx, p)))
      add(p, sure ? 'certain' : 'likely', sure ? 'labelled' : 'open-ended', 3, label)
    } else if (kind === 'title') {
      const cut = plain || (p.closed && p.words.length <= 4) ? p : knownPart(ctx, start, p)
      // «أستاذ كريم، …», «يا أستاذ كريم», «مساء الخير أستاذ كريم»: the person written to.
      const after = ctx.tokens[p.next]
      const addressed = /^(?:يا|مرحبا|اهلا|هلا|الخير|النور|عليكم|شكرا|حضره)$/.test(ctx.before(i, 1)[0] ?? '') || (lineStart(ctx, i) && (after?.text === ',' || after?.text === '?' || /^(?:مساء|صباح|لو|ممكن|عايز|عايزه|ابي|ابغي)/.test(ctx.word(p.next)) || after?.text === 'مسا'))
      if (addressed) continue
      if (cut && known) add(cut, 'likely', plain ? 'known-name' : 'open-ended', 1, label)
    } else if (kind === 'speaker') {
      const cut = knownPart(ctx, start, p)
      if (known && cut) add(cut, 'likely', 'known-name', 2, label)
      // «أنا شيهانة عادل», «معك شيهانة بارودي»: a first name nobody listed.
      else if (!known && p.closed && p.words.length === 2 && !(p.words[0] as string).startsWith('ال') && (isGiven(p.words[1] as string) || (/^مع/.test(w) && lineStart(ctx, i)))) add(p, 'likely', 'open-ended', 2, label)
    } else {
      // «باسم يوسف» is «in the name of Youssef» or a person called Basem.
      const booked = BOOKED.has(ctx.before(i, 1)[0] ?? '')
      const cut = plain ? p : knownPart(ctx, start, p)
      if (booked && cut) add(cut, plain && p.closed && !another && !doubtfulStart(ctx, start) ? 'certain' : 'likely', plain ? 'labelled' : 'open-ended', 3, label)
      // «الأوردر باسم شيهانة بارودي»: a clear label, and a name nobody listed.
      else if (booked && !known && p.closed && p.words.length <= 4) add(p, 'likely', 'open-ended', 3, label)
      else if (known && cut) {
        if (lineStart(ctx, i)) {
          const whole = textHit(ctx, tok(ctx, i).a, cut.b, 'unsure', 'could-be-a-word', 1, null)
          const rest = textHit(ctx, cut.a, cut.b, 'unsure', 'could-be-a-word', 1, null)
          out.push({ ...whole, alts: [{ value: rest.value, key: rest.key, a: rest.a, b: rest.b, reason: 'could-be-a-word' }] })
          ctx.take(whole.a, whole.b)
        } else add(cut, 'likely', 'known-name', 2, label)
      }
    }
  }
  // «الاسم …» was there and could not be read: another name in the message is not known to be the one meant.
  if (unread) for (const h of out) if (h.conf === 'certain') Object.assign(h, { conf: 'likely', reason: 'known-name' })
  return out
}

/** «name: call me later»: lower-case Latin words that are not known names are more likely a sentence. */
function unknownLatin(ctx: Context, p: Phrase): boolean {
  return p.words.some((w) => /^[a-z]/.test(w) && !isGiven(w)) && !/^[^a-z]*[A-Z]/.test(ctx.span(p.a, p.b).text)
}

/** Every word is a known name, a particle or starts with «ال»: nothing here looks like the rest of a sentence. */
function nameLike(words: readonly string[]): boolean {
  return words.every((w, i) => isGiven(w) || (i === 0 && words.length > 1 && /^[دما]$/.test(w)) || NAME_PARTICLES.has(w) || (i > 0 && w.startsWith('ال') && w.length > 3))
}

/** The leading words that pass {@link nameLike}, plus a last unknown word when the phrase ends right after it («عمر شاهين»). */
function knownPart(ctx: Context, i: number, p: Phrase): Phrase | null {
  let n = 0
  while (n < p.words.length && nameLike(p.words.slice(0, n + 1))) n++
  if (n > 0 && p.closed && n === p.words.length - 1) n++
  if (n === 0) return null
  return { ...p, words: p.words.slice(0, n), b: tok(ctx, i + n - 1).b, next: i + n }
}

/** «منى سعيد ت: 010…», «احمد حسن ت 010…»: the «ت» of «تليفون», and no part of the name. */
function phoneLetter(ctx: Context, i: number): boolean {
  const next = ctx.tokens[i + 1]
  return /^[تمج]$/.test(ctx.word(i)) && (next?.kind === 'num' || (next?.kind === 'punct' && /^[:/.+-]$/.test(next.text) && ctx.tokens[i + 2]?.kind === 'num'))
}

/** A line that is only a name: common in messages sent as name, address and phone on separate lines. */
export function readLoneNames(ctx: Context, isItem: (i: number) => boolean): TextHit[] {
  const out: TextHit[] = []
  for (let i = 0; i < ctx.tokens.length; i++) {
    if (ctx.free(i)?.kind !== 'word') continue
    // «عايز ٢ برجر. منى سعيد»: a sentence that is only a name, by the same rule and with every word known.
    const inLine = !lineStart(ctx, i)
    if (inLine && !(ctx.tokens[i - 1]?.kind === 'punct' && /^[.!]$/.test(ctx.tokens[i - 1]?.text ?? '') && !(ctx.tokens[i]?.glued && ctx.tokens[i - 1]?.glued))) continue
    // Alone on a line «علي حسن» is a name when it is spelled as one; «هنا» and «صباح» are not enough.
    const collides = NAME_OR_WORD.has(ctx.word(i))
    if (collides && !NAME_OR_WORD.get(ctx.word(i))?.test(typed(ctx, i))) continue
    const allow = nameAllows(ctx, collides ? i : -1)
    const p = phraseFrom(ctx, i, 5, (w, k) => phoneLetter(ctx, k) || NEGATION.has(w) || NOT_NAME.has(w) || (NUMBER_WORDS.has(w) && !allow(w, k)) || isItem(k), allow)
    if (!p) continue
    let end = p.next
    while (ctx.free(end)?.kind === 'punct') end++
    if (phoneLetter(ctx, end)) while (end < ctx.tokens.length && !ctx.taken[end]) end++
    if (inLine && (p.words.length < 2 || !nameLike(p.words))) continue
    const closed = p.closed && ((inLine && /^[.!]$/.test(ctx.tokens[p.next]?.text ?? '')) || end >= ctx.tokens.length || ctx.tokens[end]?.kind === 'nl' || ctx.taken[end] === 1)
    if (!closed || !isGiven(p.words[0] as string) || p.words.length > 5) continue
    const hit = textHit(ctx, p.a, p.b, p.words.length >= 2 ? 'likely' : 'unsure', 'name-alone-on-line', 1, null)
    out.push({ ...hit, key: normalizeNameForMatch(hit.value) })
    ctx.take(p.a, p.b)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------- address

const ORDINALS = new Map<string, number>()
for (const [n, words] of [[1, 'اول الاول اولى'], [2, 'تاني ثاني'], [3, 'تالت ثالث'], [4, 'رابع'], [5, 'خامس'], [6, 'سادس سادت'], [7, 'سابع'], [8, 'تامن ثامن'], [9, 'تاسع'], [10, 'عاشر'], [1, '1st first'], [2, 'second nd'], [3, 'third'], [4, 'fourth'], [5, 'fifth']] as const) {
  for (const w of set(words)) {
    ORDINALS.set(w, n)
    if (!w.startsWith('ال')) ORDINALS.set(`ال${w}`, n)
  }
}
const FLOOR = set('الدور دور الطابق طابق floor')
const APARTMENT = set('شقة الشقة apt apartment flat')
const BUILDING = set('عمارة العمارة عمار مبنى المبنى بناية البناية برج البرج فيلا الفيلا بيت منزل building bldg villa')
const NAMED_BUILDING = set('برج البرج عمارة العمارة مبنى المبنى')
const STREET = set('شارع الشارع طريق الطريق')
const NUMBER_OF = set('رقم no number num')
/** «شارع الملك فيصل», «شارع الشهيد أحمد», «طريق مطار القاهرة»: the word after these belongs to the street. */
const OPENS_A_NAME = set('الملك الملكة الأمير الأميرة الشيخ الشيخة الشهيد الشهيدة الرئيس الزعيم الإمام السلطان الخليفة القائد اللواء العميد المشير الفريق الدكتور دكتور المهندس الأستاذ الحاج سيدي ابو ابي ابن بن ام عبد جمال')
/** «شارع النور البيت الأصفر»: the building begins here. */
const BUILDING_BEGINS = set('البيت العمارة البرج الفيلا المبنى البناية المدخل الباب البوابة المحل الشقة الناحية الناصية الجهة الجهه الاتجاه الدور')
/** What describes the building or its door, and does not agree with «شارع»; and what could be said of either. */
const HER_LOOK = set('البيضا البيضاء الحمرا الحمراء الزرقا الزرقاء الخضرا الخضراء الصفرا الصفراء السودا السوداء الجديدة القديمة الكبيرة الصغيرة العالية التانية الاولى الاخيرة')
const ANY_LOOK = set('الابيض الاحمر الازرق الاخضر الاصفر الاسود البني البيج الرمادي الجديد القديم الكبير الصغير العالي الاول التاني الاخير الخلفي الامامي الجانبي')
/** Streets known by one word, so that a place after them is the place. */
const WHOLE_STREET = set('النصر التحرير الثورة الجمهورية الجلاء الوحدة الهرم النيل البحر الجامعة المحطة الجيش الحرية السلام الاستقلال الكورنيش التسعين التحلية العليا')
const BUSINESS_ADDRESS = /^[وبل]?(?:ال)?(?:محل|فرع|متجر|شرك[هت]|معرض|مخزن)(?:ك|كم|كو|كوا|هم|نا)?$/

/**
 * What the clause around a place or a street says against it. «مش هقدر أستلم في القاهرة»: the denial can stand far
 * from the place, so the whole clause is read, up to a mark, «بس» or an instruction («ابعتوه»).
 */
function standing(ctx: Context, from: number, next: number): { refused: boolean; asked: boolean } {
  const back = clauseBefore(ctx, from)
  const denies = (w: string): boolean => NEGATION.has(w) || w === 'لا' || w === 'ما' || NO_LONGER.has(w) || /^م(?:ا)?[تيبن]\p{L}{3,}ش$/u.test(w)
  const moved = back.some((w, k) => (/^(?:كنت|كنا|كان)$/.test(w) && /^(?:ساكن|ساكنه|ساكنين|عايش|عايشه|في|بيتي|عنواني|العنوان)$/.test(back[k - 1] ?? '')) || (/^و?(?:نقلت|عزلت|نقلنا|عزلنا|سبت|سبنا)$/.test(w) && (back[0] === 'من' || (k === 0 && /سب/.test(w)))))
  // «كنت ساكن في القاهرة ونقلت الجيزة»
  const arrived = /^و?(?:نقلت|نقلنا|عزلت|عزلنا)$/.test(back[0] ?? '')
  const after = ctx.closeAfter(next, 3)
  // «القاهرة مش هينفع», and not «القاهرة مش الجيزة».
  const at = after.findIndex((w) => w === 'مش' || w === 'مو')
  const denied = after.some((w) => NO_LONGER.has(w) || w === 'بلاش' || w === 'غلط' || w === 'اتغير' || w === 'لا') || (at === 0 && /^(?:هينفع|هتنفع|ينفع|نافع|عايز|عايزه|هقدر|عنواني|مكاني)$/.test(after[1] ?? ''))
  return { refused: back.some(denies) || (moved && !arrived) || denied, asked: back.some((w) => ASKS_DELIVERY.test(w)) || endsAsQuestion(ctx, next) }
}

const RELATION = set('جنب بجانب بجوار قدام أمام خلف ورا وراء قصاد مقابل قبال جمب بعد قبل')

/** «الشارع اللي بعد شارع الورد», «عنواني القديم ٥ شارع الورد» */
const NOT_THIS_ONE = set('بعد قبل بين ناصية تقاطع القديم')

/** Somebody or something else that a floor, a flat or a street can be told of: a neighbour, the lift, the driver, the shop. */
const NOT_THE_HOME = /^[وفب]?(?:ال)?(?:جاري|جارتي|جارنا|جيران|جيراني|جيرانا|اسانسير|مصعد|سلم|سباك|كهربايي|حادثه|حريق|تسريب|ماسوره|عطل|عطلان|عطلانه|واقف|واقفه|وقف|اتسلم|اتسلمت|سلمه|سلموه|سلمتوه|طلع|طلعوا|راح|راحوا|نزل|انتوا|انتو|انتم|عندكم|عندكو|عندهم|عنده|عندها|بتاعكم|بتاعكو|مكتبكم|عيادتكم|عياده)$/
/** What is said after a floor when the sentence is about the floor itself: «الدور التالت عندنا بيترمم». */
const SAID_OF_IT = /^(?:ب[تينا]\p{L}{3,}|ات\p{L}{3,}|كان\p{L}{0,2}|عند(?:ي|نا|كم|كو|هم|ه|ها)|فيه|فيها|عطلان\p{L}*|واقف\p{L}*|مقفول\p{L}*|فاضي\p{L}*|محروق|للايجار|للبيع|غلط)$/u
const USED_AS = /^(?:ال)?(?:محل|عياده|مكتب|شركه|مخزن|جيم|معرض|صيدليه|كافيه)$/
/** «التوصيل للدور ٧», «انا في الدور ٦», «ابعتوه شقة ٥»: the writer's own. */
const MY_PLACE = /^[وف]?(?:انا|احنا|نحن|ساكن|ساكنه|ساكنين|مقيم|مقيمه|بيتي|بيتنا|شقتي|شقتنا|عمارتي|عمارتنا|ابعت\p{L}*|ابعث\p{L}*|ارسل\p{L}*|وصلو\p{L}*|وصله|وصلها|توصل\p{L}*|يوصل\p{L}*|هات\p{L}*|جيب\p{L}*|طلعوه|طلعوها|استلم|هستلم|الاستلام|التسليم)$/u
const RELATIVE_OF_MINE = set('أخويا اخوي أختي جوزي زوجي مراتي زوجتي ابني بنتي والدي والدتي ماما بابا صاحبي صاحبتي زميلي زميلتي')
const ADDRESS_WORD = /^[وبل]?(?:ال|لل)?(?:دور|طابق|شقه|عماره|مبني|بنايه|برج|فيلا|بيت|منزل|شارع|طريق|حي|منطقه|مدينه|محافظه|ميدان|رقم|كومباوند|مجمع|قطعه|بلوك|عنوان|توصيل)$/

export interface AddressHits {
  street: TextHit[]
  building: TextHit[]
  floor: TextHit[]
  apartment: TextHit[]
  landmark: TextHit[]
  place: TextHit[]
}

export function readAddress(ctx: Context, isItem: (i: number) => boolean, places: PlaceIndex): AddressHits {
  const out: AddressHits = { street: [], building: [], floor: [], apartment: [], landmark: [], place: [] }
  const scanner = new Scanner(ctx.folded, ctx.tokens, ctx.units)

  /**
   * Whose floor, flat or street it is, by the nearest word before it in its clause that says so: a word of delivering or
   * living, or somebody or something else. With neither, a word that belongs to no address leaves it open.
   */
  const ownerOf = (from: number, next: number): 'said' | 'mine' | 'other' | 'open' => {
    const said = ctx.tokens[next]
    if (said?.kind === 'word' && (SAID_OF_IT.test(said.text) || (USED_AS.test(said.text) && ctx.tokens[next + 1]?.kind !== 'num'))) return 'other'
    let open = false
    let kin = false
    for (let k = from - 1; k >= Math.max(0, from - 24); k--) {
      const t = ctx.tokens[k] as { kind: string; text: string }
      if (t.kind === 'nl' || ctx.taken[k] === 2 || (t.kind === 'punct' && /^[,;.?!]$/.test(t.text))) break
      if (t.kind === 'num' && t.text.length > 6) break
      if (t.kind !== 'word') continue
      const w = t.text
      if (DELIVER_TO.has(withoutAnd(w)) || MY_PLACE.test(w)) return kin ? 'open' : 'said'
      // «ابعتوه على عنوان اختي»: hers, and where the order goes.
      if (RELATIVE_OF_MINE.has(w)) kin = true
      // «جنب المحل»: a landmark.
      if (RELATION.has(ctx.tokens[k - 1]?.text ?? '')) continue
      if (NOT_THE_HOME.test(w) || (SOMEONE_ELSE.has(w) && !kin) || BUSINESS_ADDRESS.test(w)) return 'other'
      if (!ctx.taken[k] && !isStop(w) && !ADDRESS_WORD.test(w) && !SMALL.has(withoutAnd(w)) && !COUNTED.has(w) && !GIVEN_NAMES.has(w) && !HER_LOOK.has(w) && !ANY_LOOK.has(w) && !PLACE_NOUNS.has(w.replace(/^ال/, '')) && !RELATION.has(w) && !NUMBER_WORDS.has(w) && !ORDINALS.has(w) && !isItem(k) && places.at(ctx, k) === null) open = true
    }
    return kin ? 'other' : open ? 'open' : 'mine'
  }
  /** «ورا بنزينة شارع النصر», «قصاد مدرسة النور عمارة ٥»: the relation reaches over the noun it stands before. */
  const besideNoun = (from: number): boolean => {
    let noun = false
    for (let k = from - 1; k >= Math.max(0, from - 7); k--) {
      const t = ctx.tokens[k] as { kind: string; text: string }
      // «جنب جامع النور شارع ٩ عمارة ٣»
      if (t.kind === 'num' && ctx.taken[k] === 1 && t.text.length < 5) continue
      if (t.kind !== 'word' || ctx.taken[k] === 2) return false
      if (RELATION.has(t.text)) return noun
      noun = PLACE_NOUNS.has(t.text.replace(/^ال/, ''))
    }
    return false
  }

  const put = (kind: Exclude<TextKind, 'name' | 'note' | 'iban'>, value: string, a: number, b: number, conf: TextHit['conf'], reason: TextHit['reason'], label: [number, number] | null): void => {
    const hit: TextHit = { value, key: value.replace(/\s/g, ''), a, b, conf, reason, rank: 1, label, alts: [] }
    let from = ctx.tokenAt(label ? Math.min(label[0], a) : a)
    // «عنواني القديم ٥ شارع الورد»: what is said before the number is said of the street too.
    if (kind === 'street' && ctx.tokens[from - 1]?.kind === 'num') from--
    const prev = ctx.closeBefore(from, 1)[0] ?? ''
    if (prev === 'القديم') hit.rank = 0
    // «قدام عمارة ١٢»: somebody else's building.
    if (kind !== 'landmark' && (RELATION.has(prev) || NOT_THIS_ONE.has(prev)) && conf === 'certain') {
      hit.conf = 'likely'
      hit.reason = 'beside-it'
    }
    if ((kind === 'street' || kind === 'building') && hit.conf === 'certain' && besideNoun(from)) Object.assign(hit, { conf: 'likely', reason: 'beside-it' })
    if (NEGATION.has(prev)) {
      ctx.reject(kind, 'negated', a, b)
      ctx.take(label ? Math.min(label[0], a) : a, b)
      return
    }
    if ((kind === 'street' || kind === 'building' || kind === 'landmark') && hit.conf === 'certain') {
      const { refused, asked } = standing(ctx, from, ctx.tokenAt(b))
      const business = clauseBefore(ctx, from).some((w, k, all) => BUSINESS_ADDRESS.test(w) && !RELATION.has(all[k + 1] ?? ''))
      if (refused) Object.assign(hit, { conf: 'unsure', reason: 'ruled-out', rank: 0 })
      else if (business) Object.assign(hit, { conf: 'likely', reason: 'other-address' })
      else if (asked) Object.assign(hit, { conf: 'likely', reason: 'asked' })
    }
    const owner = kind === 'landmark' ? 'mine' : ownerOf(from, ctx.tokenAt(Math.max(b, label ? label[1] : b)))
    if (owner === 'other') Object.assign(hit, { conf: 'unsure', reason: 'other-address', rank: 0 })
    // «الدور الأول محل، واحنا الدور التالت»
    else if (owner === 'said' && hit.rank === 1 && kind !== 'street') hit.rank = 2
    else if (owner === 'open' && hit.conf === 'certain') Object.assign(hit, { conf: 'likely', reason: 'open-ended' })
    // «الدور ٣ أو ٤»
    const next = ctx.tokenAt(b)
    const other = OR_WORDS.has(ctx.word(next)) ? (ORDINALS.get(ctx.word(next + 1))?.toString() ?? numberAt(next + 1)?.value) : undefined
    if (other !== undefined) {
      const at = tok(ctx, next + 1)
      hit.conf = 'unsure'
      hit.reason = 'several-values'
      hit.alts.push({ value: other, key: other, a: at.a, b: at.b, reason: 'several-values' })
      ctx.take(at.a, at.b)
    }
    // «شقة ٥ و٦», «الدور ٣-٤»: more than one, unless the second number counts something («شقة ٥ و٢ بيتزا»).
    const joint = ctx.free(next)
    const second = ctx.free(next + 1)
    if (label && /^\d/.test(value) && (joint?.text === 'و' || joint?.text === '-') && (second?.kind === 'num' || second?.text === 'نص') && (ctx.free(next + 2)?.kind !== 'word' || isStop(ctx.word(next + 2)))) {
      hit.conf = 'unsure'
      hit.reason = 'several-values'
    }
    out[kind].push(hit)
    ctx.take(label ? Math.min(label[0], a) : a, Math.max(b, label ? label[1] : b))
  }

  /** «١٢», «٦ب», «٥ أ», «خمستاشر». */
  const numberAt = (i: number): { value: string; a: number; b: number; next: number } | null => {
    let k = i
    if (ctx.word(k) === 'ال' && ctx.free(k + 1)?.glued) k++
    const t = ctx.free(k)
    if (!t) return null
    if (t.kind === 'num') {
      if (!/^\d{1,5}$/.test(t.text) || COUNTED.has(ctx.word(k + 1))) return null
      const letter = ctx.free(k + 1)
      // «عمارة ٨ د ٣»: that «د» is the floor.
      const isLetter = letter?.kind === 'word' && /^[ابجده]$|^[a-d]$/.test(letter.text) && ctx.free(k + 2)?.kind !== 'num' && !(ctx.free(k + 2)?.glued && ctx.free(k + 2)?.kind === 'word')
      const end = isLetter ? k + 1 : k
      const shown = stripBidiControls(ctx.span(t.a, tok(ctx, end).b).text).text
      return { value: normalizeDigits(shown).text, a: t.a, b: tok(ctx, end).b, next: end + 1 }
    }
    const n = t.kind === 'word' ? scanner.number(k) : null
    const v = n?.values[0]
    if (!n || n.values.length !== 1 || !v || v.d !== 1n || n.fraction || v.n > 9999n) return null
    return { value: v.n.toString(), a: t.a, b: tok(ctx, n.next - 1).b, next: n.next }
  }
  const skipMarks = (i: number): number => {
    let k = i
    if (NUMBER_OF.has(ctx.word(k))) k++
    k = afterLabel(ctx, k, false).next
    if (NUMBER_OF.has(ctx.word(k))) k++
    return k
  }
  const labelFrom = (i: number): number => (NUMBER_OF.has(withoutAnd(ctx.word(i - 1))) ? tok(ctx, i - 1).a : tok(ctx, i).a)
  const solid = (p: Phrase): boolean => p.closed && p.words.every((w, i) => w.startsWith('ال') || (i === 0 && (/^\d/.test(w) || PLACE_NOUNS.has(w))) || GIVEN_NAMES.has(w) || NAME_PARTICLES.has(w) || /^[a-z]+$/.test(w))

  for (let i = 0; i < ctx.tokens.length; i++) {
    const raw = ctx.word(i)
    if (raw === '') continue
    // «للدور ٧», «لشقة ٥»
    const w = withoutAnd(raw).replace(/^[بل](?=(?:ال)?(?:دور|طابق|شقه|عماره)$)|^لل(?=(?:دور|طابق|شقه|عماره)$)/, '')

    if (FLOOR.has(w)) {
      const k = skipMarks(i + 1)
      const label: [number, number] = [labelFrom(i), k > i + 1 ? tok(ctx, k - 1).b : tok(ctx, i).b]
      const word = ctx.word(k)
      const ordinal = ORDINALS.get(word)
      if (word === 'الارضي' || word === 'ارضي' || word === 'ground') put('floor', 'ground', tok(ctx, k).a, tok(ctx, k).b, 'certain', 'labelled', label)
      else if (word === 'الاخير') put('floor', 'last', tok(ctx, k).a, tok(ctx, k).b, 'certain', 'labelled', label)
      else if (ordinal !== undefined || word === 'الحادي') {
        const ten = ctx.word(k + 1) === 'عشر'
        const n = (ordinal ?? 1) + (ten ? 10 : 0)
        put('floor', String(n), tok(ctx, k).a, tok(ctx, ten ? k + 1 : k).b, 'certain', 'labelled', label)
      } else {
        const n = numberAt(k)
        if (n && Number.parseInt(n.value, 10) <= 200) put('floor', n.value, n.a, n.b, 'certain', 'labelled', label)
        else {
          // «تالت دور», «3rd floor»
          const before = ORDINALS.get(ctx.word(i - 1))
          if (before !== undefined) {
            const digit = ctx.free(i - 2)
            const latin = /^(?:st|nd|rd|th)$/.test(ctx.word(i - 1))
            if (!latin) put('floor', String(before), tok(ctx, i - 1).a, tok(ctx, i - 1).b, 'likely', 'labelled', [tok(ctx, i).a, tok(ctx, i).b])
            else if (digit?.kind === 'num') put('floor', digit.text, digit.a, digit.b, 'certain', 'labelled', [tok(ctx, i).a, tok(ctx, i).b])
          } else if (/^(?:st|nd|rd|th)$/.test(ctx.word(i - 1)) && ctx.free(i - 2)?.kind === 'num') {
            const digit = ctx.free(i - 2) as { a: number; b: number; text: string }
            put('floor', digit.text, digit.a, digit.b, 'certain', 'labelled', [tok(ctx, i).a, tok(ctx, i).b])
          }
        }
      }
      continue
    }

    // «د ٣ ش ١٢»: floor and flat in one letter each.
    if ((w === 'د' || (w === 'ش' && out.floor.length > 0)) && ctx.free(i + 1)?.kind === 'num') {
      const n = numberAt(i + 1)
      if (n) put(w === 'د' ? 'floor' : 'apartment', n.value, n.a, n.b, 'likely', 'could-be-a-word', [tok(ctx, i).a, n.a])
      continue
    }

    if (APARTMENT.has(w)) {
      const n = numberAt(skipMarks(i + 1))
      if (n) put('apartment', n.value, n.a, n.b, 'certain', 'labelled', [labelFrom(i), n.a])
      continue
    }

    if (BUILDING.has(w)) {
      const k = skipMarks(i + 1)
      const n = numberAt(k)
      if (n && !ctx.units.has(ctx.word(n.next))) {
        put('building', n.value, n.a, n.b, 'certain', 'labelled', [labelFrom(i), n.a])
        continue
      }
      if (NAMED_BUILDING.has(w)) {
        const p = phraseFrom(ctx, k, 2, (_, at) => isItem(at) || places.at(ctx, at) !== null)
        if (p) put('building', textHit(ctx, p.a, p.b, 'likely', 'labelled', 1, null).value, p.a, p.b, 'likely', 'labelled', [labelFrom(i), p.a])
      }
      continue
    }

    const short = w === 'ش' && (ctx.free(i + 1)?.kind === 'word' || ctx.free(i + 1)?.text === '.')
    if (STREET.has(w) || short) {
      const k = skipMarks(i + 1)
      const first = ctx.free(k)
      let p: Phrase | null = null
      let also: Phrase | null = null
      let cut = false
      if (QUESTION_WORD.has(ctx.word(k))) continue
      if (first?.kind === 'num' && COUNTED.has(ctx.word(k + 1))) continue
      if (first?.kind === 'num' && /^\d{1,4}$/.test(first.text)) {
        // «شارع ٩», «شارع 26 يوليو»
        const rest = phraseFrom(ctx, k + 1, 1, (_, at) => isItem(at) || places.at(ctx, at) !== null || ctx.units.has(ctx.word(at)))
        p = rest && !BUILDING.has(rest.words[0] as string) ? { ...rest, a: first.a, closed: false } : { a: first.a, b: first.b, next: k + 1, words: [first.text], closed: true }
      } else {
        // «قناة السويس» is one name; «النصر القاهرة» is a street and its city.
        const head = ctx.word(k)
        const construct = head !== '' && !head.startsWith('ال') && !GIVEN_NAMES.has(head) && places.at(ctx, k) === null
        const joined = (at: number): boolean => at === k + 1 && (construct || OPENS_A_NAME.has(head))
        const names = nameAllows(ctx, k)
        const inName = (word: string, at: number): boolean => opens(k)(word, at) || names(word, at) || (at === k && (word === 'ابي' || word === 'باسم' || word === 'صباح'))
        // «شارع النصر مسجد الرحمة», «شارع البحر أول ناصية»: a landmark or a direction is not part of the name.
        const beyond = (word: string, at: number): boolean => at > k && (BUILDING_BEGINS.has(word) || (HER_LOOK.has(word) && !joined(at)) || (/^(?:اول|اخر|نهايه|بدايه|ناصيه|تقاطع|علي ناصيه|داخل|ورا|يمين|شمال|علي)$/.test(word) && !names(word, at)) || (PLACE_NOUNS.has(word.replace(/^ال/, '')) && !joined(at)))
        const read = (whole: boolean): Phrase | null => phraseFrom(ctx, k, 4, (word, at) => beyond(word, at) || (at > k && (isItem(at) || (places.at(ctx, at) !== null && !joined(at) && !whole))) || ctx.units.has(word) || word === 'واحد', inName)
        p = read(false)
        // «شارع أحمد فيصل», «طريق القاهرة الإسكندرية», «شارع الورود القاهرة»: does the place word belong to the street?
        const stop = p ? places.at(ctx, p.next) : null
        if (p && stop && ctx.tokens[p.next]?.kind === 'word' && ctx.tokens[p.next - 1]?.kind === 'word') {
          const last = ctx.word(p.next - 1)
          const long = read(true)
          const partOfIt = isGiven(ctx.word(p.next)) || (places.at(ctx, p.next - 1) !== null && !joined(p.next - 1))
          if (long && !(p.words.length === 1 && WHOLE_STREET.has(last) && !partOfIt)) {
            cut = true
            also = partOfIt ? p : long
            if (partOfIt) p = long
          }
        }
        // «شارع السكر البني» with «سكر» in the catalogue.
        if (p && (isItem(p.next) || (beyond(ctx.word(p.next), p.next) && !BUILDING_BEGINS.has(ctx.word(p.next))))) cut = true
        // «شارع البحر الجديد», «شارع النصر الكيت كات»: part of the name, or said of what stands on it.
        if (p && p.words.length > 1 && (p.words.some((w, n) => n > 0 && ANY_LOOK.has(w)) || p.words.some((w, n) => n > 0 && w.startsWith('ال') && !isGiven(w) && !(p as Phrase).words.slice(0, n).some((v) => isGiven(v) || OPENS_A_NAME.has(v) || !v.startsWith('ال'))))) cut = true
        // «شارع محمد علي الناصية»: the name, or «على» typed with a «ي».
        if (p && p.words.some((w, n) => n > 0 && NAME_OR_WORD.has(w) && n < (p as Phrase).words.length - 1)) cut = true
      }
      const number = i > 0 ? numberBefore(ctx, scanner, i) : null
      // «متفرع من شارع النصر»: the street it leads off, not the address.
      const branch = ctx.closeBefore(i, 2).some((w) => /^(?:ال)?متفرع/.test(w))
      if (p) {
        // «أنا على الطريق الصحراوي» is on the road, not at an address.
        const onTheRoad = /طريق/.test(w) && ctx.before(i, 1)[0] === 'علي'
        const good = solid(p) && !short && !cut && !onTheRoad
        // Past the first word, an unknown word may already be the rest of the sentence.
        put('street', textHit(ctx, p.a, p.b, 'likely', 'labelled', 1, null).value, p.a, p.b, good && !branch ? 'certain' : 'likely', good && !branch ? 'labelled' : short ? 'could-be-a-word' : also ? 'street-or-place' : 'open-ended', [tok(ctx, i).a, p.a])
        if (also) {
          const other = textHit(ctx, also.a, also.b, 'likely', 'street-or-place', 1, null)
          out.street[out.street.length - 1]?.alts.push({ value: other.value, key: other.key.replace(/\s/g, ''), a: other.a, b: other.b, reason: 'street-or-place' })
        }
        const mark = PLACE_NOUNS.has(ctx.word(p.next)) ? phraseFrom(ctx, p.next, 3, (_, at) => at > (p as Phrase).next && (isItem(at) || places.at(ctx, at) !== null), opens(p.next)) : null
        if (mark && mark.words.length > 1) put('landmark', textHit(ctx, mark.a, mark.b, 'likely', 'open-ended', 1, null).value, mark.a, mark.b, 'likely', 'open-ended', null)
        // «الكيلو ٢١ طريق إسكندرية» is a milestone.
        if (number && !/^(?:ال)?كيلو$|^(?:ال)?كم$/.test(ctx.closeBefore(ctx.tokenAt(number.a), 1)[0] ?? '')) put('building', number.value, number.a, number.b, number.digits ? 'certain' : 'likely', 'number-before-street', null)
      }
      continue
    }
    if (w === 'st' || w === 'street' || w === 'road' || w === 'rd') {
      let k = i - 1
      while (k >= 0 && i - k <= 3 && /^[a-z]+$/.test(ctx.word(k)) && !isStop(ctx.word(k))) k--
      if (k + 1 < i) {
        const a = tok(ctx, k + 1).a
        const b = tok(ctx, i - 1).b
        put('street', ctx.span(a, b).text, a, b, 'likely', 'labelled', [tok(ctx, i).a, tok(ctx, i).b])
        const n = ctx.free(k)
        if (n?.kind === 'num' && /^\d{1,5}$/.test(n.text)) put('building', n.text, n.a, n.b, 'certain', 'number-before-street', null)
      }
      continue
    }

    if (RELATION.has(w)) {
      // «إمام» and «خلف» are also names: the word after must be a place.
      if (/إ/.test(ctx.span(tok(ctx, i).a, tok(ctx, i).b).text)) continue
      let k = i + 1
      if (ctx.word(k) === 'من') k++
      const head = ctx.word(k)
      const noun = PLACE_NOUNS.has(head) || PLACE_NOUNS.has(head.replace(/^ال/, ''))
      if (NOT_LANDMARK.has(head) || !(noun || head.startsWith('ال'))) continue
      if (/^(?:خلف|امام|مقابل|بعد|قبل)$/.test(w) && !noun) continue
      const p = phraseFrom(ctx, k, 4, (word, at) => (at > k && (isItem(at) || (places.at(ctx, at) !== null && ctx.tokens[at - 1]?.kind !== 'word'))) || (at > k && (NUMBER_WORDS.has(word) || (ORDINALS.has(word) && !word.startsWith('ال')))), opens(k))
      if (p) {
        // «قدام مسجد»: which one is not said.
        const good = solid(p) && noun && (p.words.length > 1 || head.startsWith('ال'))
        // «ورا بنزينة شارع النصر»: which one it is, is told by the street after it.
        const street = p.words.length === 1 && !head.startsWith('ال') && STREET.has(ctx.word(p.next)) ? phraseFrom(ctx, p.next + 1, 3, (_, at) => isItem(at)) : null
        if (street) {
          const hit = textHit(ctx, p.a, street.b, 'likely', 'open-ended', 1, [tok(ctx, i).a, p.a])
          out.landmark.push({ ...hit, key: hit.value.replace(/\s/g, '') })
          ctx.take(p.a, p.b)
        } else put('landmark', textHit(ctx, p.a, p.b, 'likely', 'labelled', 1, null).value, p.a, p.b, good ? 'certain' : 'likely', good ? 'labelled' : 'open-ended', [tok(ctx, i).a, p.a])
      }
    }
  }

  /** «شارع المدينة المنورة», «مقابل برج المملكة»: a cue word right after the label is part of the name. */
  function opens(k: number) {
    return (word: string, at: number): boolean => at === k && (word === 'المدينه' || word === 'برج' || word === 'بيت')
  }

  const lines = new Set<number>()
  const lineOf = lineNumbers(ctx)
  for (const list of [out.street, out.building, out.floor, out.apartment, out.landmark]) for (const h of list) if (h.rank > 0) lines.add(lineOf[ctx.tokenAt(h.a)] ?? 0)
  for (let i = 0; i < ctx.tokens.length; i++) {
    const found = places.at(ctx, i)
    if (!found) continue
    const { a } = tok(ctx, i)
    const b = tok(ctx, found.next - 1).b
    const near = ctx.before(i, 3)
    // «العنوان ٦ أكتوبر» is the city; «يوم ٦ أكتوبر» and a bare «٦ أكتوبر» are left to the dates.
    if (ctx.tokens[i]?.kind === 'num' && !near.some((w) => DELIVER_TO.has(withoutAnd(w)) || w === 'مدينه') && !lines.has(lineOf[i] ?? -1)) continue
    if (ctx.tokens[i]?.kind === 'num' && /^(?:يوم|بتاريخ|تاريخ|الموافق)$/.test(near[0] ?? '')) continue
    const previous = near[0] ?? ''
    const onAddressLine = lines.has(lineOf[i] ?? -1)
    // «في القاهرة» and «للقاهرة» name a place; only words for delivering or living say that the order goes there.
    const inAddress = ctx.before(i, 4).some((w) => DELIVER_TO.has(withoutAnd(w)) || /^[وف]?(?:ابعت|وصلو?ه|وصلها|وصلولي|ارسل)/.test(w)) || onAddressLine
    const clause = clauseBefore(ctx, i)
    // «فرعكم في القاهرة», «أخويا في الجيزة», «الشحن من القاهرة»
    const elsewhere = clause.some((w, k) => (BUSINESS_ADDRESS.test(w) || BUSINESS.has(w) || SOMEONE_ELSE.has(w) || THEIRS.test(w)) && !RELATION.has(clause[k + 1] ?? '')) || previous === 'من'
    const end = ctx.tokens[found.next]
    const alone = lineStart(ctx, i) && (!end || end.kind === 'nl')
    // «جامعة القاهرة» names a university, not where the person is.
    const partOfName = PLACE_NOUNS.has(previous.replace(/^ال/, ''))
    // «لو التوصيل القاهرة ببلاش»
    const supposed = clause.some((w, k) => IF.has(w) && !/^سمح/.test(clause[k - 1] ?? ''))
    const { refused, asked: questioned } = standing(ctx, i, found.next)
    // «التوصيل للقاهرة بكام؟» asks about a place; nobody said the order goes there.
    const asked = questioned || ctx.closeAfter(found.next, 3).some((w) => ASKED.has(w)) || near.some((w) => ASKED.has(w))
    const sure = found.exact && !partOfName && !refused && !asked && !elsewhere && !supposed && (inAddress || alone)
    if (HOMOGRAPHS.has(found.key) && !sure && !inAddress && !found.prefixed) continue
    if (/^(?:وش|ايش|ايه|شو|ما)$/.test(previous)) continue
    if (NEGATION.has(previous) && previous !== 'غير') {
      ctx.reject('place', 'negated', a, b)
      continue
    }
    // «بتوصلوا القاهرة؟»: with no other word of an address, nobody said the order goes there.
    if (asked && !onAddressLine && clause.some((w) => ASKS_DELIVERY.test(w))) {
      ctx.reject('place', 'asked', a, b)
      continue
    }
    out.place.push({
      value: found.name, key: found.name, a, b, rank: partOfName || refused || asked || elsewhere ? 0 : 1, label: null, alts: [],
      conf: !found.exact || partOfName || refused ? 'unsure' : sure ? 'certain' : 'likely',
      reason: refused ? 'ruled-out' : !found.exact ? 'misspelled' : sure ? 'place-listed' : asked ? 'asked' : elsewhere ? 'other-address' : supposed ? 'hedged' : 'place-no-context',
    })
    ctx.take(a, b)
    i = found.next - 1
  }
  return out
}

/** «وش الخبر؟» is «what is the news?». */
const HOMOGRAPHS = set('الخبر جدة')

function lineNumbers(ctx: Context): number[] {
  let line = 0
  return ctx.tokens.map((t) => (t.kind === 'nl' ? line++ : line))
}

function numberBefore(ctx: Context, scanner: Scanner, street: number): { value: string; a: number; b: number; digits: boolean } | null {
  let end = street - 1
  let suffix = false
  if (/^[ابجد]$/.test(ctx.word(end)) && ctx.free(end - 1)?.kind === 'num') {
    end--
    suffix = true
  }
  const t = ctx.free(end)
  if (!t) return null
  if (t.kind === 'num') {
    if (!/^\d{1,4}$/.test(t.text) || APARTMENT.has(ctx.word(end - 1)) || FLOOR.has(ctx.word(end - 1))) return null
    const b = tok(ctx, suffix ? end + 1 : end).b
    return { value: normalizeDigits(stripBidiControls(ctx.span(t.a, b).text).text).text, a: t.a, b, digits: true }
  }
  if (t.kind !== 'word') return null
  for (const back of [4, 3, 2, 1, 0]) {
    const n = end - back >= 0 && ctx.word(end - back) !== '' && ctx.word(end - back) !== 'و' ? scanner.number(end - back) : null
    const v = n?.values[0]
    if (n && v && n.next === street && n.values.length === 1 && v.d === 1n && v.n < 1000n) return { value: v.n.toString(), a: tok(ctx, end - back).a, b: t.b, digits: false }
  }
  return null
}

// ---------------------------------------------------------------------------------------------------------- places

interface PlaceMatch {
  name: string
  key: string
  next: number
  exact: boolean
  prefixed: boolean
}

export class PlaceIndex {
  private readonly heads = new Map<string, Array<{ words: string[]; name: string; prefixed: boolean }>>()
  private readonly singles: Array<{ key: string; name: string }> = []

  constructor(entries: readonly (string | PlaceEntry)[]) {
    for (const entry of entries) {
      const { name, aliases = [] } = typeof entry === 'string' ? { name: entry } : entry
      for (const written of [name, ...aliases]) {
        const words = foldWord(written).split(' ').filter(Boolean)
        const head = words[0]
        if (head === undefined) continue
        this.put(head, words, name, false)
        // «للإسكندرية», «بالرياض», «لجدة»
        for (const p of head.startsWith('ال') ? [`لل${head.slice(2)}`, `بال${head.slice(2)}`] : [`ل${head}`, `ب${head}`]) this.put(p, words, name, true)
        this.put(`و${head}`, words, name, false)
        // «إسكندرية» for «الإسكندرية»: read, but not as sure.
        if (words.length === 1 && head.startsWith('ال') && head.length >= 8) this.singles.push({ key: head.slice(2), name })
        if (words.length === 1 && head.length >= 6) this.singles.push({ key: head, name })
      }
    }
  }

  private put(head: string, words: string[], name: string, prefixed: boolean): void {
    const list = this.heads.get(head) ?? []
    list.push({ words, name, prefixed })
    list.sort((a, b) => b.words.length - a.words.length)
    this.heads.set(head, list)
  }

  at(ctx: Context, i: number): PlaceMatch | null {
    // «6 أكتوبر» opens with a number.
    const w = ctx.word(i) || (ctx.free(i)?.kind === 'num' ? (ctx.free(i)?.text ?? '') : '')
    if (w === '') return null
    for (const entry of this.heads.get(w) ?? []) {
      if (entry.words.every((word, k) => k === 0 || ctx.word(i + k) === word)) return { name: entry.name, key: entry.words.join(' '), next: i + entry.words.length, exact: true, prefixed: entry.prefixed }
    }
    if (w.length < 6 || isStop(w)) return null
    const close = this.singles.filter((s) => s.key === w || oneEdit(w, s.key))
    const only = close.length === 1 ? close[0] : undefined
    return only ? { name: only.name, key: only.key, next: i + 1, exact: false, prefixed: false } : null
  }
}

/** One letter added, dropped or changed, or two neighbours swapped. */
export function oneEdit(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}
