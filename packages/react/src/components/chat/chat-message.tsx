/**
 * ChatMessage — molecule.chat-message@0.1.0. Contract: ./contract.ts.
 *
 *   <ChatMessage role="assistant" text={result.textStream} />
 *
 * What an assistant writes is Markdown; what a person writes is shown as typed.
 */
import { useContext, useEffect, useId, useRef, type ReactNode, type Ref } from 'react'
import { initials } from '@hayzo/arabic/names'
import { sanitizeForDisplay } from '@hayzo/arabic/security'
import { displayNumerals, pickLabels } from '../../internal/locale'
import { MixedText } from '../../internal/mixed-text'
import { useMergedRefs, type RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import { DateText } from '../text'
import { CopyButton } from './copy-button'
import { CHAT_LABELS, type ChatLabels } from './labels'
import type { ContentOptions } from './markdown-message'
import type { MessageFormat } from './message-model'
import { spokenText } from './spoken'
import { StreamedContent } from './streaming-text'
import { ThreadContext } from './thread-context'
import { instantOf } from './timestamp'
import { useStreamedText, type StreamSource } from './use-streamed-text'

export type ChatRole = 'user' | 'assistant' | 'system'

interface ChatMessageOwnProps extends ContentOptions {
  role: ChatRole
  /** The message so far, or the stream itself. */
  text?: StreamSource | null
  /** With a string: more of it is coming. */
  streaming?: boolean
  /** Your own content instead of `text`. */
  children?: ReactNode
  /** Who wrote it. Default: «أنت», «المساعد», «النظام». */
  name?: string
  /** An image or an icon for the avatar; null for none. Default: the initials of the name. */
  avatar?: ReactNode
  /** When: a Date, milliseconds, or an ISO string. A plain `YYYY-MM-DD` shows no time. */
  timestamp?: Date | number | string | null
  /** Default: `markdown`, and `plain` for the user's own messages. */
  format?: MessageFormat
  /** Buttons after the message, next to ours. */
  actions?: ReactNode
  /** The copy button under a finished message. Default: on for the assistant. */
  copyable?: boolean
  /** What went wrong, under what did arrive. */
  error?: ReactNode
  ref?: Ref<HTMLElement>
}
export type ChatMessageProps = ChatMessageOwnProps & RootDomProps<'article', ChatMessageOwnProps>

function Timestamp({ value }: { value: Date | number | string }) {
  const context = useExperience()
  const when = instantOf(value, { locale: context.locale, numerals: displayNumerals(context), timeZone: context.timeZone, hourCycle: context.hourCycle })
  if (!when) return null
  return (
    <>
      <DateText value={when.day} format="medium" />
      {when.time === null ? null : (
        <>
          {' · '}
          <time dateTime={when.iso}>{when.time}</time>
        </>
      )}
    </>
  )
}

export function ChatMessage({ role, text, streaming, children, name, avatar, timestamp, format = role === 'user' ? 'plain' : 'markdown', actions, copyable = role === 'assistant', error, headingLevel, resolveHref, labels, ref, ...rest }: ChatMessageProps) {
  const { locale } = useExperience()
  const words = { ...pickLabels<ChatLabels>(locale, CHAT_LABELS), ...labels }
  const thread = useContext(ThreadContext)
  const id = useId()
  const element = useRef<HTMLElement>(null)
  const refs = useMergedRefs(element, ref)
  const custom = children !== undefined && children !== null
  const message = useStreamedText({ source: custom ? '' : text, streaming, format })
  const author = name?.trim() || words[role]
  const busy = message.status === 'streaming'
  // 0 is a moment, not an absence.
  const dated = timestamp !== undefined && timestamp !== null && timestamp !== ''
  const letters = avatar === undefined && role !== 'system' ? initials(author) : ''

  // Said when it is complete, and only if it completed here: history is not read out, nor what the person just sent.
  const seen = useRef<string | null>(null)
  useEffect(() => {
    const before = seen.current
    seen.current = message.status
    if (!thread || before === message.status) return
    const added = before === null && thread.isNew(element.current!)
    if (role === 'user') {
      if (added) thread.toEnd()
    } else if (message.status === 'done' && (added || before === 'streaming')) {
      const spoken = custom ? (element.current!.querySelector("[data-slot='content']")?.textContent ?? '') : spokenText(message.blocks, words)
      // A reply that was stopped before its first word says nothing.
      if (spoken.trim() !== '') thread.announce(author, spoken)
    }
  })

  return (
    <article
      {...rest}
      ref={refs}
      data-hz="chat-message"
      data-role={role}
      data-status={message.status}
      aria-labelledby={`${id}author${dated ? ` ${id}time` : ''}`}
      aria-busy={busy ? true : undefined}
    >
      {avatar === null || (avatar === undefined && letters === '') ? null : <span data-slot="avatar" aria-hidden="true">{avatar ?? letters}</span>}
      <div data-slot="body">
        <div data-slot="header">
          <span id={`${id}author`} data-slot="author"><MixedText text={sanitizeForDisplay(author, 'strip')} /></span>
          {dated ? <span id={`${id}time`} data-slot="timestamp"><Timestamp value={timestamp} /></span> : null}
        </div>
        <div data-slot="content">
          {custom ? children : <StreamedContent message={message} format={format} error={error} headingLevel={headingLevel} resolveHref={resolveHref} labels={labels} />}
        </div>
        {custom && error ? <p data-slot="error" role="alert">{error}</p> : null}
        {!busy && (actions || (copyable && message.text)) ? (
          <div data-slot="actions" role="group" aria-label={words.messageActions}>
            {copyable && message.text ? <CopyButton text={() => sanitizeForDisplay(message.text, 'strip')} label={words.copyMessage} labels={words} /> : null}
            {actions}
          </div>
        ) : null}
      </div>
    </article>
  )
}
