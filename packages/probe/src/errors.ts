import type { Lang, Localized } from './types.ts'

const MESSAGES = {
  'HZP-E001': { en: 'No URL was given. Fix: hayzo-probe http://localhost:3000', ar: 'لم تُعطِ الأداة رابطًا. الحل: ‎hayzo-probe http://localhost:3000' },
  'HZP-E002': {
    en: 'The address must start with http:// or https://. A file on disk has to be served first, for example with `npx serve`.',
    ar: 'يجب أن يبدأ العنوان بـ ‎http://‎ أو ‎https://‎. الملف المحلي يحتاج خادمًا أولًا، مثل ‎npx serve‎.',
  },
  'HZP-E003': {
    en: 'playwright-core is not installed. Fix: npm i -D playwright-core && npx playwright-core install chromium',
    ar: 'الحزمة playwright-core غير مثبتة. الحل: ‎npm i -D playwright-core && npx playwright-core install chromium',
  },
  'HZP-E004': {
    en: 'No Chromium could be started. Fix: npx playwright-core install chromium, or pass --browser /path/to/chrome.',
    ar: 'تعذّر تشغيل Chromium. الحل: ‎npx playwright-core install chromium‎ أو ‎--browser /path/to/chrome',
  },
  'HZP-E005': { en: 'The page could not be opened. Check that the app is running at this address.', ar: 'تعذّر فتح الصفحة. تأكد أن التطبيق يعمل على هذا العنوان.' },
  'HZP-E006': { en: 'Unknown or incomplete option. See hayzo-probe --help.', ar: 'خيار غير معروف أو ناقص. راجع ‎hayzo-probe --help' },
  'HZP-E007': { en: 'No such rule. See hayzo-probe --list-rules.', ar: 'لا توجد قاعدة بهذا المعرّف. راجع ‎hayzo-probe --list-rules' },
  'HZP-E008': { en: 'The storage-state file could not be read. Create one with Playwright and pass its path.', ar: 'تعذّرت قراءة ملف حالة الدخول. أنشئه بأداة Playwright ومرّر مساره.' },
} as const satisfies Record<string, Localized>

export type ProbeErrorCode = keyof typeof MESSAGES

export class ProbeError extends Error {
  readonly code: ProbeErrorCode
  readonly detail: string
  constructor(code: ProbeErrorCode, detail = '') {
    super(`${code} ${MESSAGES[code].en}${detail ? ` (${detail})` : ''}`)
    this.name = 'ProbeError'
    this.code = code
    this.detail = detail
  }
  text(lang: Lang): string {
    return `${this.code} ${MESSAGES[this.code][lang]}${this.detail ? `\n${this.detail}` : ''}`
  }
}
