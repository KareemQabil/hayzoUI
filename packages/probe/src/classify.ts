// What a field is for, from the words around it. Pure: takes strings, returns a kind and the reasons.
import { asciiDigits } from './arabic.ts'

export type FieldKind =
  | 'amount' | 'integer' | 'phone' | 'date' | 'search' | 'name' | 'iban' | 'code' | 'text' | 'unknown'
  | 'email' | 'url' | 'password' | 'card'

export interface FieldSignals {
  type?: string
  inputmode?: string
  autocomplete?: string
  role?: string
  name?: string
  id?: string
  label?: string
  placeholder?: string
  /** Visible text just before the field, used only when there is no label. */
  near?: string
  multiline?: boolean
}

export interface Classification {
  kind: FieldKind
  reasons: string[]
}

// Order matters: the first kind that matches wins, so the more specific words come first.
const WORDS: readonly [FieldKind, RegExp][] = [
  ['password', /pass(?:word|code)|\bpin\b|كلمة (?:المرور|السر)|الرقم السري/iu],
  ['card', /card.?(?:number|no)|\bcvv\b|\bcvc\b|رقم البطاقة|بطاقة (?:الائتمان|ائتمان)|رمز الأمان/iu],
  ['iban', /\biban\b|[آا]يبان/iu],
  ['email', /e-?mail|البريد|[إا]يميل/iu],
  ['search', /search|filter|find\b|بحث|ابحث|تصفية|فلتر/iu],
  ['phone', /phone|mobile|\btel\b|whats ?app|هاتف|جوال|موبايل|محمول|تليفون|واتساب/iu],
  ['date', /\bdate\b|birth|\bdob\b|تاريخ|الميلاد/iu],
  ['code', /\botp\b|\bcode\b|verification|national.?id|zip|postal|رمز|كود|الرقم القومي|رقم الهوية|الرقم الضريبي|رقم (?:الطلب|الفاتورة)/iu],
  ['integer', /quantity|\bqty\b|\bcount\b|\bage\b|guests|how many|(?:ال)?كمية|عدد|العمر/iu],
  ['amount', /amount|price|salary|total|budget|\bcost\b|balance|income|discount|مبلغ|سعر|راتب|ميزانية|تكلفة|رصيد|الدخل|قيمة|خصم/iu],
  ['name', /(?:first|last|full|family|sur|customer|user)[ _-]?name|^name$|الاسم|[إا]سم|اللقب/iu],
  ['text', /note|comment|message|address|description|subject|title|city|ملاحظ|تعليق|رسالة|عنوان|وصف|موضوع|مدينة/iu],
]

const AUTOCOMPLETE: readonly [RegExp, FieldKind][] = [
  [/password|one-time-code-secret/, 'password'],
  [/^cc-/, 'card'],
  [/one-time-code|postal-code/, 'code'],
  [/^tel/, 'phone'],
  [/bday/, 'date'],
  [/transaction-amount/, 'amount'],
  [/email/, 'email'],
  [/^url$/, 'url'],
  [/name$/, 'name'],
  [/address|organization/, 'text'],
]

export function classifyField(s: FieldSignals): Classification {
  const type = (s.type ?? '').toLowerCase()
  const say = (kind: FieldKind, ...reasons: string[]): Classification => ({ kind, reasons })
  if (type === 'password') return say('password', 'type=password')
  const ac = (s.autocomplete ?? '').toLowerCase().split(/\s+/).at(-1) ?? ''
  for (const [rx, kind] of AUTOCOMPLETE) if (ac && rx.test(ac)) return say(kind, `autocomplete=${ac}`)

  const sources: [string, string | undefined][] = [
    ['label', s.label],
    ['placeholder', s.placeholder],
    ['name', s.name?.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.[\]]+/g, ' ')],
    ['id', s.id?.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-:]+/g, ' ')],
    ...(s.label ? [] : [['nearby text', s.near] as [string, string | undefined]]),
  ]
  const fromWords = (): Classification | null => {
    for (const [source, text] of sources) {
      if (!text) continue
      for (const [kind, rx] of WORDS) if (rx.test(text)) return say(kind, `${source}: ${text.trim().slice(0, 40)}`)
    }
    return null
  }
  const words = fromWords()
  if (words?.kind === 'password' || words?.kind === 'card') return words
  if (type === 'search' || s.role === 'searchbox') return say('search', `type/role=${type || s.role}`)
  if (type === 'tel') return words && ['code', 'phone'].includes(words.kind) ? say(words.kind, 'type=tel', ...words.reasons) : say('phone', 'type=tel')
  if (type === 'email') return say('email', 'type=email')
  if (type === 'url') return say('url', 'type=url')
  if (['date', 'datetime-local', 'month', 'week', 'time'].includes(type)) return say('date', `type=${type}`)
  if (words) return words
  const mode = (s.inputmode ?? '').toLowerCase()
  if (mode === 'decimal') return say('amount', 'inputmode=decimal')
  if (mode === 'numeric') return say('integer', 'inputmode=numeric')
  if (type === 'number' || s.role === 'spinbutton') return say('integer', `type/role=${type || s.role}`)
  if (/^\s*\d+[.٫]\d+\s*$/u.test(asciiDigits(s.placeholder ?? ''))) return say('amount', `placeholder: ${s.placeholder}`)
  if (s.multiline) return say('text', 'multi-line')
  return say('unknown', 'no signal')
}

/** The label asks for Latin letters, so refusing Arabic there is correct. */
export const asksForLatin = (s: FieldSignals): boolean => /english|latin|إنجليزي|انجليزي|لاتيني/iu.test([s.label, s.placeholder, s.near].join(' '))
