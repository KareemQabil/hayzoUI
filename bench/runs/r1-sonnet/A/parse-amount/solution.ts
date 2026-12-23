export type Currency = 'EGP' | 'SAR' | 'KWD'

/** عدد الخانات العشرية: القرش والهللة 1/100، والفلس 1/1000 */
const DECIMALS: Record<Currency, number> = { EGP: 2, SAR: 2, KWD: 3 }

/** رموز العملة المقبولة قبل المبلغ أو بعده. رمز عملة أخرى يجعل النص مرفوضًا. */
const AFFIXES: Record<Currency, readonly string[]> = {
  EGP: [
    'egp', 'le', 'l.e', 'l.e.', 'e£',
    'ج', 'جم', 'ج.م', 'ج.م.', 'جنيه', 'جنيها', 'جنيهات', 'جنيه مصري', 'جنيها مصريا',
  ],
  SAR: [
    'sar', 'sr', 's.r', 's.r.', '\u20C1', '\uFDFC',
    'رس', 'ر.س', 'ر.س.', 'ريال', 'ريالا', 'ريالات', 'ريال سعودي', 'ريالا سعوديا',
  ],
  KWD: [
    'kwd', 'kd', 'k.d', 'k.d.',
    'دك', 'د.ك', 'د.ك.', 'دينار', 'دينارا', 'دنانير', 'دينار كويتي', 'دينارا كويتيا',
  ],
}

/** علامات الاتجاه والمحارف غير المرئية التي تأتي مع النسخ واللصق */
const INVISIBLE = /[\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g

/** التشكيل والتطويل، مثل «جنيهًا» و«ريـال» */
const DIACRITICS = /[\u0640\u064B-\u0652]/g

/** أرقام صحيحة، أو مجموعات من ثلاث خانات تفصلها فاصلة، ثم كسر اختياري بعد نقطة */
const NUMBER = /^(\d+|[1-9]\d{0,2}(?:,\d{3})+)?(?:\.(\d*))?$/

/** يوحّد الأرقام العربية والفارسية والفواصل والمسافات */
function normalize(text: string): string {
  return text
    .replace(INVISIBLE, '')
    .replace(DIACRITICS, '')
    // الأربع بتات الدنيا من رمز المحرف هي قيمة الرقم: ٠-٩ من U+0660، و۰-۹ من U+06F0
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 0xf))
    .replace(/\u066B/g, '.') // الفاصلة العشرية العربية ٫
    .replace(/[\u066C\u060C]/g, ',') // فاصل الآلاف ٬ والفاصلة العربية ،
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** يحذف رمز عملة واحدًا من أول النص أو من آخره */
function stripCurrency(text: string, currency: Currency): string {
  // الأطول أولًا، حتى لا تبقى نقطة «ر.س.» وتُقرأ فاصلة عشرية
  const affixes = [...AFFIXES[currency]].sort((a, b) => b.length - a.length)

  for (const affix of affixes) {
    if (text.startsWith(affix)) {
      const rest = text.slice(affix.length).trim()
      // «SR.5» ملتبس: أهو خمسة ريالات أم نصف ريال؟
      return rest.startsWith('.') ? '' : rest
    }
    if (text.endsWith(affix)) return text.slice(0, -affix.length).trim()
  }
  return text
}

/**
 * يقرأ المبلغ كما كتبه المستخدم ويرجعه بالوحدة الصغرى، أو null إن لم يكن مبلغًا
 * صحيحًا بهذه العملة.
 *
 * النقطة (أو ٫) عشرية دائمًا، والفاصلة (أو ٬ أو ،) للآلاف دائمًا.
 */
export function parseAmount(text: string, currency: Currency): number | null {
  const match = NUMBER.exec(stripCurrency(normalize(text), currency))
  if (!match) return null

  const whole = (match[1] ?? '').replace(/,/g, '')
  const fraction = match[2] ?? ''
  const decimals = DECIMALS[currency]
  if (whole + fraction === '' || fraction.length > decimals) return null

  // دمج الخانات نصًّا يتجنب أخطاء الفاصلة العائمة في الضرب
  const minor = Number(whole + fraction.padEnd(decimals, '0'))
  return Number.isSafeInteger(minor) ? minor : null
}
