// Checks on one opening tag. Shared by JSX (AST and regex modes) and by HTML / Vue / Svelte templates.
import type { FileContext } from './context.ts'
import { analyzeCss } from './css/analyze.ts'
import type { IconInfo } from './icons.ts'
import { reportClassString } from './tailwind.ts'

export interface AttrFacts {
  /** Lower-cased, binding prefixes removed (`:dir`, `v-bind:dir`, `[dir]` → `dir`). */
  readonly name: string
  readonly start: number
  readonly end: number
  /** The string value when it is a literal; null when it is an expression or absent. */
  readonly literal: string | null
  /** Source text of the expression, when the value is one. */
  readonly expr: string | null
  readonly valueStart: number
}

export interface ElementFacts {
  readonly tag: string
  readonly start: number
  /** End of the tag name (the part that is underlined in reports). */
  readonly nameEnd: number
  readonly attrs: ReadonlyMap<string, AttrFacts>
  readonly hasSpread: boolean
}

export interface ElementEnv {
  readonly kind: 'jsx' | 'html'
  /** Local component name → icon info, from the file's imports. */
  readonly icons: ReadonlyMap<string, IconInfo> | null
  /** True when the element sits inside a branch chosen by a direction test (`isRtl ? … : …`). */
  readonly inDirectionBranch: boolean
}

const RTL_LANGS = new Set(['ar', 'fa', 'he', 'ur', 'ps', 'ckb', 'sd', 'ug', 'yi', 'dv'])
const CONTAINER_TAGS = new Set([
  'div', 'section', 'main', 'article', 'aside', 'nav', 'header', 'footer', 'p', 'ul', 'ol', 'li', 'table', 'form',
  'fieldset', 'dialog', 'label', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'td', 'th', 'tr', 'tbody',
])
const NUMERIC_FIELD_HINT = /phone|mobile|tel|amount|price|iban|card|otp|pin|code|number|qty|quantity|zip|postal|national|vat|tax|هاتف|جوال|مبلغ|سعر|رقم/i
const CLASS_ATTRS = ['class', 'class:bound', 'classname', 'class:list', 'ngclass']
const MIRROR_EVIDENCE = /rtl:|ltr:|\[dir|scale-x|scaleX|rotate|flip|mirror|isRtl|isRTL|\bdir\b|direction/

export function normaliseAttrName(raw: string): string {
  return raw.replace(/^(?:v-bind:|:|\[)|\]$/g, '').toLowerCase()
}

/** `'number'` / `"number"` / `` `number` `` → number; anything else → null. */
export function plainStringOf(expr: string): string | null {
  const m = /^\s*(['"`])([^'"`$\\]*)\1\s*$/.exec(expr)
  return m ? (m[2] as string) : null
}

export function checkElement(ctx: FileContext, el: ElementFacts, env: ElementEnv): void {
  const tag = el.tag
  const lowerTag = tag.toLowerCase()
  const attr = (name: string): AttrFacts | undefined => el.attrs.get(name)
  const lit = (name: string): string | null => attr(name)?.literal ?? null

  // HZ-NUM-001: <input type="number">
  const type = attr('type')
  if (type && type.literal?.toLowerCase() === 'number' && ctx.enabled('HZ-NUM-001')) {
    if (lowerTag === 'input' || /input|field|textbox/i.test(tag)) {
      ctx.report({ ruleId: 'HZ-NUM-001', start: type.start, end: type.end, match: 'type="number"', suggestion: 'type="text" inputMode="decimal"' })
    }
  }

  // HZ-NUM-006: maxLength on a formatted-number field
  const maxLength = attr('maxlength')
  if (maxLength && ctx.enabled('HZ-NUM-006')) {
    const t = lit('type')?.toLowerCase()
    const mode = lit('inputmode')?.toLowerCase()
    const hint = [lit('name'), lit('id'), lit('placeholder'), lit('autocomplete'), lit('aria-label'), lit('label')].filter(Boolean).join(' ')
    if (t === 'tel' || t === 'number' || mode === 'numeric' || mode === 'decimal' || mode === 'tel' || NUMERIC_FIELD_HINT.test(hint)) {
      ctx.report({ ruleId: 'HZ-NUM-006', start: maxLength.start, end: maxLength.end, match: ctx.text.slice(maxLength.start, maxLength.end) })
    }
  }

  // pattern="…" attribute: HZ-NUM-005 (digits) and HZ-TXT-004 (Latin letters)
  const pattern = attr('pattern')
  if (pattern && pattern.literal !== null) {
    const p = pattern.literal
    const arabicAware = /\\p\{|[\u0660-\u0669\u06F0-\u06F9\u0621-\u064A]|\\u06/i.test(p)
    if (!arabicAware) {
      if (/\\d|\[[^\]]*0-9/.test(p) && ctx.enabled('HZ-NUM-005')) {
        ctx.report({ ruleId: 'HZ-NUM-005', start: pattern.start, end: pattern.end, match: `pattern="${p}"`, confidence: 'likely' })
      } else if (/\[[^\]]*a-z|\\w/i.test(p) && ctx.enabled('HZ-TXT-004')) {
        ctx.report({ ruleId: 'HZ-TXT-004', start: pattern.start, end: pattern.end, match: `pattern="${p}"` })
      }
    }
  }

  // HZ-DIR-001: literal dir on an inner element
  const dir = attr('dir')
  if (dir && dir.literal !== null && lowerTag !== 'html' && lowerTag !== 'body' && lowerTag !== 'bdo' && lowerTag !== 'bdi' && ctx.enabled('HZ-DIR-001')) {
    const v = dir.literal.toLowerCase()
    if (v === 'rtl' || (v === 'ltr' && CONTAINER_TAGS.has(lowerTag) && !/code|mono|ltr|phone|email|number/i.test(lit('class') ?? lit('classname') ?? ''))) {
      ctx.report({ ruleId: 'HZ-DIR-001', start: dir.start, end: dir.end, match: `dir="${dir.literal}"` })
    }
  }

  // HZ-DIR-002 / HZ-DIR-003: the document element
  // HTML tag names are case-insensitive; in JSX `<Html>` is next/document's component and `<HTML>` is someone's own.
  if (env.kind === 'html' ? lowerTag === 'html' : tag === 'html' || tag === 'Html') {
    const lang = attr('lang')
    if (!el.hasSpread) {
      if (!lang && ctx.enabled('HZ-DIR-002')) {
        ctx.report({ ruleId: 'HZ-DIR-002', start: el.start, end: el.nameEnd, match: `<${tag}>`, suggestion: `<${tag} lang="ar" dir="rtl">` })
      }
      if (!dir && ctx.enabled('HZ-DIR-003')) {
        const primary = lang?.literal ? (lang.literal.toLowerCase().split(/[-_]/)[0] as string) : null
        const knownLtr = primary !== null && primary !== '' && !RTL_LANGS.has(primary)
        if (!knownLtr) {
          const rtlLiteral = primary !== null && RTL_LANGS.has(primary)
          ctx.report({
            ruleId: 'HZ-DIR-003',
            start: el.start,
            end: el.nameEnd,
            match: `<${tag}>`,
            severity: rtlLiteral ? 'error' : undefined,
            note: rtlLiteral
              ? { ar: `lang="${lang?.literal}" لغة تُكتب من اليمين إلى اليسار، والصفحة ستُرسم من اليسار إلى اليمين.`, en: `lang="${lang?.literal}" is a right-to-left language, and the page will be laid out left to right.` }
              : undefined,
          })
        }
      }
    }
  }

  // HZ-ICO-001: directional icon with no sign of mirroring
  if (env.icons && ctx.enabled('HZ-ICO-001')) {
    const base = tag.includes('.') ? (tag.split('.')[0] as string) : tag
    const info = env.icons.get(base)
    if (info && !env.inDirectionBranch) {
      let evidence = false
      for (const a of el.attrs.values()) {
        const v = a.literal ?? a.expr ?? ''
        if ((a.name === 'classname' || a.name === 'class' || a.name === 'style' || a.name === 'sx') && MIRROR_EVIDENCE.test(v)) evidence = true
        if (a.name === 'rotate' || a.name === 'flip' || a.name === 'mirror' || a.name === 'rtl' || a.name === 'dir') evidence = true
      }
      if (!evidence) reportIcon(ctx, info, el.start, el.nameEnd, tag)
    }
  }

  if (env.kind === 'html') {
    // Tailwind / utility classes in templates (in JS files every string literal is scanned instead).
    for (const name of CLASS_ATTRS) {
      const a = attr(name)
      if (a) reportClassString(ctx, a.literal ?? a.expr ?? '', a.valueStart)
    }
    // Inline style="…"
    const style = attr('style')
    if (style && style.literal !== null && style.literal.includes(':')) {
      analyzeCss(ctx, style.literal, { baseOffset: style.valueStart })
    }
  }
}

export function reportIcon(ctx: FileContext, info: IconInfo, start: number, end: number, match: string): void {
  const auto = info.concepts.filter((c) => c.endsWith(':auto')).map((c) => c.split(':')[0])
  const never = info.concepts.filter((c) => c.endsWith(':never')).map((c) => c.split(':')[0])
  let note
  if (info.source === 'corpus') {
    const a = auto.join(', ')
    const n = never.join(', ')
    note = {
      ar:
        `${info.pkg}: ` +
        (a ? `يُعكس إذا كان المعنى (${a})` : '') +
        (a && n ? '، و' : '') +
        (n ? `لا يُعكس إذا كان المعنى (${n})` : '') +
        ' — من مرجع بحثي لم يُراجَع بعد.',
      en:
        `${info.pkg}: ` +
        (a ? `mirror when it means (${a})` : '') +
        (a && n ? '; ' : '') +
        (n ? `do not mirror when it means (${n})` : '') +
        ' — from a research corpus that is not reviewed yet.',
    }
  } else {
    note = {
      ar: `${info.pkg}: اسم يحمل اتجاهًا أفقيًا (قائمة مكتوبة يدويًا، بلا حكم من المرجع).`,
      en: `${info.pkg}: the name carries a horizontal direction (hand-written list, no corpus verdict).`,
    }
  }
  ctx.report({ ruleId: 'HZ-ICO-001', start, end, match, note })
}
