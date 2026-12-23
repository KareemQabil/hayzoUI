export type Country = 'EG' | 'SA'

const RULES: Record<Country, { code: string; national: RegExp }> = {
  // national: الرقم المحلي بدون الصفر الأول
  EG: { code: '20', national: /^1[0125][0-9]{8}$/ },
  SA: { code: '966', national: /^5[0-9]{8}$/ },
}

// علامات اتجاه النص غير المرئية التي تأتي مع النسخ واللصق
const DIRECTION_MARKS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g

// فواصل يكتبها الناس داخل الرقم: المسافات (ومنها U+00A0 و U+202F) والشرطات والأقواس والنقاط
const SEPARATORS = /[\s\-\u2010-\u2015\u2212().]/g

/** يحوّل الأرقام العربية (٠–٩) والفارسية (۰–۹) إلى 0–9 */
function toAsciiDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) =>
    String(digit.charCodeAt(0) & 0xf),
  )
}

/**
 * يرجع رقم المحمول بالصيغة الدولية، أو null إن لم يكن رقم محمول صحيحًا في البلد المختار.
 *
 * يقبل الصيغة المحلية (بالصفر أو بدونه) والدولية (+ أو 00 أو رمز البلد مباشرة).
 */
export function normalizeMobile(text: string, country: Country): string | null {
  const { code, national } = RULES[country]

  const compact = toAsciiDigits(text)
    .replace(DIRECTION_MARKS, '')
    .replace(SEPARATORS, '')

  // لا يُقبل إلا أرقام، مع + اختيارية في أول النص
  if (!/^\+?[0-9]+$/.test(compact)) return null

  const prefix = compact.startsWith('+') ? '+' : compact.startsWith('00') ? '00' : ''

  let rest: string
  if (prefix) {
    // صيغة دولية صريحة: يجب أن يطابق رمز البلد البلدَ المختار
    if (!compact.startsWith(prefix + code)) return null
    rest = compact.slice(prefix.length + code.length)
  } else {
    // الرقم المحلي الصحيح لا يبدأ برمز البلد (20 أو 966)، فلا التباس في حذفه
    rest = compact.startsWith(code) ? compact.slice(code.length) : compact
  }

  // صفر الاتصال المحلي، ويكتبه بعضهم بعد رمز البلد أيضًا: +20 010…
  if (rest.startsWith('0')) rest = rest.slice(1)

  return national.test(rest) ? `+${code}${rest}` : null
}
