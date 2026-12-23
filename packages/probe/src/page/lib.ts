// Runs inside the page. `installPageLib` is serialised by Playwright, so it must not use anything outside its own body
// (no imports, no module constants). It adds one object to `window`, never sends anything, and leaves the DOM as it
// found it: attributes and style sheets it adds for a measurement are removed by `restore()`.
import type { Rect } from '../types.ts'

export interface TextBlock {
  ref: number
  text: string
  dir: 'rtl' | 'ltr'
  lang: string
  rect: Rect
  fontFamily: string
  inField: boolean
}

export interface ClipCandidate {
  ref: number
  /** Elements whose clipping has to be lifted to see the whole ink. */
  clippers: number[]
  mode: 'overflow' | 'background'
  side: 'top' | 'bottom' | 'left' | 'right'
  /** Ink outside the box in CSS pixels, as the font metrics predict it. */
  predicted: number
  /** The box also hides other lines or text on purpose. */
  hidesMore: boolean
  /** Where lost ink counts, in CSS pixels of the viewport after scrolling the element into view. */
  region: Rect
  text: string
  fontSize: number
  lineHeight: string
  signature: string
}

export interface FieldInfo {
  ref: number
  tag: string
  type: string
  inputmode: string
  autocomplete: string
  role: string
  name: string
  id: string
  label: string
  placeholder: string
  near: string
  multiline: boolean
  /** `value` for inputs, `text` for contenteditable, `other` for a focusable element that handles keys itself. */
  holds: 'value' | 'text' | 'other'
  disabled: boolean
  readonly: boolean
  maxlength: number
  value: string
}

export interface FieldState {
  value: string
  invalid: boolean
  /** Fields of the enclosing form, as they would be submitted. */
  form: Record<string, string>
}

export interface GeometryIssue {
  rule: string
  ref: number
  status: 'proven' | 'likely'
  severity: 'error' | 'warning' | 'info'
  text: string
  kind: string
  measured: Record<string, unknown>
}

export interface CompositeInfo {
  ref: number
  role: string
  dir: 'rtl' | 'ltr'
  items: number[]
  selected: number
}

export interface HiddenPart {
  locator: string
  label: string
}

export interface PageLib {
  refs: Element[]
  blocks(): TextBlock[]
  locator(ref: number): string
  rect(ref: number): Rect | null
  scrollTo(ref: number): Rect | null
  /** Where the content of the element is drawn; a block is often much wider than its text. */
  contentRect(ref: number): Rect
  /** Where the top left corner of the screen is in the document, counted from the leftmost point it can scroll to. */
  origin(): { x: number; y: number }
  clipCandidates(): ClipCandidate[]
  remeasure(c: ClipCandidate): ClipCandidate | null
  isolate(c: ClipCandidate, lifted: boolean): { moved: boolean }
  restore(): void
  geometry(): GeometryIssue[]
  fieldOrder(ref: number, text: string): boolean
  layout(): { overflow: number; culprits: number[]; cut: { ref: number; text: string; hidden: number }[] }
  fonts(): { ref: number; text: string; spaces: number; stack: string[]; web: Record<string, string> }[]
  document(): { dir: string; lang: string; arabic: number; wrongDir: number[]; wrongLang: number[]; words: { ar: number; other: number } }
  fields(): FieldInfo[]
  state(ref: number): FieldState
  focus(ref: number): boolean
  clear(ref: number): void
  caret(ref: number, at: number): boolean
  blur(ref: number): void
  firePaste(ref: number, text: string): boolean
  composites(): CompositeInfo[]
  activeItem(items: number[]): number
  numeric(ref: number, attribute: string): number
  tabStop(): { ref: number; row: number; dir: 'rtl' | 'ltr'; rect: Rect } | null
  /** `field`: something a person types in, such as an input with role=combobox. */
  disclosures(): { ref: number; label: string; field: boolean }[]
  /** Text fields and dialogs that are in the page but not on the screen, by locator. */
  hiddenParts(): { fields: HiddenPart[]; dialogs: HiddenPart[] }
  /** Parts of the page its authors marked with `data-probe-ignore`. */
  ignoredParts(): number
  quiet(ms: number, max: number): Promise<void>
}

export function installPageLib(): void {
  const host = window as unknown as { __hzp?: PageLib }
  if (host.__hzp) return

  const refs: Element[] = []
  const known = new Map<Element, number>()
  const refOf = (el: Element): number => {
    let r = known.get(el)
    if (r === undefined) {
      r = refs.push(el) - 1
      known.set(el, r)
    }
    return r
  }
  const at = (ref: number): Element => refs[ref] as Element
  const toRect = (r: { left: number; top: number; right: number; bottom: number }): Rect => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })

  // ---- tree, shadow roots included -------------------------------------------------------------------------------
  function* walk(root: Document | ShadowRoot | Element = document): Generator<Element> {
    const start = root instanceof Document ? root.documentElement : root
    const w = document.createTreeWalker(start, NodeFilter.SHOW_ELEMENT)
    let n: Node | null = start instanceof Element ? start : w.nextNode()
    while (n) {
      const el = n as Element
      yield el
      if (el.shadowRoot) yield* walk(el.shadowRoot)
      n = w.nextNode()
    }
  }
  const parentOf = (el: Element): Element | null => el.assignedSlot ?? el.parentElement ?? ((el.getRootNode() as ShadowRoot).host as Element | undefined) ?? null
  const active = (): Element | null => {
    let a = document.activeElement
    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement
    return a
  }

  // ---- visibility ------------------------------------------------------------------------------------------------
  const shown = (el: Element): boolean => {
    const r = el.getBoundingClientRect()
    if (r.width <= 1 || r.height <= 1) {
      if (getComputedStyle(el).display !== 'contents') return false
    }
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true } as CheckVisibilityOptions)) return false
    for (let e: Element | null = el, i = 0; e && i < 4; e = parentOf(e), i++) {
      const cs = getComputedStyle(e)
      if (cs.clip === 'rect(0px, 0px, 0px, 0px)' || cs.clipPath === 'inset(50%)' || cs.clipPath === 'inset(100%)') return false
    }
    // Parked outside the area the page can scroll to.
    const root = document.documentElement
    const span = Math.max(root.scrollWidth, root.clientWidth)
    const left = r.left + scrollX
    const rtl = getComputedStyle(root).direction === 'rtl'
    const min = rtl ? root.clientWidth - span : 0
    return left < min + span && left + r.width > min && r.bottom + scrollY > 0
  }

  // ---- text blocks -----------------------------------------------------------------------------------------------
  interface Block {
    el: Element
    text: string
    nodes: { node: Text; start: number }[]
  }
  const SKIP = 'script, style, noscript, template, title, svg, code, pre, kbd, samp, textarea, select, option, datalist'
  const IGNORE = '[data-probe-ignore]'
  const ignored = (el: Element): boolean => {
    for (let e: Element | null = el.closest(IGNORE) ?? null, r = el.getRootNode(); ; e = (r as ShadowRoot).host.closest(IGNORE), r = (r as ShadowRoot).host.getRootNode()) {
      if (e) return true
      if (!(r instanceof ShadowRoot)) return false
    }
  }
  function collect(): Block[] {
    const by = new Map<Element, Block>()
    const showing = new Map<Element, boolean>()
    const isShown = (el: Element): boolean => {
      let v = showing.get(el)
      if (v === undefined) showing.set(el, (v = shown(el)))
      return v
    }
    const add = (node: Text, parent: Element): void => {
      if (!node.data.trim() || !isShown(parent)) return
      let block: Element = parent
      while (/^(inline|contents)$/.test(getComputedStyle(block).display)) {
        const up = parentOf(block)
        if (!up) break
        block = up
      }
      let b = by.get(block)
      if (!b) by.set(block, (b = { el: block, text: '', nodes: [] }))
      b.nodes.push({ node, start: 0 })
    }
    for (const el of walk()) {
      if (by.size > 4000) break
      if (el.closest(SKIP) || ignored(el)) continue
      for (const c of el.childNodes) if (c.nodeType === 3) add(c as Text, el)
      if (el.shadowRoot) for (const c of el.shadowRoot.childNodes) if (c.nodeType === 3) add(c as Text, el)
    }
    // The walk meets the text of a parent before the text of its children: put both back in reading order.
    for (const b of by.values()) {
      if (b.nodes.length > 1) b.nodes.sort((x, y) => (x.node.compareDocumentPosition(y.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      for (const n of b.nodes) {
        n.start = b.text.length
        b.text += n.node.data
      }
    }
    return [...by.values()]
  }
  const charRect = (b: Block, index: number, length = 1): DOMRect | null => {
    for (let i = b.nodes.length - 1; i >= 0; i--) {
      const { node, start } = b.nodes[i]!
      if (index < start) continue
      const r = document.createRange()
      r.setStart(node, index - start)
      r.setEnd(node, Math.min(node.length, index - start + length))
      const box = r.getBoundingClientRect()
      return box.width > 0 ? box : null
    }
    return null
  }
  /** Boxes of the text itself, one per visual line. */
  const lineBoxes = (b: Block): Rect[] => {
    const out: Rect[] = []
    for (const { node } of b.nodes) {
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const r of range.getClientRects()) {
        if (r.width < 0.5) continue
        const mid = (r.top + r.bottom) / 2
        const line = out.find((l) => mid > l.top && mid < l.bottom)
        if (!line) out.push(toRect(r))
        else {
          line.left = Math.min(line.left, r.left)
          line.right = Math.max(line.right, r.right)
          line.top = Math.min(line.top, r.top)
          line.bottom = Math.max(line.bottom, r.bottom)
        }
      }
    }
    return out.sort((a, z) => a.top - z.top)
  }

  const ARABIC = /\p{Script=Arabic}/u
  const letters = (s: string): string => s.replace(/[\u0640\p{N}\p{P}\p{M}\p{S}]/gu, '')
  const hasArabic = (s: string): boolean => ARABIC.test(letters(s))
  // The digits ۰–۹ belong to the Arabic script too, but they are drawn left to right.
  const RTL_LETTER = /(?![\p{N}\p{P}])[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u
  /** The same rule as `dominantDir` in src/arabic.ts: words vote by their own letters. */
  const dominant = (text: string): 'rtl' | 'ltr' | null => {
    let rtl = 0
    let ltr = 0
    for (const m of text.matchAll(/\S+/gu)) {
      let r = 0
      let l = 0
      for (const ch of m[0]) {
        if (ch === '\u0640' || !/\p{L}/u.test(ch)) continue
        if (RTL_LETTER.test(ch)) r++
        else l++
      }
      if (r + l === 0) continue
      if (r >= l) rtl++
      else ltr++
    }
    return rtl + ltr === 0 ? null : rtl >= ltr ? 'rtl' : 'ltr'
  }
  const langOf = (el: Element): string => {
    for (let e: Element | null = el; e; e = parentOf(e)) if (e.hasAttribute('lang')) return e.getAttribute('lang') ?? ''
    return ''
  }
  const dirOf = (el: Element): 'rtl' | 'ltr' => getComputedStyle(el).direction as 'rtl' | 'ltr'
  const isField = (el: Element): boolean => el.matches('input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"], [role="searchbox"], [role="spinbutton"]')
  const inField = (el: Element): boolean => {
    for (let e: Element | null = el; e; e = parentOf(e)) if (isField(e)) return true
    return false
  }

  // ---- locators --------------------------------------------------------------------------------------------------
  const locate = (el: Element): string => {
    const root = el.getRootNode() as Document | ShadowRoot
    const unique = (sel: string): boolean => {
      try {
        return root.querySelectorAll(sel).length === 1
      } catch {
        return false
      }
    }
    const own = (e: Element): string | null => {
      const id = e.id
      if (id && !/[:«»]|\d{4}|^radix|_r_|^_r/.test(id) && unique('#' + CSS.escape(id))) return '#' + CSS.escape(id)
      const tag = e.localName
      for (const a of ['data-testid', 'data-test', 'name', 'aria-label']) {
        const v = e.getAttribute(a)
        if (v && v.length < 60) {
          const sel = `${tag}[${a}=${JSON.stringify(v)}]`
          if (unique(sel)) return sel
        }
      }
      return null
    }
    let path = own(el) ?? ''
    if (!path) {
      const steps: string[] = []
      for (let e: Element | null = el; e; e = e.parentElement) {
        const anchor = e === el ? null : own(e)
        if (anchor) {
          steps.unshift(anchor)
          break
        }
        const same = e.parentElement ? [...e.parentElement.children].filter((c) => c.localName === e!.localName) : []
        steps.unshift(e.localName + (same.length > 1 ? `:nth-of-type(${same.indexOf(e) + 1})` : ''))
        if (e.localName === 'body') break
      }
      path = steps.join(' > ')
    }
    return root instanceof ShadowRoot ? `${locate(root.host)} >> ${path}` : path
  }

  // ---- ink that leaves its box -----------------------------------------------------------------------------------
  const ctx = document.createElement('canvas').getContext('2d')!
  interface Segment {
    text: string
    rect: Rect
    ink: Rect
    baseline: number
    size: number
  }
  /** One entry per text node and visual line, with the ink box the font predicts for that text. */
  const segments = (b: Block): Segment[] => {
    const out: Segment[] = []
    for (const { node } of b.nodes) {
      const cs = getComputedStyle(node.parentElement ?? b.el)
      const lines: { text: string; rect: Rect }[] = []
      for (const m of node.data.matchAll(/\S+/g)) {
        const r = document.createRange()
        r.setStart(node, m.index)
        r.setEnd(node, m.index + m[0].length)
        const box = r.getClientRects()[0]
        if (!box || box.width === 0) continue
        const last = lines.at(-1)
        if (last && Math.abs(last.rect.top - box.top) < 2) {
          last.text += ' ' + m[0]
          last.rect.left = Math.min(last.rect.left, box.left)
          last.rect.right = Math.max(last.rect.right, box.right)
        } else lines.push({ text: m[0], rect: toRect(box) })
        if (lines.length > 60) break
      }
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
      ctx.textAlign = 'left'
      ctx.direction = cs.direction as CanvasDirection
      for (const l of lines) {
        const m = ctx.measureText(l.text)
        const baseline = l.rect.top + Math.round(m.fontBoundingBoxAscent)
        out.push({
          text: l.text,
          rect: l.rect,
          baseline,
          size: parseFloat(cs.fontSize),
          ink: { left: l.rect.left - m.actualBoundingBoxLeft, right: l.rect.left + m.actualBoundingBoxRight, top: baseline - m.actualBoundingBoxAscent, bottom: baseline + m.actualBoundingBoxDescent },
        })
      }
    }
    return out
  }
  const paddingBox = (el: Element): Rect => {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    return { left: r.left + parseFloat(cs.borderLeftWidth), right: r.right - parseFloat(cs.borderRightWidth), top: r.top + parseFloat(cs.borderTopWidth), bottom: r.bottom - parseFloat(cs.borderBottomWidth) }
  }
  const clips = (v: string): boolean => v !== 'visible'
  const TOLERANCE = 0.75

  function candidatesOf(b: Block): ClipCandidate[] {
    if (!hasArabic(b.text) || b.text.length > 1500) return []
    const segs = segments(b)
    if (!segs.length) return []
    const out: ClipCandidate[] = []
    const base = getComputedStyle(b.el)
    const make = (s: Segment, side: ClipCandidate['side'], predicted: number, box: Rect, clippers: Element[], mode: ClipCandidate['mode'], hidesMore: boolean, ellipsis: boolean): void => {
      const rtl = base.direction === 'rtl'
      const region: Rect = { left: Math.max(box.left, s.ink.left - 2), right: Math.min(box.right, s.ink.right + 2), top: s.ink.top - 1, bottom: s.ink.bottom + 1 }
      if (ellipsis) {
        if (rtl) region.left = box.left + 1.3 * s.size
        else region.right = box.right - 1.3 * s.size
      }
      if (side === 'bottom') {
        region.top = box.bottom - 0.5
        // Never count the ink of a following line that is hidden on purpose.
        for (const o of segs) if (o.baseline > s.baseline + 2) region.bottom = Math.min(region.bottom, o.ink.top - 0.5)
      } else if (side === 'top') {
        region.bottom = box.top + 0.5
        for (const o of segs) if (o.baseline < s.baseline - 2) region.top = Math.max(region.top, o.ink.bottom + 0.5)
      } else if (side === 'left') {
        region.left = s.ink.left - 1
        region.right = box.left + 0.5
      } else {
        region.right = s.ink.right + 1
        region.left = box.right - 0.5
      }
      if (region.bottom - region.top < 0.75 || region.right - region.left < 0.75) return
      out.push({
        ref: refOf(b.el),
        clippers: clippers.map(refOf),
        mode,
        side,
        predicted,
        hidesMore,
        region,
        text: s.text.slice(0, 120),
        fontSize: s.size,
        lineHeight: base.lineHeight,
        signature: [mode, side, b.el.localName, base.fontSize, base.lineHeight, base.fontWeight, clippers.map((c) => c.localName + '.' + (c.getAttribute('class') ?? '')).join()].join('|'),
      })
    }
    const chain: Element[] = []
    for (let e: Element | null = b.nodes[0]!.node.parentElement ?? b.el; e && e !== document.body && e !== document.documentElement; e = parentOf(e)) chain.push(e)
    // Gradient text: the glyphs are only painted where the background is.
    for (const e of chain.slice(0, 4)) {
      const cs = getComputedStyle(e)
      if (!/text/.test(cs.webkitBackgroundClip || cs.backgroundClip) || !/, 0\)$|transparent/.test(cs.webkitTextFillColor)) continue
      const box = toRect(e.getBoundingClientRect())
      for (const s of segs) {
        if (s.ink.bottom > box.bottom + TOLERANCE) make(s, 'bottom', s.ink.bottom - box.bottom, box, [e], 'background', false, false)
        if (s.ink.top < box.top - TOLERANCE) make(s, 'top', box.top - s.ink.top, box, [e], 'background', false, false)
      }
      break
    }
    const lifted: Element[] = []
    for (const e of chain) {
      const cs = getComputedStyle(e)
      if (cs.display === 'inline' || cs.display === 'contents') continue
      const y = clips(cs.overflowY) || /paint|strict|content/.test(cs.contain)
      const x = clips(cs.overflowX) || /paint|strict|content/.test(cs.contain)
      if (!x && !y) {
        if (cs.position === 'fixed') break
        continue
      }
      const scrolls = (v: string): boolean => v === 'auto' || v === 'scroll'
      if ((scrolls(cs.overflowY) && e.scrollHeight > e.clientHeight + 1) || (scrolls(cs.overflowX) && e.scrollWidth > e.clientWidth + 1)) break
      lifted.push(e)
      const box = paddingBox(e)
      const clamp = cs.webkitLineClamp !== 'none' && cs.webkitLineClamp !== ''
      const ellipsis = cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1
      const seen = segs.filter((s) => s.baseline > box.top && s.baseline < box.bottom + 1 && s.rect.right > box.left && s.rect.left < box.right)
      // Anything below or above the box that is wholly hidden means the box is a deliberate window on more content.
      const hiddenLine = segs.some((s) => s.rect.top >= box.bottom - 2 || s.rect.bottom <= box.top + 2) || e.scrollHeight > e.clientHeight + Math.max(...segs.map((s) => s.size)) * 1.1
      for (const s of seen) {
        const visible = (Math.min(s.ink.bottom, box.bottom) - Math.max(s.ink.top, box.top)) / (s.ink.bottom - s.ink.top)
        if (visible < 0.5) continue
        if (y && s.ink.bottom > box.bottom + TOLERANCE) make(s, 'bottom', s.ink.bottom - box.bottom, box, [...lifted], 'overflow', hiddenLine && !clamp, ellipsis)
        if (y && s.ink.top < box.top - TOLERANCE) make(s, 'top', box.top - s.ink.top, box, [...lifted], 'overflow', hiddenLine && !clamp, ellipsis)
        const fits = s.rect.left >= box.left - 1 && s.rect.right <= box.right + 1
        if (x && fits && s.ink.left < box.left - TOLERANCE) make(s, 'left', box.left - s.ink.left, box, [...lifted], 'overflow', false, false)
        if (x && fits && s.ink.right > box.right + TOLERANCE) make(s, 'right', s.ink.right - box.right, box, [...lifted], 'overflow', false, false)
      }
    }
    // One per block and side: the deepest cut.
    const best = new Map<string, ClipCandidate>()
    for (const c of out) {
      const key = c.mode + c.side
      if (!best.has(key) || best.get(key)!.predicted < c.predicted) best.set(key, c)
    }
    return [...best.values()]
  }

  // ---- temporary styles ------------------------------------------------------------------------------------------
  let undo: (() => void)[] = []
  const mark = (el: Element, name: string): void => {
    el.setAttribute(name, '')
    undo.push(() => el.removeAttribute(name))
  }
  const sheet = (css: string): void => {
    for (const root of [document, ...[...walk()].map((e) => e.shadowRoot).filter((r) => r !== null)]) {
      const s = new CSSStyleSheet()
      s.replaceSync(css)
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, s]
      undo.push(() => {
        root.adoptedStyleSheets = root.adoptedStyleSheets.filter((o) => o !== s)
      })
    }
  }
  const inline = (el: Element, props: Record<string, string>): void => {
    const before = el.getAttribute('style')
    for (const [k, v] of Object.entries(props)) (el as HTMLElement).style.setProperty(k, v, 'important')
    undo.push(() => (before === null ? el.removeAttribute('style') : el.setAttribute('style', before)))
  }
  const restore = (): void => {
    for (const f of undo.reverse()) f()
    undo = []
  }

  const T = '[data-hzp-text][data-hzp-text][data-hzp-text]'
  const ISOLATE = `
    *, *::before, *::after { visibility: hidden !important; transition: none !important; animation-play-state: paused !important; caret-color: transparent !important; }
    ::backdrop { display: none !important; }
    html:root:root { visibility: visible !important; background: #fff !important; }
    [data-hzp-above] { opacity: 1 !important; filter: none !important; -webkit-mask: none !important; mask: none !important; mix-blend-mode: normal !important; backdrop-filter: none !important; }
    ${T}, ${T} *:not(svg, svg *, img, video, canvas, iframe) {
      visibility: visible !important; opacity: 1 !important; color: #000 !important; -webkit-text-fill-color: #000 !important; -webkit-text-stroke-color: transparent !important;
      background: none !important; border-color: transparent !important; box-shadow: none !important; outline: none !important;
      text-shadow: none !important; text-decoration: none !important; filter: none !important; mix-blend-mode: normal !important;
    }`
  const GRADIENT = `
    ${T}, ${T} * { color: transparent !important; -webkit-text-fill-color: transparent !important; }
    [data-hzp-paint][data-hzp-paint][data-hzp-paint][data-hzp-paint] { visibility: visible !important; background: #000 !important; -webkit-background-clip: text !important; background-clip: text !important; }`

  const originOf = (el: Element): Rect | null => {
    const r = document.createRange()
    r.selectNodeContents(el)
    const box = r.getClientRects()[0]
    return box ? toRect(box) : null
  }

  // ---- geometry of mixed text ------------------------------------------------------------------------------------
  const GROUPS = /([0-9\u0660-\u0669\u06f0-\u06f9]+)( +)([0-9\u0660-\u0669\u06f0-\u06f9]+)/g
  const ascii = (s: string): string => s.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) & 0xf))
  /** Is this run of digit groups one number, or a list of numbers that may legitimately run right to left? */
  const oneNumber = (run: string): 'proven' | 'likely' | null => {
    const g = ascii(run).replace(/\+/g, '').trim().split(/ +/)
    const all = g.join('')
    if (all.length >= 8 && all.length <= 15 && (/^\s*\+/.test(run) || /^0/.test(all))) return 'proven'
    if (g.length === 4 && g.every((x) => x.length === 4)) return 'proven'
    if (g.length >= 2 && g[0]!.length <= 3 && g.slice(1).every((x) => x.length === 3)) return 'likely'
    return null
  }

  function geometry(): GeometryIssue[] {
    const out: GeometryIssue[] = []
    const push = (rule: string, el: Element, status: 'proven' | 'likely', severity: GeometryIssue['severity'], text: string, kind: string, measured: Record<string, unknown> = {}): void => {
      out.push({ rule, ref: refOf(el), status, severity, text: text.replace(/\s+/g, ' ').trim().slice(0, 160), kind, measured })
    }
    const px = (n: number): number => Math.round(n * 10) / 10
    for (const b of collect()) {
      if (inField(b.el)) continue
      const text = b.text
      // Digit groups of one number.
      for (const run of text.matchAll(/\+?[0-9\u0660-\u0669\u06f0-\u06f9]+(?: +[0-9\u0660-\u0669\u06f0-\u06f9]+)+/g)) {
        const status = oneNumber(run[0])
        if (!status) continue
        for (const m of run[0].matchAll(GROUPS)) {
          const i = run.index + m.index
          const first = charRect(b, i, m[1]!.length)
          const second = charRect(b, i + m[1]!.length + m[2]!.length, m[3]!.length)
          if (!first || !second || Math.abs(first.top - second.top) > 2 || first.left <= second.left) continue
          push('HZP-BID-001', b.el, status, status === 'proven' ? 'error' : 'warning', text, 'groups', { number: run[0].trim(), firstGroupX: px(first.left), nextGroupX: px(second.left) })
          break
        }
      }
      // A plus before a phone number, symbols after a Latin word.
      for (const m of text.matchAll(/\+(?=[0-9\u0660-\u0669\u06f0-\u06f9][0-9\u0660-\u0669\u06f0-\u06f9 ()\-\u00a0]{6,})/g)) {
        const plus = charRect(b, m.index)
        const digit = charRect(b, m.index + 1)
        if (plus && digit && Math.abs(plus.top - digit.top) <= 2 && plus.left > digit.left) push('HZP-BID-002', b.el, 'proven', 'error', text, 'plus', { signX: px(plus.left), firstDigitX: px(digit.left) })
      }
      for (const m of text.matchAll(/[A-Za-z](?:\+\+|#)(?![\p{L}\p{N}])/gu)) {
        const letter = charRect(b, m.index)
        const sign = charRect(b, m.index + 1)
        if (letter && sign && Math.abs(letter.top - sign.top) <= 2 && sign.left < letter.left) push('HZP-BID-002', b.el, 'proven', 'warning', text, 'symbol', { token: m[0], signX: px(sign.left), letterX: px(letter.left) })
      }
      const dir = dominant(text)
      if (!dir) continue
      const lines = lineBoxes(b)
      const lineOf = (r: DOMRect): Rect | undefined => lines.find((l) => (r.top + r.bottom) / 2 > l.top && (r.top + r.bottom) / 2 < l.bottom)
      const trimmed = text.trimEnd()
      const strong = [...trimmed].filter((c) => /\p{L}/u.test(c))
      const only = strong.every((c) => RTL_LETTER.test(c) === (dir === 'rtl'))
      // Closing punctuation belongs at the end edge of the last line.
      if (/[.!?؟:؛…)\]]$/u.test(trimmed) && trimmed.length > 2 && (dir === 'rtl' || only)) {
        const closing = charRect(b, trimmed.length - 1)
        const line = closing && lineOf(closing)
        if (closing && line && line.right - line.left > closing.width * 2) {
          const wrong = dir === 'rtl' ? closing.left > line.left + 1.5 && Math.abs(closing.right - line.right) < 1.5 : closing.right < line.right - 1.5 && Math.abs(closing.left - line.left) < 1.5
          if (wrong) push('HZP-BID-003', b.el, only ? 'proven' : 'likely', 'warning', text, dir, { mark: trimmed.at(-1), markX: px(closing.left), lineFrom: px(line.left), lineTo: px(line.right), direction: dirOf(b.el) })
        }
      }
      // The first character of a mostly Arabic line belongs at its right edge.
      if (dir === 'rtl' && (!only || /\p{N}/u.test(trimmed))) {
        const i = text.search(/[\p{L}\p{N}]/u)
        const startsArabic = RTL_LETTER.test(text[i]!)
        // A Latin or numeric opening is one unit, itself drawn left to right: its right end is what must touch the edge.
        const until = startsArabic ? i + 1 : text.slice(0, i + text.slice(i).search(RTL_LETTER)).trimEnd().length
        const first = charRect(b, i, until - i)
        const line = first && lineOf(first)
        // What stands before the first letter opens the line with it: a bullet, or the space after an icon.
        let opening = first?.right ?? 0
        if (line) for (let k = 0; k < i; k++) {
          const sign = charRect(b, k)
          if (sign && lineOf(sign) === line) opening = Math.max(opening, sign.right)
        }
        if (first && line && first.height < (line.bottom - line.top) * 1.5 && line.right - opening > 3 && line.right - line.left > first.width * 1.2) {
          push('HZP-BID-004', b.el, startsArabic ? 'proven' : 'likely', 'warning', text, startsArabic ? 'arabic-first' : 'other-first', { firstCharacterX: px(opening), lineEnd: px(line.right), direction: dirOf(b.el) })
        }
      }
    }
    // Letter-spacing: does this browser open the joints?
    const spaced = new Set<string>()
    for (const b of collect()) {
      const word = (b.text.match(/\p{Script=Arabic}{3,}/gu) ?? []).sort((x, y) => y.length - x.length)[0]
      const el = b.nodes.find((n) => word && n.node.data.includes(word))
      if (!word || !el) continue
      const owner = el.node.parentElement ?? b.el
      const spacing = parseFloat(getComputedStyle(owner).letterSpacing)
      if (!spacing) continue
      const key = `${getComputedStyle(owner).letterSpacing}|${owner.localName}|${owner.getAttribute('class')}`
      const index = el.start + el.node.data.indexOf(word)
      const width = (): number => charRect(b, index, word.length)?.width ?? 0
      const before = width()
      inline(owner, { 'letter-spacing': 'normal' })
      const after = width()
      restore()
      const applied = Math.abs(before - after) > 0.5
      if (spaced.has(key)) continue
      spaced.add(key)
      push('HZP-REN-003', owner, applied ? 'proven' : 'likely', applied ? 'error' : 'warning', b.text, applied ? 'applied' : 'ignored-here', { letterSpacing: `${spacing}px`, word, widthNow: px(before), widthWithout: px(after) })
    }
    // Words cut into one element per letter.
    const LETTER = /^\s*\p{Script=Arabic}\p{M}*\s*$/u
    const JOINS = /^[بتثجحخسشصضطظعغفقكلمنهيئـ]/u
    for (const el of walk()) {
      if (el.children.length < 3 || !shown(el) || ignored(el)) continue
      const kids = [...el.children]
      let run: Element[] = []
      const flush = (): void => {
        const letters_ = run.map((k) => k.textContent!.trim())
        if (run.length >= 3 && letters_.slice(0, -1).some((l) => JOINS.test(l))) {
          const cs = getComputedStyle(run[0]!)
          ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
          const joined = ctx.measureText(letters_.join('')).width
          const drawn = run.reduce((sum, k) => sum + k.getBoundingClientRect().width, 0)
          const apart = letters_.reduce((sum, l) => sum + ctx.measureText(l).width, 0)
          if (cs.display !== 'inline' && drawn > joined + 1) push('HZP-REN-004', el, Math.abs(drawn - apart) < apart * 0.15 ? 'proven' : 'likely', 'error', letters_.join(''), 'letters', { letters: run.length, drawnWidth: px(drawn), joinedWidth: px(joined) })
        }
        run = []
      }
      for (const k of kids) {
        if (LETTER.test(k.textContent ?? '') && shown(k)) run.push(k)
        else flush()
      }
      flush()
    }
    // Text wider or taller than the box that is drawn around it.
    for (const b of collect()) {
      if (inField(b.el) || b.text.length > 300) continue
      let box: Element | null = b.el
      for (let i = 0; box && i < 3; i++, box = parentOf(box)) {
        const cs = getComputedStyle(box)
        const drawn = !/, 0\)$|transparent/.test(cs.backgroundColor) || (parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderLeftWidth) > 0 && cs.borderTopStyle !== 'none')
        if (drawn && cs.display !== 'inline') break
        if (/absolute|fixed/.test(cs.position)) box = null
        if (!box) break
      }
      if (!box || box === document.body || box === document.documentElement) continue
      const cs = getComputedStyle(box)
      if (cs.display === 'inline' || box.getAnimations({ subtree: true }).some((a) => a.playState === 'running')) continue
      const r = box.getBoundingClientRect()
      const lines = lineBoxes(b)
      if (!lines.length) continue
      const over = Math.max(...lines.map((l) => Math.max(r.left - l.left, l.right - r.right)))
      const last = lines.at(-1)!
      const below = (last.top + last.bottom) / 2 - r.bottom
      const own = getComputedStyle(b.el)
      const chain: Element[] = [b.el]
      for (let e = parentOf(b.el); b.el !== box && e; e = parentOf(e)) {
        chain.push(e)
        if (e === box) break
      }
      const cutBy = chain.find((e) => getComputedStyle(e).overflowX !== 'visible')
      if (!cutBy && !chain.some((e) => getComputedStyle(e).overflowY !== 'visible') && (over > 2 || below > 2)) push('HZP-REN-005', box, 'proven', 'warning', b.text, over > 2 ? 'spills-sideways' : 'spills-below', { byPixels: px(Math.max(over, below)), boxWidth: px(r.width), boxHeight: px(r.height) })
      else if (cutBy && (/^(button|a)$/.test(box.localName) || /^(button|tab|menuitem|option|link)$/.test(box.getAttribute('role') ?? ''))) {
        const c = paddingBox(cutBy)
        const hidden = Math.max(...lines.map((l) => Math.max(c.left - l.left, l.right - c.right)))
        if (hidden > 4 && own.textOverflow !== 'ellipsis' && getComputedStyle(cutBy).textOverflow !== 'ellipsis' && !/auto|scroll/.test(getComputedStyle(cutBy).overflowX))
          push('HZP-REN-005', box, 'proven', 'error', b.text, 'cut', { hiddenPixels: px(hidden), boxWidth: px(r.width) })
      }
    }
    // Values and placeholders are not text nodes: measure them in a copy with the same direction.
    for (const el of walk()) {
      if (!el.matches('input, textarea') || !shown(el)) continue
      const input = el as HTMLInputElement
      if (input.type === 'password' || ignored(el)) continue
      for (const [kind, value] of [['value', input.value], ['placeholder', input.value ? '' : input.placeholder]] as const) {
        const run = /\+?[0-9\u0660-\u0669\u06f0-\u06f9]+(?: +[0-9\u0660-\u0669\u06f0-\u06f9]+)+/.exec(value)
        if (run && oneNumber(run[0]) === 'proven' && api.fieldOrder(refOf(el), value)) push('HZP-BID-001', el, 'proven', 'error', value, kind, { number: run[0].trim(), direction: dirOf(el) })
      }
    }
    return out
  }

  // ---- fields ----------------------------------------------------------------------------------------------------
  const labelOf = (el: Element): string => {
    const root = el.getRootNode() as Document | ShadowRoot
    const ids = el.getAttribute('aria-labelledby')?.split(/\s+/) ?? []
    const named = ids.map((i) => root.getElementById(i)?.textContent ?? '').join(' ').trim()
    const own = (el as HTMLInputElement).labels ? [...((el as HTMLInputElement).labels ?? [])].map((l) => l.textContent ?? '').join(' ') : ''
    return (named || el.getAttribute('aria-label') || own || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 120)
  }
  const nearText = (el: Element): string => {
    for (let e: Element | null = el, i = 0; e && i < 3; e = parentOf(e), i++) {
      for (let p = e.previousSibling; p; p = p.previousSibling) {
        const t = (p.textContent ?? '').replace(/\s+/g, ' ').trim()
        if (t && t.length <= 60 && !(p instanceof Element && (isField(p) || p.querySelector('input, textarea')))) return t
        if (t) break
      }
    }
    return ''
  }
  const holds = (el: Element): FieldInfo['holds'] => (el.matches('input, textarea') ? 'value' : (el as HTMLElement).isContentEditable ? 'text' : 'other')
  const readValue = (el: Element): string => {
    const h = holds(el)
    if (h === 'value') return (el as HTMLInputElement).value
    if (h === 'other' && el.hasAttribute('aria-valuetext')) return el.getAttribute('aria-valuetext') ?? ''
    return ((el as HTMLElement).innerText ?? '').replace(/\n$/, '')
  }

  /** A field a person types in, seen or not. */
  const takesText = (el: Element): boolean => {
    if (!isField(el) || ignored(el) || el.matches('select') || (parentOf(el) && inField(parentOf(el)!))) return false
    return !(el.matches('input') && /^(hidden|checkbox|radio|range|color|file|submit|button|reset|image)$/.test((el as HTMLInputElement).type))
  }

  const api: PageLib = {
    refs,
    blocks: () =>
      collect().map((b) => ({
        ref: refOf(b.el),
        text: b.text.replace(/[ \t\r\n]+/g, ' ').trim(),
        dir: dirOf(b.el),
        lang: langOf(b.nodes[0]!.node.parentElement ?? b.el),
        rect: toRect(b.el.getBoundingClientRect()),
        fontFamily: getComputedStyle(b.nodes[0]!.node.parentElement ?? b.el).fontFamily,
        inField: inField(b.el),
      })),
    locator: (ref) => locate(at(ref)),
    rect: (ref) => (at(ref).isConnected ? toRect(at(ref).getBoundingClientRect()) : null),
    scrollTo: (ref) => {
      if (!at(ref)?.isConnected) return null
      at(ref).scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      return toRect(at(ref).getBoundingClientRect())
    },
    contentRect: (ref) => {
      const el = at(ref)
      const box = toRect(el.getBoundingClientRect())
      if (isField(el) || !el.childNodes.length) return box
      const r = document.createRange()
      r.selectNodeContents(el)
      const inner = r.getBoundingClientRect()
      return inner.width && inner.height ? toRect(inner) : box
    },
    origin: () => {
      const root = document.scrollingElement ?? document.documentElement
      const hidden = getComputedStyle(document.documentElement).direction === 'rtl' || (document.body && dirOf(document.body) === 'rtl') ? root.scrollWidth - root.clientWidth : 0
      return { x: scrollX + (scrollX <= 0 ? hidden : 0), y: scrollY }
    },
    clipCandidates: () => collect().flatMap(candidatesOf),
    remeasure: (c) => {
      const b = collect().find((x) => x.el === at(c.ref))
      return (b && candidatesOf(b).find((x) => x.mode === c.mode && x.side === c.side)) ?? null
    },
    isolate: (c, lifted) => {
      restore()
      const el = at(c.ref)
      const before = originOf(el)
      mark(el, 'data-hzp-text')
      for (let e: Element | null = el; e; e = parentOf(e)) mark(e, 'data-hzp-above')
      sheet(ISOLATE + (c.mode === 'background' && !lifted ? GRADIENT : ''))
      if (c.mode === 'background') {
        if (!lifted) for (const r of c.clippers) mark(at(r), 'data-hzp-paint')
      } else if (lifted) {
        // The boxes keep their used size while they stop clipping. All sizes are read before the first one changes.
        const sizes = c.clippers.map((r) => {
          const cs = getComputedStyle(at(r))
          const flow: Record<string, string> = cs.display === 'block' || cs.display === 'list-item' ? { display: 'flow-root' } : {}
          return [at(r), { width: cs.width, height: cs.height, 'min-width': '0', 'min-height': '0', 'max-width': 'none', 'max-height': 'none', 'flex-grow': '0', 'flex-shrink': '0', 'flex-basis': 'auto', overflow: 'visible', contain: 'none', ...flow }] as const
        })
        for (const [e, props] of sizes) inline(e, props)
      }
      const after = originOf(el)
      const moved = !before || !after || Math.abs(before.top - after.top) > 0.5 || Math.abs(before.left - after.left) > 0.5 || Math.abs(before.right - after.right) > 0.5
      return { moved }
    },
    restore,
    geometry,
    fieldOrder: (ref, text) => {
      const el = at(ref)
      const copy = document.createElement('span')
      const cs = getComputedStyle(el)
      copy.dir = el.getAttribute('dir') === 'auto' ? 'auto' : cs.direction
      copy.style.cssText = `position:fixed;top:0;left:0;white-space:pre;unicode-bidi:${cs.unicodeBidi === 'plaintext' ? 'plaintext' : 'isolate'};font:${cs.font}`
      copy.textContent = text
      document.body.append(copy)
      const b: Block = { el: copy, text, nodes: [{ node: copy.firstChild as Text, start: 0 }] }
      let reversed = false
      for (const m of text.matchAll(GROUPS)) {
        const first = charRect(b, m.index, m[1]!.length)
        const second = charRect(b, m.index + m[1]!.length + m[2]!.length, m[3]!.length)
        if (first && second && first.left > second.left) reversed = true
      }
      copy.remove()
      return reversed
    },
    layout: () => {
      const root = document.scrollingElement ?? document.documentElement
      const width = root.clientWidth
      const overflow = root.scrollWidth - width
      const hiddenX = [document.documentElement, document.body].some((e) => /hidden|clip/.test(getComputedStyle(e).overflowX))
      const contained = (el: Element): boolean => {
        for (let e = parentOf(el); e && e !== document.body && e !== document.documentElement; e = parentOf(e)) if (getComputedStyle(e).overflowX !== 'visible') return true
        return false
      }
      const culprits: Element[] = []
      if (overflow > 1 && !hiddenX) {
        const home = scrollX
        for (const el of walk(document.body)) {
          const r = el.getBoundingClientRect()
          if (r.width < 1 || r.height < 1) continue
          // Only the side the page can scroll to makes it wider.
          if ((dirOf(document.documentElement) === 'rtl' ? r.left + home < -1 : r.right + home > width + 1) && shown(el) && !contained(el)) culprits.push(el)
        }
      }
      // Innermost ones explain the width; their parents only follow.
      const inner = culprits.filter((e) => !culprits.some((o) => o !== e && e.contains(o)))
      const cut: { ref: number; text: string; hidden: number }[] = []
      const rtl = dirOf(document.documentElement) === 'rtl'
      for (const b of collect()) {
        if (contained(b.el) || getComputedStyle(b.el).overflowX !== 'visible') continue
        for (const l of lineBoxes(b)) {
          // In a right-to-left page nothing beyond the right edge can be scrolled to, and the reverse.
          const unreachableRight = hiddenX || rtl
          const unreachableLeft = hiddenX || !rtl
          const right = unreachableRight && l.left < width ? l.right + scrollX - width : 0
          const left = unreachableLeft && l.right > 0 ? -(l.left + scrollX) : 0
          const hidden = Math.max(right, left)
          if (hidden > 4) {
            cut.push({ ref: refOf(b.el), text: b.text.trim().slice(0, 120), hidden: Math.round(hidden) })
            break
          }
        }
      }
      return { overflow, culprits: inner.slice(0, 5).map(refOf), cut }
    },
    fonts: () => {
      const web: Record<string, string> = {}
      for (const f of document.fonts) {
        const name = f.family.replace(/^["']|["']$/g, '')
        if (web[name] !== 'loaded') web[name] = f.status
      }
      const seen = new Set<string>()
      const out: { ref: number; text: string; spaces: number; stack: string[]; web: Record<string, string> }[] = []
      for (const b of collect()) {
        // Letters and spaces only, so that every glyph the browser reports is an Arabic letter.
        if (!/^[\p{Script=Arabic}\p{M}\s]{4,}$/u.test(b.text) || !hasArabic(b.text)) continue
        const el = b.nodes[0]!.node.parentElement ?? b.el
        const family = getComputedStyle(el).fontFamily
        const key = `${family}|${getComputedStyle(el).fontWeight}`
        if (seen.has(key) || seen.size > 11) continue
        seen.add(key)
        out.push({ ref: refOf(el), text: b.text.trim().slice(0, 80), spaces: (el.textContent!.match(/\s/g) ?? []).length, stack: family.split(',').map((f) => f.trim().replace(/^["']|["']$/g, '')), web })
      }
      return out
    },
    document: () => {
      const wrongDir: Element[] = []
      const wrongLang: Element[] = []
      const words = { ar: 0, other: 0 }
      let arabic = 0
      for (const b of collect()) {
        for (const w of b.text.match(/\p{L}[\p{L}\p{M}]*/gu) ?? []) {
          if (ARABIC.test(w)) words.ar++
          else words.other++
        }
        if (dominant(b.text) !== 'rtl' || !hasArabic(b.text)) continue
        arabic++
        if (dirOf(b.el) === 'ltr' && !inField(b.el)) wrongDir.push(b.el)
        if (!/^(ar|fa|ur|ps|ckb|ug|sd|he|yi|dv|syr|arz|ary|apc|acm)\b/i.test(langOf(b.nodes[0]!.node.parentElement ?? b.el))) wrongLang.push(b.el)
      }
      const root = document.documentElement
      return { dir: getComputedStyle(root).direction, lang: root.lang, arabic, wrongDir: wrongDir.map(refOf), wrongLang: wrongLang.map(refOf), words }
    },
    fields: () => {
      const out: FieldInfo[] = []
      for (const el of walk()) {
        if (!takesText(el) || !shown(el)) continue
        const input = el as HTMLInputElement
        const type = el.matches('input') ? input.type : ''
        if (holds(el) === 'other' && (el as HTMLElement).tabIndex < 0) continue
        const g = (a: string): string => el.getAttribute(a) ?? ''
        out.push({
          ref: refOf(el), tag: el.localName, type, inputmode: g('inputmode'), autocomplete: g('autocomplete'), role: g('role'), name: g('name'), id: el.id,
          label: labelOf(el), placeholder: g('placeholder') || g('data-placeholder') || g('aria-placeholder'), near: nearText(el),
          multiline: el.matches('textarea') || g('aria-multiline') === 'true',
          holds: holds(el),
          disabled: input.disabled === true || g('aria-disabled') === 'true',
          readonly: input.readOnly === true || g('aria-readonly') === 'true',
          maxlength: input.maxLength > 0 ? input.maxLength : -1,
          value: readValue(el),
        })
      }
      return out
    },
    state: (ref) => {
      const el = at(ref)
      const form: Record<string, string> = {}
      const owner = (el as HTMLInputElement).form ?? el.closest('form')
      if (owner) for (const [k, v] of new FormData(owner)) if (typeof v === 'string' && !owner.querySelector(`input[type=password][name=${JSON.stringify(k)}]`)) form[k] = v
      const validity = (el as HTMLInputElement).validity as ValidityState | undefined
      return { value: readValue(el), invalid: el.getAttribute('aria-invalid') === 'true' || (validity ? !validity.valid && !validity.valueMissing : false), form }
    },
    focus: (ref) => {
      const el = at(ref) as HTMLElement
      if (!el.isConnected) return false
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
      el.focus()
      return active() === el
    },
    clear: (ref) => {
      const el = at(ref) as HTMLInputElement
      if (holds(el) === 'value') el.select()
      else if (holds(el) === 'text') {
        const r = document.createRange()
        r.selectNodeContents(el)
        const s = getSelection()
        s?.removeAllRanges()
        s?.addRange(r)
      }
    },
    caret: (ref, index) => {
      const el = at(ref) as HTMLInputElement
      if (holds(el) !== 'value') return false
      try {
        el.setSelectionRange(index, index)
        return el.selectionStart === index
      } catch {
        return false
      }
    },
    blur: (ref) => (at(ref) as HTMLElement).blur(),
    firePaste: (ref, text) => {
      const data = new DataTransfer()
      data.setData('text/plain', text)
      return at(ref).dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true, composed: true }))
    },
    composites: () => {
      const ITEMS: Record<string, string> = { tablist: '[role=tab]', menubar: '[role^=menuitem]', radiogroup: '[role=radio]', toolbar: 'button, [role=button]', grid: '[role=gridcell]', slider: '' }
      const out: CompositeInfo[] = []
      for (const el of walk()) {
        const role = el.getAttribute('role') ?? ''
        const items = ITEMS[role]
        if (items === undefined || el.matches('input') || !shown(el)) continue
        if (role === 'slider') {
          if (el.getAttribute('aria-orientation') !== 'vertical') out.push({ ref: refOf(el), role, dir: dirOf(el), items: [], selected: -1 })
          continue
        }
        if (el.getAttribute('aria-orientation') === 'vertical') continue
        const all = [...el.querySelectorAll(items)].filter((i) => shown(i) && !i.matches(':disabled, [aria-disabled=true], input'))
        const row = all.filter((i) => Math.abs(i.getBoundingClientRect().top - (all[0]?.getBoundingClientRect().top ?? 0)) < 4)
        if (row.length < 3) continue
        const sorted = row.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        out.push({ ref: refOf(el), role, dir: dirOf(el), items: sorted.map(refOf), selected: sorted.findIndex((i) => i.getAttribute('aria-selected') === 'true' || i.getAttribute('aria-checked') === 'true') })
      }
      return out
    },
    activeItem: (items) => {
      const a = active()
      const root = a?.getRootNode() as Document | ShadowRoot | undefined
      const virtual = a?.getAttribute('aria-activedescendant')
      const target = virtual ? root?.getElementById(virtual) : a
      return items.findIndex((i) => target && at(i).contains(target))
    },
    numeric: (ref, attribute) => Number(at(ref).getAttribute(attribute) ?? NaN),
    tabStop: () => {
      const el = active()
      if (!el || el === document.body) return null
      let row: Element | null = parentOf(el)
      while (row && !/flex|grid|table-row/.test(getComputedStyle(row).display)) row = parentOf(row)
      return { ref: refOf(el), row: row ? refOf(row) : -1, dir: dirOf(row ?? el), rect: toRect(el.getBoundingClientRect()) }
    },
    disclosures: () => {
      const out: { ref: number; label: string; field: boolean }[] = []
      for (const el of walk()) {
        if (!el.matches('button, [role=button], summary, [role=combobox]') || !shown(el) || (el as HTMLButtonElement).disabled) continue
        if (!el.matches('summary') && el.getAttribute('aria-expanded') !== 'false' && !el.hasAttribute('aria-haspopup')) continue
        if (el.matches('[type=submit]')) continue
        out.push({ ref: refOf(el), label: (labelOf(el) || el.textContent || '').replace(/\s+/g, ' ').trim(), field: takesText(el) })
      }
      return out
    },
    hiddenParts: () => {
      const fields: HiddenPart[] = []
      const dialogs: HiddenPart[] = []
      for (const el of walk()) {
        const field = takesText(el)
        if ((!field && !el.matches('dialog, [role=dialog], [role=alertdialog]')) || ignored(el) || shown(el)) continue
        const label = labelOf(el) || (field ? el.getAttribute('placeholder') || el.getAttribute('name') : el.querySelector('h1, h2, h3, h4, legend')?.textContent) || el.id
        ;(field ? fields : dialogs).push({ locator: locate(el), label: label.replace(/\s+/g, ' ').trim() })
      }
      return { fields, dialogs }
    },
    ignoredParts: () => [...walk()].filter((e) => e.matches(IGNORE)).length,
    quiet: (ms, max) =>
      new Promise((resolve) => {
        const roots = [document as Document | ShadowRoot, ...[...walk()].map((e) => e.shadowRoot).filter((r) => r !== null)]
        let timer = setTimeout(done, ms)
        const end = setTimeout(done, max)
        const o = new MutationObserver(() => {
          clearTimeout(timer)
          timer = setTimeout(done, ms)
        })
        for (const r of roots) o.observe(r, { subtree: true, childList: true, characterData: true, attributes: true })
        function done(): void {
          o.disconnect()
          clearTimeout(timer)
          clearTimeout(end)
          resolve()
        }
      }),
  }
  Object.defineProperty(window, '__hzp', { value: api, enumerable: false })
}
