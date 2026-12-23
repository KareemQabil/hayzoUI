/** Evidence in words. Every sentence the engine says is here, in Arabic and English. Pure. */
import { FSI, LRI, PDI } from '../bidi/isolate'
import type { NameComparison, PartPair } from './names-compare'
import type { NameRelation } from './rules'

export type IdentityField = 'name' | 'phone' | 'email' | 'nationalId' | 'address' | 'code'
export type EvidenceStrength = 'decisive' | 'strong' | 'moderate' | 'weak' | 'none'

export interface IdentityEvidence {
  field: IdentityField
  /** A stable code to test against or to translate from. */
  code: string
  effect: 'supports' | 'against' | 'neutral'
  strength: EvidenceStrength
  /** What it added to the score. The points of all the evidence add up to `score`. */
  points: number
  /** The two values as written. An identity number is masked to its last four characters. */
  a: string | null
  b: string | null
  message: { ar: string; en: string }
}

export function strengthOf(points: number): EvidenceStrength {
  const p = Math.abs(points)
  return p >= 70 ? 'decisive' : p >= 40 ? 'strong' : p >= 14 ? 'moderate' : p > 0 ? 'weak' : 'none'
}

export function item(field: IdentityField, code: string, points: number, a: string | null, b: string | null, ar: string, en: string): IdentityEvidence {
  return { field, code, effect: points > 0 ? 'supports' : points < 0 ? 'against' : 'neutral', strength: strengthOf(points), points, a, b, message: { ar, en } }
}

/** A name inside a sentence of either direction. */
export function q(text: string): string {
  return `«${FSI}${text.trim()}${PDI}»`
}
/** A number, address or email inside a sentence. */
export function ltr(text: string): string {
  return `${LRI}${text.trim()}${PDI}`
}
export function mask(id: string): string {
  return id.length <= 4 ? '••••' : `••••${id.slice(-4)}`
}

const RELATION: Readonly<Record<NameRelation, { ar: string; en: string }>> = {
  full: { ar: 'الاسمان متفقان في كل أجزائهما.', en: 'The two names agree in every part.' },
  'missing-later': { ar: 'الاسم الأول واسم الأب متفقان، وفي أحد السجلين اسم زائد لا يذكره الآخر.', en: 'The given name and the father’s name agree; one record has a later name the other leaves out.' },
  'family-first': { ar: 'الأسماء نفسها، وكُتب اسم العائلة أولًا في أحد السجلين.', en: 'The same names, with the family name first in one record.' },
  'missing-father': { ar: 'الاسم الأول متفق ومعه اسم لاحق، واسم الأب غائب من أحد السجلين.', en: 'The given name and a later name agree; the father’s name is absent from one record.' },
  partial: { ar: 'الاسم الأول واسم الأب متفقان، ثم يذكر أحدهما الجد والآخر العائلة.', en: 'The given name and the father’s name agree; then one gives a grandfather and the other a family name.' },
  'given-only': { ar: 'أحد السجلين فيه اسم واحد فقط، وهو متفق.', en: 'One record holds a single name, and it agrees.' },
  'first-only': { ar: 'الاسم الأول وحده متفق، وما بعده لا يُقارن.', en: 'Only the given name agrees; the rest cannot be compared.' },
  'part-conflict': { ar: 'الاسم الأول متفق، وما بعده اسم آخر.', en: 'The given name agrees, but a later name is a different name.' },
  swapped: { ar: 'الاسمان الأولان بترتيب معكوس: قد يكونان أبًا وابنه.', en: 'The first two names are in opposite order: they may be a father and his son.' },
  'father-and-child': { ar: 'أحد الاسمين كله وارد في الآخر بعد اسمه الأول: يبدوان والدًا وولده.', en: 'One whole name follows the given name of the other: they look like a parent and a child.' },
  different: { ar: 'الاسم الأول مختلف.', en: 'The given names are different names.' },
  unknown: { ar: 'أحد السجلين بلا اسم يُقارن.', en: 'One of the records has no name to compare.' },
}

const MARKS = /[\u0610-\u061a\u064b-\u0652\u0656-\u065f\u0670]/gu
const DIFFERENCES: ReadonlyArray<{ code: string; pick: RegExp; ar: string; en: string }> = [
  { code: 'tashkeel', pick: MARKS, ar: 'التشكيل', en: 'tashkeel' },
  { code: 'tatweel', pick: /\u0640/gu, ar: 'التطويل', en: 'tatweel' },
  { code: 'spacing', pick: /\s/gu, ar: 'المسافة داخل الاسم المركب', en: 'the space inside a compound name' },
  { code: 'hamza', pick: /[أإآٱؤئء]/gu, ar: 'الهمزة', en: 'hamza' },
  { code: 'final-yaa', pick: /[ىيی]/gu, ar: 'نقط الياء (ى/ي)', en: 'the dots of the yaa (ى/ي)' },
  { code: 'taa-marbuta', pick: /[ةه]/gu, ar: 'التاء المربوطة (ة/ه)', en: 'taa marbuta (ة/ه)' },
  { code: 'borrowed-letter', pick: /[چپڤژ]/gu, ar: 'حرف مستعار (چ أو پ أو ڤ)', en: 'a borrowed letter (چ, پ or ڤ)' },
  { code: 'invisible', pick: /[\u061c\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\u00ad\ufeff]/gu, ar: 'محارف غير مرئية', en: 'invisible characters' },
]

/** What separates two spellings of one Arabic name. */
export function spellingDifferences(a: string, b: string): Array<{ code: string; ar: string; en: string }> {
  const x = a.normalize('NFC').trim()
  const y = b.normalize('NFC').trim()
  // «نرمين» and «نيرمين» differ by a letter, not by its dots.
  const count = (s: string): number => (s.match(/[ىيی]/gu) ?? []).length
  const out = DIFFERENCES.filter((d) => (d.code !== 'final-yaa' || count(x) === count(y)) && (x.match(d.pick) ?? []).join('').replace(/\s/g, ' ') !== (y.match(d.pick) ?? []).join('').replace(/\s/g, ' '))
  return out.length > 0 ? out.map(({ code, ar, en }) => ({ code, ar, en })) : [{ code: 'other', ar: 'الهجاء', en: 'spelling' }]
}

function pairEvidence(p: PartPair, typing: boolean): IdentityEvidence {
  const a = p.a.text
  const b = p.b.text
  const say = (code: string, ar: string, en: string): IdentityEvidence => item('name', code, p.points, a, b, ar, en)
  const m = p.match
  switch (m.kind) {
    case 'exact':
    case 'variant': {
      if (a.trim() === b.trim()) return say('part-same', `الاسم ${q(a)} في السجلين.`, `${q(a)} is in both records.`)
      if (p.a.part.script === 'latin') return say(m.kind === 'exact' ? 'part-same' : 'latin-variant', `${q(a)} و${q(b)} كتابتان لاتينيتان لاسم واحد.`, `${q(a)} and ${q(b)} are Latin spellings of one name.`)
      const d = spellingDifferences(a, b)
      return say(`spelling-${(d[0] as { code: string }).code}`, `${q(a)} و${q(b)} اسم واحد، والفرق في ${d.map((x) => x.ar).join(' و')}.`, `${q(a)} and ${q(b)} are one name; they differ in ${d.map((x) => x.en).join(' and ')}.`)
    }
    case 'transliteration':
      return say('transliteration', `${q(a)} و${q(b)} كتابة عربية وأخرى لاتينية للاسم نفسه.`, `${q(a)} and ${q(b)} are an Arabic and a Latin spelling of the same name.`)
    case 'ambiguous': {
      const alts = m.alternatives ?? []
      if (alts.length === 0) return say('transliteration-unusual', `${q(a)} و${q(b)} قد يكونان اسمًا واحدًا، لكن هذه الكتابة اللاتينية غير معتادة له.`, `${q(a)} and ${q(b)} may be one name, but this Latin spelling is unusual for it.`)
      return say('transliteration-ambiguous', `${q(a)} و${q(b)} قد يكونان اسمًا واحدًا، لكن الكتابة اللاتينية تحتمل أيضًا ${alts.map(q).join(' أو ')}.`, `${q(a)} and ${q(b)} may be one name, but the Latin spelling can also be read as ${alts.map(q).join(' or ')}.`)
    }
    case 'article':
      return say('article', `${q(a)} و${q(b)} يختلفان في أداة التعريف «ال».`, `${q(a)} and ${q(b)} differ by the article «ال».`)
    case 'shortened':
      return say('shortened', `${q(a)} و${q(b)}: قد يكون أحدهما اختصار الآخر.`, `${q(a)} and ${q(b)}: one may be short for the other.`)
    case 'nickname':
      return say('nickname', `${q(a)} و${q(b)}: قد يكون أحدهما اسم تدليل للآخر.`, `${q(a)} and ${q(b)}: one may be a pet name for the other.`)
    case 'initial':
      return typing
        ? say('typed-so-far', `${q(b)} يبدأ بما كُتب حتى الآن: ${q(a)}.`, `${q(b)} begins with what has been typed so far: ${q(a)}.`)
        : say('initial', `${q(a)} و${q(b)}: أحدهما حرف أول فقط.`, `${q(a)} and ${q(b)}: one is only an initial.`)
    default:
      return say('one-letter-apart', `${q(a)} و${q(b)} بينهما حرف واحد: ربما خطأ كتابة، وربما اسمان.`, `${q(a)} and ${q(b)} are one letter apart: a typing mistake, or two names.`)
  }
}

export function nameEvidence(n: NameComparison, rawA: string, rawB: string, typing: boolean): IdentityEvidence[] {
  const base = n.points - n.pairs.reduce((s, p) => s + p.points, 0)
  const relation = RELATION[n.relation]
  const out: IdentityEvidence[] = [item('name', `name-${n.relation}`, base, rawA, rawB, relation.ar, relation.en)]
  if (n.glued) {
    const [first] = out as [IdentityEvidence]
    first.points = n.points
    first.strength = strengthOf(n.points)
    first.message = { ar: 'الحروف نفسها، والفرق في المسافات بين الأسماء.', en: 'The same letters; only the spaces between the names differ.' }
    return out
  }
  for (const p of n.pairs) out.push(pairEvidence(p, typing))
  for (const c of n.conflicts) {
    const [a, b] = [q(c.a.text), q(c.b.text)]
    const [code, ar, en] =
      c.match.why === 'gender-mark'
        ? ['different-gender-mark', `${a} و${b} اسمان مختلفان، وإن كان الفرق في آخر الكلمة فقط.`, `${a} and ${b} are two names, though they differ only at the end of the word.`]
        : c.match.why === 'aal'
          ? ['different-aal', `${a} و${b} عائلتان: «آل» كلمة مستقلة وليست أداة التعريف.`, `${a} and ${b} are two families: «آل» is a word of its own, not the article.`]
          : ['different-part', `${a} و${b} اسمان مختلفان.`, `${a} and ${b} are different names.`]
    out.push(item('name', code as string, 0, c.a.text, c.b.text, ar as string, en as string))
  }
  for (const x of n.onlyA) out.push(item('name', 'only-in-a', 0, x.text, null, `${q(x.text)} في السجل الأول فقط.`, `${q(x.text)} is only in the first record.`))
  for (const x of n.onlyB) out.push(item('name', 'only-in-b', 0, null, x.text, `${q(x.text)} في السجل الثاني فقط.`, `${q(x.text)} is only in the second record.`))
  return out
}
