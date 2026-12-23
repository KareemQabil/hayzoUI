export type Country = 'EG' | 'SA'

const RULES: Record<Country, { code: string; national: RegExp }> = {
  // مصر: 10 أو 11 أو 12 أو 15 ثم 8 أرقام
  EG: { code: '20', national: /^1[0125]\d{8}$/ },
  // السعودية: 5 ثم 8 أرقام. لا نقيّد الرقم الثاني لأن نطاقات المشغلين تتوسع
  SA: { code: '966', national: /^5\d{8}$/ },
}

/**
 * يرجع رقم المحمول بالصيغة الدولية (+20… أو +966…)، أو null إن لم يكن صحيحًا في البلد المختار.
 *
 * يقبل الصيغة المحلية (بالصفر أو بدونه) والدولية (+ أو 00 أو رمز البلد مباشرة)،
 * والأرقام العربية والفارسية، والمسافات والشرطات والأقواس والنقاط.
 */
export function normalizeMobile(text: string, country: Country): string | null {
  const { code, national } = RULES[country]

  const cleaned = text
    .normalize('NFKC') // الأرقام وعلامة + كاملة العرض
    // الأرقام العربية (U+0660) والفارسية (U+06F0): خانة الآحاد في رمز المحرف هي قيمة الرقم
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
    // الفواصل، وعلامات الاتجاه الخفية (Cf) التي تأتي مع النسخ من نص عربي
    .replace(/[\s\p{Pd}\p{Cf}().]/gu, '')

  const match = /^(\+|00)?(\d+)$/.exec(cleaned)
  if (!match) return null
  const [, internationalPrefix, digits] = match

  let rest = digits
  if (digits.startsWith(code)) rest = digits.slice(code.length)
  else if (internationalPrefix) return null // رمز بلد آخر

  // الصفر المحلي، ويُقبل أيضًا بعد رمز البلد (+20 010…) لأنه خطأ شائع
  if (rest.startsWith('0')) rest = rest.slice(1)

  return national.test(rest) ? `+${code}${rest}` : null
}
