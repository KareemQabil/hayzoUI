/**
 * What has arrived of a message → blocks, each with its direction. Pure. The splitting and the direction are
 * `createStreamDirection` from @hayzo/arabic/text; this keeps one detector per message and hands out only what the
 * renderer needs. The answer depends on the text alone, never on how it was cut, so reading the same text again (a
 * render React threw away, a remount) changes nothing.
 */
import { createStreamDirection, type BlockKind, type StreamBlock, type StreamDirection, type TextDirection } from '@hayzo/arabic/text'

export type MessageFormat = 'markdown' | 'plain'
export type CellAlign = 'start' | 'center' | 'end' | undefined

export interface MessageItem {
  text: string
  marker: string
  indent: number
  dir: TextDirection | undefined
  /** Its direction is not known yet: nothing of it is drawn. */
  pending: boolean
}
export interface MessageCell {
  text: string
  dir: TextDirection | undefined
}
export interface MessageBlock {
  kind: BlockKind | 'line'
  source: string
  /** Undefined: there is no letter in it, so it inherits the interface's direction. */
  dir: TextDirection | undefined
  closed: boolean
  pending: boolean
  level?: number
  lang?: string
  items?: MessageItem[]
  rows?: MessageCell[][]
  aligns?: CellAlign[]
}

const direction = (dir: string): TextDirection | undefined => (dir === 'rtl' || dir === 'ltr' ? dir : undefined)

function tableAligns(text: string, block: StreamBlock): CellAlign[] {
  const line = text.slice(block.start, block.end).split(/\r\n?|\n/)[1]
  if (line === undefined || !/^\s*\|?[\s:|-]*-[\s:|-]*$/.test(line)) return []
  return line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => {
    const mark = cell.trim()
    // «:---» is written "left" and meant "where reading starts": models put it in Arabic tables too.
    if (/^:-*:$/.test(mark)) return 'center'
    return mark.endsWith(':') ? 'end' : mark.startsWith(':') ? 'start' : undefined
  })
}

/** The lines after the first one without the indentation that puts them inside the item. */
const dedent = (text: string, columns: number): string => (text.includes('\n') ? text.replace(new RegExp(`\\n[ \\t]{1,${columns}}`, 'g'), '\n') : text)

function toMessageBlock(text: string, block: StreamBlock): MessageBlock {
  const open = !block.closed
  const unknown = block.direction === 'undetermined'
  const out: MessageBlock = { kind: block.kind, source: text.slice(block.start, block.end), dir: direction(block.dir), closed: block.closed, pending: open && unknown }
  if (block.level !== undefined) out.level = block.level
  if (block.lang !== undefined) out.lang = block.lang
  // The fence may be indented («1.» holds four spaces), and its lines carry the same indentation.
  if (block.kind === 'code') out.source = `${/[ \t]*$/.exec(text.slice(0, block.start))![0]}${out.source}`
  if (block.items) {
    out.items = block.items.map((item, i, all) => ({
      text: dedent(text.slice(item.start + item.marker.length, item.end).replace(/^[ \t]+/, ''), item.indent + item.marker.length + 1),
      marker: item.marker,
      indent: item.indent,
      dir: direction(item.dir),
      pending: open && i === all.length - 1 && item.direction === 'undetermined',
    }))
  }
  if (block.rows) {
    out.aligns = tableAligns(text, block)
    out.rows = block.rows.map((row, r, rows) =>
      row.map((cell, c) => {
        // The cell being written, before its first letter: «25» may turn out to be «25 MB».
        const held = open && r === rows.length - 1 && c === row.length - 1 && cell.direction === 'undetermined' && !/[|\n]/.test(text.slice(cell.end))
        return { text: held ? '' : text.slice(cell.start, cell.end).replace(/\\\|/g, '|'), dir: direction(cell.dir) }
      }),
    )
  }
  return out
}

/** Every line on its own, as it was typed: what a person writes in a chat is not Markdown. */
class PlainLines {
  readonly blocks: MessageBlock[] = []
  private detector: StreamDirection
  private line = ''

  constructor(private readonly patience: number) {
    this.detector = createStreamDirection({ patience })
  }

  push(chunk: string): void {
    const parts = chunk.split('\n')
    parts.forEach((part, i) => {
      this.line += part
      this.detector.push(part)
      if (i < parts.length - 1) this.end()
    })
  }
  end(): void {
    this.detector.end()
    this.blocks.push(this.view(true))
    this.line = ''
    this.detector = createStreamDirection({ patience: this.patience })
  }
  view(closed: boolean): MessageBlock {
    const own = direction(this.detector.direction)
    return { kind: 'line', source: this.line.replace(/\r$/, '').replace(/[\ud800-\udbff]$/, ''), dir: own ?? this.blocks.at(-1)?.dir, closed, pending: !closed && own === undefined }
  }
  get open(): boolean {
    return this.line !== ''
  }
}

export class MessageModel {
  private text = ''
  private ended = false
  private detector!: StreamDirection
  private lines!: PlainLines
  private blocks: MessageBlock[] = []

  constructor(
    readonly format: MessageFormat,
    readonly patience: number,
  ) {
    this.restart()
  }

  private restart(): void {
    this.text = ''
    this.ended = false
    this.detector = createStreamDirection({ patience: this.patience })
    this.lines = new PlainLines(this.patience)
    this.blocks = []
  }

  /** The blocks of `text`. Of a longer version of the last text, only what was added is parsed. */
  read(text: string, ended: boolean): readonly MessageBlock[] {
    if (text === this.text && ended === this.ended) return this.blocks
    if (this.ended || !text.startsWith(this.text)) this.restart()
    const chunk = text.slice(this.text.length)
    this.text = text
    this.ended = ended
    if (this.format === 'plain') {
      this.lines.push(chunk)
      if (ended && this.lines.open) this.lines.end()
      this.blocks = this.lines.open ? [...this.lines.blocks, this.lines.view(false)] : [...this.lines.blocks]
    } else {
      this.detector.push(chunk)
      if (ended) this.detector.end()
      // A closed block never changes again.
      const before = this.blocks
      this.blocks = this.detector.blocks.map((block, i) => (before[i]?.closed ? before[i]! : toMessageBlock(text, block)))
    }
    return this.blocks
  }
}

/**
 * How many Latin words may open an Arabic paragraph («React Query هي مكتبة…») before it is taken for an English one.
 * Nothing of the paragraph is drawn in the meantime, so it never starts on one side and jumps to the other.
 */
export const DEFAULT_PATIENCE = 3
