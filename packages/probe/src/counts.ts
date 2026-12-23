// Checks on visible text alone: counted nouns, mixed digit sets, programming values and English dates.
// Pure. A verdict is only given for nouns whose forms are listed here; the rest is left to a person.
import { asciiDigits, stripInvisible } from './arabic.ts'
import type { Severity, Status } from './types.ts'

export interface TextIssue {
  rule: 'HZP-NUM-001' | 'HZP-NUM-002' | 'HZP-NUM-003' | 'HZP-NUM-004'
  status: Status
  severity: Severity
  found: string
  /** What a careful writer would show, when it is known. */
  expected: string
}

// singular | dual | plural | accusative singular
const NOUNS = `منتج منتجان منتجات منتجًا
طلب طلبان طلبات طلبًا
عنصر عنصران عناصر عنصرًا
نتيجة نتيجتان نتائج نتيجة
رسالة رسالتان رسائل رسالة
إشعار إشعاران إشعارات إشعارًا
تعليق تعليقان تعليقات تعليقًا
تقييم تقييمان تقييمات تقييمًا
عميل عميلان عملاء عميلًا
مستخدم مستخدمان مستخدمين مستخدمًا
موظف موظفان موظفين موظفًا
شخص شخصان أشخاص شخصًا
ملف ملفان ملفات ملفًا
صورة صورتان صور صورة
يوم يومان أيام يومًا
شهر شهران أشهر شهرًا
سنة سنتان سنوات سنة
أسبوع أسبوعان أسابيع أسبوعًا
ساعة ساعتان ساعات ساعة
دقيقة دقيقتان دقائق دقيقة
ثانية ثانيتان ثوانٍ ثانية
مرة مرتان مرات مرة
قطعة قطعتان قطع قطعة
فاتورة فاتورتان فواتير فاتورة
مهمة مهمتان مهام مهمة
مشروع مشروعان مشاريع مشروعًا
فرع فرعان فروع فرعًا
حساب حسابان حسابات حسابًا
درس درسان دروس درسًا
سؤال سؤالان أسئلة سؤالًا
حقل حقلان حقول حقلًا
سجل سجلان سجلات سجلًا
كتاب كتابان كتب كتابًا
مقال مقالان مقالات مقالًا`
  .split('\n')
  .map((line) => {
    const [one, two, few, many] = line.split(' ') as [string, string, string, string]
    return { one, two, few, many }
  })

const bare = (w: string): string => w.replace(/[\u064b-\u0652]/g, '')
const bySurface = new Map<string, { noun: (typeof NOUNS)[number]; form: 'one' | 'two' | 'few' | 'many' }>()
for (const noun of NOUNS) {
  // Later forms do not overwrite: for feminine nouns the accusative is written like the singular.
  for (const form of ['one', 'two', 'few', 'many'] as const) if (!bySurface.has(bare(noun[form]))) bySurface.set(bare(noun[form]), { noun, form })
}

/** Words before a number that make it a label, not a count: «صفحة 3», «الساعة 5 يوم الأحد». */
const LABEL_BEFORE = /(?:رقم|صفحة|خطوة|الخطوة|المستوى|الفصل|القسم|الدرس|الساعة|الإصدار|الطابق|الغرفة|سنة|عام|[A-Za-z#№:/-])\s*$/u

const PARTICLE = /^(?:من|في|على|إلى|عن|أو|ثم|هو|هي|لا|لم|لن|ما|مع|كل|ليس|ليست|كان|كانت|قبل|بعد|حتى|أم|إن|أن|و\p{L}+)$/u
const MONTH = /^(?:يناير|فبراير|مارس|[أا]بريل|مايو|يونيو|يونيه|يوليو|يوليه|[أا]غسطس|سبتمبر|[أا]كتوبر|نوفمبر|ديسمبر|شباط|[آا]ذار|نيسان|[أا]يار|حزيران|تموز|[آا]ب|[أا]يلول|محرم|صفر|ربيع|جمادى|رجب|شعبان|رمضان|شوال)$/u

const categoryOf = (n: number): 'zero' | 'one' | 'two' | 'few' | 'many' | 'other' => {
  if (n <= 2) return (['zero', 'one', 'two'] as const)[n]!
  const r = n % 100
  return r >= 3 && r <= 10 ? 'few' : r >= 11 ? 'many' : 'other'
}

const COUNTED = /(?<![\d\p{L}.,:/٫٬+-])(\d{1,3}(?:[,٬]\d{3})+|\d{1,6})[ \u00a0\u202f]+(\p{Script=Arabic}[\p{Script=Arabic}\p{M}]*)(?=([ \u00a0]+\p{L}+)?)/gu

export interface CountedPhrase {
  n: number
  noun: string
  phrase: string
  known: boolean
  issue: TextIssue | null
}

export function countedPhrases(text: string): CountedPhrase[] {
  const clean = asciiDigits(stripInvisible(text))
  const out: CountedPhrase[] = []
  for (const m of clean.matchAll(COUNTED)) {
    if (LABEL_BEFORE.test(clean.slice(0, m.index))) continue
    const n = Number(m[1]!.replace(/\D/g, ''))
    const noun = m[2]!
    const phrase = `${m[1]} ${noun}`
    const entry = bySurface.get(bare(noun))
    if (!entry) {
      // «2026 الساعة», «23 ديسمبر»: a definite noun or a month is not counted.
      if (n > 999 || /^ال/u.test(noun) || MONTH.test(noun) || PARTICLE.test(noun)) continue
      out.push({ n, noun, phrase, known: false, issue: null })
      continue
    }
    const { form } = entry
    const cat = categoryOf(n)
    let status: Status | null = null
    if (cat === 'few' && form !== 'few') status = 'proven'
    else if ((cat === 'many' || cat === 'other' || cat === 'one') && form === 'few') status = 'proven'
    else if (cat === 'two' && form !== 'two') status = 'likely'
    else if (cat === 'many' && form === 'one' && bare(entry.noun.many) !== bare(entry.noun.one)) status = 'likely'
    // «يوم الأحد», «طلب الشراء»: the number may belong to something before the noun.
    if (status === 'proven' && form === 'one' && /^\s+ال/u.test(m[3] ?? '')) status = 'likely'
    const right = { zero: `لا ${entry.noun.few}`, one: entry.noun.one, two: entry.noun.two, few: `${m[1]} ${entry.noun.few}`, many: `${m[1]} ${entry.noun.many}`, other: `${m[1]} ${entry.noun.one}` }[cat]
    out.push({
      n,
      noun,
      phrase,
      known: true,
      issue: status && { rule: 'HZP-NUM-001', status, severity: status === 'proven' ? 'warning' : 'info', found: phrase, expected: right },
    })
  }
  return out
}

const PROGRAM_VALUE = /\[object Object\]|\bInvalid Date\b|(?<![\p{L}\d])NaN(?![\p{L}\d])|(?<![\p{L}\d])undefined(?![\p{L}\d])/u
const MONTHS = 'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?'
const ENGLISH_DATE = new RegExp(`\\b(?:(?:${MONTHS})\\.? \\d{1,2}(?:, ?\\d{4})?|\\d{1,2} (?:${MONTHS})\\.?(?: \\d{4})?)\\b`)

/** `inArabic`: the text is Arabic, or sits in an Arabic page. */
export function textIssues(text: string, inArabic: boolean): TextIssue[] {
  const out: TextIssue[] = []
  for (const p of countedPhrases(text)) if (p.issue) out.push(p.issue)
  const mixed = /[0-9][\u0660-\u0669\u06f0-\u06f9]|[\u0660-\u0669\u06f0-\u06f9][0-9]|[\u0660-\u0669][\u06f0-\u06f9]|[\u06f0-\u06f9][\u0660-\u0669]/u.exec(text)
  if (mixed) {
    const word = /\S*$/.exec(text.slice(0, mixed.index))![0] + /^\S*/.exec(text.slice(mixed.index))![0]
    out.push({ rule: 'HZP-NUM-002', status: 'proven', severity: 'warning', found: word, expected: asciiDigits(word) })
  }
  const program = PROGRAM_VALUE.exec(text)
  if (program) {
    // A sentence about NaN is documentation; NaN alone or beside a unit is a leak.
    const leak = text.trim().length <= 40 || program[0].startsWith('[')
    if (leak) out.push({ rule: 'HZP-NUM-003', status: 'proven', severity: 'error', found: program[0], expected: '' })
  }
  if (inArabic) {
    const date = ENGLISH_DATE.exec(asciiDigits(text))
    if (date) out.push({ rule: 'HZP-NUM-004', status: 'likely', severity: 'warning', found: date[0], expected: '' })
  }
  return out
}
