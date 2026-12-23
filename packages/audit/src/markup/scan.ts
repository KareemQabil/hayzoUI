// A tolerant tag scanner for HTML, Vue, Svelte and Astro templates, and for JSX in the regex fallback.
// It reads opening tags and their attributes; it is not an HTML parser and never throws.
import { normaliseAttrName, plainStringOf, type AttrFacts, type ElementFacts } from '../elements.ts'

export interface EmbeddedBlock {
  readonly kind: 'script' | 'style'
  /** Value of the `lang` attribute, lower-cased, or ''. */
  readonly lang: string
  readonly start: number
  readonly end: number
}

export interface ScanResult {
  readonly elements: ElementFacts[]
  readonly blocks: EmbeddedBlock[]
}

export interface ScanOptions {
  /** Offsets where a `<` may start a tag (regex fallback: not inside comments or strings). */
  isCode?: (pos: number) => boolean
  /** HTML mode: skip `<!-- -->`, collect `<script>` / `<style>` contents. */
  html: boolean
}

const NAME_START = /[A-Za-z]/
const NAME_CHAR = /[\w:.-]/

function skipBalanced(text: string, i: number): number {
  // text[i] === '{'
  let depth = 0
  let j = i
  const n = text.length
  while (j < n) {
    const c = text[j]
    if (c === '"' || c === "'" || c === '`') {
      let k = j + 1
      while (k < n && text[k] !== c) {
        if (text[k] === '\\') k++
        if (c !== '`' && text[k] === '\n') break
        k++
      }
      j = k + 1
      continue
    }
    if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) return j + 1
    }
    j++
  }
  return -1
}

export function scanTags(text: string, options: ScanOptions): ScanResult {
  const elements: ElementFacts[] = []
  const blocks: EmbeddedBlock[] = []
  const n = text.length
  let i = 0
  while (i < n) {
    const lt = text.indexOf('<', i)
    if (lt === -1) break
    i = lt + 1
    if (options.html && text.startsWith('<!--', lt)) {
      const close = text.indexOf('-->', lt + 4)
      i = close === -1 ? n : close + 3
      continue
    }
    if (options.isCode && !options.isCode(lt)) continue
    if (!NAME_START.test(text[i] ?? '')) continue
    let j = i
    while (j < n && NAME_CHAR.test(text[j] as string)) j++
    const tag = text.slice(i, j)
    const nameEnd = j
    const attrs = new Map<string, AttrFacts>()
    let hasSpread = false
    let ok = false
    let guard = 0
    while (j < n && guard++ < 300) {
      while (j < n && /\s/.test(text[j] as string)) j++
      const c = text[j]
      if (c === undefined) break
      if (c === '>') {
        ok = true
        j++
        break
      }
      if (c === '/' && text[j + 1] === '>') {
        ok = true
        j += 2
        break
      }
      if (c === '{') {
        // JSX spread or a Svelte block/shorthand
        const end = skipBalanced(text, j)
        if (end === -1) break
        if (/^\{\s*\.\.\./.test(text.slice(j, j + 8))) hasSpread = true
        j = end
        continue
      }
      // attribute name
      const aStart = j
      while (j < n && !/[\s=>"'{}<]/.test(text[j] as string) && !(text[j] === '/' && text[j + 1] === '>')) j++
      if (j === aStart) break
      const rawName = text.slice(aStart, j)
      let k = j
      while (k < n && /\s/.test(text[k] as string)) k++
      let literal: string | null = ''
      let expr: string | null = null
      let valueStart = j
      let aEnd = j
      if (text[k] === '=') {
        k++
        while (k < n && /\s/.test(text[k] as string)) k++
        const q = text[k]
        if (q === '"' || q === "'") {
          const close = text.indexOf(q, k + 1)
          if (close === -1) break
          literal = text.slice(k + 1, close)
          valueStart = k + 1
          aEnd = close + 1
        } else if (q === '{') {
          const end = skipBalanced(text, k)
          if (end === -1) break
          const inner = text.slice(k + 1, end - 1)
          const plain = plainStringOf(inner)
          literal = plain
          expr = plain === null ? inner : null
          valueStart = k + 1 + (plain !== null ? Math.max(0, inner.indexOf(plain)) : 0)
          if (plain === null && /^\s*\d+\s*$/.test(inner)) literal = inner.trim()
          aEnd = end
        } else {
          let e = k
          while (e < n && !/[\s>]/.test(text[e] as string)) e++
          if (e === k) break
          literal = text.slice(k, e)
          valueStart = k
          aEnd = e
        }
        j = aEnd
      }
      const dynamic = /^(?:v-bind:|:|\[)/.test(rawName)
      const name = normaliseAttrName(rawName)
      if (dynamic && literal !== null) {
        // :type="'number'" → literal; :dir="direction" → expression
        const plain = plainStringOf(literal)
        expr = plain === null ? literal : null
        literal = plain
      }
      // class="…" and :class="…" can both be present; the second one is kept under `<name>:bound`.
      attrs.set(attrs.has(name) ? `${name}:bound` : name, { name, start: aStart, end: aEnd, literal, expr, valueStart })
    }
    if (!ok) continue
    elements.push({ tag, start: lt, nameEnd, attrs, hasSpread })
    // In JSX an attribute value can hold more tags (icon={<Arrow />}), so scanning resumes right after the name.
    i = options.html ? j : nameEnd
    if (options.html) {
      const lower = tag.toLowerCase()
      if ((lower === 'script' || lower === 'style') && text[j - 2] !== '/') {
        const closeRe = new RegExp(`</${lower}\\s*>`, 'i')
        const rest = closeRe.exec(text.slice(j))
        const end = rest ? j + rest.index : n
        blocks.push({ kind: lower, lang: (attrs.get('lang')?.literal ?? attrs.get('type')?.literal ?? '').toLowerCase(), start: j, end })
        i = rest ? end + rest[0].length : n
      }
    }
  }
  return { elements, blocks }
}
