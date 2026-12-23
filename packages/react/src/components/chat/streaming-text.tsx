/**
 * StreamingText — molecule.streaming-text@0.1.0. Contract: ./contract.ts. Text drawn while it arrives.
 *
 *   <StreamingText source={result.textStream} />
 *
 * Each block is drawn once its direction is known and never changes side after that. Until then its line is there
 * with a neutral mark in it, so the text below does not move. Behaviour: useStreamedText.
 */
import type { ReactNode, Ref } from 'react'
import { pickLabels } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import { CHAT_LABELS, type ChatLabels } from './labels'
import { MessageBlocks, type ContentOptions } from './markdown-message'
import { useStreamedText, type UseStreamedTextOptions, type UseStreamedTextResult } from './use-streamed-text'

/** What StreamingText and ChatMessage draw for a message in any state. */
export function StreamedContent({ message, format, error, labels, ...options }: ContentOptions & { message: UseStreamedTextResult; format: string; error: ReactNode }) {
  const { locale } = useExperience()
  const text = { ...pickLabels<ChatLabels>(locale, CHAT_LABELS), ...labels }
  return (
    <>
      <div data-hz="markdown-message" data-format={format}>
        <MessageBlocks {...options} blocks={message.blocks} streaming={message.status === 'streaming'} labels={labels} />
      </div>
      {message.waiting ? <VisuallyHidden>{text.writing}</VisuallyHidden> : null}
      {message.status === 'error' || error ? <p data-slot="error" role="alert">{error || text.failed}</p> : null}
    </>
  )
}

interface StreamingTextOwnProps extends UseStreamedTextOptions, ContentOptions {
  /** Shown under what did arrive. Default: a sentence of ours when the stream throws. */
  error?: ReactNode
  ref?: Ref<HTMLDivElement>
}
export type StreamingTextProps = StreamingTextOwnProps & RootDomProps<'div', StreamingTextOwnProps>

export function StreamingText({ source, streaming, format = 'markdown', patience, headingLevel, resolveHref, labels, error, ref, ...rest }: StreamingTextProps) {
  const message = useStreamedText({ source, streaming, format, patience })
  return (
    <div {...rest} ref={ref} data-hz="streaming-text" data-status={message.status} aria-busy={message.status === 'streaming' ? true : undefined}>
      <StreamedContent message={message} format={format} error={error} headingLevel={headingLevel} resolveHref={resolveHref} labels={labels} />
    </div>
  )
}
