export type Currency = 'EGP' | 'SAR' | 'KWD'

/** عدد الخانات العشرية للوحدة الكبرى: الجنيه والريال 100 قرش/هللة، والدينار 1000 فلس. */
const MINOR_DIGITS: Record<Currency, number> = { EGP: 2, SAR: 2, KWD: 3 }

/** صيغ كتابة العملة المقبولة داخل النص، بالعربية والإنجليزية. */
const MARKERS: Record<Currency, string[]> = {
  EGP: ['ج.م', 'ج م', 'جنيه مصري', 'جنيهًا', 'جنيها', 'جنيهات', 'جنيه', 'EGP', 'L.E', 'LE', 'E£'],
  SAR: ['ر.س', 'ر س', 'ريال سعودي', 'ريالًا', 'ريالا', 'ريالات', 'ريال', 'SAR', 'SR'],
  KWD: ['د.ك', 'د ك', 'دينار كويتي', 'دينارًا', 'دينارا', 'دينار', 'KWD', 'KD'],
}

const MARKER_TO_CURRENCY = new Map<string, Currency>()
for (const currency of Object.keys(MARKERS) as Currency[]) {
  for (const marker of MARKERS[currency]) {
    MARKER_TO_CURRENCY.set(marker.toLowerCase(), currency)
  }
}

// الأطول أولًا حتى لا تُقطع "جنيهات" إلى "جنيها" + "ت".
const MARKER_RE = new RegExp(
  [...MARKER_TO_CURRENCY.keys()]
    .sort((a, b) => b.length - a.length)
    .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|'),
  'gi',
)

// محارف التنسيق الخفية التي تأتي مع النص المنسوخ (RTL/LTR marks، ZWSP، BOM...).
const INVISIBLE_RE = /[\u061C\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g

const ARABIC_DECIMAL_SEP = '\u066B' // ٫

/**
 * يحوّل الأرقام الهندية (٠-٩) والفارسية (۰-۹) إلى ASCII.
 */
function normalizeDigits(s: string): string {
  return s
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
}

/**
 * يقرأ جزءًا صحيحًا فيه فواصل آلاف اختيارية ويعيد أرقامه متصلة.
 * قواعد التجميع: المجموعة الأولى من 1 إلى 3 خانات ولا تبدأ بصفر،
 * وكل مجموعة تالية 3 خانات بالضبط، ولا يُخلط بين نوعي الفاصل.
 */
function digitsWithGrouping(part: string): string | null {
  if (part === '') return ''
  const seps = part.replace(/[0-9]/g, '')
  if (seps === '') return part
  const sep = seps[0]
  if (seps.split('').some((c) => c !== sep)) return null
  const groups = part.split(sep)
  if (!/^[1-9][0-9]{0,2}$/.test(groups[0])) return null
  if (groups.slice(1).some((g) => !/^[0-9]{3}$/.test(g))) return null
  return groups.join('')
}

/**
 * يحدد فاصل المنازل العشرية عندما لا يكون مكتوبًا بالفاصل العربي "٫".
 *  - فاصلان مختلفان: الأخير هو العشري والآخر للتجميع.
 *  - فاصل واحد يتكرر: للتجميع.
 *  - فاصل واحد مرة واحدة متبوع بثلاث خانات بالضبط: للتجميع إن كانت العملة
 *    ذات منزلتين (1,000 = 1000 جنيه)، وعشري إن كانت ذات 3 منازل (1.500 د.ك).
 *  - غير ذلك: عشري.
 */
function splitAmbiguous(
  s: string,
  minorDigits: number,
): { intPart: string; fracPart: string } | null {
  const seps = s.replace(/[0-9]/g, '')
  if (seps === '') return { intPart: s, fracPart: '' }

  let decimalSep: string | undefined
  if (new Set(seps).size === 2) {
    decimalSep = seps[seps.length - 1]
    if (seps.split(decimalSep).length !== 2) return null // العشري مرة واحدة فقط
  } else if (seps.length === 1) {
    const after = s.length - s.indexOf(seps) - 1
    const isGrouping = after === 3 && minorDigits < 3
    if (!isGrouping) decimalSep = seps
  }

  if (decimalSep === undefined) {
    const intPart = digitsWithGrouping(s)
    return intPart === null ? null : { intPart, fracPart: '' }
  }
  const idx = s.lastIndexOf(decimalSep)
  const intPart = digitsWithGrouping(s.slice(0, idx))
  return intPart === null ? null : { intPart, fracPart: s.slice(idx + 1) }
}

/**
 * يقرأ ما كتبه المستخدم في خانة المبلغ ويعيده بالوحدة الصغرى للعملة
 * (قرش / هللة / فلس)، أو null إذا لم يكن مبلغًا صحيحًا أو كان سالبًا
 * أو كان أكثر من المنازل المسموحة للعملة (لا تقريب صامت في المدفوعات).
 *
 * يقبل: الأرقام الهندية والفارسية، وفواصل الآلاف والعشري بالعربية أو الإنجليزية،
 * ورمز العملة أو اسمها بعد الرقم أو قبله أو في أي موضع منه بشرط أن يكون
 * للعملة نفسها. ولا يقبل مسافات داخل الرقم أو علامة سالبة.
 *
 * @throws {TypeError} إذا كانت العملة غير مدعومة (خطأ برمجي).
 */
export function parseAmount(text: string, currency: Currency): number | null {
  const minorDigits = MINOR_DIGITS[currency]
  if (minorDigits === undefined) {
    throw new TypeError(`Unsupported currency: ${String(currency)}`)
  }
  if (typeof text !== 'string') return null

  let foreign = false
  let s = normalizeDigits(text)
    .replace(INVISIBLE_RE, '')
    .replace(MARKER_RE, (marker) => {
      if (MARKER_TO_CURRENCY.get(marker.toLowerCase()) !== currency) foreign = true
      return ' '
    })
  if (foreign) return null

  s = s.trim().replace(/[\u066C\u060C]/g, ',') // ٬ و ، فواصل تجميع/عادية
  if (s.startsWith('+')) s = s.slice(1)

  if (!/^[0-9.,\u066B]+$/.test(s) || !/[0-9]/.test(s)) return null

  let intPart: string | null
  let fracPart: string

  const explicit = s.split(ARABIC_DECIMAL_SEP)
  if (explicit.length > 2) return null
  if (explicit.length === 2) {
    // الفاصل العربي "٫" عشري بالتأكيد، وما قبله تجميع فقط.
    const [left, right] = explicit
    if (!/^[0-9]*$/.test(right)) return null
    intPart = digitsWithGrouping(left)
    fracPart = right
  } else {
    const split = splitAmbiguous(s, minorDigits)
    if (split === null) return null
    intPart = split.intPart
    fracPart = split.fracPart
  }
  if (intPart === null) return null
  if (intPart === '' && fracPart === '') return null
  if (fracPart.length > minorDigits) return null

  const minor = Number(intPart + fracPart.padEnd(minorDigits, '0'))
  return Number.isSafeInteger(minor) ? minor : null
}
