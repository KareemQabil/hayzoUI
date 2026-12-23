// A tolerant CSS tokenizer: comments, strings, url(), nested blocks (CSS nesting, SCSS, Less),
// `#{…}` and `${…}` interpolation. It never throws; on malformed input it returns what it understood.
// It is not a parser: it only finds declarations and the chain of preludes (selectors, at-rules) around them.

export interface CssDecl {
  /** Lower-cased property name; `@apply` for Tailwind's directive. */
  readonly prop: string
  /** Value without `!important` / `!default`, trimmed. */
  readonly value: string
  /** Offsets in the text that was passed in. */
  readonly propStart: number
  readonly propEnd: number
  readonly valueStart: number
  readonly valueEnd: number
  readonly block: CssBlock
}

export interface CssBlock {
  readonly prelude: string
  readonly parent: CssBlock | null
  readonly decls: CssDecl[]
  readonly children: CssBlock[]
}

export interface CssParseOptions {
  /** Treat `//` as a line comment (SCSS, Less, CSS-in-JS templates). */
  lineComments?: boolean
}

const PROP_RE = /^(--[\w-]+|-?[a-zA-Z][\w-]*)$/

function skipString(text: string, i: number): number {
  const quote = text.charCodeAt(i)
  let j = i + 1
  while (j < text.length) {
    const c = text.charCodeAt(j)
    if (c === 92) j += 2
    else if (c === quote) return j + 1
    else if (c === 10) return j // unterminated: stop at the line break
    else j++
  }
  return j
}

/** Skips a `{ … }` group that starts at `i` (pointing at `{`), honouring strings and nested braces. */
function skipBraces(text: string, i: number): number {
  let depth = 0
  let j = i
  while (j < text.length) {
    const c = text.charCodeAt(j)
    if (c === 34 || c === 39) {
      j = skipString(text, j)
      continue
    }
    if (c === 96) {
      // template literal inside an interpolation
      j++
      while (j < text.length && text.charCodeAt(j) !== 96) j += text.charCodeAt(j) === 92 ? 2 : 1
      j++
      continue
    }
    if (c === 123) depth++
    else if (c === 125) {
      depth--
      if (depth === 0) return j + 1
    }
    j++
  }
  return j
}

export function parseCss(text: string, options: CssParseOptions = {}): CssBlock {
  const root: CssBlock = { prelude: '', parent: null, decls: [], children: [] }
  let block = root
  let stmtStart = 0
  let paren = 0
  let i = 0
  const n = text.length

  const finishDecl = (start: number, end: number): void => {
    // Trim leading whitespace to find the real start.
    let s = start
    while (s < end && /\s/.test(text[s] as string)) s++
    if (s >= end) return
    const raw = text.slice(s, end)
    if (raw.startsWith('@apply')) {
      const m = /^@apply\s+/.exec(raw)
      if (!m) return
      const vs = s + m[0].length
      block.decls.push({ prop: '@apply', value: text.slice(vs, end).trimEnd(), propStart: s, propEnd: s + 6, valueStart: vs, valueEnd: end, block })
      return
    }
    // First colon outside parentheses.
    let colon = -1
    let depth = 0
    for (let k = 0; k < raw.length; k++) {
      const ch = raw.charCodeAt(k)
      if (ch === 40) depth++
      else if (ch === 41) depth--
      else if (ch === 58 && depth === 0) {
        colon = k
        break
      } else if (ch === 34 || ch === 39) break
    }
    if (colon <= 0) return
    const propRaw = raw.slice(0, colon)
    const prop = propRaw.trimEnd()
    if (!PROP_RE.test(prop)) return
    let valueStart = s + colon + 1
    let valueEnd = end
    while (valueStart < valueEnd && /\s/.test(text[valueStart] as string)) valueStart++
    while (valueEnd > valueStart && /\s/.test(text[valueEnd - 1] as string)) valueEnd--
    let value = text.slice(valueStart, valueEnd)
    const bang = /\s*!\s*(important|default|global)\s*$/i.exec(value)
    if (bang) {
      value = value.slice(0, bang.index)
      valueEnd = valueStart + value.length
    }
    if (value === '') return
    block.decls.push({
      prop: prop.startsWith('--') ? prop : prop.toLowerCase(),
      value,
      propStart: s,
      propEnd: s + prop.length,
      valueStart,
      valueEnd,
      block,
    })
  }

  while (i < n) {
    const c = text.charCodeAt(i)
    // comments
    if (c === 47) {
      const d = text.charCodeAt(i + 1)
      if (d === 42) {
        const close = text.indexOf('*/', i + 2)
        const end = close === -1 ? n : close + 2
        if (text.slice(stmtStart, i).trim() === '') stmtStart = end
        i = end
        continue
      }
      if (d === 47 && options.lineComments && text.charCodeAt(i - 1) !== 58) {
        let end = text.indexOf('\n', i)
        if (end === -1) end = n
        if (text.slice(stmtStart, i).trim() === '') stmtStart = end
        i = end
        continue
      }
    }
    if (c === 34 || c === 39) {
      i = skipString(text, i)
      continue
    }
    // interpolation: #{…} (Sass), ${…} (template literals) and @{…} (Less)
    if ((c === 35 || c === 36 || c === 64) && text.charCodeAt(i + 1) === 123) {
      i = skipBraces(text, i + 1)
      continue
    }
    if (c === 40) {
      // url( … ) may hold unquoted `;` or `//`
      if (i >= 3 && text.slice(i - 3, i).toLowerCase() === 'url') {
        let j = i + 1
        while (j < n && /\s/.test(text[j] as string)) j++
        const q = text.charCodeAt(j)
        if (q !== 34 && q !== 39) {
          const close = text.indexOf(')', j)
          const nl = close === -1 ? n : close
          i = nl
          continue
        }
      }
      paren++
      i++
      continue
    }
    if (c === 41) {
      if (paren > 0) paren--
      i++
      continue
    }
    if (paren === 0) {
      if (c === 123) {
        const prelude = text.slice(stmtStart, i).replace(/\s+/g, ' ').trim()
        const child: CssBlock = { prelude, parent: block, decls: [], children: [] }
        block.children.push(child)
        block = child
        stmtStart = i + 1
        i++
        continue
      }
      if (c === 125) {
        finishDecl(stmtStart, i)
        if (block.parent) block = block.parent
        stmtStart = i + 1
        i++
        continue
      }
      if (c === 59) {
        finishDecl(stmtStart, i)
        stmtStart = i + 1
        i++
        continue
      }
    }
    i++
  }
  finishDecl(stmtStart, n)
  return root
}

/** All blocks of a tree, depth first, root included. */
export function allBlocks(root: CssBlock): CssBlock[] {
  const out: CssBlock[] = []
  const walk = (b: CssBlock): void => {
    out.push(b)
    for (const ch of b.children) walk(ch)
  }
  walk(root)
  return out
}

/** Splits a value on top-level whitespace (not inside parentheses or strings). */
export function splitTopLevel(value: string, separator: 'space' | 'comma' | 'slash'): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (let i = 0; i < value.length; i++) {
    const ch = value[i] as string
    if (ch === '"' || ch === "'") {
      const end = skipString(value, i)
      cur += value.slice(i, end)
      i = end - 1
      continue
    }
    if (ch === '(' || ch === '{' || ch === '[') depth++
    else if (ch === ')' || ch === '}' || ch === ']') depth = Math.max(0, depth - 1)
    const isSep =
      depth === 0 &&
      (separator === 'space' ? /\s/.test(ch) : separator === 'comma' ? ch === ',' : ch === '/')
    if (isSep) {
      if (cur.trim() !== '') out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim() !== '') out.push(cur.trim())
  return out
}
