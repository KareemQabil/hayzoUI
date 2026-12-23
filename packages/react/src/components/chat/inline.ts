/**
 * The text inside one block of a message: emphasis, code spans, links, line breaks — and nothing else. Pure.
 *
 *   inlineNodes('**ملاحظة:**النص بـ`npm`')
 *
 * What is different from a general Markdown parser, on purpose:
 *   - Emphasis closes after punctuation even when a letter follows («**ملاحظة:**النص»). CommonMark leaves the asterisks
 *     on the screen there, and models write Arabic this way all the time.
 *   - HTML is text. `<br>` alone is a line break, because models use it inside table cells.
 *   - An image is a link: nothing is fetched because a model wrote an address.
 *   - `open` (a block that is still arriving) shows «**غام» as strong already and holds back a marker that has not
 *     finished, so asterisks never flash.
 */
import { scriptRuns } from '@hayzo/arabic'
import { sanitizeForDisplay } from '@hayzo/arabic/security'
import type { TextDirection } from '@hayzo/arabic/text'
import { ARABIC_INDIC_GROUP } from '../../internal/bidi-content'

export type InlineNode =
  | { t: 'text'; v: string }
  | { t: 'br' }
  | { t: 'code'; v: string }
  | { t: 'strong' | 'em' | 'del'; c: InlineNode[] }
  | { t: 'link'; href: string; host: string | null; c: InlineNode[] }
  | { t: 'bdi'; dir: TextDirection; c: InlineNode[] }

export type ResolveHref = (href: string) => string | null

const SAFE_SCHEME = /^(?:https?|mailto|tel):/i

/**
 * The address a link may point to, or null to show its text alone. Only http, https, mailto and tel: a relative
 * address would run on the host's own origin, and `javascript:` or `data:` would run at all.
 */
export function safeHref(href: string): string | null {
  // eslint-disable-next-line no-control-regex
  const clean = sanitizeForDisplay(href, 'strip').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim()
  if (!SAFE_SCHEME.test(clean)) return null
  // A space inside an address is part of it («…/تقرير المبيعات.pdf»): it is encoded, never dropped.
  if (!/^https?:/i.test(clean)) return clean.replace(/\s/g, '%20')
  try {
    return new URL(clean).href
  } catch {
    return null
  }
}

const hostOf = (href: string): string | null => {
  try {
    if (/^mailto:/i.test(href)) return hostOf(`https://${/@([^@?]+)(?:\?|$)/.exec(href)?.[1] ?? ''}`)
    return new URL(href).host.replace(/^www\./, '') || null
  } catch {
    return null
  }
}
/**
 * The host a link's text claims («paypal.com», «https://bank.example/login», «help@bank.example»), null when it is
 * ordinary words. Punctuation and symbols around it do not hide it («paypal.com 🔒»).
 */
function claimedHost(text: string): string | null {
  const bare = text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}/]+$/gu, '')
  const m = /^(?:https?:\/\/|[^\s@/:]+@)?(?:www\.)?([\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)(?:[:/?#@]\S*)?$/iu.exec(bare)
  return m ? hostOf(`https://${m[1]}`) : null
}

// ---- parser --------------------------------------------------------------------------------------------------

interface Frame {
  marker: string
  nodes: InlineNode[]
}

const KIND = { '**': 'strong', __: 'strong', '*': 'em', _: 'em', '~~': 'del' } as const
const ESCAPABLE = /[!-/:-@[-`{-~]/
const WORD = /[\p{L}\p{M}\p{N}]/u
const BR = /^<br\s*\/?>/i
const AUTOLINK = /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i
/**
 * An Arabic letter right after a Latin one is a word written against the address («https://x.exampleوهو»); after a
 * separator it belongs to the address («…/wiki/مصر_القديمة»).
 */
const BARE_URL = /^https?:\/\/(?:[^\s<>«»"'`،؛؟|\u0600-\u06ff]|(?<=[/=_#&+-])[\u0620-\u065f\u0660-\u0669\u066e-\u06d3]+)+/i
/** Nesting past this is noise or an attack; the markers stay as text. */
const MAX_DEPTH = 16
const LABEL_LIMIT = 2000

function pushText(nodes: InlineNode[], v: string): void {
  if (v === '') return
  const last = nodes[nodes.length - 1]
  if (last?.t === 'text') last.v += v
  else nodes.push({ t: 'text', v })
}
function pushAll(nodes: InlineNode[], more: readonly InlineNode[]): void {
  for (const node of more) {
    if (node.t === 'text') pushText(nodes, node.v)
    else nodes.push(node)
  }
}

/** Index of the bracket that closes the one at `open`, or -1. */
function closing(src: string, open: number, opener: string, closer: string): number {
  let depth = 0
  const end = Math.min(src.length, open + LABEL_LIMIT)
  for (let i = open; i < end; i++) {
    const ch = src.charAt(i)
    if (ch === '\\') i++
    else if (ch === opener) depth++
    else if (ch === closer && --depth === 0) return i
  }
  return -1
}

interface ParseOptions {
  open: boolean
  resolveHref: ResolveHref
  links: boolean
}

function linkNodes(raw: string, children: InlineNode[], { resolveHref }: ParseOptions): InlineNode[] {
  const href = resolveHref(raw)
  if (href === null) return children
  const claimed = claimedHost(plainInline(children))
  const real = hostOf(href)
  return [{ t: 'link', href, host: claimed !== null && real !== null && claimed !== real ? real : null, c: children }]
}

function parse(source: string, options: ParseOptions): InlineNode[] {
  // A marker at the very end of what has arrived may still grow or close: hold it back.
  const src = options.open ? source.replace(/(?:[*_~\\!]+|<(?:[a-z/]*|(?:https?:|mailto:)\S*))$/i, '') : source
  const frames: Frame[] = [{ marker: '', nodes: [] }]
  const top = () => frames[frames.length - 1]!
  const unmatchedTicks = new Set<number>()
  let i = 0

  const closeFrame = (at: number) => {
    // Frames opened inside and never closed were text after all.
    while (frames.length - 1 > at) {
      const inner = frames.pop()!
      pushText(top().nodes, inner.marker)
      pushAll(top().nodes, inner.nodes)
    }
    const frame = frames.pop()!
    if (frame.nodes.length === 0) pushText(top().nodes, frame.marker + frame.marker)
    else top().nodes.push({ t: KIND[frame.marker as keyof typeof KIND], c: frame.nodes })
  }

  while (i < src.length) {
    const ch = src.charAt(i)
    if (ch === '\\' && src.charAt(i + 1) === '\n') {
      // A hard break: the line break itself is kept below.
      i += 1
      continue
    }
    if (ch === '\\' && ESCAPABLE.test(src.charAt(i + 1))) {
      pushText(top().nodes, src.charAt(i + 1))
      i += 2
      continue
    }
    if (ch === '\n') {
      // Two spaces before the break are Markdown's way of asking for it; every break is kept here.
      const last = top().nodes[top().nodes.length - 1]
      if (last?.t === 'text') last.v = last.v.replace(/[ \t]+$/, '')
      top().nodes.push({ t: 'br' })
      i += 1
      while (src.charAt(i) === ' ' || src.charAt(i) === '\t') i++
      continue
    }
    if (ch === '`') {
      let n = 1
      while (src.charAt(i + n) === '`') n++
      let close = -1
      if (!unmatchedTicks.has(n)) {
        for (let k = i + n; k < src.length; k++) {
          if (src.charAt(k) !== '`') continue
          let run = 1
          while (src.charAt(k + run) === '`') run++
          if (run === n) {
            close = k
            break
          }
          k += run - 1
        }
        if (close < 0) unmatchedTicks.add(n)
      }
      if (close >= 0 || options.open) {
        const raw = src.slice(i + n, close < 0 ? src.length : close).replace(/\n/g, ' ')
        const v = /^ .*\S.* $/.test(raw) ? raw.slice(1, -1) : raw
        if (v !== '') top().nodes.push({ t: 'code', v })
        i = close < 0 ? src.length : close + n
      } else {
        pushText(top().nodes, '`'.repeat(n))
        i += n
      }
      continue
    }
    if (ch === '<') {
      const rest = src.slice(i, i + LABEL_LIMIT)
      const br = BR.exec(rest)
      if (br) {
        top().nodes.push({ t: 'br' })
        i += br[0].length
        continue
      }
      const auto = options.links ? AUTOLINK.exec(rest) : null
      if (auto) {
        pushAll(top().nodes, linkNodes(auto[1]!, [{ t: 'text', v: auto[1]!.replace(/^mailto:/i, '') }], options))
        i += auto[0].length
        continue
      }
    }
    if (options.links && (ch === '[' || (ch === '!' && src.charAt(i + 1) === '['))) {
      const at = ch === '!' ? i + 1 : i
      const end = closing(src, at, '[', ']')
      const cut = options.open && end === src.length - 1
      if (end > at + 1 && (cut || src.charAt(end + 1) === '(')) {
        const paren = cut ? -1 : closing(src, end + 1, '(', ')')
        const label = () => parse(src.slice(at + 1, end), { ...options, open: false, links: false })
        if (paren >= 0) {
          // «(url "title")»: the title is dropped.
          const target = src.slice(end + 2, paren).trim().replace(/\s+(?:"[^"]*"|'[^']*')$/, '').replace(/^<(.*)>$/, '$1')
          pushAll(top().nodes, linkNodes(target, label(), options))
          i = paren + 1
          continue
        }
        if (options.open) {
          pushAll(top().nodes, label())
          i = src.length
          continue
        }
      }
    }
    if (options.links && (ch === 'h' || ch === 'H') && !WORD.test(src.charAt(i - 1))) {
      const url = BARE_URL.exec(src.slice(i, i + LABEL_LIMIT))
      if (url) {
        let raw = url[0].replace(/[.,;:!?*_~\]]+$/, '')
        while (raw.endsWith(')') && raw.split(')').length > raw.split('(').length) raw = raw.slice(0, -1)
        // Still arriving: shown, and it becomes a link when the address is whole.
        const text: InlineNode[] = [{ t: 'text', v: raw }]
        pushAll(top().nodes, options.open && i + raw.length === src.length ? text : linkNodes(raw, text, options))
        i += raw.length
        continue
      }
    }
    if (ch === '*' || ch === '_' || (ch === '~' && src.charAt(i + 1) === '~')) {
      let run = 1
      while (src.charAt(i + run) === ch) run++
      const before = src.charAt(i - 1)
      const after = src.charAt(i + run)
      if (ch === '*' && run === 1 && /\p{N}/u.test(before) && /\p{N}/u.test(after)) {
        // «5*3*2» is arithmetic: as emphasis it would read «532».
        pushText(top().nodes, ch)
        i += 1
        continue
      }
      // «snake_case» keeps its underscores; the asterisk works inside a word («و**النص**»).
      const mayOpen = after !== '' && !/\s/.test(after) && (ch !== '_' || !WORD.test(before))
      const mayClose = before !== '' && !/\s/.test(before) && (ch !== '_' || !WORD.test(after))
      let left = run
      while (left > 0) {
        const opened = (width: number) => frames.map((f) => f.marker).lastIndexOf(ch.repeat(width))
        // «**a *b**» closes the strong one; «***a***» closes the inner one first.
        const at = !mayClose ? -1 : left === 2 ? (opened(2) > 0 ? opened(2) : opened(1)) : left >= 3 ? Math.max(opened(1), opened(2)) : opened(1)
        if (at > 0) {
          left -= frames[at]!.marker.length
          closeFrame(at)
          continue
        }
        const width = left >= 2 ? 2 : 1
        if (mayOpen && run <= 3 && frames.length < MAX_DEPTH && (ch !== '~' || width === 2)) {
          frames.push({ marker: ch.repeat(width), nodes: [] })
          left -= width
          continue
        }
        pushText(top().nodes, ch.repeat(left))
        left = 0
      }
      i += run
      continue
    }
    // Everything up to the next character that could mean something.
    let next = i + 1
    while (next < src.length && !/[\\\n`<[!hH*_~]/.test(src.charAt(next))) next++
    pushText(top().nodes, src.slice(i, next))
    i = next
  }

  while (frames.length > 1) {
    if (options.open && top().nodes.length > 0) closeFrame(frames.length - 1)
    else {
      const inner = frames.pop()!
      if (!options.open) pushText(top().nodes, inner.marker)
      pushAll(top().nodes, inner.nodes)
    }
  }
  return frames[0]!.nodes
}

export interface InlineOptions {
  /** More text may still arrive in this block. */
  open?: boolean
  resolveHref?: ResolveHref
}

/**
 * Source of one block → nodes. Every bidi control and every invisible character without a job is removed first
 * (`sanitizeForDisplay(…, 'strip')`), so nothing in the output can be drawn in an order it is not written in.
 */
export function inlineNodes(source: string, { open = false, resolveHref = safeHref }: InlineOptions = {}): InlineNode[] {
  return parse(sanitizeForDisplay(source, 'strip'), { open, resolveHref, links: true })
}

/** The words alone, as they are read. */
export function plainInline(nodes: readonly InlineNode[]): string {
  return nodes.map((node) => (node.t === 'text' || node.t === 'code' ? node.v : node.t === 'br' ? '\n' : plainInline(node.c))).join('')
}

// ---- direction of what is inside the line --------------------------------------------------------------------

/** What stands for an isolated element (a code span) while the text around it is examined. */
const OBJECT = '\ufffc'

const flat = (nodes: readonly InlineNode[]): string => nodes.map((node) => (node.t === 'text' ? node.v : node.t === 'br' ? '\n' : node.t === 'code' ? OBJECT : flat(node.c))).join('')
const sizeOf = (node: InlineNode): number => (node.t === 'text' ? node.v.length : node.t === 'br' || node.t === 'code' ? 1 : node.c.reduce((sum, child) => sum + sizeOf(child), 0))

interface Island {
  start: number
  end: number
  dir: TextDirection
}

const DIGITS = '[\\d\\u0660-\\u0669\\u06f0-\\u06f9]+'
const NUMBER = `[$€£]?${DIGITS}(?:[.,:/\\u066b\\u066c]${DIGITS})*[%٪$€£]?`
/** «10-20», «2+3=5», «2 + 3 = 5». A hyphen between spaces joins only in a sum: «الفصل 3 - 5 طلاب» is punctuation. */
const JOINT = '(?:[-–+−±×÷*=<>≤≥≈]| [+−×÷*=≤≥≈] | - (?=[^\\p{L}\\n]{0,60}=))'
/**
 * Numbers with a sign, in a range, a sum or an ISO date. In an Arabic line UAX #9 draws «من 10-20» as «20-10», «-5» as
 * «5-», «2+3=5» as «5=3+2» and «2026-12-23» as «23-12-2026» (BLIND_SPOTS D5–D7).
 */
const EXPRESSION = new RegExp(`(?<![\\p{L}\\p{N}./:,\\-–])([-+−±]?${NUMBER})((?:${JOINT}[-+−±]?${NUMBER})*)(?![\\p{L}\\p{N}])`, 'gu')
const EASTERN = /[\u0660-\u0669]/

/**
 * Whether the browser would move something in it. «٢٣/١٢/٢٠٢٦» and «٢٥٪» stay as they are, and so does «-٥»: on which side
 * an Arabic-Indic number has its minus is an open question, not a defect.
 */
const moves = (value: string, rest: string) => rest !== '' || (!EASTERN.test(value) && /[^\p{Nd}.,:/\u066b\u066c]/u.test(value))

function islandsOf(text: string, base: TextDirection): Island[] {
  const out: Island[] = []
  // `scriptRuns` takes the direction from the words. Here it is known, and was fixed when the block began: words of
  // that direction in front make it the majority without changing where the islands are.
  const anchor = (base === 'rtl' ? 'ا ' : 'a ').repeat(text.split(/\s+/).length + 1)
  let at = -anchor.length
  for (const run of scriptRuns(anchor + text).runs) {
    if (run.isolate) out.push({ start: at, end: at + run.text.length, dir: run.isolate })
    at += run.text.length
  }
  if (base === 'rtl') {
    const words = [...out]
    for (const m of text.matchAll(EXPRESSION)) {
      const end = m.index + m[0].length
      if (moves(m[1]!, m[2]!) && !words.some((w) => w.start < end && m.index < w.end)) out.push({ start: m.index, end, dir: 'ltr' })
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

/**
 * Wraps each island in one isolate, also when it runs through emphasis, a link or a code span. An island that begins
 * inside an element and ends outside it is left alone: cut into pieces, an English phrase would be read backwards,
 * and the browser's own algorithm keeps its words in order.
 */
function wrap(nodes: readonly InlineNode[], islands: readonly Island[], from: number): InlineNode[] {
  if (islands.length === 0) return [...nodes]
  const spans: Array<{ node: InlineNode; start: number; end: number }> = []
  let at = from
  for (const node of nodes) {
    const start = at
    at += sizeOf(node)
    spans.push({ node, start, end: at })
  }
  const cuts = (x: number) => !spans.some((s) => s.node.t !== 'text' && s.start < x && x < s.end)
  const here = islands.filter((i) => i.start >= from && i.end <= at && cuts(i.start) && cuts(i.end))
  const inside = islands.filter((i) => !here.includes(i))
  const out: InlineNode[] = []
  let group: InlineNode[] | null = null
  let next = 0
  const add = (node: InlineNode, start: number, end: number) => {
    const island = here[next]
    if (island && start === island.start) group = []
    ;(group ?? out).push(node)
    if (island && end === island.end) {
      out.push({ t: 'bdi', dir: island.dir, c: group! })
      group = null
      next++
    }
  }
  for (const { node, start, end } of spans) {
    if (node.t !== 'text') {
      add('c' in node ? { ...node, c: wrap(node.c, inside, start) } : node, start, end)
      continue
    }
    const edges = [...new Set([start, ...here.flatMap((i) => [i.start, i.end]).filter((x) => x > start && x < end), end])].sort((a, b) => a - b)
    for (let k = 0; k + 1 < edges.length; k++) add({ t: 'text', v: node.v.slice(edges[k]! - start, edges[k + 1]! - start) }, edges[k]!, edges[k + 1]!)
  }
  return out
}

/**
 * Groups of Arabic-Indic digits that share a left-to-right run («٠١٠ ١٢٣٤», «٢٠٢٦-١٢-٢٣»), each isolated: the algorithm
 * draws them last group first there too, so an isolate around the whole is not enough.
 */
function isolateGroups(nodes: readonly InlineNode[], dir: TextDirection): InlineNode[] {
  if (dir === 'rtl') return nodes.map((node) => (node.t === 'bdi' && node.dir === 'ltr' ? { ...node, c: isolateGroups(node.c, 'ltr') } : 'c' in node && node.t !== 'bdi' ? { ...node, c: isolateGroups(node.c, 'rtl') } : node))
  if (flat(nodes).split(ARABIC_INDIC_GROUP).length < 5) return [...nodes]
  const each = (list: readonly InlineNode[]): InlineNode[] =>
    list.flatMap((node): InlineNode[] => {
      if (node.t === 'text') return node.v.split(ARABIC_INDIC_GROUP).flatMap((v, i): InlineNode[] => (v === '' ? [] : i % 2 === 1 ? [{ t: 'bdi', dir: 'ltr', c: [{ t: 'text', v }] }] : [{ t: 'text', v }]))
      return ['c' in node && node.t !== 'bdi' ? { ...node, c: each(node.c) } : node]
    })
  return each(nodes)
}

/** Nodes with the foreign words, phone numbers, ranges and sums of the line isolated for a line of direction `base`. */
export function isolateInline(nodes: readonly InlineNode[], base: TextDirection): InlineNode[] {
  const text = flat(nodes)
  // Nothing of the other script, and no number that could move: most lines.
  if (!(base === 'rtl' ? /[A-Za-z0-9\u00c0-\u058f\u0660-\u0669\u06f0-\u06f9]/ : /[\u0590-\u08ff]/).test(text)) return [...nodes]
  const isolated = wrap(nodes, islandsOf(text, base), 0)
  return EASTERN.test(text) ? isolateGroups(isolated, base) : isolated
}
