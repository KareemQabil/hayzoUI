import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { mulberry32 } from './fixtures/generate'
import { compareIdentity, createIdentityIndex, findDuplicates, findSimilar, latinLattice, suggestMerge, THRESHOLDS, VERDICT_LIMITS, type IdentityOptions, type IdentityRecord } from './index'
import { foldArabicWord, isClose, NameReader } from './parts'

const PHONE = '01012345678'
const both = (a: string, b: string, options?: IdentityOptions) => compareIdentity({ name: a, phones: PHONE }, { name: b, phones: '+20 10 12345678' }, options)
const verdict = (a: string, b: string) => both(a, b).verdict
const codes = (r: { evidence: Array<{ code: string }> }) => r.evidence.map((e) => e.code)

describe('compareIdentity', () => {
  test('IDN-01 the README snippet runs as written', () => {
    const result = compareIdentity({ name: 'محمد عبدالله', phones: '01012345678' }, { name: 'Mohamed Abdallah', phones: '+20 10 12345678' })
    expect(result.verdict).toBe('same')
    expect(result.evidence[0]?.message.ar).toContain('الهاتف مشترك')
    expect(codes(result)).toContain('transliteration')
  })

  test('IDN-02 the points of the evidence add up to the score, and every item speaks both languages', () => {
    const pairs: Array<[string, string]> = [['محمد عبدالله', 'Mohamed Abdallah'], ['علاء حسن', 'علا حسن'], ['محمد أحمد علي', 'محمد حسن علي'], ['محمدعبدالله', 'محمد عبد الله'], ['', 'محمد'], ['السيد محمد علي', 'محمد علي'], ['محمد أحمد', 'أحمد محمد'], ['نهاوند رمزي كشميري البلتاجي الدمنهوري', 'نهاوند رمزي كشميري البلتاجي الدمنهوري']]
    for (const [a, b] of pairs) {
      const r = both(a, b)
      expect(r.evidence.reduce((s, e) => s + e.points, 0)).toBe(r.score)
      for (const e of r.evidence) {
        expect(e.message.ar).toMatch(/\p{Script=Arabic}/u)
        expect(e.message.en).toMatch(/[a-z]/)
        expect(e.effect).toBe(e.points > 0 ? 'supports' : e.points < 0 ? 'against' : 'neutral')
      }
    }
  })

  test('IDN-03 one-letter and gender-marked differences are different people even on one phone', () => {
    for (const [a, b] of [['علاء', 'علا'], ['أمين', 'أمينة'], ['أمين', 'امينه'], ['سعيد', 'سعد'], ['نور', 'نورا'], ['حسن', 'حسين'], ['عمر', 'عمرو'], ['عليا', 'علياء'], ['سمير', 'سامر'], ['عبد الرحمن', 'عبد الرحيم'], ['عبد الله', 'عبيد الله']] as const) {
      expect([a, b, verdict(`${a} محمد`, `${b} محمد`)]).toEqual([a, b, 'different'])
      expect([a, b, verdict(`خالد ${a}`, `خالد ${b}`)]).toEqual([a, b, 'different'])
    }
  })

  test('IDN-04 «آل سعود» and «السعود» are two families; «ال سعود» written apart is the first', () => {
    const r = both('فهد آل سعود', 'فهد السعود')
    expect(r.verdict).toBe('different')
    expect(codes(r)).toContain('different-aal')
    expect(verdict('فهد آل سعود', 'فهد ال سعود')).toBe('same')
    expect(verdict('فهد آل سعود', 'Fahd Al Saud')).toBe('likely')
    expect(verdict('فهد السعود', 'Fahd Al Saud')).toBe('likely')
  })

  test('IDN-05 a name alone is never enough for «same», however long', () => {
    const long = 'نهاوند رمزي كشميري البلتاجي الدمنهوري'
    expect(compareIdentity({ name: long }, { name: long }).verdict).toBe('likely')
    expect(compareIdentity({ name: 'محمد أحمد' }, { name: 'محمد أحمد' }).verdict).toBe('unsure')
    expect(compareIdentity({ name: 'محمد أحمد', address: '5 شارع النخيل، القاهرة' }, { name: 'محمد أحمد', address: '5 شارع النخيل، القاهرة' }).verdict).toBe('unsure')
  })

  test('IDN-06 conflicting identity numbers never give «same», whatever else agrees', () => {
    const a = { name: 'محمد أحمد علي', phones: PHONE, email: 'm@example.com', address: '5 شارع النخيل، القاهرة', nationalId: '29001011234567' }
    for (const nationalId of ['28805051234567', '29001011234568', '29001011234576']) {
      const r = compareIdentity(a, { ...a, nationalId })
      expect(['unsure', 'different']).toContain(r.verdict)
      expect(r.limits.map((l) => l.id)).toContain('conflicting-id')
    }
    expect(compareIdentity(a, { ...a, nationalId: '2123456789' }).verdict).toBe('likely')
    expect(compareIdentity({ ...a, code: '1' }, { ...a, code: '2' }).verdict).toBe('same')
    expect(compareIdentity({ ...a, nationalId: null, code: '1' }, { ...a, nationalId: null, code: '2' }, { codeMeans: 'person' }).verdict).toBe('unsure')
  })

  test('IDN-07 an identity number is masked in the evidence', () => {
    const r = compareIdentity({ name: 'سعد', nationalId: '29001011234567' }, { name: 'سعد', nationalId: '29001011234567' })
    expect(JSON.stringify(r)).not.toContain('29001011234567')
    expect(JSON.stringify(r)).toContain('••••4567')
  })

  test('IDN-08 members of a family on one phone stay apart: brothers, father and son, swapped names', () => {
    expect(both('أحمد محمد علي', 'خالد محمد علي').limits).toEqual([])
    expect(verdict('أحمد محمد علي', 'خالد محمد علي')).toBe('different')
    expect(codes(both('محمد أحمد حسن', 'أحمد حسن'))).toContain('name-father-and-child')
    expect(verdict('محمد أحمد حسن', 'أحمد حسن')).toBe('different')
    expect(verdict('محمد أحمد', 'أحمد محمد')).toBe('different')
    const home = { phones: PHONE, email: 'home@example.com', address: '5 شارع النخيل، القاهرة' }
    const r = compareIdentity({ name: 'أحمد محمد علي', ...home }, { name: 'منى محمد علي', ...home })
    expect(r.verdict).toBe('different')
    expect(r.limits.map((l) => l.id)).toEqual(['family-first-name'])
  })

  test('IDN-09 a missing father stays «likely» on one identifier and is lifted by two', () => {
    expect(verdict('محمد علي الشاذلي', 'محمد أحمد علي الشاذلي')).toBe('likely')
    const two = { phones: PHONE, email: 'm@example.com' }
    expect(compareIdentity({ name: 'ياسر البحيري', ...two }, { name: 'ياسر محمود البحيري', ...two }).verdict).toBe('same')
    expect(verdict('محمد أحمد', 'محمد أحمد علي الشرقاوي')).toBe('same')
  })

  test('IDN-10 one identity number under two names asks a person, never merges', () => {
    const r = compareIdentity({ name: 'محمد أحمد', nationalId: '29001011234567', phones: PHONE }, { name: 'سعيد علي', nationalId: '٢٩٠٠١٠١١٢٣٤٥٦٧', phones: PHONE })
    expect(r.verdict).toBe('unsure')
  })

  test('IDN-11 phones: any digits, with and without a country code, in two regions; fillers and shared numbers do not count', () => {
    const pair = (p: string, q: string, o?: IdentityOptions) => compareIdentity({ name: 'خالد فهد', phones: p }, { name: 'خالد فهد', phones: q }, o)
    expect(pair('٠١٠ ١٢٣٤ ٥٦٧٨', '0020 1012345678').verdict).toBe('same')
    expect(pair('0501234567', '+966 50 123 4567').verdict).toBe('same')
    expect(codes(pair('0501234888', '+971 50 123 4888'))).toContain('phone-same-unverified')
    expect(codes(pair('01000000000', '01000000000'))).toContain('phone-placeholder')
    expect(pair('01000000000', '01000000000').verdict).toBe('unsure')
    expect(codes(pair(PHONE, PHONE, { sharedPhones: ['+201012345678'] }))).toContain('phone-shared-number')
    expect(pair(PHONE, PHONE, { sharedPhones: ['+201012345678'] }).verdict).toBe('unsure')
    expect(codes(pair('0225551234', '+20225551234'))).toContain('phone-same-fixed')
  })

  test('IDN-12 the evidence says which spelling difference it saw', () => {
    const has = (a: string, b: string, code: string) => expect([a, codes(both(`${a} حسن`, `${b} حسن`))]).toEqual([a, expect.arrayContaining([code])])
    has('علي', 'على', 'spelling-final-yaa')
    has('فاطمة', 'فاطمه', 'spelling-taa-marbuta')
    has('مُحَمَّد', 'محمد', 'spelling-tashkeel')
    has('مـحـمـد', 'محمد', 'spelling-tatweel')
    has('أحمد', 'احمد', 'spelling-hamza')
    has('عبد الله', 'عبدالله', 'spelling-spacing')
    has('أحمد\u200f', 'أحمد', 'spelling-invisible')
  })

  test('IDN-13 titles, lineage and kunya are read, and a title that contradicts the gender holds the verdict', () => {
    expect(verdict('د. سامي الحلبي', 'سامي الحلبي')).toBe('same')
    expect(verdict('خالد بن ماجد العتيبي', 'خالد ماجد العتيبي')).toBe('same')
    expect(verdict('حسن أبي طالب', 'حسن ابو طالب')).toBe('same')
    expect(verdict('السيد محمد علي', 'محمد علي')).toBe('likely')
    expect(verdict('سيد محمد', 'السيد محمد')).toBe('likely')
    expect(verdict('الحاج رضا صابر', 'الحاجة رضا صابر')).toBe('unsure')
    expect(verdict('نور بن سالم', 'نور بنت سالم')).toBe('unsure')
  })

  test('IDN-14 word order: a family name moved to the front is the same name, two given names are not', () => {
    expect(verdict('العتيبي، خالد ماجد', 'خالد ماجد العتيبي')).toBe('same')
    expect(verdict('Abdallah, Mohamed', 'محمد عبد الله')).toBe('same')
    expect(verdict('الشرقاوي محمد أحمد', 'محمد أحمد الشرقاوي')).toBe('same')
    expect(verdict('محمد أحمد', 'أحمد محمد')).toBe('different')
  })

  test('IDN-15 limits are data: each names a flag, a verdict and a reason in two languages, with unique ids', () => {
    expect(new Set(VERDICT_LIMITS.map((l) => l.id)).size).toBe(VERDICT_LIMITS.length)
    for (const l of VERDICT_LIMITS) expect(l.max !== 'same' && l.why.ar.length > 10 && l.why.en.length > 10).toBe(true)
    expect(THRESHOLDS.same).toBeGreaterThan(THRESHOLDS.likely)
  })
})

describe('Latin spellings', () => {
  test('IDN-16 «Mohamed», «Muhammad», «Mohammed», «Mo7amed» all read as «محمد» on one phone; «Mhmd» only as likely', () => {
    for (const s of ['Mohamed', 'Muhammad', 'Mohammed', 'Mohammad', 'Mouhamed', 'Mo7amed', 'MOHAMED']) expect([s, verdict(`${s} Khaled`, 'محمد خالد')]).toEqual([s, 'same'])
    expect(verdict('Mhmd Khaled', 'محمد خالد')).toBe('likely')
    for (const s of ['Abdallah', 'Abd Allah', 'Abdulla', 'Abdullah', '3abdallah']) expect([s, verdict(`Khaled ${s}`, 'خالد عبدالله')]).toEqual([s, 'same'])
    for (const s of ['Abdelrahman', 'Abdul Rahman', 'Abdurrahman', 'Abd El-Rahman', '3abdelra7man']) expect([s, verdict(`${s} Khaled`, 'عبد الرحمن خالد')]).toEqual([s, 'same'])
    for (const s of ['Taha', 'Tarek', 'Tare2', 'Tariq']) expect([s, verdict(`${s} Khaled`, s === 'Taha' ? 'طه خالد' : 'طارق خالد')]).toEqual([s, 'same'])
  })

  test('IDN-17 «Yousef» is «يوسف»; «Joseph» is not assumed to be', () => {
    expect(verdict('Yousef Adel', 'يوسف عادل')).toBe('same')
    expect(verdict('Joseph Adel', 'يوسف عادل')).toBe('different')
    expect(verdict('Joseph Adel', 'Yousef Adel')).toBe('different')
  })

  test('IDN-18 a spelling with two known readings names them and stays below «same»', () => {
    const r = both('سامر لبيب', 'Samir Labib')
    expect(r.verdict).toBe('likely')
    expect(r.evidence.find((e) => e.code === 'transliteration-ambiguous')?.message.ar).toContain('سمير')
    for (const [a, b] of [['عمر', 'Amr'], ['عمرو', 'Omar'], ['حسن', 'Hussein'], ['محمود', 'Mohamed'], ['أمينة', 'Amin'], ['أمين', 'Amina'], ['علاء', 'Ola'], ['علا', 'Alaa'], ['سعد', 'Saeed'], ['نور', 'Noura']] as const) {
      expect([a, b, both(`${a} خالد`, `${b} Khaled`).verdict === 'same']).toEqual([a, b, false])
    }
  })

  test('IDN-19 the lattice keeps every reading and its edges join into whole paths', () => {
    const lattice = latinLattice('Sa3id')
    const paths = (at: number): string[] => (at === lattice.latin.length ? [''] : lattice.edges.filter((e) => e.from === at).flatMap((e) => e.readings.flatMap((r) => paths(e.to).map((rest) => r.arabic + rest))))
    const all = new Set(paths(0))
    for (const s of ['سعيد', 'سعد', 'صعيد', 'ساعد']) expect([s, all.has(s)]).toEqual([s, true])
    expect(all.has('سيد')).toBe(false)
  })

  test('IDN-20 every known name spelled in Latin letters never becomes a sure match of another name, except the listed pairs', () => {
    // «Hassan» for «حسّان» reads as the far commoner «حسن»: a limit written in the README.
    const reader = new NameReader()
    const known = ['محمد', 'محمود', 'أحمد', 'حامد', 'حمد', 'حسن', 'حسين', 'سعد', 'سعيد', 'سمير', 'سامر', 'سالم', 'سليم', 'عمر', 'عمرو', 'عامر', 'عمار', 'أمير', 'أمين', 'أمينة', 'آمنة', 'علاء', 'علا', 'آلاء', 'هنا', 'هناء', 'نور', 'نورا', 'أنور', 'كريم', 'كريمة', 'جمال', 'جميل', 'رشاد', 'رشيد', 'ماجد', 'مجدي', 'ناصر', 'نصر', 'صالح', 'صلاح', 'منى', 'منير', 'نادر', 'ناديه', 'فارس', 'فراس', 'فريد', 'فريدة', 'إيمان', 'أيمن']
    const spelled: Record<string, string> = { Mohamed: 'محمد', Mahmoud: 'محمود', Ahmed: 'أحمد', Hassan: 'حسن', Hussein: 'حسين', Saad: 'سعد', Saeed: 'سعيد', Samir: 'سمير', Samer: 'سامر', Salem: 'سالم', Selim: 'سليم', Omar: 'عمر', Amr: 'عمرو', Amer: 'عامر', Ammar: 'عمار', Amir: 'أمير', Amin: 'أمين', Amina: 'أمينة', Amna: 'آمنة', Alaa: 'علاء', Ola: 'علا', Hana: 'هنا', Hanaa: 'هناء', Nour: 'نور', Noura: 'نورا', Anwar: 'أنور', Karim: 'كريم', Karima: 'كريمة', Gamal: 'جمال', Gamil: 'جميل', Rashad: 'رشاد', Rashid: 'رشيد', Maged: 'ماجد', Magdy: 'مجدي', Nasser: 'ناصر', Nasr: 'نصر', Saleh: 'صالح', Salah: 'صلاح', Mona: 'منى', Mounir: 'منير', Nader: 'نادر', Fares: 'فارس', Firas: 'فراس', Farid: 'فريد', Farida: 'فريدة', Iman: 'إيمان', Ayman: 'أيمن' }
    const part = (s: string) => (reader.read(s).pieces[0] as { part: Parameters<NameReader['compare']>[0] }).part
    const wrong: string[] = []
    for (const [latin, arabic] of Object.entries(spelled)) {
      expect([latin, reader.compare(part(latin), part(arabic)).kind]).not.toEqual([latin, 'distinct'])
      for (const other of known) if (part(other) !== part(arabic) && reader.compare(part(latin), part(other)).kind === 'transliteration') wrong.push(`${latin}=${other}`)
    }
    expect(wrong).toEqual([])
  })
})

describe('name knowledge', () => {
  test('IDN-21 the corpus spelling groups match, and the groups of different names do not', () => {
    const file = JSON.parse(readFileSync(new URL('../../../../knowledge/data/fixtures/names.json', import.meta.url), 'utf8')) as { data: { cases: Array<{ id: string; input: { text: string }; tags: string[] }> } }
    const groups = new Map<string, string[]>()
    for (const c of file.data.cases) for (const t of c.tags) if (t.startsWith('group:')) groups.set(t, [...(groups.get(t) ?? []), c.input.text])
    expect(groups.size).toBeGreaterThan(15)
    for (const [group, names] of groups) {
      if (group === 'group:omar-amr' || group === 'group:aal-hamdan') continue
      for (const n of names) expect([group, n, verdict(`${n} السيد`, `${names[0] as string} السيد`)]).toEqual([group, n, 'same'])
    }
    expect(verdict('عُمَر السيد', 'عَمْرو السيد')).toBe('different')
    expect(verdict('سالم ال حمدان', 'سالم الحمدان')).toBe('different')
  })

  test('IDN-22 the fold keeps the hamza that separates two names and drops the marks that do not', () => {
    expect(foldArabicWord('علاء')).not.toBe(foldArabicWord('علا'))
    expect(foldArabicWord('مُؤْمِن')).toBe(foldArabicWord('مومن'))
    expect(foldArabicWord('رءوف')).toBe(foldArabicWord('رؤوف'))
    expect(foldArabicWord('ﻣﺤﻤﺪ')).toBe('محمد')
  })

  test('IDN-23 one slip of the keyboard, checked against a plain edit distance on 2000 seeded pairs (seed 23)', () => {
    const random = mulberry32(23)
    const letters = 'ابتس'
    const word = (): string => Array.from({ length: 3 + Math.floor(random() * 3) }, () => letters[Math.floor(random() * 4)]).join('')
    const naive = (a: string, b: string): boolean => {
      if (a === b) return true
      const out = new Set<string>()
      for (let i = 0; i <= a.length; i++) {
        out.add(a.slice(0, i) + a.slice(i + 1))
        for (const c of letters) out.add(a.slice(0, i) + c + a.slice(i)).add(a.slice(0, i) + c + a.slice(i + 1))
        if (i + 1 < a.length) out.add(a.slice(0, i) + a[i + 1] + a[i] + a.slice(i + 2))
      }
      return out.has(b)
    }
    for (let k = 0; k < 2000; k++) {
      const a = word()
      const b = random() < 0.5 ? word() : a.slice(0, 1) + letters[Math.floor(random() * 4)] + a.slice(2)
      expect([a, b, isClose(a, b)]).toEqual([a, b, naive(a, b)])
    }
  })
})

describe('findDuplicates', () => {
  const list: IdentityRecord[] = [
    { name: 'محمد عبدالله', phones: '01012345678', code: 'C-1' },
    { name: 'سعيد كمال', phones: '01112223334', code: 'C-2' },
    { name: 'محمد عبد الله', phones: '+201012345678', code: 'C-3' },
    { name: 'Mohamed Abdallah', phones: '010 12345678', code: 'C-4' },
    { name: 'منى عبد الله', phones: '01012345678', code: 'C-5' },
  ]

  test('IDN-24 three spellings of one customer are one group, and the relative on the same phone is not in it', () => {
    const r = findDuplicates(list)
    expect(r.groups.map((g) => g.members)).toEqual([[0, 2, 3]])
    expect(r.groups[0]?.weakest).toBe('same')
    expect(r.groups[0]?.links.length).toBeGreaterThanOrEqual(2)
    for (const l of r.groups[0]?.links ?? []) expect(l.evidence.length).toBeGreaterThan(0)
  })

  test('IDN-25 no chains: A matches B, B matches C, A contradicts C', () => {
    const chain: IdentityRecord[] = [
      { name: 'محمد أحمد علي', phones: ['01012345678'] },
      { name: 'محمد أحمد', phones: ['01012345678', '01198765432'] },
      { name: 'محمد أحمد حسن', phones: ['01198765432'] },
    ]
    const r = findDuplicates(chain)
    expect(r.groups).toHaveLength(1)
    expect(r.groups[0]?.members).toHaveLength(2)
    expect(r.separated).toHaveLength(1)
    expect(r.separated[0]?.because).toEqual({ a: 0, b: 2, verdict: 'different' })
  })

  test('IDN-26 identical rows need evidence too', () => {
    expect(findDuplicates([{ name: 'محمد أحمد' }, { name: 'محمد أحمد' }]).groups).toEqual([])
    expect(findDuplicates([{ name: 'محمد أحمد', phones: PHONE }, { name: 'محمد أحمد', phones: PHONE }]).groups[0]?.members).toEqual([0, 1])
  })

  test('IDN-27 a phone under many given names is set aside by itself', () => {
    const names = ['أحمد', 'محمد', 'خالد', 'سعيد', 'منى', 'هدى', 'علي', 'حسن', 'كريم', 'طارق']
    const shop = [...names, 'محمد'].map((n, i) => ({ name: `${n} علي`, phones: '01012345678', code: String(i) }))
    const r = findDuplicates(shop)
    expect(r.stats.sharedValues).toBe(1)
    expect(r.groups).toEqual([])
  })

  test('IDN-28 a rare name is found without any shared number, a common one is not', () => {
    const r = findDuplicates([{ name: 'شاهندة مجدي الطوبجي' }, { name: 'محمد أحمد' }, { name: 'شاهنده مجدى الطوبجى' }, { name: 'محمد احمد' }])
    expect(r.groups.map((g) => [g.members, g.weakest])).toEqual([[[0, 2], 'likely']])
  })

  test('IDN-29 every two members of a group reach the minimum when compared again, and minimum «same» only removes groups', () => {
    const r = findDuplicates(list)
    for (const g of r.groups) for (const x of g.members) for (const y of g.members) if (x < y) expect(['same', 'likely']).toContain(compareIdentity(list[x] as IdentityRecord, list[y] as IdentityRecord).verdict)
    expect(findDuplicates(list, { minimum: 'same' }).groups.length).toBeLessThanOrEqual(r.groups.length)
    expect(findDuplicates([]).groups).toEqual([])
  })
})

describe('findSimilar', () => {
  const stored = [
    { name: 'محمد عبد الله السيد', phones: '01012345678', id: 1 },
    { name: 'محمود عبد الله', phones: '01112345678', id: 2 },
    { name: 'سارة حداد', phones: '01212345678', id: 3 },
    { name: 'Mohamed Abdallah', phones: '01512345678', id: 4 },
  ]
  const index = createIdentityIndex(stored)

  test('IDN-30 an unfinished name finds the record it is the start of, and says so', () => {
    const [first] = findSimilar({ name: 'محمد عب' }, index)
    expect(first?.record.id).toBe(1)
    expect(first?.evidence.map((e) => e.code)).toContain('typed-so-far')
    expect(first?.verdict).toBe('unsure')
    expect(findSimilar({ name: 'سا' }, index)[0]?.record.id).toBe(3)
  })

  test('IDN-31 a finished name is found in the other script, and a shared phone lifts it', () => {
    expect(findSimilar({ name: 'محمد عبدالله' }, index).map((r) => r.record.id).sort()).toEqual([1, 4])
    const [best] = findSimilar({ name: 'محمد عبدالله', phones: '+201512345678' }, index)
    expect([best?.record.id, best?.verdict]).toEqual([4, 'same'])
  })

  test('IDN-32 it never returns the record being edited, respects the limit and does not change the index', () => {
    expect(findSimilar({ name: 'سارة حداد' }, index, { except: 2 })).toEqual([])
    expect(findSimilar({ name: 'محمد' }, index, { limit: 1 })).toHaveLength(1)
    const before = JSON.stringify(findSimilar({ name: 'محمد عب' }, index))
    for (const q of ['زقزوق', 'Xyz', '', '😀', 'محمد']) findSimilar({ name: q }, index)
    expect(JSON.stringify(findSimilar({ name: 'محمد عب' }, index))).toBe(before)
  })

  test('IDN-33 a half-typed phone finds its record', () => {
    const r = findSimilar({ name: '', phones: '01212' }, index)
    expect(r[0]?.record.id).toBe(3)
    expect(r[0]?.evidence.map((e) => e.code)).toContain('phone-typed-so-far')
  })
})

describe('suggestMerge', () => {
  test('IDN-34 no value is lost, and what differs waits for a person', () => {
    const a = { name: 'محمد عبدالله', phones: '01012345678', note: 'عميل قديم', balance: 5 }
    const b = { name: 'Mohamed Abdallah', phones: ['+201012345678', '0111 234 5670'], email: 'm@example.com', note: 'يفضل المساء', balance: 5 }
    const m = suggestMerge(a, b as never)
    const by = Object.fromEntries(m.fields.map((f) => [f.field, f]))
    expect(m.advice).toBe('review')
    expect(m.decide).toEqual(['name', 'note'])
    expect(by.name?.proposed).toBeNull()
    expect(by.phones?.proposed).toEqual(['+201012345678', '+201112345670'])
    expect(by.phones?.values.map((v) => v.value)).toEqual(['01012345678', '+201012345678', '0111 234 5670'])
    expect(by.email).toMatchObject({ status: 'fill', proposed: 'm@example.com' })
    expect(by.balance?.status).toBe('same')
  })

  test('IDN-35 a fuller name is proposed only when it contradicts nothing; two people are kept apart', () => {
    const p = { phones: PHONE }
    expect(suggestMerge({ name: 'محمد أحمد', ...p }, { name: 'محمد أحمد الشرقاوي', ...p }).fields[0]).toMatchObject({ status: 'combine', proposed: 'محمد أحمد الشرقاوي' })
    const apart = suggestMerge({ name: 'أحمد علي', ...p }, { name: 'منى علي', ...p })
    expect(apart.advice).toBe('keep-apart')
    expect(apart.decide).toEqual(['name'])
    expect(suggestMerge({ name: 'محمد أحمد', nationalId: '29001011234567' }, { name: 'محمد أحمد', nationalId: '28805051234567' }).decide).toEqual(['nationalId'])
  })
})

describe('properties', () => {
  const WORDS = ['محمد', 'أحمد', 'عبد', 'الله', 'عبدالله', 'علاء', 'علا', 'بن', 'بنت', 'أبو', 'آل', 'ال', 'السيد', 'د.', 'م/', 'الشرقاوي', 'Mohamed', 'Abd', 'Al', 'El-Din', 'Samir', '3omar', 'م.', 'K.', '،', '(Mido)', '😀', '\u200f', '١٢', 'ء', 'ـ', "'", '-', 'پریسا', 'Иван', '\ud800', 'علي', 'على', 'حسن', 'Hassan']
  const PHONES = ['01012345678', '+201012345678', '٠١٠١٢٣٤٥٦٧٨', '0501234567', '+966501234567', '01000000000', 'x', '', '+', '0225551234', '+971501234567']
  const IDS = ['29001011234567', '29001011234568', '1012345678', '000000', '', 'A1234567']
  const make = (random: () => number): IdentityRecord => {
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)] as T
    const r: IdentityRecord = { name: Array.from({ length: Math.floor(random() * 5) }, () => pick(WORDS)).join(pick([' ', ' ', '  ', ''])) }
    if (random() < 0.7) r.phones = random() < 0.5 ? pick(PHONES) : [pick(PHONES), pick(PHONES)]
    if (random() < 0.3) r.email = pick(['a@b.co', 'A@B.CO ', 'info@b.co', '@', 'x'])
    if (random() < 0.3) r.nationalId = pick(IDS)
    if (random() < 0.3) r.address = pick(['5 شارع النخيل، القاهرة', '٥ ش النخيل القاهرة', 'x', ''])
    if (random() < 0.3) r.code = pick(['1', '٢', ''])
    return r
  }

  test('IDN-36 symmetric: 4000 seeded pairs give one verdict, score and set of limits both ways (seed 36)', () => {
    const random = mulberry32(36)
    for (let i = 0; i < 4000; i++) {
      const a = make(random)
      const b = make(random)
      const x = compareIdentity(a, b)
      const y = compareIdentity(b, a)
      expect([a, b, y.verdict, y.score, y.limits.map((l) => l.id), codes(y).map(flip).sort()]).toEqual([a, b, x.verdict, x.score, x.limits.map((l) => l.id), codes(x).sort()])
      expect(x.evidence.reduce((s, e) => s + e.points, 0)).toBe(x.score)
    }
    function flip(code: string): string {
      return code === 'only-in-a' ? 'only-in-b' : code === 'only-in-b' ? 'only-in-a' : code
    }
  })

  test('IDN-37 reflexive: a record is never «different» from itself, and is «same» with two names and a phone (seed 37)', () => {
    const random = mulberry32(37)
    for (let i = 0; i < 1500; i++) {
      const a = make(random)
      expect([a, compareIdentity(a, { ...a }).verdict]).not.toEqual([a, 'different'])
    }
    expect(verdict('محمد أحمد', 'محمد أحمد')).toBe('same')
  })

  test('IDN-38 the hard rules hold on 3000 seeded pairs: two identity numbers or no shared identifier never give «same» (seed 38)', () => {
    const random = mulberry32(38)
    for (let i = 0; i < 3000; i++) {
      const a = make(random)
      const b = make(random)
      const conflict = compareIdentity({ ...a, nationalId: '29001011234567' }, { ...b, nationalId: '28805051234567' })
      expect(conflict.verdict).not.toBe('same')
      const nameOnly = compareIdentity({ name: a.name, address: a.address ?? null }, { name: a.name, address: a.address ?? null })
      expect(nameOnly.verdict).not.toBe('same')
    }
  })

  test('IDN-39 the groups do not depend on the order of the records: 60 seeded lists, shuffled (seed 39)', () => {
    const random = mulberry32(39)
    for (let round = 0; round < 60; round++) {
      const records = Array.from({ length: 40 }, () => make(random))
      const order = records.map((_, i) => i)
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[order[i], order[j]] = [order[j] as number, order[i] as number]
      }
      const shuffled = order.map((i) => records[i] as IdentityRecord)
      const plain = findDuplicates(records)
      const mixed = findDuplicates(shuffled)
      const content = (rs: readonly IdentityRecord[], members: readonly number[]): string => members.map((m) => JSON.stringify(rs[m])).sort().join('\n')
      expect(mixed.groups.map((g) => content(shuffled, g.members)).sort()).toEqual(plain.groups.map((g) => content(records, g.members)).sort())
      expect(mixed.separated.length).toBe(plain.separated.length)
      for (const g of plain.groups) for (const x of g.members) for (const y of g.members) if (x < y) expect(['same', 'likely']).toContain(compareIdentity(records[x] as IdentityRecord, records[y] as IdentityRecord).verdict)
    }
  })

  test('IDN-40 nothing throws on odd input, and the input is not changed', () => {
    const odd = [{ name: undefined }, { name: null }, { name: 5 }, { name: 'a'.repeat(5000) }, { name: 'محمد '.repeat(300) }, { name: '\ud800\udfff ((((' }, { name: 'x', phones: [null, 5, ''] }, { name: 'x', email: 7, nationalId: 29001011234567, address: {}, code: 0 }] as unknown as IdentityRecord[]
    const frozen = JSON.stringify(odd)
    for (const a of odd) for (const b of odd) expect(['same', 'likely', 'unsure', 'different']).toContain(compareIdentity(a, b).verdict)
    expect(findDuplicates(odd).stats.records).toBe(odd.length)
    for (const a of odd) {
      findSimilar(a, createIdentityIndex(odd))
      suggestMerge(a, odd[0] as IdentityRecord)
    }
    expect(JSON.stringify(odd)).toBe(frozen)
  })
})

/** Causes a blind evaluation found behind one person called `different`, and one pair called `same` too easily. */
describe('titles, spellings and pet names', () => {
  test('IDN-48 everyday titles do not make two people of one', () => {
    for (const [a, b] of [['كابتن هاني رمزي', 'هاني رمزي'], ['مدام سعاد حسن', 'سعاد حسن'], ['الباشمهندس شريف نجيب', 'شريف نجيب'], ['باش مهندس شريف نجيب', 'شريف نجيب'], ['Madam Mona Fouad', 'منى فؤاد']] as const) expect([a, verdict(a, b)]).toEqual([a, 'same'])
    // A title that is also a name, or a letter that may be an initial, is worth a look.
    for (const [a, b] of [['د محمد علي', 'محمد علي'], ['م خالد منصور', 'خالد منصور'], ['حاج محمود رزق', 'محمود رزق'], ['عم حسن سيد', 'حسن سيد'], ['اللواء أحمد فتحي', 'أحمد فتحي'], ['المستشار كمال صبري', 'كمال صبري']] as const) expect([a, verdict(a, b)]).toEqual([a, 'likely'])
  })

  test('IDN-49 «مدام محمد علي» is not محمد علي, and a title hides no other difference', () => {
    for (const [a, b] of [['مدام محمد علي', 'محمد علي'], ['المدام أحمد حسن', 'أحمد حسن'], ['Mrs Mohamed Ali', 'محمد علي']] as const) expect([a, verdict(a, b)]).toEqual([a, 'unsure'])
    expect(verdict('مدام نور علي', 'نور علي')).toBe('likely')
    for (const [a, b] of [['كابتن محمد أحمد حسن', 'أحمد حسن'], ['كابتن أمين علي', 'أمينة علي'], ['مدام هدى علي', 'هادي علي'], ['د محمد علي', 'منى محمد علي']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'different'])
  })

  test('IDN-50 borrowed letters, foreign names and the forms of «منة الله» are one name', () => {
    for (const [a, b] of [['چيهان فؤاد', 'جيهان فؤاد'], ['چيهان فؤاد', 'Jihan Fouad'], ['ڤيكتور نادر', 'Victor Nader'], ['جورج عادل', 'George Adel'], ['كريستين نبيل', 'Christine Nabil'], ['چوزيف نادر', 'Joseph Nader'], ['منة الله محمد', 'منت الله محمد'], ['منة الله محمد', 'Mennatallah Mohamed'], ['هبة الله سعيد', 'Hebatallah Said']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'same'])
    for (const [a, b] of [['منة الله محمد', 'منه محمد'], ['منة الله محمد', 'Menna Mohamed'], ['آية الله حسن', 'اية حسن'], ['مايكل سمير', 'Michael Samir']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'likely'])
  })

  test('IDN-51 foreign names that only look alike stay two people', () => {
    for (const [a, b] of [['جورج عادل', 'جرجس عادل'], ['George Adel', 'جرجس عادل'], ['ماري عادل', 'Maria Adel'], ['Mary Adel', 'مريم عادل'], ['كريستين عادل', 'Christina Adel'], ['جولي عادل', 'Julia Adel'], ['يوسف عادل', 'Joseph Adel'], ['بيتر مجدي', 'Petra Magdy'], ['هبة الله سعيد', 'عبد الله سعيد']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'different'])
    expect(verdict('Michel Adel', 'Michelle Adel')).not.toBe('same')
  })

  test('IDN-52 a pet name on the same phone is unsure, never same, and only for a name it is used for', () => {
    for (const [a, b] of [['ميدو علي', 'محمد علي'], ['Mido Ali', 'محمد علي'], ['حمادة صلاح', 'أحمد صلاح'], ['زيزو صلاح', 'عبد العزيز صلاح'], ['فطوم صلاح', 'فاطمة صلاح'], ['عبده صلاح', 'عبد الرحمن صلاح'], ['كيمو علي', 'Karim Ali'], ['زيزو', 'عبدالعزيز']] as const) {
      const r = both(a, b)
      expect([a, b, r.verdict, codes(r).includes('nickname')]).toEqual([a, b, 'unsure', true])
    }
    for (const [a, b] of [['ميدو علي', 'منى علي'], ['فطوم علي', 'محمد علي'], ['عبده علي', 'محمد علي'], ['كيمو علي', 'محمد علي'], ['ميدو حسن', 'محمد علي']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'different'])
    const everything = { phones: PHONE, email: 'm.ali@example.com', nationalId: '29001011234567' }
    expect(compareIdentity({ name: 'ميدو علي', ...everything }, { name: 'محمد علي', ...everything }).verdict).toBe('unsure')
  })

  test('IDN-53 «يسرى» and «يسري» can be a woman and a man; one spelling on both sides, or a name of one sex, is not in doubt', () => {
    for (const [a, b] of [['يسرى', 'يسري'], ['يسرى أحمد', 'يسري أحمد'], ['بشرى أحمد', 'بشري أحمد'], ['تقى أحمد', 'تقي أحمد'], ['حسنى أحمد', 'حسني أحمد'], ['Yosra Ahmed', 'يسري أحمد'], ['Yosra Ahmed', 'Yousry Ahmed']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'unsure'])
    for (const [a, b] of [['يسرى أحمد', 'يسرى احمد'], ['Yosra Ahmed', 'يسرى أحمد'], ['صبرى أحمد', 'صبري أحمد'], ['على أحمد', 'علي أحمد'], ['هدى أحمد', 'هدي أحمد'], ['محمد يسرى', 'محمد يسري']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'same'])
  })

  test('IDN-54 French and English spelling habits give another reading, never a sure one', () => {
    for (const [a, b] of [['شيرين حسن', 'Sherine Hassan'], ['شيرين حسن', 'Cherine Hassan'], ['ياسمين حسن', 'Jasmine Hassan'], ['جمال حسن', 'Djamal Hassan'], ['يوسف حسن', 'Joussef Hassan'], ['جيهان حسن', 'Jehane Hassan'], ['سيرين حسن', 'Serine Hassan'], ['Yasmine Hassan', 'Jasmine Hassan']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'likely'])
    for (const [a, b] of [['شيرين حسن', 'Nesrine Hassan'], ['نادين حسن', 'Nadia Hassan'], ['ياسمين حسن', 'Yassin Hassan'], ['سيرين حسن', 'Sherine Hassan'], ['Jasmine Hassan', 'Yassine Hassan'], ['جمال حسن', 'Yamal Hassan'], ['سوسن حسن', 'Susan Hassan'], ['نادية حسن', 'Nadine Hassan']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'different'])
  })

  test('IDN-55 «نرمين» and «نيرمين» are one name, and «باجنيد» may be written apart', () => {
    expect(verdict('نرمين حسن', 'نيرمين حسن')).toBe('same')
    expect(verdict('سالم باجنيد', 'سالم با جنيد')).toBe('same')
    expect(verdict('خالد باجنيد', 'سالم با جنيد')).toBe('different')
  })

  test('IDN-56 a kunya before a name is not the name; a kunya on its own is of a parent', () => {
    for (const [a, b] of [['ام سعود منيرة الدوسري', 'منيرة الدوسري'], ['أبو محمد خالد الدوسري', 'خالد الدوسري']] as const) {
      expect([a, verdict(a, b)]).toEqual([a, 'likely'])
      expect(both(a, b).limits.map((l) => l.id)).toContain('kunya')
    }
    for (const [a, b] of [['ام سعود', 'سعود'], ['ام سعود منيرة الدوسري', 'سعود الدوسري'], ['ابو بكر سالم', 'سالم بكر'], ['ام خالد', 'ام فهد']] as const) expect([a, b, verdict(a, b)]).toEqual([a, b, 'different'])
  })

  test('IDN-57 a relative is not the person named after the word for the relation', () => {
    for (const a of ['بنت', 'ابن', 'حرم', 'زوجة', 'والدة', 'أخت']) expect([a, verdict(`${a} الحاج محمود عادل`, 'الحاج محمود عادل')]).toEqual([a, 'different'])
    expect(verdict('بنت الحاج محمود', 'الحاج محمود')).toBe('different')
    expect(verdict('بنت خالد حسن', 'بنت خالد حسن')).toBe('same')
    expect(verdict('بن حازم الحربي', 'ابن حازم الحربي')).toBe('same')
  })

  test('IDN-58 a business and a person on one phone are a question; without a shared number they are two', () => {
    for (const [a, b] of [['شركة النور للتجارة', 'خالد حسن'], ['بقالة أبو خالد', 'خالد حسن'], ['مؤسسة خالد حسن', 'خالد حسن'], ['Al Noor Trading Co', 'Khaled Hassan']] as const) {
      const r = both(a, b)
      expect([a, r.verdict, codes(r).includes('business-and-person')]).toEqual([a, 'unsure', true])
      expect(verdict(b, a)).toBe('unsure')
    }
    expect(compareIdentity({ name: 'شركة النور' }, { name: 'خالد حسن' }).verdict).toBe('different')
  })

  test('IDN-59 «هناء» and «هنا» on one phone are a question both ways: two names, and one often typed for the other', () => {
    for (const [a, b] of [['هنا', 'هناء'], ['صفا', 'صفاء'], ['وفا', 'وفاء'], ['سنا', 'سناء']] as const) {
      expect([a, verdict(`${a} محمد`, `${b} محمد`)]).toEqual([a, 'unsure'])
      expect([b, verdict(`${b} محمد`, `${a} محمد`)]).toEqual([b, 'unsure'])
      expect(['likely', 'unsure']).toContain(verdict(`خالد ${a}`, `خالد ${b}`))
    }
  })
})
