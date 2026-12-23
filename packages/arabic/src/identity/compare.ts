/** compareIdentity: evidence, a score, limits, a verdict. Pure, symmetric and deterministic. */
import type { PhoneRegion } from '../phone/index'
import { addressLikeness, commonReading, isNearId, readAddress, readCode, readEmail, readId, readPhone, sameTail, type ReadId, type ReadPhone } from './contacts'
import { item, ltr, mask, nameEvidence, q, type IdentityEvidence } from './evidence'
import { compareNames, type NameComparison, type RarityOf } from './names-compare'
import { NameReader, type PartInfo, type ReadName } from './parts'
import { FIELD_POINTS, NAME_RELATION_POINTS, THRESHOLDS, VERDICT_LIMITS, type IdentityFlag, type IdentityVerdict } from './rules'

export interface IdentityRecord {
  name: string
  /** One number, or several. Any spelling `parsePhone` reads. */
  phones?: string | readonly string[] | null
  email?: string | null
  nationalId?: string | null
  address?: string | null
  /** The customer code. See `codeMeans`. */
  code?: string | null
}

export interface IdentityOptions {
  /** Regions a number without a country code is read in, in order. Default EG then SA. */
  regions?: readonly PhoneRegion[]
  /**
   * 'record' (default): `code` numbers the rows of a system, so two rows of one customer have two codes and a
   * difference says nothing. 'person': the code is issued once per person, and two codes contradict each other.
   */
  codeMeans?: 'record' | 'person'
  /** Numbers used by many people (a shop, a reception desk): sharing one is not evidence. */
  sharedPhones?: readonly string[]
}

export interface AppliedLimit {
  id: string
  max: IdentityVerdict
  why: { ar: string; en: string }
}

export interface IdentityComparison {
  verdict: IdentityVerdict
  /** The sum of the evidence points. Not a probability. */
  score: number
  evidence: IdentityEvidence[]
  /** The limits that held the verdict below what the score alone gives. */
  limits: AppliedLimit[]
}

const RANK: Readonly<Record<IdentityVerdict, number>> = { different: 0, unsure: 1, likely: 2, same: 3 }
export function rankOf(verdict: IdentityVerdict): number {
  return RANK[verdict]
}
export function atLeast(verdict: IdentityVerdict, minimum: IdentityVerdict): boolean {
  return RANK[verdict] >= RANK[minimum]
}

export interface PreparedRecord {
  record: IdentityRecord
  name: ReadName
  phones: readonly ReadPhone[]
  ignoredPhones: readonly string[]
  email: { value: string; role: boolean } | null
  id: ReadId | null
  idIgnored: boolean
  code: string | null
  address: readonly string[] | null
}

const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')

export function phoneList(v: IdentityRecord['phones']): string[] {
  const list = v === null || v === undefined ? [] : typeof v === 'string' || typeof v === 'number' ? [v] : [...v]
  return list.map(text).filter((s) => s.trim() !== '')
}

/** What one job shares: the reader of names, the regions, the shared numbers and how common names are. */
export class IdentityContext {
  readonly reader: NameReader
  readonly regions: readonly PhoneRegion[]
  readonly codeMeans: 'record' | 'person'
  readonly shared = new Set<string>()
  /** Set by findDuplicates: names common in this very list count as common. */
  dataTier: ReadonlyMap<PartInfo, 1 | 2> | null = null

  constructor(options: IdentityOptions = {}, reader: NameReader = new NameReader()) {
    this.reader = reader
    this.regions = options.regions && options.regions.length > 0 ? options.regions : ['EG', 'SA']
    this.codeMeans = options.codeMeans ?? 'record'
    for (const p of options.sharedPhones ?? []) {
      const read = readPhone(p, this.regions)
      for (const r of read?.readings ?? []) this.shared.add(r.value)
    }
  }

  readonly rarity: RarityOf = (part) => {
    const data = this.dataTier?.get(part)
    if (data !== undefined) return part.tier !== null && part.tier < data ? part.tier : data
    return part.tier ?? 'unknown'
  }

  prepare(record: IdentityRecord): PreparedRecord {
    const phones: ReadPhone[] = []
    const ignoredPhones: string[] = []
    for (const raw of phoneList(record.phones)) {
      const p = readPhone(raw, this.regions)
      if (!p) ignoredPhones.push(raw)
      else if (!phones.some((x) => commonReading(x, p) !== null)) phones.push(p)
    }
    const rawId = text(record.nationalId)
    const id = rawId.trim() === '' ? null : readId(rawId)
    return {
      record,
      name: this.reader.read(text(record.name)),
      phones,
      ignoredPhones,
      email: readEmail(text(record.email)),
      id,
      idIgnored: rawId.trim() !== '' && id === null,
      code: readCode(text(record.code)),
      address: readAddress(text(record.address)),
    }
  }
}

/** The outcome without the words: what findDuplicates needs for the many pairs it turns down. */
export interface Judgement {
  verdict: IdentityVerdict
  score: number
  limits: AppliedLimit[]
  name: NameComparison
  facts: FieldFact[]
}

interface FieldFact {
  code: keyof typeof FIELD_POINTS | 'phone-placeholder' | 'business-and-person' | 'id-ignored' | 'id-kinds-differ' | 'code-different' | 'address-different'
  points: number
  a: string | null
  b: string | null
}

function phoneFacts(ctx: IdentityContext, a: PreparedRecord, b: PreparedRecord, facts: FieldFact[]): boolean {
  let identifies = false
  let best: FieldFact | null = null
  let bestValue = ''
  for (const p of a.phones) {
    for (const o of b.phones) {
      const common = commonReading(p, o)
      if (!common && !sameTail(p, o)) continue
      const code = !common || common.kind === 'unverified' ? 'phone-same-unverified' : ctx.shared.has(common.value) || common.kind === 'service' ? 'phone-shared-number' : common.kind === 'fixed' ? 'phone-same-fixed' : 'phone-same'
      const points = common && ctx.shared.has(common.value) ? FIELD_POINTS['phone-shared-number'] : FIELD_POINTS[code]
      // Ties go to the smaller number, so the choice does not depend on which record came first.
      const value = p.bare < o.bare ? `${p.bare} ${o.bare}` : `${o.bare} ${p.bare}`
      if (!best || points > best.points || (points === best.points && value < bestValue)) {
        best = { code: common && ctx.shared.has(common.value) ? 'phone-shared-number' : code, points, a: p.raw, b: o.raw }
        bestValue = value
      }
    }
  }
  if (best) {
    facts.push(best)
    identifies = best.code !== 'phone-shared-number'
  } else if (a.phones.length > 0 && b.phones.length > 0) {
    facts.push({ code: 'phone-different', points: FIELD_POINTS['phone-different'], a: a.phones.map((p) => p.raw).join('، '), b: b.phones.map((p) => p.raw).join('، ') })
  } else if (a.ignoredPhones.length > 0 && b.ignoredPhones.length > 0) {
    facts.push({ code: 'phone-placeholder', points: 0, a: a.ignoredPhones[0] as string, b: b.ignoredPhones[0] as string })
  }
  return identifies
}

export function judge(ctx: IdentityContext, a: PreparedRecord, b: PreparedRecord, typed: { name: NameComparison } | null = null): Judgement {
  const facts: FieldFact[] = []
  const name = typed ? typed.name : compareNames(ctx.reader, a.name, b.name, ctx.rarity)
  const flags = new Set<IdentityFlag>(name.flags)
  let identifiers = 0
  let sameId = false

  if (a.id && b.id) {
    if (a.id.value === b.id.value) {
      facts.push({ code: 'national-id-same', points: FIELD_POINTS['national-id-same'], a: mask(a.id.value), b: mask(b.id.value) })
      sameId = true
      identifiers++
    } else if (a.id.kind !== b.id.kind) {
      facts.push({ code: 'id-kinds-differ', points: 0, a: mask(a.id.value), b: mask(b.id.value) })
      flags.add('id-incomparable')
    } else {
      const code = isNearId(a.id.value, b.id.value) ? 'national-id-near' : 'national-id-conflict'
      facts.push({ code, points: FIELD_POINTS[code], a: mask(a.id.value), b: mask(b.id.value) })
      flags.add('id-conflict')
    }
  } else if (a.idIgnored || b.idIgnored) facts.push({ code: 'id-ignored', points: 0, a: a.idIgnored ? mask(text(a.record.nationalId)) : null, b: b.idIgnored ? mask(text(b.record.nationalId)) : null })

  if (phoneFacts(ctx, a, b, facts)) identifiers++

  if (a.email && b.email) {
    const code = a.email.value !== b.email.value ? 'email-different' : a.email.role ? 'email-role' : 'email-same'
    facts.push({ code, points: FIELD_POINTS[code], a: text(a.record.email), b: text(b.record.email) })
    if (code === 'email-same') identifiers++
  }

  let sameCode = false
  if (a.code !== null && b.code !== null) {
    const person = ctx.codeMeans === 'person'
    if (a.code === b.code) {
      sameCode = true
      const code = person ? 'code-person-same' : 'code-same'
      facts.push({ code, points: FIELD_POINTS[code], a: text(a.record.code), b: text(b.record.code) })
    } else {
      facts.push({ code: person ? 'code-person-conflict' : 'code-different', points: person ? FIELD_POINTS['code-person-conflict'] : 0, a: text(a.record.code), b: text(b.record.code) })
      if (person) flags.add('id-conflict')
    }
  }

  if (a.address && b.address) {
    const like = addressLikeness(a.address, b.address)
    const code = like === 1 ? 'address-same' : like >= 0.6 ? 'address-similar' : 'address-different'
    facts.push({ code, points: code === 'address-different' ? 0 : FIELD_POINTS[code], a: text(a.record.address), b: text(b.record.address) })
  }

  if (a.name.gender && b.name.gender && a.name.gender !== b.name.gender) {
    flags.add('gender-conflict')
    facts.push({ code: 'gender-title-conflict', points: FIELD_POINTS['gender-title-conflict'], a: a.name.genderFrom, b: b.name.genderFrom })
  }

  // «مدام محمد علي» in one record and «محمد علي» in the other: a wife and her husband.
  if ((a.name.wifeOf === null) !== (b.name.wifeOf === null)) {
    const wife = a.name.wifeOf ?? b.name.wifeOf
    if (wife === 'man') flags.add('gender-conflict')
    else flags.add('title-as-name')
  }
  // «د محمد علي»: a doctor, or a «دينا» shortened to her first letter.
  if (a.name.bareTitle !== b.name.bareTitle && (a.name.titles.length === 0 || b.name.titles.length === 0)) flags.add('title-as-name')

  // «بنت الحاج محمود» and «الحاج محمود»: a daughter and her father.
  if (a.name.relation !== b.name.relation) flags.add('relative')
  // «بقالة أبو خالد» and «خالد حسن» on one phone: a shop and, it may be, its owner.
  const shop = a.name.business !== b.name.business && a.name.pieces.length > 0 && b.name.pieces.length > 0
  if (shop) {
    flags.add('business')
    for (const f of ['first-different', 'part-conflict', 'swapped', 'father-and-child', 'first-only', 'close-first', 'relative'] as const) flags.delete(f)
  }

  if (identifiers === 0 && !sameCode) flags.add('no-identifier')
  else flags.delete('common-name')

  const score = facts.reduce((s, f) => s + f.points, name.points)
  let verdict: IdentityVerdict = score >= THRESHOLDS.same ? 'same' : score >= THRESHOLDS.likely ? 'likely' : score >= THRESHOLDS.unsure ? 'unsure' : 'different'
  // Names that agree and nothing against them: too little to say «different».
  if (verdict === 'different' && NAME_RELATION_POINTS[name.relation] >= 0 && !flags.has('id-conflict') && !flags.has('gender-conflict')) verdict = 'unsure'
  // One identity number on two names is always worth a look.
  if (verdict === 'different' && sameId) verdict = 'unsure'
  if (shop && verdict === 'different' && identifiers > 0 && !flags.has('id-conflict')) {
    verdict = 'unsure'
    facts.push({ code: 'business-and-person', points: 0, a: text(a.record.name), b: text(b.record.name) })
  }
  const byScore = verdict
  const limits: AppliedLimit[] = []
  for (const l of VERDICT_LIMITS) {
    if (!flags.has(l.when) || atLeast(l.max, byScore)) continue
    if (l.unless === 'national-id' && sameId) continue
    if (l.unless === 'two-identifiers' && (identifiers >= 2 || sameId)) continue
    limits.push({ id: l.id, max: l.max, why: l.why })
    if (!atLeast(l.max, verdict)) verdict = l.max
  }
  return { verdict, score, limits, name, facts }
}

function factEvidence(f: FieldFact): IdentityEvidence {
  const a = f.a ?? ''
  const b = f.b ?? ''
  const same = a.trim() === b.trim()
  const both = (ar: string, en: string): [string, string] => (same ? [`${ar} ${ltr(a)}`, `${en} ${ltr(a)}`] : [`${ar} ${ltr(a)} و${ltr(b)}`, `${en} ${ltr(a)} and ${ltr(b)}`])
  const say = (field: IdentityEvidence['field'], ar: string, en: string): IdentityEvidence => item(field, f.code, f.points, f.a, f.b, ar, en)
  switch (f.code) {
    case 'national-id-same':
      return say('nationalId', `رقم الهوية واحد (${ltr(a)}).`, `The identity number is the same (${ltr(a)}).`)
    case 'national-id-near':
      return say('nationalId', `رقما الهوية مختلفان، والفرق رقم واحد أو رقمان متجاوران: راجع الإدخال (${ltr(a)} و${ltr(b)}).`, `The identity numbers differ by one digit or two swapped neighbours: check what was typed (${ltr(a)} and ${ltr(b)}).`)
    case 'national-id-conflict':
      return say('nationalId', `رقما الهوية مختلفان (${ltr(a)} و${ltr(b)}).`, `The identity numbers are different (${ltr(a)} and ${ltr(b)}).`)
    case 'id-kinds-differ':
      return say('nationalId', 'رقما الهوية من نوعين مختلفين، فلا يُقارنان.', 'The identity numbers are of different kinds and cannot be compared.')
    case 'id-ignored':
      return say('nationalId', 'رقم هوية ناقص أو مكتوب لملء الخانة، فلم يُحسب.', 'An identity number is incomplete or a filler, so it was not used.')
    case 'phone-same': {
      const [ar, en] = both('الهاتف مشترك:', 'They share a phone:')
      return say('phone', `${ar}.`, `${en}.`)
    }
    case 'phone-same-fixed': {
      const [ar, en] = both('الهاتف الأرضي مشترك، وهو لبيت أو مكتب:', 'They share a landline, which serves a home or an office:')
      return say('phone', `${ar}.`, `${en}.`)
    }
    case 'phone-same-unverified': {
      const [ar, en] = both('الأرقام نفسها في الهاتفين، ولا توجد لدينا خطة ترقيم تؤكدهما:', 'The phones have the same digits, though no numbering plan here confirms them:')
      return say('phone', `${ar}.`, `${en}.`)
    }
    case 'phone-shared-number':
      return say('phone', `الهاتف ${ltr(a)} يستعمله كثيرون، فلا يدل على شخص.`, `Many people use the phone ${ltr(a)}, so it does not point to one person.`)
    case 'phone-placeholder':
      return say('phone', 'رقم الهاتف ناقص أو مكتوب لملء الخانة، فلم يُحسب.', 'The phone number is incomplete or a filler, so it was not used.')
    case 'phone-different':
      return say('phone', 'لا هاتف مشتركًا بينهما، وقد يكون للشخص أكثر من رقم.', 'They share no phone; one person can have several.')
    case 'email-same':
      return say('email', `البريد واحد: ${ltr(a.toLowerCase())}.`, `The email is the same: ${ltr(a.toLowerCase())}.`)
    case 'email-role':
      return say('email', `البريد ${ltr(a.toLowerCase())} عنوان جهة لا شخص.`, `${ltr(a.toLowerCase())} is the address of an office, not a person.`)
    case 'email-different':
      return say('email', 'البريدان مختلفان، وقد يكون للشخص أكثر من بريد.', 'The emails differ; one person can have several.')
    case 'code-same':
    case 'code-person-same':
      return say('code', `الكود واحد: ${ltr(a)}.`, `The code is the same: ${ltr(a)}.`)
    case 'code-person-conflict':
      return say('code', `الكودان مختلفان (${ltr(a)} و${ltr(b)})، والكود يُعطى للشخص مرة واحدة.`, `The codes differ (${ltr(a)} and ${ltr(b)}), and a code is given once to a person.`)
    case 'code-different':
      return say('code', 'الكودان مختلفان، وهذا طبيعي في سجلين مكررين.', 'The codes differ, as they do in two rows of one customer.')
    case 'address-same':
      return say('address', 'العنوان واحد، وأفراد الأسرة يشتركون فيه.', 'The address is the same; members of a family share one.')
    case 'address-similar':
      return say('address', 'العنوانان متقاربان.', 'The addresses are close to each other.')
    case 'address-different':
      return say('address', 'العنوانان مختلفان، وقد يكون الشخص انتقل.', 'The addresses differ; the person may have moved.')
    case 'business-and-person':
      return say('name', `${q(a)} و${q(b)}: أحدهما محل أو شركة، وقد يكون الآخر صاحبه.`, `${q(a)} and ${q(b)}: one is a business, and the other may be its owner.`)
    case 'gender-title-conflict':
      return say('name', `${q(a)} و${q(b)}: أحدهما لرجل والآخر لامرأة.`, `${q(a)} and ${q(b)}: one is used for a man and the other for a woman.`)
  }
}

export function explain(j: Judgement, a: PreparedRecord, b: PreparedRecord, typing = false): IdentityComparison {
  const evidence = [...nameEvidence(j.name, text(a.record.name), text(b.record.name), typing), ...j.facts.map(factEvidence)]
  // The strongest first; the order of finding breaks ties.
  evidence.sort((x, y) => Math.abs(y.points) - Math.abs(x.points))
  return { verdict: j.verdict, score: j.score, evidence, limits: j.limits }
}

/**
 * Are two customer records one person? Never a claim that they are: a verdict, and the evidence for it.
 *
 *   compareIdentity({ name: 'محمد عبدالله', phones: '01012345678' }, { name: 'Mohamed Abdallah', phones: '+201012345678' })
 *   // verdict 'same': the phone is shared and the two names read as one
 *
 * 'same' needs a shared identifier and names that agree; 'likely' and 'unsure' are for a person to decide;
 * 'different' means the evidence points to two people. The order of the arguments does not change the verdict.
 */
export function compareIdentity(a: IdentityRecord, b: IdentityRecord, options: IdentityOptions = {}): IdentityComparison {
  const ctx = new IdentityContext(options)
  const x = ctx.prepare(a)
  const y = ctx.prepare(b)
  return explain(judge(ctx, x, y), x, y)
}
