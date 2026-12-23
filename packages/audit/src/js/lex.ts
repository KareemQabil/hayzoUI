// A small tolerant JavaScript lexer for the regex fallback: it separates code from comments, strings,
// template literals and regex literals so that patterns never match inside a comment or a string.
// It does not understand JSX text (an apostrophe in JSX text is guarded by a simple heuristic).

export interface Literal {
  readonly kind: 'string' | 'regex'
  /** Outer range, delimiters included. */
  readonly start: number
  readonly end: number
}

export interface TemplateLiteral {
  readonly start: number
  readonly end: number
  /** Content ranges of each quasi (between the delimiters). */
  readonly quasis: { start: number; end: number }[]
  /** Content ranges of each `${ … }` expression. */
  readonly exprs: { start: number; end: number }[]
}

export interface Lexed {
  /** Same length as the source: comments and the contents of strings/templates/regexes replaced by spaces. */
  readonly masked: string
  readonly literals: Literal[]
  readonly templates: TemplateLiteral[]
  readonly literalAtStart: Map<number, Literal>
  readonly literalAtEnd: Map<number, Literal>
  readonly templateAtStart: Map<number, TemplateLiteral>
  readonly templateAtEnd: Map<number, TemplateLiteral>
}

// `}` and `>` are left out on purpose: in JSX text they are followed by ordinary slashes.
const REGEX_PRECEDERS = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', ';', '+', '-', '*', '%', '~', '^'])
const REGEX_KEYWORDS = /(?:^|[^\w$.])(?:return|typeof|case|in|of|do|else|void|delete|throw|new|yield|await)$/
const WORD_CHAR = /[\w$\u0600-\u06FF]/

export function lexJs(text: string): Lexed {
  const n = text.length
  const out: string[] = new Array<string>(n)
  const literals: Literal[] = []
  const templates: TemplateLiteral[] = []
  let i = 0

  const blank = (from: number, to: number): void => {
    for (let k = from; k < to; k++) out[k] = text.charCodeAt(k) === 10 ? '\n' : ' '
  }
  const keep = (k: number): void => {
    out[k] = text[k] as string
  }

  const prevSignificant = (pos: number): { ch: string; index: number } => {
    let k = pos - 1
    while (k >= 0 && /\s/.test(out[k] ?? text[k] ?? '')) k--
    return { ch: k >= 0 ? (out[k] ?? (text[k] as string)) : '', index: k }
  }

  // Lexes code until `stop` (the closing brace of a template expression) or the end. Returns the index after it.
  const lexCode = (from: number, inTemplateExpr: boolean): number => {
    let depth = 0
    i = from
    while (i < n) {
      const c = text[i] as string
      const d = text[i + 1]
      if (c === '/' && d === '/') {
        let end = text.indexOf('\n', i)
        if (end === -1) end = n
        blank(i, end)
        i = end
        continue
      }
      if (c === '/' && d === '*') {
        const close = text.indexOf('*/', i + 2)
        const end = close === -1 ? n : close + 2
        blank(i, end)
        i = end
        continue
      }
      if (c === '"' || c === "'") {
        // An apostrophe glued to a word (JSX text such as "don't") is not a string start.
        if (i > 0 && WORD_CHAR.test(text[i - 1] as string)) {
          keep(i)
          i++
          continue
        }
        const start = i
        let j = i + 1
        while (j < n) {
          const ch = text[j]
          if (ch === '\\') j += 2
          else if (ch === c) break
          else if (ch === '\n') break
          else j++
        }
        if (j >= n || text[j] !== c) {
          // unterminated on this line: treat the quote as plain text
          keep(i)
          i++
          continue
        }
        keep(start)
        blank(start + 1, j)
        keep(j)
        literals.push({ kind: 'string', start, end: j + 1 })
        i = j + 1
        continue
      }
      if (c === '`') {
        i = lexTemplate(i)
        continue
      }
      if (c === '/') {
        const prev = prevSignificant(i)
        const before = text.slice(Math.max(0, prev.index - 10), prev.index + 1)
        const regexAllowed = prev.ch === '' || REGEX_PRECEDERS.has(prev.ch) || REGEX_KEYWORDS.test(before)
        if (regexAllowed && d !== undefined && d !== ' ' && d !== '=' && d !== '>') {
          let j = i + 1
          let inClass = false
          let ok = false
          while (j < n) {
            const ch = text[j]
            if (ch === '\\') {
              j += 2
              continue
            }
            if (ch === '\n') break
            if (ch === '[') inClass = true
            else if (ch === ']') inClass = false
            else if (ch === '/' && !inClass) {
              ok = true
              break
            }
            j++
          }
          if (ok) {
            let e = j + 1
            while (e < n && /[a-z]/.test(text[e] as string)) e++
            keep(i)
            blank(i + 1, j)
            keep(j)
            for (let k = j + 1; k < e; k++) keep(k)
            literals.push({ kind: 'regex', start: i, end: e })
            i = e
            continue
          }
        }
        keep(i)
        i++
        continue
      }
      if (c === '{') depth++
      else if (c === '}') {
        if (inTemplateExpr && depth === 0) return i
        depth--
      }
      keep(i)
      i++
    }
    return n
  }

  const lexTemplate = (from: number): number => {
    const tpl: TemplateLiteral = { start: from, end: n, quasis: [], exprs: [] }
    keep(from)
    let j = from + 1
    let quasiStart = j
    while (j < n) {
      const ch = text[j]
      if (ch === '\\') {
        j += 2
        continue
      }
      if (ch === '`') {
        blank(quasiStart, j)
        tpl.quasis.push({ start: quasiStart, end: j })
        keep(j)
        ;(tpl as { end: number }).end = j + 1
        templates.push(tpl)
        return j + 1
      }
      if (ch === '$' && text[j + 1] === '{') {
        blank(quasiStart, j)
        tpl.quasis.push({ start: quasiStart, end: j })
        keep(j)
        keep(j + 1)
        const exprStart = j + 2
        const close = lexCode(exprStart, true)
        tpl.exprs.push({ start: exprStart, end: close })
        if (close < n) keep(close)
        j = close + 1
        quasiStart = j
        continue
      }
      j++
    }
    blank(quasiStart, n)
    tpl.quasis.push({ start: quasiStart, end: n })
    templates.push(tpl)
    return n
  }

  lexCode(0, false)
  for (let k = 0; k < n; k++) if (out[k] === undefined) out[k] = text[k] as string

  const literalAtStart = new Map<number, Literal>()
  const literalAtEnd = new Map<number, Literal>()
  for (const l of literals) {
    literalAtStart.set(l.start, l)
    literalAtEnd.set(l.end, l)
  }
  const templateAtStart = new Map<number, TemplateLiteral>()
  const templateAtEnd = new Map<number, TemplateLiteral>()
  for (const t of templates) {
    templateAtStart.set(t.start, t)
    templateAtEnd.set(t.end, t)
  }
  return { masked: out.join(''), literals, templates, literalAtStart, literalAtEnd, templateAtStart, templateAtEnd }
}
