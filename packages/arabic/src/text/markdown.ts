// Markdown blocks and their direction, incrementally. One engine serves `segmentMarkdownBlocks` (whole text) and
// `createStreamDirection` (chunks as they arrive), so the two can never disagree. Pure: no timers, no DOM.
import { dominantDir } from '../bidi-runs'
import { strongDirection, type DirectionStrategy, type TextDirection } from './direction'
import { invalidStrategy, streamEnded } from './errors'

export type BlockKind = 'paragraph' | 'heading' | 'list' | 'table' | 'code' | 'quote' | 'rule'
export type DirAttribute = 'rtl' | 'ltr' | 'auto'
/** What `dir` gets while a block has no strong character: a fixed value, or the direction of the block before it. */
export type DirectionFallback = 'previous' | 'auto' | 'rtl' | 'ltr'

export interface MarkdownSpan {
  /** [start, end) UTF-16 offsets in the text (for a stream: in everything pushed so far). */
  start: number
  end: number
  /** From the content; null when it has no strong character. */
  direction: TextDirection | null
  /** Ready for the `dir` attribute: the direction, or the fallback when there is none. */
  dir: DirAttribute
}

export interface MarkdownListItem extends MarkdownSpan {
  /** Columns of indentation before the marker; nested items have more. */
  indent: number
  /** '-', '*', '+', '1.', '2)' … */
  marker: string
}

export interface MarkdownBlock extends MarkdownSpan {
  kind: BlockKind
  /** Heading level 1–6. */
  level?: number
  /** Info string of a fenced code block ('ts', 'python'), '' when there is none. */
  lang?: string
  /** List items in order, nested ones included. Each has its own direction. */
  items?: MarkdownListItem[]
  /** Table rows without the delimiter row; rows[0] is the header. Each cell has its own direction. */
  rows?: MarkdownSpan[][]
}

export interface SegmentOptions {
  /**
   * 'first-strong' (default) gives each block the direction a stream would have latched for it.
   * 'dominant' lets the words of the block vote, which is better for text that is already complete and will not
   * be compared with a streamed rendering.
   */
  strategy?: DirectionStrategy
  /** Default 'previous'. */
  fallback?: DirectionFallback
}

// ---- direction latch -----------------------------------------------------------------------------------------

interface Latch {
  direction: TextDirection | null
  /** Length of the backtick run being read. */
  ticks: number
  /** Delimiter length of the open code span, 0 outside one. */
  open: number
  escape: boolean
  /** A Latin letter came first and `patience` says to wait before committing to LTR. */
  waiting: boolean
  tokens: number
  gap: boolean
  /** 'dominant' strategy: the text outside code spans, kept for the vote. */
  buf: string[] | null
}

function newLatch(collect: boolean): Latch {
  return { direction: null, ticks: 0, open: 0, escape: false, waiting: false, tokens: 0, gap: false, buf: collect ? [] : null }
}

function isBlank(cp: number): boolean {
  return cp === 0x20 || cp === 0x09 || cp === 0x0a || cp === 0x0d || cp === 0xa0 || cp === 0x3000
}

function feed(l: Latch, cp: number, patience: number): void {
  if (l.direction !== null) return
  if (cp === 0x60 && !l.escape) {
    l.ticks++
    return
  }
  if (l.ticks > 0) {
    if (l.open === 0) l.open = l.ticks
    else if (l.open === l.ticks) l.open = 0
    l.ticks = 0
  }
  const escaped = l.escape
  l.escape = false
  if (l.open > 0) return
  if (cp === 0x5c && !escaped) {
    l.escape = true
    return
  }
  if (l.buf) {
    l.buf.push(String.fromCodePoint(cp))
    return
  }
  const d = strongDirection(cp)
  if (!l.waiting) {
    if (d === 'rtl') l.direction = 'rtl'
    else if (d === 'ltr') {
      if (patience <= 0) l.direction = 'ltr'
      else {
        l.waiting = true
        l.tokens = 0
        l.gap = false
      }
    }
    return
  }
  if (d === 'rtl') {
    l.direction = 'rtl'
    l.waiting = false
    return
  }
  if (isBlank(cp)) {
    l.gap = true
    return
  }
  if (l.gap) {
    l.gap = false
    l.tokens++
    if (l.tokens > patience) {
      l.direction = 'ltr'
      l.waiting = false
    }
  }
}

/** A code span cannot cross an item or a cell. */
function resetSpan(l: Latch): void {
  l.ticks = 0
  l.open = 0
  l.escape = false
}

function settle(l: Latch): void {
  if (l.direction !== null) return
  if (l.buf) l.direction = dominantDir(l.buf.join(''))
  else if (l.waiting) l.direction = 'ltr'
  l.waiting = false
}

// ---- line classification -------------------------------------------------------------------------------------

/** `indent` is in columns (a tab is four); `first` is the index of the first character that is not a space or a tab. */
type LineType =
  | { t: 'blank'; indent: number; first: number }
  | { t: 'fence'; indent: number; first: number; char: string; len: number; info: string }
  | { t: 'heading'; indent: number; first: number; level: number; contentStart: number }
  | { t: 'quote'; indent: number; first: number; contentStart: number }
  | { t: 'item'; indent: number; first: number; marker: string; contentStart: number; ordered: boolean; num: number }
  | { t: 'row'; indent: number; first: number; contentStart: number }
  | { t: 'rule'; indent: number; first: number }
  | { t: 'text'; indent: number; first: number; contentStart: number }

function isSpaceOrTab(ch: string): boolean {
  return ch === ' ' || ch === '\t'
}

function skipSpaces(line: string, from: number): number {
  let i = from
  while (i < line.length && isSpaceOrTab(line.charAt(i))) i++
  return i
}

/**
 * The type of a line from what has arrived of it. Returns null while more characters could still change the
 * answer; any answer it gives for a prefix is the answer for the whole line. A line can only stay undecided while
 * it holds nothing but spaces, markers and digits, so no letter ever waits for a decision — except after a code
 * fence, whose info string is not text.
 */
function classify(line: string, complete: boolean): LineType | null {
  let i = 0
  let indent = 0
  while (i < line.length) {
    const c = line.charCodeAt(i)
    if (c === 0x20) indent++
    else if (c === 0x09) indent += 4
    else break
    i++
  }
  if (i === line.length) return complete ? { t: 'blank', indent, first: i } : null
  const c = line.charAt(i)
  const rest = line.slice(i)
  const first = i
  const text: LineType = { t: 'text', indent, first, contentStart: i }

  if (c === '`' || c === '~') {
    let run = 1
    while (rest.charAt(run) === c) run++
    if (run >= 3) {
      if (!complete) return null
      // A backtick fence cannot have a backtick in its info string: that line is inline code.
      if (c === '`' && rest.indexOf('`', run) >= 0) return text
      return { t: 'fence', indent, first, char: c, len: run, info: rest.slice(run).trim() }
    }
    if (run === rest.length && !complete) return null
    return text
  }
  if (c === '#') {
    let run = 1
    while (rest.charAt(run) === '#') run++
    if (run > 6) return text
    if (run === rest.length) return complete ? { t: 'heading', indent, first, level: run, contentStart: line.length } : null
    return isSpaceOrTab(rest.charAt(run)) ? { t: 'heading', indent, first, level: run, contentStart: skipSpaces(line, i + run) } : text
  }
  if (c === '>') {
    let j = i + 1
    while (j < line.length && (line.charAt(j) === '>' || isSpaceOrTab(line.charAt(j)))) j++
    return { t: 'quote', indent, first, contentStart: j }
  }
  if (c === '|') return { t: 'row', indent, first, contentStart: i + 1 }
  if (c === '+') {
    if (rest.length === 1) return complete ? { t: 'item', indent, first, marker: c, contentStart: line.length, ordered: false, num: 0 } : null
    return isSpaceOrTab(rest.charAt(1)) ? { t: 'item', indent, first, marker: c, contentStart: skipSpaces(line, i + 1), ordered: false, num: 0 } : text
  }
  if (c === '-' || c === '*' || c === '_') {
    let markers = 0
    let only = true
    for (let k = 0; k < rest.length; k++) {
      const ch = rest.charAt(k)
      if (ch === c) markers++
      else if (!isSpaceOrTab(ch)) {
        only = false
        break
      }
    }
    const itemLike = c !== '_' && (rest.length === 1 || isSpaceOrTab(rest.charAt(1)))
    if (only) {
      if (!complete) return null
      if (markers >= 3) return { t: 'rule', indent, first }
      return itemLike ? { t: 'item', indent, first, marker: c, contentStart: skipSpaces(line, i + 1), ordered: false, num: 0 } : text
    }
    return itemLike ? { t: 'item', indent, first, marker: c, contentStart: skipSpaces(line, i + 1), ordered: false, num: 0 } : text
  }
  if (c >= '0' && c <= '9') {
    let run = 1
    while (run < rest.length && rest.charAt(run) >= '0' && rest.charAt(run) <= '9') run++
    if (run > 9) return text
    if (run === rest.length) return complete ? text : null
    const delimiter = rest.charAt(run)
    if (delimiter !== '.' && delimiter !== ')') return text
    const item: LineType = { t: 'item', indent, first, marker: rest.slice(0, run + 1), contentStart: skipSpaces(line, i + run + 1), ordered: true, num: Number(rest.slice(0, run)) }
    if (run + 1 === rest.length) return complete ? item : null
    return isSpaceOrTab(rest.charAt(run + 1)) ? item : text
  }
  return text
}

// ---- engine --------------------------------------------------------------------------------------------------

interface ISpan {
  start: number
  end: number
  latch: Latch
}

interface IItem extends ISpan {
  indent: number
  marker: string
}

interface ICell extends ISpan {
  hasContent: boolean
}

interface IRow {
  cells: ICell[]
  /** Every character so far could belong to a delimiter row (`|---|:-:|`). */
  delimiterLike: boolean
  sawDash: boolean
}

interface IBlock extends ISpan {
  kind: BlockKind
  closed: boolean
  level?: number
  lang?: string
  items?: IItem[]
  rows?: IRow[]
  /** Top-level fenced code: the fence that closes it. */
  fence?: { char: string; len: number }
  /** A fenced code block inside a list item. */
  itemFence?: { char: string; len: number } | null
  /** Marker family and indentation of the list's first item: another family at that level is another list. */
  listKey?: string
  listIndent?: number
  /** A blank line was seen inside the list; the next line decides whether the list goes on. */
  pendingBlank?: boolean
  /** Table: the open cell of the current row, and its escape state. */
  cell?: ICell | null
  rowEscape?: boolean
}

class Engine {
  blocks: IBlock[] = []
  current: IBlock | null = null
  /** Offset of the next character to arrive. */
  offset = 0
  line = ''
  lineStart = 0
  lineType: LineType | null = null
  /** Units of `line` already given to the latches. */
  scanned = 0
  /** What the current line feeds: a table row, or these latches. */
  targets: Latch[] = []
  rowLine = false
  skipLine = false
  /** A high surrogate held back until its pair arrives. */
  carry = ''
  /** The last chunk ended with CR: a following LF belongs to it. */
  afterCR = false
  finished = false

  readonly patience: number
  /** 'dominant' strategy: keep the text of every span for the vote. */
  readonly collect: boolean

  constructor(patience: number, collect: boolean) {
    this.patience = patience
    this.collect = collect
  }

  push(chunk: string): void {
    let text = this.carry + chunk
    this.carry = ''
    if (text === '') return
    const last = text.charCodeAt(text.length - 1)
    if (last >= 0xd800 && last <= 0xdbff) {
      this.carry = text.charAt(text.length - 1)
      text = text.slice(0, -1)
    }
    let from = 0
    if (this.afterCR && text.length > 0) {
      this.afterCR = false
      if (text.charCodeAt(0) === 0x0a) {
        from = 1
        this.offset++
        this.lineStart = this.offset
      }
    }
    for (let i = from; i < text.length; i++) {
      const c = text.charCodeAt(i)
      if (c !== 0x0a && c !== 0x0d) continue
      if (i > from) this.append(text.slice(from, i))
      let width = 1
      if (c === 0x0d) {
        if (i + 1 < text.length) {
          if (text.charCodeAt(i + 1) === 0x0a) width = 2
        } else this.afterCR = true
      }
      this.endLine(width)
      i += width - 1
      from = i + 1
    }
    if (from < text.length) this.append(text.slice(from))
  }

  finish(): void {
    if (this.finished) return
    if (this.carry) {
      const lone = this.carry
      this.carry = ''
      this.append(lone)
    }
    if (this.line !== '' || this.lineType !== null) this.endLine(0)
    this.close()
    this.finished = true
  }

  private append(part: string): void {
    this.line += part
    this.offset += part.length
    const b = this.current
    // Inside fenced code nothing is decided before the line ends: it is code, or the closing fence.
    if (b && ((b.kind === 'code' && !b.closed) || (b.kind === 'list' && b.itemFence))) return
    if (this.lineType === null) {
      const type = classify(this.line, false)
      if (type === null) return
      this.lineType = type
      this.startLine(type)
    }
    this.scan()
  }

  private endLine(width: number): void {
    const b = this.current
    const lineEnd = this.lineStart + this.line.length
    if (b && b.kind === 'code' && !b.closed && b.fence) {
      b.end = lineEnd
      if (closesFence(this.line, b.fence)) this.close()
    } else if (b && b.kind === 'list' && b.itemFence) {
      b.end = lineEnd
      const item = b.items?.[b.items.length - 1]
      if (item) item.end = lineEnd
      if (closesFence(this.line, b.itemFence)) b.itemFence = null
    } else {
      if (this.lineType === null) {
        const type = classify(this.line, true) as LineType
        this.lineType = type
        this.startLine(type)
      }
      this.scan()
      this.finishLine(this.lineType)
    }
    this.offset += width
    this.line = ''
    this.lineStart = this.offset
    this.lineType = null
    this.scanned = 0
    this.targets = []
    this.rowLine = false
    this.skipLine = false
  }

  private open(kind: BlockKind, start: number): IBlock {
    this.close()
    const block: IBlock = { kind, start, end: start, latch: newLatch(this.collect), closed: false }
    this.blocks.push(block)
    this.current = block
    return block
  }

  private close(): void {
    const b = this.current
    if (!b) return
    this.closeCell(b)
    if (b.items) for (const item of b.items) settle(item.latch)
    if (b.rows) for (const row of b.rows) for (const cell of row.cells) settle(cell.latch)
    settle(b.latch)
    b.closed = true
    this.current = null
  }

  /** Decides what a line does to the block structure, and what its characters feed. */
  private startLine(typeIn: LineType): void {
    let type = typeIn
    let b = this.current
    const at = this.lineStart
    this.scanned = 0
    this.targets = []
    this.rowLine = false
    this.skipLine = false

    if (type.t === 'blank') {
      this.skipLine = true
      return
    }
    if (b && b.kind === 'list') {
      const items = b.items as IItem[]
      if (type.t !== 'item') {
        const continues = type.indent >= 2 || (type.t === 'text' && !b.pendingBlank)
        if (continues) {
          b.pendingBlank = false
          if (type.t === 'fence') {
            this.skipLine = true
            return
          }
          const item = items[items.length - 1] as IItem
          this.targets = [item.latch, b.latch]
          this.scanned = type.t === 'text' ? type.contentStart : 0
          return
        }
        this.close()
        b = null
      }
    }
    // Only «1.» may interrupt a paragraph: «1986. كانت سنة» in the middle of one is text.
    if (type.t === 'item' && type.ordered && type.num !== 1 && b && b.kind === 'paragraph') type = { t: 'text', indent: type.indent, first: type.first, contentStart: type.first }

    switch (type.t) {
      case 'text': {
        if (!b || (b.kind !== 'paragraph' && b.kind !== 'quote')) b = this.open('paragraph', at + type.contentStart)
        this.targets = [b.latch]
        this.scanned = type.contentStart
        break
      }
      case 'heading': {
        b = this.open('heading', at + type.first)
        b.level = type.level
        this.targets = [b.latch]
        this.scanned = type.contentStart
        break
      }
      case 'quote': {
        if (!b || b.kind !== 'quote') b = this.open('quote', at + type.first)
        this.targets = [b.latch]
        this.scanned = type.contentStart
        break
      }
      case 'item': {
        // A top-level item with another kind of marker («1.» after «-», «*» after «-») starts a new list.
        const listKey = type.ordered ? type.marker.charAt(type.marker.length - 1) : type.marker
        if (b && b.kind === 'list' && type.indent <= (b.listIndent ?? 0) + 1 && b.listKey !== listKey) b = null
        if (!b || b.kind !== 'list') {
          b = this.open('list', at + type.first)
          b.items = []
          b.itemFence = null
          b.listKey = listKey
          b.listIndent = type.indent
        }
        b.pendingBlank = false
        const items = b.items as IItem[]
        const previous = items[items.length - 1]
        if (previous) settle(previous.latch)
        resetSpan(b.latch)
        const item: IItem = { start: at + type.first, end: at + type.first + type.marker.length, latch: newLatch(this.collect), indent: type.indent, marker: type.marker }
        items.push(item)
        this.targets = [item.latch, b.latch]
        this.scanned = type.contentStart
        break
      }
      case 'row': {
        if (!b || b.kind !== 'table') {
          b = this.open('table', at + type.contentStart - 1)
          b.rows = []
        }
        const rows = b.rows as IRow[]
        rows.push({ cells: [], delimiterLike: rows.length === 1, sawDash: false })
        b.cell = null
        b.rowEscape = false
        this.rowLine = true
        this.scanned = type.contentStart
        break
      }
      case 'rule': {
        const rule = this.open('rule', at + type.first)
        rule.end = at + this.line.length
        this.close()
        this.skipLine = true
        break
      }
      case 'fence': {
        const code = this.open('code', at + type.first)
        code.fence = { char: type.char, len: type.len }
        code.lang = type.info.split(/\s+/u)[0] ?? ''
        code.latch.direction = 'ltr'
        code.end = at + this.line.length
        this.skipLine = true
        break
      }
    }
  }

  /** Gives the unread part of the current line to what it feeds. */
  private scan(): void {
    const line = this.line
    const b = this.current
    if (this.skipLine || !b || this.lineType === null) {
      this.scanned = line.length
      return
    }
    const from = this.scanned
    const to = line.length
    if (to <= from) {
      if (to > 0) this.touch(b, to)
      return
    }
    if (this.rowLine) this.scanRow(b, from, to)
    else {
      const targets = this.targets
      let live = false
      for (const t of targets) if (t.direction === null) live = true
      if (live) {
        for (let i = from; i < to; i++) {
          let cp = line.charCodeAt(i)
          if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < to) {
            cp = line.codePointAt(i) as number
            if (cp > 0xffff) i++
          }
          for (const t of targets) feed(t, cp, this.patience)
        }
      }
    }
    this.scanned = to
    this.touch(b, to)
  }

  /** Extends the block (and its last item) to the end of what has arrived of the line. */
  private touch(b: IBlock, lineLength: number): void {
    const end = this.lineStart + lineLength
    if (end > b.end) b.end = end
    if (b.kind === 'list' && b.items) {
      const item = b.items[b.items.length - 1]
      if (item && end > item.end) item.end = end
    }
  }

  private scanRow(b: IBlock, from: number, to: number): void {
    const line = this.line
    const rows = b.rows as IRow[]
    const row = rows[rows.length - 1] as IRow
    for (let i = from; i < to; i++) {
      let cp = line.charCodeAt(i)
      const at = this.lineStart + i
      let width = 1
      if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < to) {
        cp = line.codePointAt(i) as number
        if (cp > 0xffff) width = 2
      }
      if (cp === 0x7c && !b.rowEscape) {
        if (b.cell) this.closeCell(b)
        else row.cells.push({ start: at, end: at, latch: newLatch(this.collect), hasContent: false })
        const closed = row.cells[row.cells.length - 1]
        if (closed) settle(closed.latch)
        b.cell = null
        resetSpan(b.latch)
        feed(b.latch, 0x20, this.patience)
        continue
      }
      b.rowEscape = cp === 0x5c && !b.rowEscape
      if (row.delimiterLike) {
        if (cp === 0x2d) row.sawDash = true
        else if (cp !== 0x3a && cp !== 0x20 && cp !== 0x09) row.delimiterLike = false
      }
      if (!b.cell) {
        b.cell = { start: at, end: at, latch: newLatch(this.collect), hasContent: false }
        row.cells.push(b.cell)
      }
      const cell = b.cell
      if (cp !== 0x20 && cp !== 0x09) {
        if (!cell.hasContent) {
          cell.start = at
          cell.hasContent = true
        }
        cell.end = at + width
      }
      feed(cell.latch, cp, this.patience)
      feed(b.latch, cp, this.patience)
      i += width - 1
    }
  }

  private closeCell(b: IBlock): void {
    if (b.cell) {
      settle(b.cell.latch)
      b.cell = null
    }
  }

  private finishLine(type: LineType): void {
    const b = this.current
    if (type.t === 'blank') {
      if (!b) return
      if (b.kind === 'list') b.pendingBlank = true
      else this.close()
      return
    }
    if (!b) return
    if (b.kind === 'table' && this.rowLine) {
      const rows = b.rows as IRow[]
      const row = rows[rows.length - 1] as IRow
      // Whatever follows the last pipe and is only spaces is not a cell.
      const lastCell = row.cells[row.cells.length - 1]
      if (lastCell && !lastCell.hasContent && b.cell === lastCell) row.cells.pop()
      this.closeCell(b)
      if (row.delimiterLike && row.sawDash) rows.pop()
      resetSpan(b.latch)
      feed(b.latch, 0x0a, this.patience)
      return
    }
    if (b.kind === 'heading') {
      this.close()
      return
    }
    if (b.kind === 'list' && type.t === 'fence') {
      b.itemFence = { char: type.char, len: type.len }
      this.touch(b, this.line.length)
      return
    }
    if (b.kind === 'list' && type.t === 'item') {
      // «- ```sh»: the item opens with a fenced block. What follows is code until the fence closes.
      const opening = classify(this.line.slice(type.contentStart), true)
      if (opening && opening.t === 'fence') {
        b.itemFence = { char: opening.char, len: opening.len }
        for (const t of this.targets) resetSpan(t)
        return
      }
    }
    // A line break separates words.
    for (const t of this.targets) feed(t, 0x0a, this.patience)
  }
}

function closesFence(line: string, fence: { char: string; len: number }): boolean {
  const trimmed = line.trim()
  if (trimmed.length < fence.len) return false
  for (let i = 0; i < trimmed.length; i++) if (trimmed.charAt(i) !== fence.char) return false
  return true
}

// ---- public views --------------------------------------------------------------------------------------------

function previousDirection(blocks: readonly IBlock[], index: number): DirAttribute {
  for (let k = index - 1; k >= 0; k--) {
    const b = blocks[k] as IBlock
    if (b.kind !== 'code' && b.latch.direction !== null) return b.latch.direction
  }
  return 'auto'
}

function viewBlocks(engine: Engine, fallback: DirectionFallback): MarkdownBlock[] {
  const out: MarkdownBlock[] = []
  const blocks = engine.blocks
  for (let k = 0; k < blocks.length; k++) {
    const b = blocks[k] as IBlock
    const direction = b.latch.direction
    const dir: DirAttribute = direction ?? (fallback === 'previous' ? previousDirection(blocks, k) : fallback)
    const block: MarkdownBlock = { kind: b.kind, start: b.start, end: b.end, direction, dir }
    if (b.level !== undefined) block.level = b.level
    if (b.lang !== undefined) block.lang = b.lang
    if (b.items) block.items = b.items.map((item) => ({ start: item.start, end: item.end, direction: item.latch.direction, dir: item.latch.direction ?? dir, indent: item.indent, marker: item.marker }))
    if (b.rows) {
      const rows: MarkdownSpan[][] = []
      for (let r = 0; r < b.rows.length; r++) {
        const row = b.rows[r] as IRow
        const open = !b.closed && r === b.rows.length - 1
        // While the second row could still be the delimiter row it is not shown.
        if (open && row.delimiterLike) continue
        const cells: MarkdownSpan[] = []
        for (const cell of row.cells) {
          if (open && cell === b.cell && !cell.hasContent) continue
          cells.push({ start: cell.start, end: cell.end, direction: cell.latch.direction, dir: cell.latch.direction ?? dir })
        }
        rows.push(cells)
      }
      block.rows = rows
    }
    out.push(block)
  }
  return out
}

/**
 * Splits Markdown into its top-level blocks and gives each one a direction from its own content, so a renderer
 * can set `dir` per block, per list item and per table cell. Fenced code is always LTR; inline code, list
 * markers and numbers do not count toward a direction.
 *
 * Recognised: paragraphs, ATX headings (#), fenced code (``` and ~~~, also inside a list item), bullet and
 * ordered lists, pipe tables, block quotes, thematic breaks. Setext headings, indented code and HTML blocks are
 * read as paragraphs.
 */
export function segmentMarkdownBlocks(text: string, options: SegmentOptions = {}): MarkdownBlock[] {
  const strategy = options.strategy ?? 'first-strong'
  if (strategy !== 'first-strong' && strategy !== 'dominant') throw invalidStrategy('segmentMarkdownBlocks', strategy)
  const engine = new Engine(0, strategy === 'dominant')
  engine.push(text)
  engine.finish()
  return viewBlocks(engine, options.fallback ?? 'previous')
}

export type StreamedDirection = TextDirection | 'undetermined'

export interface StreamSpan {
  start: number
  end: number
  /** 'undetermined' until a strong character arrives; after that it never changes. */
  direction: StreamedDirection
  dir: DirAttribute
}

export interface StreamListItem extends StreamSpan {
  indent: number
  marker: string
}

export interface StreamBlock extends StreamSpan {
  /** Position in the message; stable once the block exists. */
  index: number
  kind: BlockKind
  /** False while more text may still be added to the block. */
  closed: boolean
  level?: number
  lang?: string
  items?: StreamListItem[]
  rows?: StreamSpan[][]
}

export interface StreamDirectionState {
  /** Direction of the block being written. */
  direction: StreamedDirection
  /** Ready for the `dir` attribute of that block. */
  dir: DirAttribute
  /** Index of that block, -1 before the first one. */
  index: number
  kind: BlockKind | null
}

export interface StreamDirectionOptions {
  /**
   * How many further words to wait for when a block opens with a Latin word, before committing to LTR. An Arabic
   * letter arriving in that window makes the block RTL. Default 0: the first strong character decides, exactly
   * like `dir="auto"`. A value of 2 or 3 suits Arabic products, where a paragraph often opens with a Latin term
   * («API هي واجهة…»); the cost is that an English paragraph stays undetermined for its first words.
   */
  patience?: number
  /** What `dir` is while a block is undetermined. Default 'previous': the direction of the block before it. */
  fallback?: DirectionFallback
}

export interface StreamDirection {
  /** Feed the next piece of the message. Chunks may split anywhere, also inside a surrogate pair or a marker. */
  push(chunk: string): StreamDirectionState
  /** The message is complete: closes the last block. */
  end(): StreamDirectionState
  /** Forget everything and start a new message. */
  reset(): void
  /** Direction of the block being written. */
  readonly direction: StreamedDirection
  readonly dir: DirAttribute
  /** Every block so far, with items and cells. Built on each access: read it once per render. */
  readonly blocks: StreamBlock[]
  readonly ended: boolean
}

/**
 * Direction for text that arrives in pieces, as from a language model. Each block (paragraph, heading, list item,
 * table cell) is 'undetermined' until its first strong character arrives and then keeps that direction for good,
 * so a paragraph never jumps to the other side while it is being written.
 */
export function createStreamDirection(options: StreamDirectionOptions = {}): StreamDirection {
  const patience = Math.max(0, Math.floor(options.patience ?? 0))
  const fallback = options.fallback ?? 'previous'
  let engine = new Engine(patience, false)

  const state = (): StreamDirectionState => {
    const blocks = engine.blocks
    const index = blocks.length - 1
    const b = blocks[index]
    if (!b) return { direction: 'undetermined', dir: fallback === 'previous' ? 'auto' : fallback, index: -1, kind: null }
    const direction = b.latch.direction
    return { direction: direction ?? 'undetermined', dir: direction ?? (fallback === 'previous' ? previousDirection(blocks, index) : fallback), index, kind: b.kind }
  }

  return {
    push(chunk) {
      if (engine.finished) throw streamEnded()
      engine.push(chunk)
      return state()
    },
    end() {
      engine.finish()
      return state()
    },
    reset() {
      engine = new Engine(patience, false)
    },
    get direction() {
      return state().direction
    },
    get dir() {
      return state().dir
    },
    get blocks() {
      const live = engine.blocks
      return viewBlocks(engine, fallback).map((b, index): StreamBlock => {
        const span = (s: MarkdownSpan): StreamSpan => ({ start: s.start, end: s.end, direction: s.direction ?? 'undetermined', dir: s.dir })
        const block: StreamBlock = { ...span(b), index, kind: b.kind, closed: (live[index] as IBlock).closed }
        if (b.level !== undefined) block.level = b.level
        if (b.lang !== undefined) block.lang = b.lang
        if (b.items) block.items = b.items.map((item) => ({ ...span(item), indent: item.indent, marker: item.marker }))
        if (b.rows) block.rows = b.rows.map((row) => row.map(span))
        return block
      })
    },
    get ended() {
      return engine.finished
    },
  }
}
