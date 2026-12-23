// The terminal report. In Arabic every line is an isolate, and so is every address, id and quotation inside it, so that
// what the report quotes cannot reorder the report.
import { keepOrder, parts, reveal } from '../quote.ts'
import { getRule } from '../rules.ts'
import type { Finding, Lang, ProbeResult, Severity, Status } from '../types.ts'

const LRI = '\u2066'
const RLI = '\u2067'
const PDI = '\u2069'

export const STATUS: Record<Lang, Record<Status, string>> = {
  ar: { proven: 'مُثبت', likely: 'مرجّح', 'needs-a-person': 'يحتاج إنسانًا' },
  en: { proven: 'proven', likely: 'likely', 'needs-a-person': 'needs a person' },
}
export const SEVERITY: Record<Lang, Record<Severity, string>> = {
  ar: { error: 'خطأ', warning: 'تحذير', info: 'ملاحظة' },
  en: { error: 'error', warning: 'warning', info: 'info' },
}

export const T = {
  ar: {
    title: 'استخدام الصفحة كما يستخدمها قارئ عربي',
    page: 'الصفحة',
    browser: 'المتصفح',
    time: 'المدة',
    seconds: 'ثانية',
    did: 'ما فعلناه',
    expected: 'المتوقع',
    observed: 'ما ظهر',
    fix: 'الحل',
    where: 'المكان',
    sizes: 'العرض',
    also: (n: number): string => `عناصر أخرى بالمشكلة نفسها: ${n}`,
    none: 'لم يظهر عيب مما تستطيع الأداة قياسه.',
    counts: (r: ProbeResult['summary']): string => `مُثبت: ${r.proven}، مرجّح: ${r.likely}، يحتاج إنسانًا: ${r.needsAPerson}`,
    safety: 'حدود الأمان',
    safe: 'لم تُرسل نماذج، ولم يُضغط زر حفظ أو دفع أو حذف أو إرسال أو خروج.',
    writes: 'سُمح بالكتابة: خرجت الطلبات كلها إلى الخادم.',
    blocked: (n: number): string => `طلبات كتابة أُوقفت قبل خروجها من المتصفح: ${n}. قد ينقص الصفحة ما كانت ستجلبه بها.`,
    navigations: (n: number): string => `انتقالات أُوقفت: ${n}`,
    submits: (n: number): string => `محاولات إرسال نموذج أُوقفت: ${n}`,
    sockets: (n: number): string => `اتصالات WebSocket لم توصل بالخادم: ${n}`,
    skipped: 'ما لم يُفحص',
    fields: 'الحقول',
    limits: 'القياس في Chromium وحده وعلى هذا الجهاز. الأداة لا تحكم على الصياغة ولا على قارئ الشاشة ولا على ما يفعله الخادم، وخلو التقرير لا يثبت سلامة الصفحة.',
    hint: 'تقرير بالصور يصلح للإرسال: أضف',
  },
  en: {
    title: 'the page, used the way a reader of Arabic would',
    page: 'Page',
    browser: 'Browser',
    time: 'Time',
    seconds: 's',
    did: 'Did',
    expected: 'Expected',
    observed: 'Observed',
    fix: 'Fix',
    where: 'Where',
    sizes: 'Width',
    also: (n: number): string => `other elements with the same problem: ${n}`,
    none: 'No defect of the kind this tool can measure.',
    counts: (r: ProbeResult['summary']): string => `proven: ${r.proven}, likely: ${r.likely}, needs a person: ${r.needsAPerson}`,
    safety: 'Safety',
    safe: 'No form was submitted and no save, pay, delete, send or log-out button was pressed.',
    writes: 'Writes were allowed: every request reached the server.',
    blocked: (n: number): string => `Write requests stopped before leaving the browser: ${n}. The page may lack what they would have fetched.`,
    navigations: (n: number): string => `Navigations stopped: ${n}`,
    submits: (n: number): string => `Form submissions stopped: ${n}`,
    sockets: (n: number): string => `WebSocket connections not passed to the server: ${n}`,
    skipped: 'Not checked',
    fields: 'Fields',
    limits: 'Measured in Chromium only, on this machine. The tool does not judge wording, screen readers or what the server does; an empty report does not prove the page correct.',
    hint: 'For a report with pictures that can be sent, add',
  },
} as const

/** Lines about what the run held back. */
export function safetyLines(r: ProbeResult, lang: Lang): string[] {
  const t = T[lang]
  const s = r.safety
  return [
    s.writesAllowed ? t.writes : t.safe,
    ...(s.blockedRequests.length ? [t.blocked(s.blockedRequests.length)] : []),
    ...(s.blockedNavigations.length ? [t.navigations(s.blockedNavigations.length)] : []),
    ...(s.blockedSubmits ? [t.submits(s.blockedSubmits)] : []),
    ...(s.heldWebSockets ? [t.sockets(s.heldWebSockets)] : []),
  ]
}

export function formatText(r: ProbeResult, options: { lang?: Lang; color?: boolean; hint?: boolean } = {}): string {
  const lang = options.lang ?? 'ar'
  const t = T[lang]
  const ar = lang === 'ar'
  const ltr = (s: string): string => (ar ? LRI + s + PDI : s)
  const line = (s: string): string => (ar ? RLI + s + PDI : s)
  const [open, close] = ar ? ['«', '»'] : ['“', '”']
  const sentence = (text: string): string => parts(text).map((p) => (p.kind === 'quote' ? `${open}\u2068${keepOrder(p.text, (n) => LRI + n + PDI)}${PDI}${close}` : p.kind === 'code' ? ltr(p.text) : p.text)).join('')
  const paint = (code: string, s: string): string => (options.color ? `\u001b[${code}m${s}\u001b[0m` : s)
  const tone: Record<Severity, string> = { error: '31', warning: '33', info: '36' }
  const out: string[] = []
  const item = (f: Finding): void => {
    out.push('')
    out.push(line(`${paint(tone[f.severity], `${SEVERITY[lang][f.severity]} · ${STATUS[lang][f.status]}`)}  ${paint('1', sentence(f.title[lang]))}  ${ltr(f.id)}`))
    out.push(line(`  ${t.where}: ${ltr(reveal(f.locator))}  ${paint('2', `${t.sizes}: ${ltr(f.viewports.map((v) => v.split('×')[0]).join(', '))}`)}`))
    out.push(line(`  ${t.did}: ${sentence(f.did[lang])}`))
    out.push(line(`  ${t.expected}: ${sentence(f.expected[lang])}`))
    out.push(line(`  ${t.observed}: ${sentence(f.observed[lang])}`))
    out.push(line(`  ${t.fix}: ${sentence(f.fix[lang])}`))
    if (f.count > 1) out.push(line(`  ${t.also(f.count - 1)}`))
  }
  out.push(line(`${ltr(`hayzo-probe ${r.tool.version}`)} — ${t.title}`))
  out.push(line(`${t.browser}: ${ltr(r.browser)} · ${t.time}: ${ltr((r.durationMs / 1000).toFixed(1))} ${t.seconds}`))
  const urls = [...new Set([...r.pages.map((p) => p.url), ...r.findings.map((f) => f.url)])]
  for (const url of urls) {
    const mine = r.findings.filter((f) => f.url === url)
    out.push('', line(`${t.page}: ${ltr(reveal(url))}`))
    if (!mine.length) out.push(line(`  ${t.none}`))
    mine.forEach(item)
  }
  if (r.skipped.length) {
    out.push('', line(`${t.skipped}:`))
    for (const s of r.skipped) out.push(line(`  ${ltr(reveal(s.what))} — ${sentence(s.why[lang])}`))
  }
  out.push('', line(`${t.safety}: ${safetyLines(r, lang).join(' ')}`))
  out.push(line(paint('1', t.counts(r.summary))))
  out.push(line(t.limits))
  if (options.hint) out.push(line(`${t.hint} ${ltr('--html report.html')}`))
  return `${out.join('\n')}\n`
}
