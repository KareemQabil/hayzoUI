// Front end 2: the regex fallback, used when `typescript` cannot be resolved.
// It lexes the file (comments, strings, templates, regex literals), then finds calls, operators, tags and
// properties with patterns over the masked code. It feeds the same rules as the AST front end, with less precision:
// it has no real expression tree, so operands are recovered by walking over balanced brackets.
import type { FileContext } from '../context.ts'
import { scanTags } from '../markup/scan.ts'
import { hasArabicLetters } from '../text.ts'
import { lexJs, type Lexed } from './lex.ts'
import { isCssTemplateTag, JsRules, type ArgFact, type RegexUsage } from './rules.ts'

const KEYWORDS = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'typeof', 'await', 'async', 'else', 'do', 'try', 'with',
  'super', 'import', 'export', 'default', 'case', 'throw', 'delete', 'void', 'yield', 'in', 'of', 'instanceof', 'class',
  'extends', 'const', 'let', 'var', 'new',
])
const OPEN = '([{'
const CLOSE = ')]}'

class Walker {
  readonly text: string
  readonly lx: Lexed
  readonly m: string

  constructor(text: string, lx: Lexed) {
    this.text = text
    this.lx = lx
    this.m = lx.masked
  }

  /** Index after the bracket group that opens at `i`, or -1. */
  closeOf(i: number): number {
    const m = this.m
    let depth = 0
    for (let j = i; j < m.length && j < i + 20000; j++) {
      const c = m[j] as string
      if (OPEN.includes(c)) depth++
      else if (CLOSE.includes(c)) {
        depth--
        if (depth === 0) return j + 1
      }
    }
    return -1
  }

  /** Index of the bracket that opens the group closing at `i` (m[i] is the closing bracket), or -1. */
  openOf(i: number): number {
    const m = this.m
    let depth = 0
    for (let j = i; j >= 0 && j > i - 20000; j--) {
      const c = m[j] as string
      if (CLOSE.includes(c)) depth++
      else if (OPEN.includes(c)) {
        depth--
        if (depth === 0) return j
      }
    }
    return -1
  }

  /** Start of the operand that ends just before `pos` (exclusive). */
  operandStartBefore(pos: number): number {
    const m = this.m
    let j = pos
    while (j > 0 && /\s/.test(m[j - 1] as string)) j--
    const end = j
    for (let guard = 0; guard < 40; guard++) {
      const c = m[j - 1]
      if (c === undefined) break
      if (c === ')' || c === ']') {
        const open = this.openOf(j - 1)
        if (open === -1) break
        j = open
        continue
      }
      if (c === '"' || c === "'" || c === '`' || c === '/') {
        const lit = this.lx.literalAtEnd.get(j)
        if (lit) {
          j = lit.start
          break
        }
        const tpl = c === '`' ? this.lx.templateAtEnd.get(j) : undefined
        if (tpl) {
          j = tpl.start
          break
        }
        break
      }
      if (/[\w$\u0600-\u06FF]/.test(c)) {
        while (j > 0 && /[\w$\u0600-\u06FF]/.test(m[j - 1] as string)) j--
        // property chain
        let k = j
        while (k > 0 && /\s/.test(m[k - 1] as string)) k--
        if (m[k - 1] === '.') {
          j = k - 1
          if (m[j - 1] === '?') j--
          continue
        }
        break
      }
      if (c === '!' && j < end) {
        j--
        continue
      }
      break
    }
    return j
  }

  /** End of the operand that starts at or after `pos`. */
  operandEndAfter(pos: number): number {
    const m = this.m
    let j = pos
    while (j < m.length && /\s/.test(m[j] as string)) j++
    if (m[j] === '-' || m[j] === '+' || m[j] === '!') j++
    for (let guard = 0; guard < 40; guard++) {
      const c = m[j]
      if (c === undefined) break
      if (c === '(' || c === '[') {
        const close = this.closeOf(j)
        if (close === -1) break
        j = close
        continue
      }
      if (c === '"' || c === "'" || c === '/') {
        const lit = this.lx.literalAtStart.get(j)
        if (!lit) break
        j = lit.end
        continue
      }
      if (c === '`') {
        const tpl = this.lx.templateAtStart.get(j)
        if (!tpl) break
        j = tpl.end
        continue
      }
      if (/[\w$\u0600-\u06FF]/.test(c)) {
        while (j < m.length && /[\w$\u0600-\u06FF]/.test(m[j] as string)) j++
        continue
      }
      if (c === '.' && /[\w$]/.test(m[j + 1] ?? '')) {
        j++
        continue
      }
      if (c === '?' && m[j + 1] === '.') {
        j += 2
        continue
      }
      break
    }
    return j
  }

  /** Splits the argument list that opens at `open` (a `(`) on top-level commas. */
  args(open: number): { args: ArgFact[]; end: number } | null {
    const close = this.closeOf(open)
    if (close === -1) return null
    const m = this.m
    const args: ArgFact[] = []
    let depth = 0
    let start = open + 1
    for (let j = open + 1; j < close - 1; j++) {
      const c = m[j] as string
      if (OPEN.includes(c)) depth++
      else if (CLOSE.includes(c)) depth--
      else if (c === ',' && depth === 0) {
        this.pushArg(args, start, j)
        start = j + 1
      }
    }
    this.pushArg(args, start, close - 1)
    return { args, end: close }
  }

  private pushArg(args: ArgFact[], start: number, end: number): void {
    const raw = this.text.slice(start, end)
    if (raw.trim() === '') return
    const lead = raw.length - raw.trimStart().length
    args.push({ text: raw.trim(), start: start + lead })
  }
}

export function analyzeJsWithRegex(ctx: FileContext, source: string, baseOffset = 0): void {
  const lx = lexJs(source)
  const m = lx.masked
  const w = new Walker(source, lx)
  const rules = new JsRules(ctx)
  const at = (pos: number): number => baseOffset + pos
  let mt: RegExpExecArray | null

  // ── imports ──
  const importRe = /\bimport\s+([^;'"`]*?)\s*from\s*(['"])/g
  const importSpecifiers = new Set<number>()
  while ((mt = importRe.exec(m))) {
    const quote = mt.index + mt[0].length - 1
    const lit = lx.literalAtStart.get(quote)
    if (!lit) continue
    importSpecifiers.add(lit.start)
    const module = source.slice(lit.start + 1, lit.end - 1)
    const clause = mt[1] as string
    const names: { imported: string; local: string }[] = []
    const def = /^\s*(?:type\s+)?([A-Za-z_$][\w$]*)\s*(?:,|$)/.exec(clause)
    if (def && def[1] !== 'type') names.push({ imported: 'default', local: def[1] as string })
    const braces = /\{([^}]*)\}/.exec(clause)
    if (braces) {
      for (const part of (braces[1] as string).split(',')) {
        const p = /^\s*(?:type\s+)?([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*$/.exec(part)
        if (p) names.push({ imported: p[1] as string, local: (p[2] ?? p[1]) as string })
      }
    }
    if (names.length) rules.onImport({ module, names })
  }
  const requireRe = /\b(?:require|import)\s*\(\s*(['"])/g
  while ((mt = requireRe.exec(m))) importSpecifiers.add(mt.index + mt[0].length - 1)
  const fromRe = /\bfrom\s*(['"])/g
  while ((mt = fromRe.exec(m))) importSpecifiers.add(mt.index + mt[0].length - 1)

  // ── CSS-in-JS templates ──
  const cssTemplates = new Set<number>()
  for (const tpl of lx.templates) {
    const before = m.slice(Math.max(0, tpl.start - 240), tpl.start)
    const tag = /((?:styled(?:\.[\w$]+|\((?:[^()]|\([^()]*\))*\))(?:\.(?:attrs|withConfig)\((?:[^()]|\([^()]*\))*\))?|\bcss|\bkeyframes|\bcreateGlobalStyle|\binjectGlobal))\s*$/.exec(before)
    if (tag && isCssTemplateTag(tag[1] as string)) {
      cssTemplates.add(tpl.start)
      rules.onCssTemplate(source.slice(tpl.start + 1, tpl.end - 1), at(tpl.start + 1))
    }
  }

  // ── strings and template quasis ──
  for (const lit of lx.literals) {
    if (lit.kind !== 'string' || importSpecifiers.has(lit.start)) continue
    rules.onString(source.slice(lit.start + 1, lit.end - 1), at(lit.start + 1), 'string')
  }
  for (const tpl of lx.templates) {
    if (cssTemplates.has(tpl.start)) continue
    for (const q of tpl.quasis) rules.onString(source.slice(q.start, q.end), at(q.start), 'string')
    if (tpl.exprs.length) {
      rules.onTemplate({
        start: at(tpl.start),
        end: at(tpl.end),
        quasis: tpl.quasis.map((q) => source.slice(q.start, q.end)),
        exprs: tpl.exprs.map((e) => {
          const raw = source.slice(e.start, e.end)
          return { text: raw.trim(), start: at(e.start + (raw.length - raw.trimStart().length)) }
        }),
      })
    }
  }

  // ── Arabic text outside strings is JSX text ──
  if (hasArabicLetters(m)) {
    const lineRe = /[^\n]*[\u0621-\u064A][^\n]*/g
    while ((mt = lineRe.exec(m))) {
      const seg = />([^<>{}]*[\u0621-\u064A][^<>{}]*)</.exec(mt[0]) ?? /^(\s*[^<>{}=;]*[\u0621-\u064A][^<>{}=;]*)$/.exec(mt[0])
      if (seg) {
        const offset = mt.index + mt[0].indexOf(seg[1] as string)
        rules.onString(seg[1] as string, at(offset), 'jsx-text')
      }
    }
  }

  // ── calls ──
  // Whitespace is bounded on purpose: comments are blanked to spaces in the masked text, and an unbounded `\s*`
  // before an optional group backtracks quadratically over a long commented-out block.
  const callRe = /(?<![\w$])([A-Za-z_$][\w$]*)\s{0,40}(?:<[\w\s,.<>\[\]|]{0,200}>)?\s{0,40}\(/g
  while ((mt = callRe.exec(m))) {
    const name = mt[1] as string
    if (KEYWORDS.has(name)) continue
    const open = mt.index + mt[0].length - 1
    const parsed = w.args(open)
    if (!parsed) continue
    let receiver: string | null = null
    let chainStart = mt.index
    let k = mt.index
    while (k > 0 && /\s/.test(m[k - 1] as string)) k--
    if (m[k - 1] === '.') {
      let dot = k - 1
      if (m[dot - 1] === '?') dot--
      const start = w.operandStartBefore(dot)
      if (start < dot) {
        receiver = source.slice(start, dot)
        chainStart = start
      }
    }
    // `new Intl.NumberFormat(…)` is a construction; `new Date(v).toLocaleDateString(…)` is a method call.
    const isNew = (receiver === null || /^[\w$.\s]+$/.test(receiver)) && /\bnew\s+$/.test(m.slice(Math.max(0, chainStart - 12), chainStart))
    const newStart = isNew ? chainStart - (/\bnew\s+$/.exec(m.slice(Math.max(0, chainStart - 12), chainStart))?.[0].length ?? 0) : mt.index
    rules.onCall({ name, receiver, isNew, args: parsed.args, start: at(newStart), end: at(parsed.end) })
  }

  // ── unary plus on an input value ──
  const plusRe = /(?:^|[=(,:?\[{;]|\breturn|=>)\s{0,80}\+(?![+=])/gm
  while ((mt = plusRe.exec(m))) {
    const plus = mt.index + mt[0].length - 1
    const end = w.operandEndAfter(plus + 1)
    if (end > plus + 1) rules.onUnaryPlus(source.slice(plus + 1, end), at(plus), at(end))
  }

  // ── binary operators (+ - * / and assignments/comparisons around scrollLeft) ──
  // Both slashes of a regex literal are delimiters, never division.
  const regexSlashes = new Set<number>()
  for (const lit of lx.literals) {
    if (lit.kind !== 'regex') continue
    regexSlashes.add(lit.start)
    regexSlashes.add(lit.start + source.slice(lit.start, lit.end).lastIndexOf('/'))
  }
  const opRe = /(===|!==|==|!=|<=|>=|\+=|-=|=|[+\-*/<>])/g
  while ((mt = opRe.exec(m))) {
    const op = mt[1] as string
    const i = mt.index
    const prev = m[i - 1] ?? ''
    const next = m[i + op.length] ?? ''
    if (op === '=' && (next === '>' || prev === '<' || prev === '>' || prev === '!' || prev === '=')) continue
    if ((op === '+' || op === '-') && (prev === op || next === op || next === '=')) continue
    if (op === '*' && (prev === '*' || next === '*' || next === '=')) continue
    if (op === '/' && (prev === '<' || next === '>' || next === '=' || regexSlashes.has(i))) continue
    const comparison = /^(?:[<>]=?|[!=]==?|=)$/.test(op)
    if (comparison) {
      // Only interesting next to scrollLeft; this also keeps JSX and generics out.
      const around = m.slice(Math.max(0, i - 40), Math.min(m.length, i + 60))
      if (!around.includes('scrollLeft')) continue
    }
    const ls = w.operandStartBefore(i)
    const re = w.operandEndAfter(i + op.length)
    if (ls >= i || re <= i + op.length) continue
    const left = source.slice(ls, i)
    const right = source.slice(i + op.length, re)
    if (left.trim() === '' || right.trim() === '') continue
    rules.onBinary({ op, left, right, start: at(ls), end: at(re) })
  }

  // ── count === 1 ? 'a' : 'b' ──
  // The lookbehind makes a match start only at the beginning of an operand, which keeps the scan linear.
  const condRe = /(?<![\w$.\])])([\w$.\])]+)\s*(?:===?|!==?|>|<=)\s*1\s*\?/g
  while ((mt = condRe.exec(m))) {
    const q = mt.index + mt[0].length - 1
    const testStart = w.operandStartBefore(mt.index + (mt[1] as string).length)
    const trueEnd = w.operandEndAfter(q + 1)
    let colon = trueEnd
    while (colon < m.length && /\s/.test(m[colon] as string)) colon++
    if (m[colon] !== ':') continue
    const falseEnd = w.operandEndAfter(colon + 1)
    rules.onConditional({
      test: source.slice(testStart, q),
      whenTrue: source.slice(q + 1, trueEnd),
      whenFalse: source.slice(colon + 1, falseEnd),
      start: at(testStart),
      end: at(falseEnd),
    })
  }

  // ── regex literals ──
  for (const lit of lx.literals) {
    if (lit.kind !== 'regex') continue
    const text = source.slice(lit.start, lit.end)
    const lastSlash = text.lastIndexOf('/')
    const body = text.slice(1, lastSlash)
    const flags = text.slice(lastSlash + 1)
    const before = m.slice(Math.max(0, lit.start - 160), lit.start)
    const after = m.slice(lit.end, lit.end + 40)
    let usage: RegexUsage = 'other'
    let subject = ''
    let b: RegExpExecArray | null
    const afterTest = /^\s*\.\s*(?:test|exec)\s*\(/.exec(after)
    if (afterTest) {
      usage = 'test'
      const parsed = w.args(lit.end + afterTest[0].length - 1)
      subject = parsed?.args[0]?.text ?? ''
    } else if ((b = /\.\s*(replace|replaceAll|match|matchAll|search|regex|matches|pattern)\s*\(\s*$/.exec(before))) {
      const method = b[1] as string
      const dot = lit.start - (before.length - b.index)
      if (method === 'replace' || method === 'replaceAll') usage = 'replace'
      else if (method === 'regex' || method === 'matches' || method === 'pattern') usage = 'schema'
      else usage = 'test'
      if (usage === 'schema') {
        const line = before.slice(before.lastIndexOf('\n') + 1)
        subject = /([A-Za-z_$][\w$]*)\s*[:=]/.exec(line)?.[1] ?? ''
      } else {
        subject = source.slice(w.operandStartBefore(dot), dot)
      }
    } else if ((b = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*$/.exec(before))) {
      usage = 'decl'
      subject = b[1] as string
    } else if ((b = /([A-Za-z_$][\w$]*)\s*[:=]\s*\{?\s*(?:(value|pattern|regex)\s*:\s*)?$/.exec(before))) {
      usage = 'decl'
      subject = (b[1] as string) + ' ' + (b[2] ?? '')
      if (b[1] === 'value' || b[1] === 'pattern') {
        const outer = /([A-Za-z_$][\w$]*)\s*:\s*\{[^{}]*$/.exec(before.slice(0, b.index))
        if (outer) subject += ' ' + (outer[1] as string)
      }
    }
    rules.onRegex({ body, flags, start: at(lit.start), end: at(lit.end), usage, subject })
  }

  // ── style objects ──
  const physicalKeyRe = /\b(margin(?:Left|Right)|padding(?:Left|Right)|border(?:Left|Right)(?:Width|Color|Style)?|border(?:Top|Bottom)(?:Left|Right)Radius)\s*:/g
  while ((mt = physicalKeyRe.exec(m))) {
    if (m[mt.index - 1] === '.' || m[mt.index - 1] === '-') continue
    rules.onProp({ key: mt[1] as string, value: '', start: at(mt.index), end: at(mt.index + (mt[1] as string).length), scope: 'object' })
  }
  const quotedValueRe = /\b(textAlign|float)\s*:\s*(['"])/g
  while ((mt = quotedValueRe.exec(m))) {
    const lit = lx.literalAtStart.get(mt.index + mt[0].length - 1)
    if (!lit) continue
    rules.onProp({
      key: mt[1] as string,
      value: source.slice(lit.start, lit.end),
      start: at(mt.index),
      end: at(mt.index + (mt[1] as string).length),
      scope: mt[1] === 'float' ? 'style' : 'object',
    })
  }
  const styleAttrRe = /\b(sx|style)\s*=\s*\{\s*\{/g
  while ((mt = styleAttrRe.exec(m))) {
    const open = mt.index + mt[0].length - 1
    const close = w.closeOf(open)
    if (close === -1) continue
    const scope = mt[1] === 'sx' ? 'sx' : 'style'
    const inner = m.slice(open, close)
    const keyRe = scope === 'sx' ? /\b(ml|mr|pl|pr|left|right)\s*:\s*([^,}\n]*)/g : /\b(left|right)\s*:\s*([^,}\n]*)/g
    let km: RegExpExecArray | null
    while ((km = keyRe.exec(inner))) {
      const start = open + km.index
      const valueStart = start + km[0].length - (km[2] as string).length
      rules.onProp({
        key: km[1] as string,
        value: source.slice(valueStart, valueStart + (km[2] as string).length),
        start: at(start),
        end: at(start + (km[1] as string).length),
        scope,
      })
    }
  }

  // ── JSX tags ──
  const scan = scanTags(source, { html: false, isCode: (pos) => m[pos] === '<' })
  for (const el of scan.elements) {
    const before = m.slice(Math.max(0, el.start - 90), el.start)
    const inDirectionBranch = /(?:rtl|\bdir\b|direction|isRTL)[\w.'"=\s!]*[?&|]\s*\(?\s*$/i.test(before) || /(?:rtl|\bdir\b|direction)[^;{}]*\?[^;{}]*:\s*\(?\s*$/i.test(before)
    const shifted = baseOffset === 0 ? el : shiftElement(el, baseOffset)
    rules.onElement(shifted, inDirectionBranch)
  }

  // ── {count} noun in JSX text ──
  const adjacencyRe = /\{\s*([A-Za-z_$][\w$.?]*)\s*\}(\s+[A-Za-z\u0600-\u06FF]{2,})/g
  while ((mt = adjacencyRe.exec(m))) {
    let k = mt.index
    while (k > 0 && /\s/.test(m[k - 1] as string)) k--
    if (m[k - 1] === '=' || m[k - 1] === '$') continue // an attribute value or a template expression
    const exprOffset = mt.index + mt[0].indexOf(mt[1] as string)
    rules.onJsxCountNoun(mt[1] as string, at(exprOffset), mt[2] as string)
  }
}

function shiftElement<T extends { start: number; nameEnd: number; attrs: ReadonlyMap<string, { start: number; end: number; valueStart: number }> }>(el: T, by: number): T {
  const attrs = new Map<string, unknown>()
  for (const [k, a] of el.attrs) attrs.set(k, { ...a, start: a.start + by, end: a.end + by, valueStart: a.valueStart + by })
  return { ...el, start: el.start + by, nameEnd: el.nameEnd + by, attrs } as T
}
