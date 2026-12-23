// hayzo-audit-disable-file HZ-TW-004 -- the utility names are this rule's data
// Tailwind (and Bootstrap-4-style) utility classes that carry a physical side, plus tracking and tight leading.
// Works on any string of whitespace-separated class tokens. Tokens are matched strictly, so ordinary words and
// custom class names such as `left-panel` are not reported.
import type { FileContext } from './context.ts'

export interface TwHit {
  ruleId: string
  /** Offsets inside the scanned string. */
  start: number
  end: number
  token: string
  suggestion?: string
}

const PREFILTER =
  /(?:^|[\s:!'"`-])(?:scroll-)?(?:m[lr]-|p[lr]-|left-|right-|text-(?:left|right)\b|rounded-[tblr]|border-[lr]\b|float-(?:left|right)|clear-(?:left|right)|space-x-|divide-x|tracking-|leading-|translate-x-|slide-(?:in|out)|origin-|bg-(?:left|right)|object-(?:left|right))/

// Spacing-scale values: numbers, px, auto, full, fractions, arbitrary [..] and (..) values.
const SCALE = /^(?:\d+(?:\.\d+)?|px|auto|full|screen|\d+\/\d+|\[[^\]\s]+\]|\([^)\s]+\))$/
const CENTRE = /^(?:1\/2|2\/4|3\/6|\[50%\])$/

const CORNER: Readonly<Record<string, string>> = { l: 's', r: 'e', tl: 'ss', tr: 'se', bl: 'es', br: 'ee' }
const LEADING: Readonly<Record<string, number>> = { none: 1, tight: 1.25, snug: 1.375 }

interface Classified {
  ruleId: string
  suggestion?: string
  /** Not a defect by itself; with an rtl:/ltr: variant it shows the author handled this rule (space-x-reverse). */
  marker?: boolean
}

function classify(utility: string, minLineHeight: number, tailwindMajor: number | null): Classified | null {
  let m: RegExpExecArray | null
  if ((m = /^(-?)(scroll-)?m([lr])-(.+)$/.exec(utility)) && SCALE.test(m[4] as string)) {
    return { ruleId: 'HZ-TW-001', suggestion: `${m[1]}${m[2] ?? ''}m${m[3] === 'l' ? 's' : 'e'}-${m[4]}` }
  }
  if ((m = /^(scroll-)?p([lr])-(.+)$/.exec(utility)) && SCALE.test(m[3] as string)) {
    return { ruleId: 'HZ-TW-002', suggestion: `${m[1] ?? ''}p${m[2] === 'l' ? 's' : 'e'}-${m[3]}` }
  }
  if ((m = /^(-?)(left|right)-(.+)$/.exec(utility)) && SCALE.test(m[3] as string)) {
    if (CENTRE.test(m[3] as string)) return null
    return { ruleId: 'HZ-TW-003', suggestion: `${m[1]}${m[2] === 'left' ? 'start' : 'end'}-${m[3]}` }
  }
  if (utility === 'text-left') return { ruleId: 'HZ-TW-004', suggestion: 'text-start' }
  if (utility === 'text-right') return { ruleId: 'HZ-TW-004', suggestion: 'text-end' }
  if ((m = /^rounded-(tl|tr|bl|br|l|r)(-[\w.\[\]()%/-]+)?$/.exec(utility))) {
    return { ruleId: 'HZ-TW-005', suggestion: `rounded-${CORNER[m[1] as string]}${m[2] ?? ''}` }
  }
  if ((m = /^border-([lr])(-[\w.\[\]()%/#,-]+)?$/.exec(utility))) {
    return { ruleId: 'HZ-TW-006', suggestion: `border-${m[1] === 'l' ? 's' : 'e'}${m[2] ?? ''}` }
  }
  if ((m = /^(float|clear)-(left|right)$/.exec(utility))) {
    return { ruleId: 'HZ-TW-007', suggestion: `${m[1]}-${m[2] === 'left' ? 'start' : 'end'}` }
  }
  if (/^(?:space|divide)-x-reverse$/.test(utility)) return { ruleId: 'HZ-TW-008', marker: true }
  if (/^-?space-x-(?!reverse$)/.test(utility) || /^divide-x(?:-(?!reverse$).+)?$/.test(utility)) {
    if (tailwindMajor !== null && tailwindMajor >= 4) return null
    return { ruleId: 'HZ-TW-008' }
  }
  if ((m = /^-?tracking-(.+)$/.exec(utility))) {
    const v = m[1] as string
    if (v === 'normal' || v === '0' || v === '[0]' || v === '[normal]' || v === '[0em]' || v === '[0px]') return null
    if (!/^(?:tighter|tight|wide|wider|widest|\[[^\]\s]+\]|\([^)\s]+\))$/.test(v)) return null
    return { ruleId: 'HZ-TW-009' }
  }
  if ((m = /^leading-(none|tight|snug|\[(\d*\.?\d+)\])$/.exec(utility))) {
    const value = m[2] !== undefined ? Number(m[2]) : (LEADING[m[1] as string] as number)
    if (value > 0 && value < minLineHeight) return { ruleId: 'HZ-TW-010' }
    return null
  }
  if (
    /^-?translate-x-(?:full|screen|\[-?100%\])$/.test(utility) ||
    /^slide-(?:in-from|out-to)-(?:left|right)(?:-[\w.\[\]%/-]+)?$/.test(utility) ||
    /^origin-(?:left|right|top-left|top-right|bottom-left|bottom-right)$/.test(utility) ||
    /^(?:bg|object)-(?:left|right)(?:-(?:top|bottom))?$/.test(utility)
  ) {
    return { ruleId: 'HZ-TW-011' }
  }
  return null
}

/** Splits `md:hover:ml-2` into variants and utility, ignoring colons inside `[...]` and `(...)`. */
function splitVariants(token: string): { variants: string[]; utility: string } {
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of token) {
    if (ch === '[' || ch === '(') depth++
    else if (ch === ']' || ch === ')') depth = Math.max(0, depth - 1)
    if (ch === ':' && depth === 0) {
      parts.push(cur)
      cur = ''
    } else cur += ch
  }
  return { variants: parts, utility: cur }
}

const DIR_VARIANT = /^(?:rtl|ltr|group-rtl|group-ltr|peer-rtl|peer-ltr)$|\[dir|:dir\(|:lang\(/

/**
 * Finds physical/typographic utilities in a class string.
 * A token carrying an `rtl:`/`ltr:` variant is taken as handled by the author, and so is every token of the same
 * rule in the same string (`ml-2 rtl:mr-2 rtl:ml-0` is a deliberate pair).
 */
export function scanClassString(text: string, minLineHeight: number, tailwindMajor: number | null): TwHit[] {
  if (text.length < 4 || !PREFILTER.test(text)) return []
  const hits: TwHit[] = []
  const handled = new Set<string>()
  const re = /[^\s"'`,{}]+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    let token = m[0]
    const start = m.index
    if (token.length > 80) continue
    // A trailing `;` comes from `@apply …;` or inline code.
    while (token.endsWith(';')) token = token.slice(0, -1)
    if (token === '') continue
    const { variants, utility: rawUtility } = splitVariants(token)
    let utility = rawUtility
    if (utility.startsWith('!')) utility = utility.slice(1)
    if (utility.endsWith('!')) utility = utility.slice(0, -1)
    const c = classify(utility, minLineHeight, tailwindMajor)
    if (!c) continue
    if (variants.some((v) => DIR_VARIANT.test(v))) {
      handled.add(c.ruleId)
      continue
    }
    if (c.marker) continue
    const prefix = variants.length ? variants.join(':') + ':' : ''
    const bang = rawUtility.startsWith('!') ? '!' : ''
    hits.push({
      ruleId: c.ruleId,
      start,
      end: start + token.length,
      token,
      suggestion: c.suggestion ? prefix + bang + c.suggestion + (rawUtility.endsWith('!') ? '!' : '') : undefined,
    })
  }
  return handled.size ? hits.filter((h) => !handled.has(h.ruleId)) : hits
}

/** Runs the class scanner over a string located at `offset` in the file and reports the hits. */
export function reportClassString(ctx: FileContext, text: string, offset: number): void {
  const hits = scanClassString(text, ctx.thresholds.minLineHeight, ctx.tailwindMajor)
  for (const h of hits) {
    if (!ctx.enabled(h.ruleId)) continue
    ctx.report({
      ruleId: h.ruleId,
      start: offset + h.start,
      end: offset + h.end,
      match: h.token,
      suggestion: h.suggestion,
    })
  }
}
