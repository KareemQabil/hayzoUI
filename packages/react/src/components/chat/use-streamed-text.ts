/**
 * useStreamedText — a message that is still arriving, as blocks that already know their direction.
 *
 *   const message = useStreamedText({ source: result.textStream })
 *   message.blocks.map((block) => <p dir={block.dir}>{block.source}</p>)
 *
 * For an app with its own renderer. `StreamingText` and `ChatMessage` are this hook with ours.
 */
import { useMemo, useSyncExternalStore } from 'react'
import { DEFAULT_PATIENCE, MessageModel, type MessageBlock, type MessageFormat } from './message-model'
import { readerOf, type StreamReader } from './stream-source'

export type StreamStatus = 'streaming' | 'done' | 'error'
/** The text so far, or the stream itself: an async generator, `streamText().textStream`, a `ReadableStream<string>`. */
export type StreamSource = string | AsyncIterable<string> | ReadableStream<string>

export interface UseStreamedTextOptions {
  source: StreamSource | null | undefined
  /** For a string: more of it is coming. A stream knows by itself. */
  streaming?: boolean
  /** `markdown` (default), or `plain` for text a person typed: every line as it is, with its own direction. */
  format?: MessageFormat
  /** Latin words a paragraph may open with before it is taken for a left-to-right one. Default 3. */
  patience?: number
}

export interface UseStreamedTextResult {
  text: string
  status: StreamStatus
  error: unknown
  blocks: readonly MessageBlock[]
  /** Streaming, and nothing can be drawn yet. */
  waiting: boolean
}

const NOTHING: StreamReader = { subscribe: () => () => {}, getSnapshot: () => EMPTY }
const EMPTY = { text: '', status: 'done', error: null } as const

export function useStreamedText({ source, streaming = false, format = 'markdown', patience = DEFAULT_PATIENCE }: UseStreamedTextOptions): UseStreamedTextResult {
  const reader = typeof source === 'object' && source !== null ? readerOf(source) : NOTHING
  const live = useSyncExternalStore(reader.subscribe, reader.getSnapshot, reader.getSnapshot)
  const fixed = typeof source === 'object' && source !== null ? null : (source ?? '')
  const text = fixed ?? live.text
  const status: StreamStatus = fixed === null ? live.status : streaming ? 'streaming' : 'done'
  // Not state: what it answers follows from the text alone (see message-model.ts), so a discarded render is harmless.
  const model = useMemo(() => new MessageModel(format, patience), [format, patience])
  const blocks = model.read(text, status !== 'streaming')
  return { text, status, error: fixed === null ? live.error : null, blocks, waiting: status === 'streaming' && blocks.every((block) => block.pending) }
}
