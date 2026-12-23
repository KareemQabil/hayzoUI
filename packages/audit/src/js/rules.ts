// hayzo-audit-disable-file HZ-STY-001 -- the table of physical style keys is this rule's data
// JavaScript / TypeScript rules, written once over small "facts" that both front ends produce:
// the TypeScript-AST front end (precise) and the regex fallback (coarser). All reasoning here is syntactic and
// name-based; nothing knows a value's type.
import type { FileContext } from '../context.ts'
import { analyzeCss, ARABIC_CAPABLE_FONTS } from '../css/analyze.ts'
import { checkElement, reportIcon, type ElementFacts } from '../elements.ts'
import { lookupIcon, type IconInfo } from '../icons.ts'
import { reportClassString } from '../tailwind.ts'
import { hasArabicLetters, words } from '../text.ts'

export interface ArgFact {
  readonly text: string
  readonly start: number
}

export interface CallFact {
  /** Last identifier of the callee: `parseFloat`, `toFixed`, `NumberFormat`. */
  readonly name: string
  /** Text before `.name`, or null for a plain call. */
  readonly receiver: string | null
  readonly isNew: boolean
  readonly args: readonly ArgFact[]
  /** Start of the callee name; end of the whole call. */
  readonly start: number
  readonly end: number
}

export interface BinaryFact {
  readonly op: string
  readonly left: string
  readonly right: string
  readonly start: number
  readonly end: number
}

export interface TemplateFact {
  readonly start: number
  readonly end: number
  /** quasis.length === exprs.length + 1 */
  readonly quasis: readonly string[]
  readonly exprs: readonly ArgFact[]
}

export interface ConditionalFact {
  readonly test: string
  readonly whenTrue: string
  readonly whenFalse: string
  readonly start: number
  readonly end: number
}

export type RegexUsage = 'test' | 'replace' | 'schema' | 'decl' | 'other'

export interface RegexFact {
  readonly body: string
  readonly flags: string
  readonly start: number
  readonly end: number
  readonly usage: RegexUsage
  /** Text of what the regex is applied to, or the name it is stored under. */
  readonly subject: string
}

export interface PropFact {
  readonly key: string
  readonly value: string
  readonly start: number
  readonly end: number
  readonly scope: 'style' | 'sx' | 'object'
}

export interface ImportFact {
  readonly module: string
  /** `imported` is `default` for a default import. */
  readonly names: readonly { readonly imported: string; readonly local: string }[]
}

// ───────────────────────────── name heuristics ─────────────────────────────

const MONEY_WORDS = new Set([
  'price', 'prices', 'amount', 'amounts', 'total', 'totals', 'subtotal', 'tax', 'taxes', 'vat', 'balance', 'cost', 'costs',
  'fee', 'fees', 'salary', 'discount', 'payment', 'refund', 'revenue', 'money', 'charge', 'wage', 'debit', 'payable',
  'receivable', 'invoice', 'cash', 'deposit', 'installment', 'premium',
])
const MONEY_BLOCK = new Set([
  'count', 'pages', 'page', 'items', 'rows', 'index', 'id', 'ids', 'length', 'width', 'height', 'time', 'duration', 'label',
  'text', 'format', 'formatter', 'formatted', 'input', 'field', 'ref', 'el', 'class', 'style', 'col', 'column', 'columns',
  'key', 'name', 'type', 'currency', 'code', 'element', 'node', 'status', 'date', 'number', 'no', 'pct', 'percent', 'rate',
  // already in minor units: dividing by 100 for display is the recommended pattern
  'minor', 'cents', 'cent', 'piastres', 'piasters', 'halalas', 'fils',
])
const RATE_WORDS = new Set(['rate', 'percent', 'percentage', 'pct', 'tax', 'vat', 'discount', 'ratio', 'factor', 'commission', 'margin'])
/** `total / pageSize` is page arithmetic, not money. */
const COUNT_DIVISORS = new Set(['page', 'pages', 'size', 'count', 'length', 'per', 'limit', 'items', 'rows', 'cols', 'columns', 'width', 'height', 'steps', 'index'])
const COUNT_WORDS = new Set(['count', 'counts', 'total', 'num', 'number', 'qty', 'quantity', 'length', 'size', 'n', 'remaining', 'selected', 'unread'])
const NOT_NOUNS = new Set([
  'px', 'em', 'rem', 'ms', 's', 'sec', 'kb', 'mb', 'gb', 'tb', 'vh', 'vw', 'deg', 'fr', 'pt', 'x', 'of', 'per', 'and', 'to', 'or',
  'by', 'at', 'on', 'from', 'in', 'out', 'is', 'are', 'as', 'for', 'the', 'more', 'was', 'were', 'has', 'have', 'does', 'do',
  'did', 'will', 'can', 'must', 'should', 'not', 'but', 'if', 'when', 'than', 'with', 'من', 'في', 'إلى', 'على', 'أو', 'و', 'عن', 'أخرى',
])
/** Names of form fields that hold digits. */
const FIELDISH = new Set([
  'phone', 'mobile', 'tel', 'otp', 'pin', 'amount', 'price', 'qty', 'quantity', 'card', 'cvv', 'cvc', 'zip', 'postal',
  'iban', 'national', 'account', 'age', 'year', 'msisdn', 'nid', 'ssn', 'هاتف', 'جوال',
])
/** Generic names; they count only in UI files (components and templates), where they usually hold what a person typed. */
const GENERIC_INPUT = new Set(['value', 'val', 'input', 'text', 'str', 'raw', 'typed', 'entered', 'query', 'search', 'number', 'num', 'code'])
const NORMALISED = /normali[sz]|latin|ascii|toEnglish|toWestern|convert|sanitize|clean/i
const UI_FILE = /\.(?:[jt]sx|vue|svelte|astro|html?)$/i
const NAMEISH = new Set([
  'name', 'fullname', 'first', 'last', 'firstname', 'lastname', 'title', 'city', 'address', 'street', 'company', 'comment',
  'message', 'note', 'notes', 'description', 'bio', 'text', 'label', 'search', 'query', 'keyword', 'alpha', 'letters', 'letter',
])
const TECH = new Set([
  'email', 'url', 'slug', 'hex', 'color', 'colour', 'uuid', 'token', 'key', 'code', 'password', 'username', 'user', 'domain',
  'path', 'file', 'ext', 'extension', 'version', 'iso', 'locale', 'lang', 'id', 'class', 'css', 'var', 'variable', 'ident',
  'identifier', 'prop', 'attr', 'tag', 'env', 'host', 'mime', 'semver', 'hash', 'base64', 'camel', 'kebab', 'snake',
])

const IDENT = /[A-Za-z_$][\w$]*/g

function identifiers(expr: string): string[] {
  // Strings inside the expression are not names.
  return expr.replace(/(['"`])(?:\\.|(?!\1).)*\1/g, ' ').match(IDENT) ?? []
}

export function isMoneyExpr(expr: string): boolean {
  for (const id of identifiers(expr)) {
    const w = words(id)
    if (w.some((x) => MONEY_WORDS.has(x)) && !w.some((x) => MONEY_BLOCK.has(x))) return true
  }
  return false
}

/** Last name of a property chain: `e.target.value` → `value`, `rows.length` → `length`. */
export function tailName(expr: string): string {
  const t = expr.trim().replace(/[!?)\s]+$/g, '')
  const m = /([A-Za-z_$\u0600-\u06FF][\w$\u0600-\u06FF]*)$/.exec(t)
  return m ? (m[1] as string) : ''
}

export function isCountLike(expr: string): boolean {
  const t = expr.trim()
  if (t === '' || /^['"`]/.test(t) || /^[\d.]+$/.test(t)) return false
  if (/[+*/]/.test(t.replace(/\([^()]*\)/g, ''))) return false // an arithmetic expression, not a simple count
  const tail = tailName(t)
  if (tail === '') return false
  return words(tail).some((w) => COUNT_WORDS.has(w))
}

/** Removes one pair of parentheses when it encloses the whole expression: `(a + b)` yes, `(a) + (b)` no. */
function stripOuterParens(expr: string): string {
  const t = expr.trim()
  if (!t.startsWith('(') || !t.endsWith(')')) return t
  let depth = 0
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (c === '(') depth++
    else if (c === ')') {
      depth--
      if (depth === 0 && i < t.length - 1) return t
    }
  }
  return t.slice(1, -1).trim()
}

function unwrap(expr: string): string {
  let t = expr.trim()
  for (let i = 0; i < 4; i++) {
    const before = t
    t = stripOuterParens(t)
    t = t.replace(/\s*(?:\?\?|\|\|)\s*(?:''|""|``|0|'0'|"0")$/, '').trim()
    t = t.replace(/(?:\?)?\.(?:trim|trimStart|trimEnd|toString)\(\)$/, '').trim()
    t = t.replace(/\.replace(?:All)?\((?:[^()]|\([^()]*\))*\)$/, '').trim()
    t = t.replace(/^String\((.*)\)$/s, '$1').trim()
    t = t.replace(/!+$/, '').replace(/\s+as\s+[\w.<>\[\]| ]+$/, '').trim()
    if (t === before) break
  }
  return t
}

/** `strong`: clearly a DOM/input value. `weak`: only the name suggests user text. */
export function inputLikeness(expr: string): 'strong' | 'weak' | null {
  const t = unwrap(expr)
  if (t === '' || /^['"`\d]/.test(t)) return null
  if (/\b(?:target|currentTarget|srcElement|current)\s*\??\.\s*value$/.test(t)) return 'strong'
  if (/\b[\w$]*(?:input|Input|field|Field|ref|Ref|el|El|element|Element|textarea|select)[\w$]*\s*\??\.\s*(?:value|textContent|innerText)$/.test(t)) return 'strong'
  if (/\b(?:formData|form|data|params|searchParams|query|url\.searchParams)\s*\??\.\s*get\([^)]*\)$/i.test(t) && /formdata|searchparams|params|query/i.test(t)) return 'strong'
  if (/^(?:window\.)?prompt\(/.test(t)) return 'strong'
  if (/\b(?:querySelector|getElementById|getElementsByName|closest)\((?:[^()]|\([^()]*\))*\)[\w$.?!\[\]]*\.value$/.test(t)) return 'strong'
  if (/\.(?:value|textContent|innerText)$/.test(t)) return 'weak'
  if (/^[A-Za-z_$][\w$]*$/.test(t)) {
    const w = words(t)
    if (w.some((x) => ['value', 'val', 'input', 'text', 'str', 'raw', 'typed', 'entered', 'query'].includes(x))) return 'weak'
  }
  return null
}

function isStringLiteral(text: string): boolean {
  return /^(['"`])[\s\S]*\1$/.test(text.trim())
}

function unquote(text: string): string {
  return text.trim().slice(1, -1)
}

/** The expression already consults the direction: `* (isRtl ? -1 : 1)`, `* sign`, `direction === 'rtl'`. */
const DIRECTION_AWARE = /rtl|direction|\bdir\b|\bsign\b/i
const NON_INTEGER = /(?<![\w.])\d*\.\d+(?![\w.])/
const LOCALE_API = new Set(['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'])
const INTL_CTORS = new Set(['NumberFormat', 'DateTimeFormat', 'RelativeTimeFormat', 'PluralRules', 'ListFormat', 'Collator'])
const CSS_TAGS = /^(?:styled(?:\.[\w$]+|\([\s\S]*\))(?:\.(?:attrs|withConfig)\([\s\S]*\))?|css|keyframes|createGlobalStyle|injectGlobal)$/

export function isCssTemplateTag(tag: string): boolean {
  return CSS_TAGS.test(tag.replace(/\s+/g, ''))
}

const PHYSICAL_STYLE_KEYS: Readonly<Record<string, string>> = {
  marginLeft: 'marginInlineStart', marginRight: 'marginInlineEnd',
  paddingLeft: 'paddingInlineStart', paddingRight: 'paddingInlineEnd',
  borderLeft: 'borderInlineStart', borderRight: 'borderInlineEnd',
  borderLeftWidth: 'borderInlineStartWidth', borderRightWidth: 'borderInlineEndWidth',
  borderLeftColor: 'borderInlineStartColor', borderRightColor: 'borderInlineEndColor',
  borderLeftStyle: 'borderInlineStartStyle', borderRightStyle: 'borderInlineEndStyle',
  borderTopLeftRadius: 'borderStartStartRadius', borderTopRightRadius: 'borderStartEndRadius',
  borderBottomLeftRadius: 'borderEndStartRadius', borderBottomRightRadius: 'borderEndEndRadius',
}
const SX_SHORTHANDS: Readonly<Record<string, string>> = { ml: 'marginInlineStart', mr: 'marginInlineEnd', pl: 'paddingInlineStart', pr: 'paddingInlineEnd' }

const DIGITS = '0-9\u0660-\u0669\u06F0-\u06F9'
const SPACED_NUMBER = new RegExp(`(?<![${DIGITS}.,\u066B\u066C])[${DIGITS}]{1,3}(?: [${DIGITS}]{3})+(?![${DIGITS}])`, 'g')

const OPERAND_WINDOW = 400

/** The last `OPERAND_WINDOW` characters, cut at a token boundary. */
function clipStart(expr: string): string {
  if (expr.length <= OPERAND_WINDOW) return expr
  const tail = expr.slice(-OPERAND_WINDOW)
  const cut = tail.search(/[^\w$.\u0600-\u06FF]/)
  return cut === -1 ? tail : tail.slice(cut + 1).trimStart()
}

/** The first `OPERAND_WINDOW` characters, cut at a token boundary. */
function clipEnd(expr: string): string {
  if (expr.length <= OPERAND_WINDOW) return expr
  const head = expr.slice(0, OPERAND_WINDOW)
  const m = /[^\w$.\u0600-\u06FF][\w$.\u0600-\u06FF]*$/.exec(head)
  return m ? head.slice(0, m.index).trimEnd() : head
}

// ───────────────────────────── the engine ─────────────────────────────

export class JsRules {
  private readonly ctx: FileContext
  readonly icons = new Map<string, IconInfo>()
  /** Loader functions imported from next/font/google: local name → font name. */
  private readonly webFonts = new Map<string, string>()

  private readonly uiFile: boolean

  constructor(ctx: FileContext) {
    this.ctx = ctx
    this.uiFile = UI_FILE.test(ctx.file)
  }

  onImport(f: ImportFact): void {
    for (const n of f.names) {
      const info = lookupIcon(f.module, n.imported)
      if (info) this.icons.set(n.local, info)
      if (f.module === 'next/font/google' && n.imported !== 'default') this.webFonts.set(n.local, n.imported)
    }
  }

  onElement(el: ElementFacts, inDirectionBranch: boolean): void {
    checkElement(this.ctx, el, { kind: 'jsx', icons: this.icons, inDirectionBranch })
  }

  /** An icon component passed by reference: `icon={ChevronRight}`. */
  onIconReference(local: string, start: number, end: number): void {
    const info = this.icons.get(local)
    if (info && this.ctx.enabled('HZ-ICO-001')) reportIcon(this.ctx, info, start, end, local)
  }

  /** `raw` is the source text between the quotes; `kind` is where it came from. */
  onString(raw: string, start: number, kind: 'string' | 'jsx-text'): void {
    const ctx = this.ctx
    if (raw.length < 3) return
    if (kind === 'string') reportClassString(ctx, raw, start)
    if (!hasArabicLetters(raw)) return
    if (ctx.enabled('HZ-NUM-007')) {
      SPACED_NUMBER.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = SPACED_NUMBER.exec(raw))) {
        ctx.report({ ruleId: 'HZ-NUM-007', start: start + m.index, end: start + m.index + m[0].length, match: m[0], suggestion: m[0].replace(/ /g, '\\u00A0') })
      }
    }
  }

  onCssTemplate(raw: string, start: number): void {
    analyzeCss(this.ctx, raw, { baseOffset: start, lineComments: true })
  }

  onUnaryPlus(operand: string, start: number, end: number): void {
    if (!this.ctx.enabled('HZ-NUM-002')) return
    const like = inputLikeness(operand)
    if (like === 'strong') this.ctx.report({ ruleId: 'HZ-NUM-002', start, end, match: `+${operand.trim()}` })
  }

  onCall(c: CallFact): void {
    const ctx = this.ctx
    const name = c.name
    const arg0 = c.args[0]?.text.trim() ?? ''
    const full = c.receiver ? `${c.receiver.replace(/\s+/g, '')}.${name}` : name

    // HZ-CSS-016 for next/font/google: Inter({ subsets: ['latin'] })
    if (c.receiver === null && !c.isNew && this.webFonts.has(name) && ctx.enabled('HZ-CSS-016')) {
      const font = (this.webFonts.get(name) as string).replace(/_/g, ' ')
      const lower = font.toLowerCase()
      const argsText = c.args.map((a) => a.text).join(' ')
      const arabic = /arabic/i.test(argsText) || /arab|naskh|kufi|nastaliq/.test(lower) || ARABIC_CAPABLE_FONTS.has(lower) || ctx.arabicFonts.has(lower)
      if (!arabic && !/mono|code/.test(lower)) {
        ctx.report({
          ruleId: 'HZ-CSS-016',
          start: c.start,
          end: c.end,
          match: `${name}(${argsText.slice(0, 60)})`,
          note: {
            ar: `خط الويب ${font} محمّل بلا المجموعة الفرعية 'arabic' وليس في قائمة الخطوط العربية المعروفة.`,
            en: `The web font ${font} is loaded without the 'arabic' subset and is not on the list of known Arabic families.`,
          },
        })
      }
    }

    // HZ-NUM-002
    if (
      ctx.enabled('HZ-NUM-002') &&
      ((name === 'parseFloat' || name === 'parseInt') && (c.receiver === null || c.receiver.trim() === 'Number')
        ? true
        : name === 'Number' && c.receiver === null && !c.isNew)
    ) {
      const like = inputLikeness(arg0)
      // A name alone (`Number(value)`) is only a hint, and only in UI files; elsewhere it is usually parsing code.
      if (like === 'strong' || (like === 'weak' && this.uiFile && !NORMALISED.test(arg0))) {
        ctx.report({ ruleId: 'HZ-NUM-002', start: c.start, end: c.end, match: `${full}(${arg0})`, confidence: like === 'strong' ? 'likely' : 'review' })
      }
    }

    // HZ-NUM-003
    if (name === 'toFixed' && c.receiver !== null && ctx.enabled('HZ-NUM-003') && isMoneyExpr(c.receiver)) {
      ctx.report({ ruleId: 'HZ-NUM-003', start: c.start, end: c.end, match: `${c.receiver.trim()}.toFixed(${arg0})` })
    }

    // HZ-FMT-001 / HZ-FMT-002 / HZ-DATE-001
    const isIntl = c.receiver !== null && c.receiver.trim() === 'Intl' && INTL_CTORS.has(name)
    const isLocaleMethod = c.receiver !== null && LOCALE_API.has(name)
    if (isIntl || isLocaleMethod) {
      this.checkLocaleCall(c, name, isIntl)
    } else if (name === 'localeCompare' && c.receiver !== null && c.args.length === 1 && ctx.enabled('HZ-FMT-001')) {
      ctx.report({
        ruleId: 'HZ-FMT-001',
        start: c.start,
        end: c.end,
        match: 'localeCompare(…)',
        confidence: 'review',
        note: {
          ar: 'الترتيب يتبع لغة الجهاز؛ مرّر اللغة (والأفضل Intl.Collator واحد يُعاد استخدامه).',
          en: 'The order follows the device language; pass the locale (better: one reusable Intl.Collator).',
        },
      })
    }

    // HZ-DATE-002
    if (ctx.enabled('HZ-DATE-002') && c.args.length === 1 && ((name === 'Date' && c.isNew && c.receiver === null) || (name === 'parse' && c.receiver?.trim() === 'Date'))) {
      const like = inputLikeness(arg0)
      const idWords = /^[A-Za-z_$][\w$]*$/.test(arg0) ? words(arg0) : []
      const namedDateText = idWords.includes('date') && idWords.some((w) => ['str', 'string', 'text', 'input', 'raw', 'value'].includes(w))
      if (like === 'strong' || ((like === 'weak' || namedDateText) && this.uiFile)) {
        ctx.report({ ruleId: 'HZ-DATE-002', start: c.start, end: c.end, match: `${c.isNew ? 'new ' : ''}${full}(${arg0})`, confidence: like === 'strong' ? 'likely' : 'review' })
      } else if (isStringLiteral(arg0)) {
        const s = unquote(arg0)
        const iso = /^\d{4}(?:-\d{2}(?:-\d{2})?)?(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(s)
        if (!iso && /\d/.test(s) && (/[/.]/.test(s) || /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(s)) && !/\$\{/.test(s)) {
          ctx.report({
            ruleId: 'HZ-DATE-002',
            start: c.start,
            end: c.end,
            match: `${c.isNew ? 'new ' : ''}${full}(${arg0})`,
            confidence: 'likely',
            note: { ar: 'صيغة غير ISO: التحليل متروك لكل محرك JavaScript.', en: 'Non-ISO format: parsing is left to each JavaScript engine.' },
          })
        }
      }
    }

    // HZ-DIR-004 (scrollTo / scrollBy / scroll)
    if ((name === 'scrollTo' || name === 'scrollBy' || name === 'scroll') && ctx.enabled('HZ-DIR-004')) {
      const objectLeft = /^\{[\s\S]*\bleft\s*:\s*(?!0\s*[,}])/.test(arg0)
      const twoNumbers = c.args.length === 2 && arg0 !== '0' && c.receiver !== null && !/^(?:window|document|globalThis)\b/.test(c.receiver.trim())
      const directionAware = c.args.some((a) => DIRECTION_AWARE.test(a.text))
      if ((objectLeft || twoNumbers) && !directionAware) {
        ctx.report({ ruleId: 'HZ-DIR-004', start: c.start, end: c.end, match: `${name}(${arg0}${c.args.length > 1 ? ', …' : ''})` })
      }
    }

    // HZ-TXT-002
    if (
      ctx.enabled('HZ-TXT-002') &&
      c.receiver !== null &&
      (name === 'includes' || name === 'indexOf' || name === 'startsWith' || name === 'endsWith' || name === 'search' || name === 'match')
    ) {
      const fold = /\.to(?:Locale)?(?:Lower|Upper)Case\(\s*\)\s*$/
      // Comparing with a fixed ASCII literal ('.startsWith("http")') is not a search.
      if (fold.test(arg0) || (fold.test(c.receiver) && arg0 !== '' && !isStringLiteral(arg0))) {
        ctx.report({ ruleId: 'HZ-TXT-002', start: c.start, end: c.end, match: `.${name}(${arg0})` })
      }
    }
  }

  private checkLocaleCall(c: CallFact, name: string, isIntl: boolean): void {
    const ctx = this.ctx
    const localeArg = c.args[0]?.text.trim() ?? ''
    const optionsArg = c.args[1]?.text.trim() ?? ''
    const label = isIntl ? `Intl.${name}` : name
    if (localeArg === '' || localeArg === 'undefined' || localeArg === '[]' || localeArg === 'void 0') {
      if (ctx.enabled('HZ-FMT-001')) {
        ctx.report({ ruleId: 'HZ-FMT-001', start: c.start, end: c.end, match: `${label}(${localeArg})` })
      }
      return
    }
    // A literal Arabic tag: 'ar', "ar-EG", ['ar-SA', 'en']
    const m = /^\[?\s*(['"`])(ar(?:[-_][A-Za-z0-9-]+)?)\1/.exec(localeArg)
    if (!m) return
    const tag = m[2] as string
    if (name === 'PluralRules' || name === 'ListFormat' || name === 'Collator') return
    if (optionsArg !== '' && (!optionsArg.startsWith('{') || optionsArg.includes('...'))) return // options not visible
    const hasNu = /-u-(?:[a-z0-9]+-)*nu-/i.test(tag) || /\bnumberingSystem\b/.test(optionsArg)
    const hasCa = /-u-(?:[a-z0-9]+-)*ca-/i.test(tag) || /\bcalendar\b/.test(optionsArg)
    const isDate = name === 'DateTimeFormat' || name === 'toLocaleDateString'
    if (isDate) {
      if ((!hasNu || !hasCa) && ctx.enabled('HZ-DATE-001')) {
        const missing = [!hasCa ? 'calendar' : '', !hasNu ? 'numberingSystem' : ''].filter(Boolean).join(' + ')
        ctx.report({
          ruleId: 'HZ-DATE-001',
          start: c.start,
          end: c.end,
          match: `${label}('${tag}')`,
          note: { ar: `غير محدد: ${missing}.`, en: `Not set: ${missing}.` },
        })
      }
    } else if (!hasNu && ctx.enabled('HZ-FMT-002')) {
      ctx.report({
        ruleId: 'HZ-FMT-002',
        start: c.start,
        end: c.end,
        match: `${label}('${tag}')`,
        note:
          name === 'toLocaleString'
            ? { ar: 'إن كانت القيمة تاريخًا فحدّد calendar أيضًا.', en: 'If the value is a date, set calendar as well.' }
            : undefined,
      })
    }
  }

  onBinary(b: BinaryFact): void {
    const ctx = this.ctx
    const op = b.op
    // Only the text next to the operator is read. In a chain of thousands of `+` every node's left side is the whole
    // chain so far; reading all of it at every node makes generated or bundled files take minutes.
    const left = clipStart(b.left.trim())
    const right = clipEnd(b.right.trim())

    // HZ-DIR-004
    if (ctx.enabled('HZ-DIR-004')) {
      const l = /\.scrollLeft$/.test(left)
      const r = /\.scrollLeft$/.test(right)
      if (l || r) {
        const assign = op === '=' || op === '+=' || op === '-='
        const equalityWithZero = /^[!=]==?$/.test(op) && (left === '0' || right === '0')
        const arithmetic = /^(?:[+\-*/]|[<>]=?|[!=]==?)$/.test(op)
        const directionAware = DIRECTION_AWARE.test(left) || DIRECTION_AWARE.test(right)
        if (!directionAware && ((assign && l && right !== '0') || (!assign && arithmetic && !equalityWithZero))) {
          ctx.report({ ruleId: 'HZ-DIR-004', start: b.start, end: b.end, match: `${left} ${op} ${right}`.slice(0, 80) })
        }
      }
    }

    if (op === '*' || op === '/' || op === '+' || op === '-') {
      // HZ-NUM-004
      if (ctx.enabled('HZ-NUM-004')) {
        const lm = !isStringLiteral(left) && isMoneyExpr(left)
        const rm = !isStringLiteral(right) && isMoneyExpr(right)
        if (lm || rm) {
          const other = lm ? right : left
          const otherNonInteger = NON_INTEGER.test(other)
          let flag = false
          if (op === '/') flag = lm && right !== '1'
          else if (op === '*') flag = otherNonInteger || identifiers(other).some((id) => words(id).some((w) => RATE_WORDS.has(w)))
          else flag = /^\(?-?\d*\.\d+\)?$/.test(other)
          const otherIsCount = identifiers(other).some((id) => words(id).some((w) => COUNT_DIVISORS.has(w)))
          if (flag && !otherIsCount && !/^['"`]/.test(other)) {
            ctx.report({ ruleId: 'HZ-NUM-004', start: b.start, end: b.end, match: `${left} ${op} ${right}`.slice(0, 80) })
          }
        }
      }
    }

    if (op === '+') {
      // HZ-TXT-001: count + ' noun'
      if (ctx.enabled('HZ-TXT-001') && isStringLiteral(right)) {
        const noun = /^\s+([A-Za-z\u0600-\u06FF]{2,})/.exec(unquote(right))
        if (noun && !NOT_NOUNS.has((noun[1] as string).toLowerCase())) {
          const lastOperand = /([\w$.\[\]?!()]+)\s*$/.exec(left)?.[1] ?? left
          if (isCountLike(lastOperand)) {
            // Point at the count itself: in `a + n + ' items'` the left side is the whole chain.
            const at = b.start + Math.max(0, b.left.lastIndexOf(lastOperand))
            ctx.report({ ruleId: 'HZ-TXT-001', start: at, end: b.end, match: `${lastOperand} + ${right}`.slice(0, 80) })
          }
        }
      }
      // HZ-TXT-003: slice(0, n) + '...'
      if (ctx.enabled('HZ-TXT-003')) {
        const cut = /\.(?:slice|substring|substr)\(\s*0\s*,[^)]*\)\s*$/
        const dots = /^(['"`])\s*(?:\.\.\.|\u2026)\s*\1$/
        if ((cut.test(left) && dots.test(right)) || (cut.test(right) && dots.test(left))) {
          ctx.report({ ruleId: 'HZ-TXT-003', start: b.start, end: b.end, match: `${left} + ${right}`.slice(-80) })
        }
      }
    }
  }

  onTemplate(t: TemplateFact): void {
    const ctx = this.ctx
    for (let i = 0; i < t.exprs.length; i++) {
      const expr = t.exprs[i] as ArgFact
      const after = t.quasis[i + 1] ?? ''
      if (ctx.enabled('HZ-TXT-001')) {
        const noun = /^\s+([A-Za-z\u0600-\u06FF]{2,})/.exec(after)
        if (noun && !NOT_NOUNS.has((noun[1] as string).toLowerCase()) && isCountLike(expr.text)) {
          ctx.report({
            ruleId: 'HZ-TXT-001',
            start: expr.start,
            end: expr.start + expr.text.length,
            match: `\${${expr.text.trim()}} ${noun[1]}`,
          })
        }
      }
      if (ctx.enabled('HZ-TXT-003') && /\.(?:slice|substring|substr)\(\s*0\s*,[^)]*\)\s*$/.test(expr.text) && /^\s*(?:\.\.\.|\u2026)/.test(after)) {
        ctx.report({ ruleId: 'HZ-TXT-003', start: expr.start, end: expr.start + expr.text.length, match: `\${${expr.text.trim()}}…` })
      }
    }
  }

  /** `{count} items` in JSX children. */
  onJsxCountNoun(expr: string, exprStart: number, following: string): void {
    if (!this.ctx.enabled('HZ-TXT-001')) return
    const noun = /^\s+([A-Za-z\u0600-\u06FF]{2,})/.exec(following)
    if (noun && !NOT_NOUNS.has((noun[1] as string).toLowerCase()) && isCountLike(expr)) {
      this.ctx.report({ ruleId: 'HZ-TXT-001', start: exprStart, end: exprStart + expr.length, match: `{${expr.trim()}} ${noun[1]}` })
    }
  }

  onConditional(c: ConditionalFact): void {
    if (!this.ctx.enabled('HZ-TXT-001')) return
    const test = stripOuterParens(c.test)
    const m = /^(.+?)\s*(?:===?|!==?|>|<=)\s*1$/.exec(test) ?? /^1\s*(?:===?|!==?|<|>=)\s*(.+)$/.exec(test)
    if (!m) return
    const a = c.whenTrue.trim()
    const b = c.whenFalse.trim()
    if (!isStringLiteral(a) || !isStringLiteral(b)) return
    const x = unquote(a)
    const y = unquote(b)
    if (x === y) return
    // Both sides must be words: `n > 1 ? ', …' : ''` is punctuation, not a plural.
    const hasLetters = /[A-Za-z\u0600-\u06FF]/
    if ((x !== '' && !hasLetters.test(x)) || (y !== '' && !hasLetters.test(y)) || (x === '' && y === '')) return
    const [shorter, longer] = x.length <= y.length ? [x, y] : [y, x]
    // item/items, box/boxes, '' / 's' — but not any pair with an empty side.
    const pluralPair = shorter === '' ? /^e?s$/i.test(longer) : shorter.length >= 2 && longer.startsWith(shorter) && longer.length - shorter.length <= 2
    if (isCountLike(m[1] as string) || pluralPair) {
      this.ctx.report({
        ruleId: 'HZ-TXT-001',
        start: c.start,
        end: c.end,
        match: `${test} ? ${a} : ${b}`.slice(0, 80),
        confidence: 'likely',
        note: { ar: 'شرط «واحد / غير واحد» قاعدة الجمع الإنجليزية؛ للعربية ست صيغ.', en: 'A "one / not one" test is the English plural rule; Arabic has six forms.' },
      })
    }
  }

  onRegex(r: RegexFact): void {
    const ctx = this.ctx
    const body = r.body
    if (r.usage === 'other') return
    const subjectWords = new Set(identifiers(r.subject).flatMap((id) => words(id)))
    const has = (set: ReadonlySet<string>): boolean => {
      for (const w of subjectWords) if (set.has(w)) return true
      return false
    }
    const digitAware = /\\p\{N|[\u0660-\u0669\u06F0-\u06F9]|\\u0?6[6fF]/.test(body)
    // Character classes: digits only ([0-9], [0-9.,]) versus identifier-like ([a-z0-9]).
    let digitClass = /\\d/.test(body)
    let negatedDigits = /\\D/.test(body)
    let negatedWithLetters = false
    for (const cls of body.matchAll(/\[(\^?)((?:\\.|[^\]\\])*)\]/g)) {
      const inner = cls[2] as string
      if (!/0-9|\\d/.test(inner)) continue
      const letters = /a-z/i.test(inner)
      if (cls[1] === '^') {
        negatedDigits = true
        if (letters) negatedWithLetters = true
      } else if (!letters) digitClass = true
    }

    if (ctx.enabled('HZ-NUM-005') && !digitAware && (digitClass || negatedDigits) && !NORMALISED.test(r.subject)) {
      const strong = inputLikeness(r.subject) === 'strong'
      if (r.usage === 'replace') {
        // Only stripping is reported: replace(/\D/g, '') and replace(/[^0-9]/g, ''). Replacing digits is a conversion.
        if (!negatedDigits) return
        ctx.report({
          ruleId: 'HZ-NUM-005',
          start: r.start,
          end: r.end,
          match: `/${body}/${r.flags}`,
          confidence: negatedWithLetters ? 'review' : 'likely',
          note: negatedWithLetters
            ? { ar: 'هذا الاستبدال يحذف كل الحروف والأرقام العربية (عنوان عربي يصبح رابطًا فارغًا).', en: 'This replacement removes every Arabic letter and digit (an Arabic title becomes an empty slug).' }
            : { ar: 'هذا الاستبدال يحذف الأرقام العربية ٠-٩ بصمت.', en: 'This replacement silently deletes Arabic-Indic digits ٠-٩.' },
        })
        return
      }
      if (digitClass && (r.usage === 'schema' || strong || has(FIELDISH) || (this.uiFile && has(GENERIC_INPUT)))) {
        ctx.report({ ruleId: 'HZ-NUM-005', start: r.start, end: r.end, match: `/${body}/${r.flags}`, confidence: strong ? 'likely' : 'review' })
        return
      }
    }

    if (ctx.enabled('HZ-TXT-004') && (r.usage === 'test' || r.usage === 'schema' || r.usage === 'decl')) {
      const letterAware = /\\p\{L|\\p\{Script|[\u0621-\u064A]|\\u06[0-9a-fA-F]{2}/.test(body)
      const latinClass = /\[[^\]]*a-z[^\]]*\]|\\w/i.test(body)
      const anchored = body.startsWith('^') && body.endsWith('$')
      const identifierLike = /\[[^\]]*[_$][^\]]*\]/.test(body)
      if (!letterAware && latinClass && anchored && !identifierLike && has(NAMEISH) && !has(TECH)) {
        ctx.report({ ruleId: 'HZ-TXT-004', start: r.start, end: r.end, match: `/${body}/${r.flags}` })
      }
    }
  }

  onProp(p: PropFact): void {
    const ctx = this.ctx
    if (!ctx.enabled('HZ-STY-001')) return
    const value = p.value.trim()
    // Own keys only: `toString`, `constructor` and the like are ordinary property names in the audited code.
    const logical = Object.hasOwn(PHYSICAL_STYLE_KEYS, p.key) ? PHYSICAL_STYLE_KEYS[p.key] : undefined
    if (logical) {
      ctx.report({ ruleId: 'HZ-STY-001', start: p.start, end: p.end, match: p.key, suggestion: logical })
      return
    }
    if (p.scope === 'sx' && Object.hasOwn(SX_SHORTHANDS, p.key)) {
      ctx.report({ ruleId: 'HZ-STY-001', start: p.start, end: p.end, match: p.key, suggestion: SX_SHORTHANDS[p.key] })
      return
    }
    if ((p.key === 'left' || p.key === 'right') && p.scope !== 'object') {
      if (/^(?:['"]auto['"]|['"]50%['"]|undefined|null)$/.test(value)) return
      ctx.report({ ruleId: 'HZ-STY-001', start: p.start, end: p.end, match: p.key, suggestion: p.key === 'left' ? 'insetInlineStart' : 'insetInlineEnd' })
      return
    }
    if (p.key === 'textAlign' || (p.key === 'float' && p.scope !== 'object')) {
      const m = /^(['"])(left|right)\1$/.exec(value)
      if (m) {
        const to = p.key === 'textAlign' ? (m[2] === 'left' ? 'start' : 'end') : m[2] === 'left' ? 'inline-start' : 'inline-end'
        ctx.report({ ruleId: 'HZ-STY-001', start: p.start, end: p.end, match: `${p.key}: ${value}`, suggestion: `${p.key}: '${to}'` })
      }
    }
  }
}
