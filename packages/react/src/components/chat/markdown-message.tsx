/**
 * MarkdownMessage — molecule.markdown-message@0.1.0. Contract: ./contract.ts. What a language model wrote, drawn with
 * a small fixed set of elements.
 *
 *   <MarkdownMessage text={answer} />
 *
 * Blocks and their direction come from message-model.ts, the text inside them from inline.ts. No HTML from the text
 * reaches the page, no image is fetched, and only http, https, mailto and tel links are links.
 */
import { createContext, memo, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import type { DisplayNumerals } from '@hayzo/arabic'
import { sanitizeForDisplay, scanBidiControls, scanInvisibles } from '@hayzo/arabic/security'
import type { TextDirection } from '@hayzo/arabic/text'
import { displayNumerals, pickLabels } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/chat/chat.css'
import { CopyButton } from './copy-button'
import { inlineNodes, isolateInline, plainInline, safeHref, type InlineNode, type ResolveHref } from './inline'
import { CHAT_LABELS, type ChatLabels } from './labels'
import { DEFAULT_PATIENCE, MessageModel, type MessageBlock, type MessageFormat, type MessageItem } from './message-model'

export interface ContentOptions {
  /** Level of the heading a `#` becomes; `##` is one below it. Default 3, so a message never outranks the page. */
  headingLevel?: 2 | 3 | 4 | 5 | 6
  /** Decides where a link points: return the address, or null for text only. Default: http, https, mailto and tel. */
  resolveHref?: ResolveHref
  labels?: Partial<ChatLabels>
}

interface Rendering {
  labels: ChatLabels
  numerals: DisplayNumerals
  headingLevel: number
  resolveHref: ResolveHref
}
const RenderingContext = createContext<Rendering | null>(null)
const useRendering = () => useContext(RenderingContext)!

// ---- text inside a block -------------------------------------------------------------------------------------

function draw(nodes: readonly InlineNode[], labels: ChatLabels): ReactNode[] {
  return nodes.map((node, i) => {
    switch (node.t) {
      case 'text':
        return node.v
      case 'br':
        return <br key={i} />
      case 'code':
        return <code key={i} dir="ltr" data-slot="inline-code">{node.v}</code>
      case 'bdi':
        // A date, a range or a phone number is one value: it does not break at its hyphens and spaces.
        return <bdi key={i} dir={node.dir} data-slot={/\p{L}/u.test(plainInline(node.c)) ? undefined : 'number'}>{draw(node.c, labels)}</bdi>
      case 'link': {
        const web = /^https?:/i.test(node.href)
        return (
          <a key={i} data-slot="link" href={node.href} {...(web ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}>
            {draw(node.c, labels)}
            {node.host === null ? null : <span dir="ltr" data-slot="link-host"> ({node.host})</span>}
            {web ? <VisuallyHidden> ({labels.newTab})</VisuallyHidden> : null}
          </a>
        )
      }
      default: {
        const Element = node.t
        return <Element key={i}>{draw(node.c, labels)}</Element>
      }
    }
  })
}

const Pending = () => <span data-slot="pending" aria-hidden="true" />
const Caret = () => <span data-slot="caret" aria-hidden="true" />

function Inline({ text, dir, open, caret }: { text: string; dir: TextDirection | undefined; open: boolean; caret: boolean }) {
  const { labels, resolveHref } = useRendering()
  const nodes = useMemo(() => isolateInline(inlineNodes(text.trimEnd(), { open, resolveHref }), dir ?? 'rtl'), [text, dir, open, resolveHref])
  return (
    <>
      {draw(nodes, labels)}
      {caret ? <Caret /> : null}
    </>
  )
}

const MARKS = /[\u064b-\u065f\u0670]/g
const LETTERS = /[\u0621-\u063a\u0641-\u064a\u0671-\u06d3]/g
/**
 * Vocalised text needs taller lines. Decided from the first six letters, so the lines of a long paragraph do not move
 * apart while it is being written.
 */
function vocalised(text: string, closed: boolean): 'full' | undefined {
  const letters = [...text.slice(0, 200).matchAll(LETTERS)]
  if (letters.length < 7 && !closed) return undefined
  const head = letters.length < 7 ? text : text.slice(0, letters[6]!.index)
  const marks = head.match(MARKS)?.length ?? 0
  return marks > 0 && marks * 2 >= Math.min(letters.length, 6) ? 'full' : undefined
}

// ---- code and tables: wider than the message, so they scroll --------------------------------------------------

/** A focus stop only when there is something to scroll to: a keyboard has no other way to reach it. */
function Scroller({ slot, label, dir, children }: { slot: string; label: string; dir: TextDirection | undefined; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(false)
  useLayoutEffect(() => {
    const element = ref.current!
    const measure = () => setWide(element.scrollWidth > element.clientWidth + 1)
    measure()
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} dir={dir} data-slot={slot} {...(wide ? { tabIndex: 0, role: 'group', 'aria-label': label } : {})}>
      {children}
    </div>
  )
}

/** The lines between the fences. An open block has only whole lines in it, so a closing fence is never shown. */
function codeOf(block: MessageBlock): string {
  const lines = block.source.split(/\r\n?|\n/)
  const fence = /^\s*(`{3,}|~{3,})/.exec(lines[0]!)?.[1] ?? '```'
  const indent = /^\s*/.exec(lines[0]!)![0].length
  const body = lines.slice(1)
  const last = body[body.length - 1]?.trim() ?? ''
  if (block.closed && last.length >= fence.length && last === fence.charAt(0).repeat(last.length)) body.pop()
  return body.map((line) => (indent > 0 ? line.replace(new RegExp(`^[ \\t]{1,${indent}}`), '') : line)).join('\n')
}

function CodeBlock({ block, caret }: { block: MessageBlock; caret: boolean }) {
  const { labels } = useRendering()
  const code = codeOf(block)
  // Characters that reorder code on the screen are shown as what they are («[U+202E]»), never obeyed.
  const hidden = scanBidiControls(code).count > 0 || scanInvisibles(code).some((c) => c.verdict === 'suspicious')
  const lang = sanitizeForDisplay(block.lang ?? '', 'strip')
  return (
    <div dir="ltr" data-slot="code-block" data-hidden-characters={hidden ? '' : undefined}>
      <div data-slot="code-header">
        <span data-slot="code-lang">{lang}</span>
        <CopyButton text={() => sanitizeForDisplay(code, 'strip')} label={labels.copyCode} labels={labels} />
      </div>
      <Scroller slot="code-scroll" dir={undefined} label={lang ? `${labels.code}: ${lang}` : labels.code}>
        <pre>
          <code data-slot="code">
            {hidden ? sanitizeForDisplay(code, 'reveal') : code}
            {caret ? <Caret /> : null}
          </code>
        </pre>
      </Scroller>
      {hidden ? <p dir="auto" data-slot="code-warning">{labels.hiddenCharacters}</p> : null}
    </div>
  )
}

function Table({ block }: { block: MessageBlock }) {
  const { labels } = useRendering()
  const [head = [], ...body] = block.rows ?? []
  const columns = Math.max(head.length, ...body.map((row) => row.length))
  const cells = (row: typeof head, Cell: 'th' | 'td', open: boolean) =>
    Array.from({ length: columns }, (_, c) => {
      const cell = row[c]
      const last = open && c === row.length - 1
      return (
        <Cell key={c} {...(Cell === 'th' ? { scope: 'col' as const } : {})} dir={cell?.dir} data-cell-align={block.aligns?.[c]} data-tashkeel={cell ? vocalised(cell.text, !last) : undefined}>
          {cell ? <Inline text={cell.text} dir={cell.dir} open={last} caret={false} /> : null}
        </Cell>
      )
    })
  return (
    <Scroller slot="table-scroll" dir={block.dir} label={labels.table}>
      <table data-slot="table">
        <thead>
          <tr>{cells(head, 'th', !block.closed && body.length === 0)}</tr>
        </thead>
        {body.length === 0 ? null : <tbody>{body.map((row, r) => <tr key={r}>{cells(row, 'td', !block.closed && r === body.length - 1)}</tr>)}</tbody>}
      </table>
    </Scroller>
  )
}

// ---- lists ---------------------------------------------------------------------------------------------------

interface ListNode {
  ordered: boolean
  start: number
  indent: number
  items: Array<{ item: MessageItem; index: number; lists: ListNode[] }>
}

function listTree(items: readonly MessageItem[]): ListNode[] {
  const roots: ListNode[] = []
  const path: ListNode[] = []
  items.forEach((item, index) => {
    const ordered = /\d/.test(item.marker)
    while (path.length > 1 && item.indent < path[path.length - 1]!.indent) path.pop()
    const top = path[path.length - 1]
    let siblings = path.length > 1 ? path[path.length - 2]!.items.at(-1)!.lists : roots
    let list: ListNode | undefined = top
    if (top && item.indent >= top.indent + 2 && path.length < MAX_NESTING) {
      siblings = top.items.at(-1)!.lists
      list = undefined
    } else if (top && top.ordered !== ordered) {
      path.pop()
      list = undefined
    }
    if (!list) {
      list = { ordered, start: ordered ? parseInt(item.marker, 10) : 1, indent: item.indent, items: [] }
      siblings.push(list)
      path.push(list)
    }
    list.items.push({ item, index, lists: [] })
  })
  return roots
}

function List({ node, dir, closed, last, caret, depth }: { node: ListNode; dir?: TextDirection; closed: boolean; last: number; caret: boolean; depth: number }) {
  const { numerals } = useRendering()
  const Element = node.ordered ? 'ol' : 'ul'
  return (
    <Element
      dir={dir}
      data-slot="list"
      start={node.ordered && node.start !== 1 ? node.start : undefined}
      style={node.ordered ? { listStyleType: numerals === 'arab' ? 'arabic-indic' : 'decimal' } : undefined}
    >
      {node.items.map(({ item, index, lists }) => {
        const open = !closed && index === last
        return (
          // The marker keeps the list's side; the text beside it keeps its own order.
          <li key={index} data-slot="item">
            <div dir={item.dir} data-slot="item-text" data-tashkeel={vocalised(item.text, !open)}>
              {item.pending ? <Pending /> : <Nested text={item.text} dir={item.dir} closed={!open} caret={caret && index === last} depth={depth} />}
            </div>
            {lists.map((child, i) => <List key={i} node={child} closed={closed} last={last} caret={caret} depth={depth} />)}
          </li>
        )
      })}
    </Element>
  )
}

// ---- blocks --------------------------------------------------------------------------------------------------

/** Lists inside lists, quotes inside items: past this the rest is text. */
const MAX_NESTING = 8

/** What is inside a list item or a quote: usually one line, sometimes blocks of its own. */
function Nested({ text, dir, closed, caret, depth }: { text: string; dir: TextDirection | undefined; closed: boolean; caret: boolean; depth: number }) {
  const model = useMemo(() => new MessageModel('markdown', DEFAULT_PATIENCE), [])
  if (depth >= MAX_NESTING || !/\n|^\s*(?:```|~~~|[-*+>|#]|\d+[.)])/.test(text)) return <Inline text={text} dir={dir} open={!closed} caret={caret} />
  const blocks = model.read(text, closed)
  return blocks.map((block, i) => {
    // Its text belongs to the item, whose direction is already fixed.
    const own = block.kind === 'paragraph' || block.kind === 'heading' || block.dir === undefined ? { ...block, dir, pending: false } : block
    return <Block key={i} block={own} caret={caret && i === blocks.length - 1} depth={depth + 1} />
  })
}

interface BlockProps {
  block: MessageBlock
  caret: boolean
  depth: number
}

const sameBlock = (a: BlockProps, b: BlockProps): boolean =>
  a.caret === b.caret && a.depth === b.depth && a.block.kind === b.block.kind && a.block.dir === b.block.dir && a.block.closed === b.block.closed && a.block.pending === b.block.pending && a.block.source === b.block.source

/** A finished block is not drawn again while the ones after it arrive. */
const Block = memo(function Block({ block, caret, depth }: BlockProps) {
  const { headingLevel } = useRendering()
  const { kind, source, dir, closed, pending } = block
  if (pending) return <div dir={dir} data-slot={kind === 'heading' ? 'heading' : 'paragraph'} data-level={block.level}><Pending /></div>
  const inline = (text: string) => <Inline text={text} dir={dir} open={!closed} caret={caret} />
  switch (kind) {
    case 'heading': {
      const Heading = `h${Math.min(6, headingLevel + (block.level ?? 1) - 1)}` as 'h3'
      return <Heading dir={dir} data-slot="heading" data-level={block.level} data-tashkeel={vocalised(source, closed)}>{inline(source.replace(/^#+[ \t]*/, '').replace(/[ \t]+#+[ \t]*$/, ''))}</Heading>
    }
    case 'list':
      return listTree(block.items ?? []).map((node, i) => <List key={i} node={node} dir={dir} closed={closed} last={(block.items?.length ?? 0) - 1} caret={caret} depth={depth} />)
    case 'table':
      return <Table block={block} />
    case 'code':
      return <CodeBlock block={block} caret={caret} />
    case 'quote':
      return (
        <blockquote dir={dir} data-slot="quote" data-tashkeel={vocalised(source, closed)}>
          <Nested text={source.replace(/^[ \t]*(?:>[ \t]?)+/gm, '')} dir={dir} closed={closed} caret={caret} depth={depth + 1} />
        </blockquote>
      )
    case 'rule':
      return <hr data-slot="rule" />
    case 'line': {
      const text = sanitizeForDisplay(source, 'strip')
      return (
        <div dir={dir} data-slot="line" data-tashkeel={vocalised(text, closed)}>
          {text === '' ? <br /> : <PlainLine text={text} dir={dir} />}
          {caret ? <Caret /> : null}
        </div>
      )
    }
    default:
      return <p dir={dir} data-slot="paragraph" data-tashkeel={vocalised(source, closed)}>{inline(source)}</p>
  }
}, sameBlock)

function PlainLine({ text, dir }: { text: string; dir: TextDirection | undefined }) {
  const { labels } = useRendering()
  return useMemo(() => draw(isolateInline([{ t: 'text', v: text }], dir ?? 'rtl'), labels), [text, dir, labels])
}

/** The blocks of a message, without a root of their own. `caret`: more is coming. */
export function MessageBlocks({ blocks, streaming, headingLevel = 3, resolveHref = safeHref, labels }: ContentOptions & { blocks: readonly MessageBlock[]; streaming: boolean }) {
  const context = useExperience()
  const numerals = displayNumerals(context)
  const table = pickLabels<ChatLabels>(context.locale, CHAT_LABELS)
  const key = JSON.stringify(labels ?? null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rendering = useMemo<Rendering>(() => ({ labels: { ...table, ...labels }, numerals, headingLevel, resolveHref }), [table, key, numerals, headingLevel, resolveHref])
  return (
    <RenderingContext value={rendering}>
      {blocks.map((block, i) => <Block key={i} block={block} caret={streaming && i === blocks.length - 1} depth={0} />)}
      {streaming && blocks.length === 0 ? <div data-slot="paragraph"><Pending /></div> : null}
    </RenderingContext>
  )
}

interface MarkdownMessageOwnProps extends ContentOptions {
  /** The text. It may grow: with `streaming` the last block is drawn as unfinished. */
  text: string
  /** More text is coming. */
  streaming?: boolean
  /** `markdown` (default), or `plain`: every line as typed, with its own direction. */
  format?: MessageFormat
  /** Latin words a paragraph may open with before it is taken for a left-to-right one. Default 3. */
  patience?: number
  ref?: Ref<HTMLDivElement>
}
export type MarkdownMessageProps = MarkdownMessageOwnProps & RootDomProps<'div', MarkdownMessageOwnProps>

export function MarkdownMessage({ text, streaming = false, format = 'markdown', patience = DEFAULT_PATIENCE, headingLevel, resolveHref, labels, ref, ...rest }: MarkdownMessageProps) {
  const model = useMemo(() => new MessageModel(format, patience), [format, patience])
  return (
    <div {...rest} ref={ref} data-hz="markdown-message" data-format={format}>
      <MessageBlocks blocks={model.read(text, !streaming)} streaming={streaming} headingLevel={headingLevel} resolveHref={resolveHref} labels={labels} />
    </div>
  )
}
