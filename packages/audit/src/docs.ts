// Rule documentation rendered from the catalogue: used by --list-rules, --explain and the README rule tables.
import { getRule, RULES } from './rules.ts'
import { LRI, PDI, RLI } from './text.ts'
import type { Confidence, Lang, Rule, RuleArea, Severity } from './types.ts'

const AREA_TITLE: Readonly<Record<RuleArea, { ar: string; en: string }>> = {
  CSS: { ar: 'CSS و SCSS و Less و CSS داخل القوالب النصية', en: 'CSS, SCSS, Less and CSS in template literals' },
  TW: { ar: 'أصناف Tailwind', en: 'Tailwind classes' },
  STY: { ar: 'كائنات التنسيق في JavaScript', en: 'Style objects in JavaScript' },
  NUM: { ar: 'الأرقام والمبالغ', en: 'Numbers and money' },
  FMT: { ar: 'التنسيق حسب اللغة', en: 'Locale formatting' },
  DATE: { ar: 'التواريخ', en: 'Dates' },
  TXT: { ar: 'النصوص: الجمع والبحث والقص والتحقق', en: 'Text: plurals, search, truncation, validation' },
  DIR: { ar: 'الاتجاه', en: 'Direction' },
  ICO: { ar: 'الأيقونات', en: 'Icons' },
  SRC: { ar: 'نظافة الملف المصدري', en: 'Source hygiene' },
}
const SEVERITY: Readonly<Record<Lang, Record<Severity, string>>> = {
  en: { error: 'error', warning: 'warning', info: 'info' },
  ar: { error: 'خطأ', warning: 'تحذير', info: 'ملاحظة' },
}
const CONFIDENCE: Readonly<Record<Lang, Record<Confidence, string>>> = {
  en: { certain: 'certain', likely: 'likely', review: 'review' },
  ar: { certain: 'مؤكد', likely: 'مرجّح', review: 'مراجعة' },
}

function fence(code: string, lang: string): string {
  return '```' + lang + '\n' + code + '\n```'
}

function exampleLang(rule: Rule): string {
  if (rule.area === 'CSS') return 'css'
  if (rule.id === 'HZ-DIR-002' || rule.id === 'HZ-DIR-003') return 'html'
  return 'tsx'
}

/** Markdown for every rule, grouped by area. This exact text is embedded in the README. */
export function renderRulesMarkdown(lang: Lang): string {
  const out: string[] = []
  const areas = [...new Set(RULES.map((r) => r.area))]
  for (const area of areas) {
    out.push(`### ${AREA_TITLE[area][lang]}`)
    out.push('')
    for (const r of RULES.filter((x) => x.area === area)) {
      const tags = [SEVERITY[lang][r.severity], CONFIDENCE[lang][r.confidence], ...(r.fixable ? [lang === 'ar' ? 'يُصلَّح آليًا' : 'auto-fixable'] : [])].join(' · ')
      out.push(`#### \`${r.id}\` — ${r.title[lang]}`)
      out.push('')
      out.push(`*${tags}*`)
      out.push('')
      out.push(r.reason[lang])
      out.push('')
      out.push(`**${lang === 'ar' ? 'الحل' : 'Fix'}:** ${r.fix[lang]}`)
      out.push('')
      out.push(fence(`${r.example.bad}`, exampleLang(r)))
      out.push('')
      out.push(fence(`${r.example.good}`, exampleLang(r)))
      out.push('')
    }
  }
  // Direction marks help in a terminal; in a Markdown file they only trigger "hidden Unicode" warnings.
  return out.join('\n').replace(/[\u200E\u200F]/g, '').trimEnd() + '\n'
}

/** Plain-text list for the terminal (`--list-rules`). */
export function renderRulesText(lang: Lang): string {
  const ar = lang === 'ar'
  const ltr = (s: string): string => (ar ? LRI + s + PDI : s)
  const prose = (s: string): string => (ar ? RLI + s + PDI : s)
  const out: string[] = []
  for (const r of RULES) {
    const tags = [SEVERITY[lang][r.severity], CONFIDENCE[lang][r.confidence], ...(r.fixable ? ['--fix'] : [])]
    out.push(prose(`${ltr(r.id)}  ${tags.map((x) => (x.startsWith('--') ? ltr(x) : x)).join(' · ')}  ${r.title[lang]}`))
  }
  return out.join('\n') + '\n'
}

/** Full explanation of one rule (`--explain HZ-CSS-001`). */
export function renderRuleExplanation(id: string, lang: Lang): string {
  const r = getRule(id)
  const ar = lang === 'ar'
  const ltr = (s: string): string => (ar ? LRI + s + PDI : s)
  const prose = (s: string): string => (ar ? RLI + s + PDI : s)
  const code = (s: string): string => s.split('\n').map((line) => (ar ? LRI + '    ' + line + PDI : '    ' + line)).join('\n')
  const tags = [SEVERITY[lang][r.severity], CONFIDENCE[lang][r.confidence], ...(r.fixable ? [ltr('--fix')] : [])].join(' · ')
  return [
    prose(`${ltr(r.id)}  ${tags}`),
    prose(r.title[lang]),
    '',
    prose(`${ar ? 'السبب' : 'Why'}: ${r.reason[lang]}`),
    prose(`${ar ? 'الحل' : 'Fix'}: ${r.fix[lang]}`),
    '',
    prose(ar ? 'قبل:' : 'Before:'),
    code(r.example.bad),
    prose(ar ? 'بعد:' : 'After:'),
    code(r.example.good),
    '',
  ].join('\n')
}
