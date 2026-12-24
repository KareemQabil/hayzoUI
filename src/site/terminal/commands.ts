/**
 * The Arabic terminal's language: `run(line, context)` reads one line and says what to show. Pure, so the page can
 * re-run the whole scrollback when the language or the numerals change; what is stored never does.
 *
 * A line reads as a sentence. «ثم» (then) passes a result on: مبلغ ١٢٥٠٫٥٠ ثم خصم ١٠ ثم قسّم على ٣
 * Commands only call the library. When an engine finds a value ambiguous, the terminal asks and never picks.
 */
import { createSearchIndex, normalizeForSearch } from '@hayzo/arabic'
import { formatDate, parseDateText, toHijri } from '@hayzo/arabic/date'
import { extractFields } from '@hayzo/arabic/extract'
import { compareIdentity } from '@hayzo/arabic/identity'
import { allocate, amountInWords, applyDiscount, formatMoney, parseMoney, type Money } from '@hayzo/arabic/money'
import { formatPhone, parsePhone } from '@hayzo/arabic/phone'
import { parseQuantity, toSpeech } from '@hayzo/arabic/quantity'
import { sanitizeForDisplay, scanText } from '@hayzo/arabic/security'
import type { Bi, SitePrefs } from '../prefs'

export interface Context extends Pick<SitePrefs, 'language' | 'numerals'> {
  /** ISO date that «النهارده» and «بكرة» count from. */
  today: string
}

/** `detail` lines are left out when a later step goes on from this one. */
export type Line =
  | { kind: 'text'; text: Bi; tone?: 'bad' | 'ask' | 'good' | 'muted' }
  /** `stored` values are canonical: same characters whatever the display preferences are. */
  | { kind: 'pair'; label: Bi; value: string; stored?: boolean; detail?: boolean }
  | { kind: 'match'; text: string; ranges: readonly (readonly [number, number])[] }
  /** The text as a grid that gives every character its own cell draws it. */
  | { kind: 'cells'; text: string }
  | { kind: 'choice'; number: number; text: string }
  | { kind: 'help' }

export interface Result {
  lines: Line[]
  /** The complete line each numbered answer runs. */
  choices: string[]
  clear?: boolean
}

type Carried = { money: Money<number> } | null
interface Step {
  lines: Line[]
  carry?: Carried
  /** Replacements for this step, one per possible reading. */
  ask?: { show: string; step: string }[]
  failed?: boolean
}

interface Command {
  id: string
  /** First name is the one shown. Matching ignores tashkeel, hamza seats and final ة/ه. */
  names: { ar: readonly string[]; en: readonly string[] }
  about: Bi
  example: Bi
  run: (rest: string, context: Context, carried: Carried) => Step
}

const text = (ar: string, en: string, tone?: 'bad' | 'ask' | 'good' | 'muted'): Line => ({ kind: 'text', text: { ar, en }, ...(tone ? { tone } : {}) })
const pair = (ar: string, en: string, value: string, stored = false): Line => ({ kind: 'pair', label: { ar, en }, value, ...(stored ? { stored } : {}) })
const fail = (message: Bi, ...more: Line[]): Step => ({ lines: [{ kind: 'text', text: message, tone: 'bad' }, ...more], failed: true })

/** Made-up customers for `ابحث`. */
export const CUSTOMERS = ['أحمد مصطفى', 'إيمان عبد الله', 'فاطمة الزهراء', 'هدى يسري', 'علاء حسن', 'علا حسن', 'مُنى سعيد', 'يحيى شوقي', 'Mona Farid', 'عبدالرحمن فؤاد'] as const
/** The shop `رسالة` reads orders for. */
export const MENU = ['كنافة', 'بسبوسة', 'قهوة', 'شاي', 'طماطم', 'جبنة رومي'] as const
const customers = createSearchIndex([...CUSTOMERS])

const CURRENCY: readonly (readonly [RegExp, 'EGP' | 'SAR'])[] = [
  [/\s*(?:جنيه(?:ا|ًا)?(?:\s+مصري)?|ج\.?\s?م\.?|EGP)$/i, 'EGP'],
  [/\s*(?:ريال(?:ا|ًا)?(?:\s+سعودي)?|ر\.?\s?س\.?|SAR)$/i, 'SAR'],
]
function splitCurrency(input: string): { amount: string; currency: 'EGP' | 'SAR'; word: string } {
  for (const [pattern, currency] of CURRENCY) {
    const found = pattern.exec(input)
    if (found && found.index > 0) return { amount: input.slice(0, found.index), currency, word: found[0].trim() }
  }
  return { amount: input, currency: 'EGP', word: '' }
}

const showMoney = (m: Money, c: Context) => formatMoney(m, { locale: c.language === 'ar' ? 'ar-EG' : 'en-US', numerals: c.numerals })
const storedMoney = (m: Money) => `${m.minor} ${m.currency}`

function moneyStep(rest: string, c: Context): Step {
  const { amount, currency, word } = splitCurrency(rest)
  const again = (value: string) => [c.language === 'ar' ? 'مبلغ' : 'money', value, word].filter(Boolean).join(' ')
  let read = parseMoney(amount, currency)
  if (read.error && !/\p{Nd}/u.test(amount)) {
    // No digits at all: the amount may be said in words.
    const spoken = parseQuantity(amount)
    if (spoken.ambiguity) {
      return {
        lines: [{ kind: 'text', text: spoken.ambiguity.message, tone: 'ask' }],
        ask: spoken.candidates.flatMap((x) => {
          const decimal = x.kind === 'exact' ? x.quantity.decimal : null
          const m = decimal === null ? null : parseMoney(decimal, currency).money
          return decimal !== null && m ? [{ show: showMoney(m, c), step: again(decimal) }] : []
        }),
      }
    }
    if (spoken.quantity?.decimal && spoken.quantity.unit === null) read = parseMoney(spoken.quantity.decimal, currency)
  }
  if (!read.money) {
    if (read.suggestions.length > 0 && read.message) {
      return { lines: [{ kind: 'text', text: read.message, tone: 'ask' }], ask: read.suggestions.map((s) => ({ show: showMoney(s.money, c), step: again(s.canonical) })) }
    }
    return fail(read.message ?? { ar: 'اكتب المبلغ بعد الأمر.', en: 'Type an amount after the command.' })
  }
  return {
    lines: [
      pair('المعروض', 'Shown', showMoney(read.money, c)),
      { ...pair('بالحروف', 'In words', amountInWords(read.money, { locale: c.language, closing: true })), detail: true } as Line,
      pair('المخزَّن', 'Stored', storedMoney(read.money), true),
    ],
    carry: { money: read.money },
  }
}

const NEEDS_MONEY: Bi = { ar: 'هذا الأمر يحتاج إلى مبلغ قبله. مثال: مبلغ ٥٠٠ ثم خصم ١٠', en: 'This command needs an amount before it. Example: money 500 then discount 10' }

function discountStep(rest: string, c: Context, carried: Carried): Step {
  if (!carried) return fail(NEEDS_MONEY)
  const plain = rest.replace(/\s*(?:[%٪]|في المي[ةه]|في المائ[ةه])$/u, '')
  const { currency, word, amount } = splitCurrency(rest)
  const fixed = word ? parseMoney(amount, currency).money : null
  const said = word ? null : parseQuantity(plain).quantity
  const rate = said?.unit === null ? said.decimal : null
  if (fixed && fixed.currency !== carried.money.currency) return fail({ ar: 'عملة الخصم غير عملة المبلغ.', en: 'The discount is in another currency than the amount.' })
  if (!fixed && (rate === null || Number(rate) > 100)) return fail({ ar: 'اكتب نسبة حتى ١٠٠، مثل: خصم ١٠، أو مبلغًا بعملته، مثل: خصم ٥٠ جنيه.', en: 'Type a rate up to 100, like: discount 10, or an amount with its currency, like: discount 50 EGP.' })
  if (fixed && fixed.minor > carried.money.minor) return fail({ ar: 'الخصم أكبر من المبلغ.', en: 'The discount is larger than the amount.' })
  const { discount, total } = applyDiscount(carried.money, fixed ?? rate!)
  return {
    lines: [pair('الخصم', 'Discount', showMoney(discount, c)), pair('الباقي', 'Remaining', showMoney(total, c)), pair('المخزَّن', 'Stored', storedMoney(total), true)],
    carry: { money: total },
  }
}

function splitStep(rest: string, c: Context, carried: Carried): Step {
  if (!carried) return fail(NEEDS_MONEY)
  const n = Number(parseQuantity(rest.replace(/^(?:على|by|into)\s+/i, '')).quantity?.decimal ?? NaN)
  if (!Number.isInteger(n) || n < 2 || n > 12) return fail({ ar: 'اكتب عددًا صحيحًا من ٢ إلى ١٢.', en: 'Type a whole number from 2 to 12.' })
  const parts = allocate(carried.money, Array<number>(n).fill(1))
  const sum = parts.reduce((total, part) => total + part.minor, 0)
  return {
    lines: [
      ...parts.map((part, i) => pair(`نصيب ${i + 1}`, `Share ${i + 1}`, showMoney(part, c))),
      pair('مجموع الأنصبة', 'Shares add up to', storedMoney({ ...carried.money, minor: sum }), true),
    ],
    carry: carried,
  }
}

function dateStep(rest: string, c: Context): Step {
  const typed = parseDateText(rest, { locale: 'ar-EG' })
  const spoken = typed.ok ? null : extractFields(rest, { when: 'date' }, { region: 'EG', today: c.today }).fields.when
  const iso = typed.ok ? typed.value?.iso : spoken?.value.iso
  if (!iso) return fail(typed.ok ? { ar: 'اكتب تاريخًا بعد الأمر.', en: 'Type a date after the command.' } : typed.error.message)
  const show = (calendar: 'gregory' | 'islamic-umalqura') => formatDate(iso, { calendar, style: 'full', locale: c.language === 'ar' ? 'ar-EG' : 'en-US', numerals: c.numerals })
  return { lines: [pair('ميلادي', 'Gregorian', show('gregory')), ...(toHijri(iso).ok ? [pair('هجري (أم القرى)', 'Hijri (Umm al-Qura)', show('islamic-umalqura'))] : []), pair('المخزَّن', 'Stored', iso, true)] }
}

function quantityStep(rest: string, c: Context): Step {
  const read = parseQuantity(rest)
  if (read.ambiguity) {
    return {
      lines: [{ kind: 'text', text: read.ambiguity.message, tone: 'ask' }],
      ask: read.candidates.flatMap((x) => (x.kind === 'exact' && x.quantity.decimal ? [{ show: x.quantity.decimal, step: `${c.language === 'ar' ? 'كمية' : 'quantity'} ${x.quantity.decimal}` }] : [])),
    }
  }
  if (!read.quantity) return fail(read.error?.message ?? { ar: 'لم أقرأ كمية هنا.', en: 'No quantity could be read here.' })
  return {
    lines: [pair('تُقال', 'Said', toSpeech(read.quantity, { dialect: 'egyptian' })), pair('المخزَّن', 'Stored', [read.quantity.decimal ?? `${read.quantity.value.num}/${read.quantity.value.den}`, read.quantity.unit].filter(Boolean).join(' '), true)],
  }
}

function phoneStep(rest: string): Step {
  const read = parsePhone(rest, { region: 'EG' })
  if (!read.e164) return fail(read.error?.message ?? { ar: 'اكتب رقم هاتف بعد الأمر.', en: 'Type a phone number after the command.' })
  return { lines: [pair('المعروض', 'Shown', formatPhone(read.e164)), pair('المخزَّن', 'Stored', read.e164, true)] }
}

function messageStep(rest: string, c: Context): Step {
  if (!rest) return fail({ ar: 'الصق رسالة العميل بعد الأمر.', en: 'Paste the customer’s message after the command.' })
  const { fields, leftover } = extractFields(rest, { name: 'name', phone: 'phone', when: 'date', building: 'building', street: 'street', items: { kind: 'items', catalogue: MENU } }, { region: 'EG', today: c.today })
  const lines: Line[] = []
  if (fields.name) lines.push(pair('الاسم', 'Name', fields.name.text))
  if (fields.phone) lines.push(pair('الهاتف', 'Phone', fields.phone.value.e164 ?? fields.phone.text, true))
  if (fields.when) lines.push(pair('الموعد', 'When', fields.when.value.iso, true))
  if (fields.building || fields.street) lines.push(pair('العنوان', 'Address', [fields.building?.text, fields.street?.text].filter(Boolean).join(' ')))
  for (const item of fields.items ?? []) lines.push(pair('صنف', 'Item', item.text))
  if (lines.length === 0) return fail({ ar: 'لم أجد في الرسالة بيانات أعرفها.', en: 'Nothing in the message was recognised.' })
  const unused = leftover.map((l) => l.text).join(' · ')
  return { lines: [...lines, ...(unused ? [pair('لم يُستخدم', 'Not used', unused)] : [])] }
}

const VERDICT: Record<string, Line> = {
  same: text('الشخص نفسه.', 'The same person.', 'good'),
  different: text('شخصان مختلفان.', 'Two different people.', 'good'),
}
function compareStep(rest: string): Step {
  const [a, b, extra] = rest.split(/\s+(?:مع|with)\s+/i)
  if (!a || !b || extra) return fail({ ar: 'اكتب اسمين بينهما «مع». مثال: قارن علاء حسن مع علا حسن', en: 'Type two names with “with” between them. Example: compare Mona Ali with Muna Aly' })
  const { verdict, evidence } = compareIdentity({ name: a }, { name: b })
  return { lines: [VERDICT[verdict] ?? text('لعلّهما شخص واحد، والاسم وحده لا يكفي للحكم.', 'They may be one person; the name alone cannot decide.', 'ask'), ...evidence.slice(0, 3).map((e): Line => ({ kind: 'text', text: e.message, tone: 'muted' }))] }
}

function findStep(rest: string): Step {
  if (!rest) return { lines: CUSTOMERS.map((name) => ({ kind: 'match', text: name, ranges: [] })) }
  const hits = customers.search(rest)
  if (hits.length === 0) return { lines: [text('لا يوجد اسم مطابق في القائمة.', 'No name in the list matches.')] }
  return { lines: hits.map((h) => ({ kind: 'match', text: h.item, ranges: h.ranges })) }
}

function checkStep(rest: string): Step {
  if (!rest) return fail({ ar: 'الصق النص بعد الأمر.', en: 'Paste the text after the command.' })
  const { safe, findings } = scanText(rest)
  if (safe) return { lines: [text('لا محارف خفية مريبة ولا أرقام مخلوطة.', 'No suspicious hidden characters and no mixed digits.', 'good')] }
  return { lines: [...findings.map((f): Line => ({ kind: 'text', text: f.message, tone: 'bad' })), pair('النص مكشوفًا', 'Text revealed', sanitizeForDisplay(rest, 'reveal'), true)] }
}

function cellsStep(rest: string): Step {
  if (!rest) return fail({ ar: 'اكتب نصًّا عربيًّا بعد الأمر.', en: 'Type some Arabic text after the command.' })
  return {
    lines: [
      text('محاكاة لطرفية تضع كل حرف في خانة، من اليسار إلى اليمين:', 'A simulation of a terminal that puts each character in a cell, left to right:', 'muted'),
      { kind: 'cells', text: rest },
      text('والنص نفسه هنا:', 'The same text here:', 'muted'),
      { kind: 'match', text: rest, ranges: [] },
    ],
  }
}

export const COMMANDS: readonly Command[] = [
  { id: 'money', names: { ar: ['مبلغ'], en: ['money'] }, about: { ar: 'يقرأ مبلغًا بالأرقام أو بالكلام', en: 'Reads an amount, in digits or in words' }, example: { ar: 'مبلغ ١٢٥٠٫٥٠ ثم خصم ١٠ ثم قسّم على ٣', en: 'money 1250.50 then discount 10 then split 3' }, run: moneyStep },
  { id: 'discount', names: { ar: ['خصم', 'اخصم'], en: ['discount'] }, about: { ar: 'يخصم نسبة أو مبلغًا', en: 'Takes off a rate or an amount' }, example: { ar: 'مبلغ ألف ونص ثم خصم ٥٠ جنيه', en: 'money 900 then discount 50 EGP' }, run: discountStep },
  { id: 'split', names: { ar: ['قسّم', 'اقسم'], en: ['split'] }, about: { ar: 'يقسم المبلغ ولا يضيع قرش', en: 'Splits the amount without losing a piastre' }, example: { ar: 'مبلغ ١٠٠ ثم قسّم على ٣', en: 'money 100 then split 3' }, run: splitStep },
  { id: 'date', names: { ar: ['تاريخ'], en: ['date'] }, about: { ar: 'يعرض اليوم بتقويمين', en: 'Shows a day in two calendars' }, example: { ar: 'تاريخ بكرة', en: 'date 24/12/2026' }, run: dateStep },
  { id: 'quantity', names: { ar: ['كمية'], en: ['quantity'] }, about: { ar: 'يفهم الكمية كما تُقال', en: 'Understands a quantity as people say it' }, example: { ar: 'كمية خمسة ونص كيلو', en: 'quantity خمسة ونص كيلو' }, run: quantityStep },
  { id: 'phone', names: { ar: ['هاتف', 'تليفون'], en: ['phone'] }, about: { ar: 'يوحّد رقم الهاتف', en: 'Normalises a phone number' }, example: { ar: 'هاتف ٠١٠٠ ٠٠٠ ٠١٠١', en: 'phone 0100 000 0101' }, run: phoneStep },
  { id: 'message', names: { ar: ['رسالة'], en: ['message'] }, about: { ar: 'يستخرج الطلب من رسالة العميل', en: 'Reads an order out of a customer’s message' }, example: { ar: 'رسالة عايز ٢ كيلو كنافة وعلبتين بسبوسة بكرة، الاسم: منى سعيد ٠١٠٠٠٠٠٠١٠١', en: 'message عايز ٢ كيلو كنافة بكرة، الاسم: منى سعيد 01000000101' }, run: messageStep },
  { id: 'compare', names: { ar: ['قارن'], en: ['compare'] }, about: { ar: 'هل الاسمان لشخص واحد؟', en: 'Do two names belong to one person?' }, example: { ar: 'قارن علاء حسن مع علا حسن', en: 'compare علاء حسن with علا حسن' }, run: compareStep },
  { id: 'find', names: { ar: ['ابحث', 'دوّر'], en: ['find'] }, about: { ar: 'يبحث في عشرة أسماء للمثال', en: 'Searches ten example names' }, example: { ar: 'ابحث فاطمه', en: 'find فاطمه' }, run: findStep },
  { id: 'check', names: { ar: ['افحص'], en: ['check'] }, about: { ar: 'يكشف المحارف الخفية والأرقام المخلوطة', en: 'Exposes hidden characters and mixed digits' }, example: { ar: 'افحص invoice\u202Efdp.exe', en: 'check invoice\u202Efdp.exe' }, run: checkStep },
  { id: 'cells', names: { ar: ['خانات'], en: ['cells'] }, about: { ar: 'يريك كيف تكسر طرفية قديمة العربية', en: 'Shows how an older terminal breaks Arabic' }, example: { ar: 'خانات المبلغ المستحق ١٢٥٠ جنيه', en: 'cells المبلغ المستحق ١٢٥٠ جنيه' }, run: cellsStep },
  { id: 'help', names: { ar: ['مساعدة', 'ساعدني'], en: ['help'] }, about: { ar: 'كل الأوامر', en: 'Every command' }, example: { ar: 'مساعدة', en: 'help' }, run: () => ({ lines: [{ kind: 'help' }] }) },
  { id: 'clear', names: { ar: ['مسح', 'امسح'], en: ['clear'] }, about: { ar: 'يخلي الشاشة', en: 'Empties the screen' }, example: { ar: 'مسح', en: 'clear' }, run: () => ({ lines: [] }) },
]

const key = (word: string) => normalizeForSearch(word).text.toLowerCase()
const BY_NAME = new Map(COMMANDS.flatMap((c) => [...c.names.ar, ...c.names.en].map((name) => [key(name), c] as const)))

/** Edit distance, for «did you mean». */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)))
    row = next
  }
  return row[b.length]!
}

const firstWord = (step: string) => /^\S+/.exec(step)?.[0] ?? ''

/** «ثم» (or `then`, or `|`) divides a line only when a command follows it, so a pasted message may contain the word. */
export function splitSteps(line: string): string[] {
  const steps: string[] = []
  let from = 0
  for (const found of line.matchAll(/\s+(?:ثم|then|\|)\s+(?=(\S+))/giu)) {
    if (!BY_NAME.has(key(found[1]!))) continue
    steps.push(line.slice(from, found.index).trim())
    from = found.index + found[0].length
  }
  return [...steps, line.slice(from).trim()]
}

export function run(line: string, context: Context): Result {
  const steps = splitSteps(line)
  const lines: Line[] = []
  let carried: Carried = null
  for (const [i, step] of steps.entries()) {
    const word = firstWord(step)
    if (!word) return { lines, choices: [] }
    const command = BY_NAME.get(key(word))
    if (!command) {
      const near = [...BY_NAME].map(([name, c]) => ({ c, d: distance(key(word), name) })).sort((a, b) => a.d - b.d)[0]!
      lines.push(text(`لا أعرف الأمر «${word}».`, `Unknown command “${word}”.`, 'bad'))
      if (near.d > 2 || near.d >= key(word).length) return { lines: [...lines, text('اكتب «مساعدة» لترى الأوامر.', 'Type “help” to see the commands.')], choices: [] }
      const fixed = [...steps.slice(0, i), near.c.names[context.language][0]! + step.slice(word.length), ...steps.slice(i + 1)].join(context.language === 'ar' ? ' ثم ' : ' then ')
      return { lines: [...lines, text('هل تقصد:', 'Did you mean:', 'ask'), { kind: 'choice', number: 1, text: fixed }], choices: [fixed] }
    }
    if (command.id === 'clear') return { lines: [], choices: [], clear: true }
    const out = command.run(step.slice(word.length).trim(), context, carried)
    const goesOn = i < steps.length - 1 && !out.ask && !out.failed
    lines.push(...out.lines.filter((l) => !(goesOn && l.kind === 'pair' && (l.stored || l.detail))))
    if (out.ask) {
      const choices = out.ask.map((a) => [...steps.slice(0, i), a.step, ...steps.slice(i + 1)].join(context.language === 'ar' ? ' ثم ' : ' then '))
      return { lines: [...lines, ...out.ask.map((a, n): Line => ({ kind: 'choice', number: n + 1, text: a.show }))], choices }
    }
    if (out.failed) return { lines, choices: [] }
    carried = out.carry ?? null
  }
  return { lines, choices: [] }
}

/** The number a visitor answers a question with, in any digits; null when the line is not just a number. */
export function answer(line: string, choices: readonly string[]): string | null {
  if (!/^\s*\p{Nd}+\s*$/u.test(line)) return null
  return choices[Number(parseQuantity(line).quantity?.decimal ?? 0) - 1] ?? null
}

/** The one command name the last word of `line` can become, or null. A Tab with nothing to add must leave the field. */
export function complete(line: string, language: SitePrefs['language']): string | null {
  const steps = splitSteps(line)
  const joined = /(?:^|\s(?:ثم|then|\|)\s+)(\S+)$/iu.exec(line)
  const word = joined?.[1] ?? (steps.length === 1 && /^\S+$/.test(line) ? line : null)
  if (!word) return null
  const fits = COMMANDS.flatMap((c) => c.names[language].slice(0, 1)).filter((name) => key(name).startsWith(key(word)) && key(name) !== key(word))
  return fits.length === 1 ? line.slice(0, line.length - word.length) + fits[0]! + ' ' : null
}
