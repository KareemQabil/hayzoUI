export type Country = 'EG' | 'SA'

interface CountryRule {
  /** كود الدولة الدولي بدون + */
  code: string
  /** الرقم الوطني بعد كود الدولة وبعد الصفر البادئ (إن وُجد) */
  national: RegExp
}

// مصر: محمول 01[0125] + 8 أرقام → +20 1[0125] + 8 أرقام
// السعودية: محمول 05 + 8 أرقام → +966 5 + 8 أرقام
const RULES: Record<Country, CountryRule> = {
  EG: { code: '20', national: /^1[0125]\d{8}$/ },
  SA: { code: '966', national: /^5\d{8}$/ },
}

// فواصل ومسافات وأحرف تنسيق غير مرئية (مثل LRM/RLM و NBSP) تُحذف قبل التحقق
const SEPARATORS = /[\s\p{Cf}\-.()/]/gu

/** يحوّل الأرقام الهندية (٠-٩) والفارسية (۰-۹) إلى لاتينية */
function toLatinDigits(s: string): string {
  return s
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
}

/**
 * يتحقق من رقم محمول مُدخل ويعيده بالصيغة الدولية (+<كود الدولة><الرقم>).
 * يقبل: 01xxxxxxxxx، 1xxxxxxxxx، +20 10 xxxxxxxx، 0020…، 20…، وما يماثلها
 * للسعودية (05xxxxxxxx، +9665xxxxxxxx، 00966…). يعيد null إن لم يكن رقمًا صحيحًا.
 */
export function normalizeMobile(text: string, country: Country): string | null {
  const rule = RULES[country]
  if (!rule || typeof text !== 'string') return null

  const cleaned = toLatinDigits(text).replace(SEPARATORS, '')
  // أرقام فقط، مع + اختيارية في البداية
  if (!/^\+?\d+$/.test(cleaned)) return null

  const { code, national } = rule
  let rest: string

  if (cleaned.startsWith('+')) {
    // صيغة دولية: يجب أن يكون كود الدولة هو نفسه المختار
    if (!cleaned.startsWith('+' + code)) return null
    rest = cleaned.slice(1 + code.length)
    // خطأ شائع: +20 010… أي صفر وطني بعد كود الدولة؛ نتجاوزه
    if (rest.startsWith('0')) rest = rest.slice(1)
  } else if (cleaned.startsWith('00' + code)) {
    rest = cleaned.slice(2 + code.length)
    if (rest.startsWith('0')) rest = rest.slice(1)
  } else if (cleaned.startsWith(code)) {
    // كود الدولة بدون + (مثل 2010…): لا يتعارض مع الصيغة الوطنية لأن الوطنية لا تبدأ بالكود
    rest = cleaned.slice(code.length)
  } else if (cleaned.startsWith('0')) {
    // الصيغة الوطنية مع الصفر البادئ
    rest = cleaned.slice(1)
  } else {
    // صيغة وطنية بلا صفر بادئ
    rest = cleaned
  }

  return national.test(rest) ? `+${code}${rest}` : null
}
