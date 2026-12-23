/**
 * From markup to what a reader sees. Takes the HTML a component produced, turns the direction rules of HTML into the
 * isolates of UAX #9 (HTML Living Standard, "Rendering: bidirectional text"), and draws each paragraph.
 *
 * Seen: `dir`, `<bdi>`, `<bdo>`, inline `direction` / `unicode-bidi`, block elements, `<br>`, control characters in the text.
 * Not seen: rules in a stylesheet. The prompt says there is no CSS framework, so a solution has no reason to use one.
 */
// @ts-expect-error jsdom ships no types, and @types/jsdom is not a dependency of the repository.
import { JSDOM } from 'jsdom'

export type Direction = 'rtl' | 'ltr'
/** Draws a logical string, left to right, as UAX #9 orders it. Injected, so the engine can be swapped and checked. */
export type Draw = (text: string, base: Direction) => string

export interface Paragraph {
  text: string
  base: Direction
}

const LRI = '\u2066'
const RLI = '\u2067'
const FSI = '\u2068'
const PDI = '\u2069'
const LRO = '\u202d'
const RLO = '\u202e'
const PDF = '\u202c'

const BLOCK = new Set('address article aside blockquote body center dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr html legend li main menu nav ol p pre section summary table tbody td tfoot th thead tr ul'.split(' '))
const SKIP = new Set(['script', 'style', 'template', 'noscript', 'head', 'title'])
const STRONG = /[\p{L}]/u
const RTL_LETTER = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u

function firstStrong(text: string, fallback: Direction): Direction {
  let depth = 0
  for (const c of text) {
    if (c === LRI || c === RLI || c === FSI) depth++
    else if (c === PDI) depth = Math.max(0, depth - 1)
    else if (depth === 0 && c === '\u200e') return 'ltr'
    else if (depth === 0 && (c === '\u200f' || c === '\u061c')) return 'rtl'
    else if (depth === 0 && STRONG.test(c)) return RTL_LETTER.test(c) ? 'rtl' : 'ltr'
  }
  return fallback
}

export function paragraphs(html: string, page: Direction = 'rtl'): Paragraph[] {
  const document = new JSDOM(`<!doctype html><html><body>${html}</body></html>`).window.document as Document
  const out: Paragraph[] = []
  let line = ''
  let base: Direction | 'auto' = page
  let inherited: Direction = page

  const flush = (): void => {
    if (line.replace(/[\s\u2066-\u2069\u202a-\u202e]/g, '') !== '') {
      out.push({ text: line.trim(), base: base === 'auto' ? firstStrong(line, inherited === 'rtl' ? 'ltr' : inherited) : base })
    }
    line = ''
  }

  const walk = (node: Node, direction: Direction): void => {
    if (node.nodeType === 3) {
      line += (node.textContent ?? '').replace(/[\t\n\r ]+/g, ' ')
      return
    }
    if (node.nodeType !== 1) return
    const el = node as HTMLElement
    const tag = el.tagName.toLowerCase()
    if (SKIP.has(tag) || el.hasAttribute('hidden') || el.style.display === 'none') return
    if (tag === 'br') {
      const [b, i] = [base, inherited]
      flush()
      base = b
      inherited = i
      return
    }
    const attribute = el.getAttribute('dir')?.toLowerCase()
    const styled = el.style.direction === 'ltr' || el.style.direction === 'rtl' ? (el.style.direction as Direction) : undefined
    const unicodeBidi = el.style.unicodeBidi
    const own = styled ?? (attribute === 'ltr' || attribute === 'rtl' ? attribute : undefined)
    const auto = own === undefined && (attribute === 'auto' || (tag === 'bdi' && attribute === undefined) || unicodeBidi === 'plaintext')
    const next = own ?? direction
    const display = el.style.display
    const block = BLOCK.has(tag) ? !display.startsWith('inline') && display !== 'contents' : display === 'block' || display === 'flex' || display === 'grid'

    if (block) {
      flush()
      const [b, i] = [base, inherited]
      base = auto ? 'auto' : next
      inherited = direction
      const items = /flex|grid/.test(display)
      for (const child of Array.from(el.childNodes)) {
        walk(child, next)
        if (items) flush()
      }
      flush()
      base = b
      inherited = i
      return
    }

    // Inline. `dir` isolates in HTML; `direction` alone in CSS does nothing to an inline box; inline-block is atomic.
    const override = tag === 'bdo' || unicodeBidi === 'bidi-override' || unicodeBidi === 'isolate-override'
    const isolates = attribute !== undefined || tag === 'bdi' || /isolate|plaintext/.test(unicodeBidi) || /^inline-/.test(display)
    let open = ''
    let close = ''
    if (override) {
      open = (next === 'ltr' ? LRI + LRO : RLI + RLO)
      close = PDF + PDI
    } else if (isolates) {
      open = auto ? FSI : next === 'ltr' ? LRI : RLI
      close = PDI
    } else if (unicodeBidi === 'embed') {
      open = next === 'ltr' ? '\u202a' : '\u202b'
      close = PDF
    }
    line += open
    for (const child of Array.from(el.childNodes)) walk(child, isolates || override || unicodeBidi === 'embed' ? next : direction)
    line += close
  }

  for (const child of Array.from(document.body.childNodes)) walk(child, page)
  flush()
  return out
}
