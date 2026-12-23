// Inline suppression comments, in any comment syntax (// … , /* … */, <!-- … -->, {/* … */}):
//
//   hayzo-audit-disable-next-line HZ-CSS-001 -- reason
//   hayzo-audit-disable-line HZ-TW-003, HZ-TW-001 -- reason
//   hayzo-audit-disable-file HZ-ICO-001 -- reason
//   hayzo-audit-disable HZ-NUM … hayzo-audit-enable
//
// A selector is a rule id, an area (`HZ-CSS`) or `all`. Selectors come first; any other word starts the reason.
import { expandRuleSelector, RULES } from './rules.ts'

export interface Suppressions {
  /** True when the rule is suppressed on this 1-based line. `hasReason` tells whether the directive gave one. */
  check(ruleId: string, line: number): { suppressed: boolean; hasReason: boolean }
}

interface Directive {
  readonly rules: ReadonlySet<string>
  readonly from: number
  readonly to: number
  readonly hasReason: boolean
}

const DIRECTIVE = /hayzo-audit-(disable-next-line|disable-line|disable-file|disable|enable)\b([^\n]*)/g
const NONE: Suppressions = { check: () => ({ suppressed: false, hasReason: false }) }

/** `HZ-CSS-001` or the area `HZ-CSS`. Ordinary words are never selectors. */
const SELECTOR = /^HZ-[A-Za-z]+(?:-\d+)?$/i

function parseSelectors(rest: string): { rules: Set<string>; hasReason: boolean } {
  let text = rest.replace(/\*\/.*$|-->.*$/, '')
  let hasReason = false
  const reason = /\s--\s*(.*)$/.exec(text)
  if (reason) {
    hasReason = (reason[1] as string).trim() !== ''
    text = text.slice(0, reason.index)
  }
  const rules = new Set<string>()
  const tokens = text.split(/[\s,]+/).filter(Boolean)
  // No selector at all, or `all` / `*` in first place, means every rule.
  if (tokens.length === 0 || tokens[0] === 'all' || tokens[0] === '*') {
    for (const r of RULES) rules.add(r.id)
    if (tokens.length > 1) hasReason = true
    return { rules, hasReason }
  }
  for (const raw of tokens) {
    const t = raw.replace(/[}*/]+$/, '')
    // The first word that is not a selector starts a reason written without `--`: "HZ-TW-001 legacy css" names one
    // rule, and the words "css" or "all" in that sentence must not widen the suppression.
    if (!SELECTOR.test(t)) {
      hasReason = true
      break
    }
    for (const id of expandRuleSelector(t)) rules.add(id)
  }
  return { rules, hasReason }
}

export function parseSuppressions(text: string): Suppressions {
  if (!text.includes('hayzo-audit-')) return NONE
  const directives: Directive[] = []
  const open: { rules: Set<string>; from: number; hasReason: boolean }[] = []
  let line = 1
  let last = 0
  DIRECTIVE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = DIRECTIVE.exec(text))) {
    for (let i = last; i < m.index; i++) if (text.charCodeAt(i) === 10) line++
    last = m.index
    const kind = m[1] as string
    const { rules, hasReason } = parseSelectors(m[2] as string)
    if (kind === 'disable-next-line') directives.push({ rules, from: line + 1, to: line + 1, hasReason })
    else if (kind === 'disable-line') directives.push({ rules, from: line, to: line, hasReason })
    else if (kind === 'disable-file') directives.push({ rules, from: 1, to: Infinity, hasReason })
    else if (kind === 'disable') open.push({ rules, from: line, hasReason })
    else {
      const o = open.pop()
      if (o) directives.push({ rules: o.rules, from: o.from, to: line, hasReason: o.hasReason })
    }
  }
  for (const o of open) directives.push({ rules: o.rules, from: o.from, to: Infinity, hasReason: o.hasReason })
  if (directives.length === 0) return NONE
  return {
    check(ruleId, lineNo) {
      for (const d of directives) {
        if (lineNo >= d.from && lineNo <= d.to && d.rules.has(ruleId)) return { suppressed: true, hasReason: d.hasReason }
      }
      return { suppressed: false, hasReason: false }
    },
  }
}
