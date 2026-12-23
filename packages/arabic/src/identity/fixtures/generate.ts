/**
 * Invented customer lists of any size from a seed, with known duplicates: for the timing tests and for false merges
 * at scale. Names are drawn unevenly (a few names are carried by many people, as in a real list).
 */
import type { IdentityRecord } from '../compare'

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const MEN = 'محمد أحمد محمود علي حسن مصطفى إبراهيم خالد عمر يوسف حسين سعيد عبد_الله عبد_الرحمن طارق كريم هاني سامي شريف وليد ياسر ماجد أشرف أيمن عادل جمال كمال حسام هشام عصام سالم صالح ناصر نبيل حامد سعد فهد سلطان تركي فيصل ماهر أمير تامر رامي وائل أسامة أمين فؤاد فاروق إسماعيل عبد_العزيز عبد_الحميد موسى عيسى سليمان عثمان رضا فتحي مجدي عماد علاء جابر رجب رمضان حمزة زياد باسم بدر بلال حاتم حازم خليل رشاد سمير شاكر صابر طلعت عاطف فارس فريد قاسم كامل لبيب مازن مروان منصور نادر نصر هيثم وحيد ياسين نور_الدين سيف_الدين'.split(' ').map((s) => s.replace('_', ' '))
const WOMEN = 'فاطمة مريم سارة منى هدى ليلى نورا هبة آية إيمان أسماء إسراء دعاء زينب سلمى ندى رنا رانيا دينا مها نهى هالة هناء سعاد نجلاء شيماء ياسمين أميرة أمينة أمل حنان سحر عبير غادة مروة إلهام عزة ريم ريهام نادية سميرة بسمة جميلة كريمة لبنى نجوى وفاء شيرين علا'.split(' ')
const FAMILY_ROOTS = 'شرقاو منصور بحير دسوق غامد عتيب حرب زهران شناو طحاو منياو فيوم سيوط قناو بنهاو دمياط رشيد سكندر صعيد عريش بدراو حلوان جيز خولان شاذل رفاع نعمان سلام مغازي عشماو'.split(' ')
const LATIN: Readonly<Record<string, readonly string[]>> = {
  محمد: ['Mohamed', 'Muhammad', 'Mohammed'], أحمد: ['Ahmed', 'Ahmad'], علي: ['Ali', 'Aly'], حسن: ['Hassan'], مصطفى: ['Mostafa', 'Mustafa'], خالد: ['Khaled', 'Khalid'], عمر: ['Omar'], يوسف: ['Youssef', 'Yousef'], سارة: ['Sara', 'Sarah'], منى: ['Mona'], فاطمة: ['Fatma', 'Fatima'], 'عبد الله': ['Abdallah', 'Abdullah'], كريم: ['Karim'], طارق: ['Tarek'], هاني: ['Hany'], محمود: ['Mahmoud'], إبراهيم: ['Ibrahim'], حسين: ['Hussein'],
}

function pick<T>(random: () => number, list: readonly T[]): T {
  // Squaring makes the front of the list common.
  return list[Math.floor(random() ** 2 * list.length)] as T
}

function respell(random: () => number, name: string): string {
  let s = name
  if (random() < 0.4) s = s.replace(/[أإآ]/g, 'ا')
  if (random() < 0.4) s = s.replace(/ى(?=\s|$)/g, 'ي')
  if (random() < 0.4) s = s.replace(/ة(?=\s|$)/g, 'ه')
  if (random() < 0.4) s = s.replace(/عبد /g, 'عبد')
  return s
}

export interface GeneratedList {
  records: IdentityRecord[]
  /** person[i] is the invented person behind records[i]. */
  person: number[]
}

/** `families`: 'few' (30 family names) or 'many' (thousands of invented ones, so many names look rare). */
export function generateRecords(size: number, seed: number, families: 'few' | 'many' = 'few'): GeneratedList {
  const random = mulberry32(seed)
  const digits = (n: number): string => Array.from({ length: n }, () => Math.floor(random() * 10)).join('')
  const mobile = (): string => `01${pick(random, ['0', '1', '2', '5'])}${digits(8)}`
  const letters = 'بتجحخدرزسشصطعغفقكلمن'
  const letter = (): string => letters[Math.floor(random() * letters.length)] as string
  const family = (): string => `ال${families === 'few' ? pick(random, FAMILY_ROOTS) : letter() + letter() + pick(random, ['ا', 'و', 'ي', '']) + letter()}ي`
  const records: IdentityRecord[] = []
  const person: number[] = []
  let next = 0
  while (records.length < size) {
    const who = next++
    const parts = [random() < 0.6 ? pick(random, MEN) : pick(random, WOMEN), pick(random, MEN)]
    if (random() < 0.7) parts.push(pick(random, MEN))
    if (random() < 0.7) parts.push(family())
    const phone = mobile()
    const base: IdentityRecord = { name: parts.join(' '), phones: phone, code: `C-${records.length}` }
    if (random() < 0.2) base.email = `u${who}@example.com`
    records.push(base)
    person.push(who)
    // 5% are entered again, spelled another way; half of those also lose a later name.
    if (random() < 0.05 && records.length < size) {
      let again = parts
      if (parts.length > 2 && random() < 0.5) again = parts.slice(0, parts.length - 1)
      const latin = again.map((p) => LATIN[p]?.[0])
      const name = random() < 0.2 && latin.every((p) => p !== undefined) ? latin.join(' ') : respell(random, again.join(' '))
      records.push({ name, phones: [`+2${phone}`], code: `C-${records.length}` })
      person.push(who)
    }
    // 5% have a relative on the same phone: the same father and family, another given name.
    if (random() < 0.05 && records.length < size) {
      const other = pick(random, random() < 0.5 ? MEN : WOMEN)
      if (other !== parts[0]) {
        records.push({ name: [other, ...parts.slice(1)].join(' '), phones: phone, code: `C-${records.length}` })
        person.push(next++)
      }
    }
  }
  return { records, person }
}
