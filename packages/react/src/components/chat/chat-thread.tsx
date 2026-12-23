/**
 * ChatThread — organism.chat-thread@0.1.0. Contract: ./contract.ts. The messages, in order.
 *
 *   <ChatThread>{messages.map((m) => <ChatMessage key={m.id} role={m.role} text={m.text} />)}</ChatThread>
 *
 * Give it a height and it scrolls: it follows the reply while the reader is at the end, and stays where they are when
 * they have scrolled up. A screen reader hears a message once, when it is complete, not every piece of it.
 */
import { Children, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { listSeparator, pickLabels } from '../../internal/locale'
import { useMergedRefs, type RootDomProps } from '../../internal/props'
import { visuallyHiddenStyle } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/chat/chat.css'
import { Button } from '../button'
import { Icon } from '../icon'
import { CHAT_LABELS, type ChatLabels } from './labels'
import { ThreadContext, type ThreadApi } from './thread-context'

interface ChatThreadOwnProps {
  /** ChatMessage elements, or anything between them. */
  children?: ReactNode
  /** Name of the conversation for assistive technology. Default «المحادثة». */
  label?: string
  /** Shown while there is no message. */
  empty?: ReactNode
  labels?: Partial<Pick<ChatLabels, 'thread' | 'jump'>>
  ref?: Ref<HTMLDivElement>
}
export type ChatThreadProps = ChatThreadOwnProps & RootDomProps<'div', ChatThreadOwnProps>

/** Closer to the end than this is "at the end": a line of text, so one more line does not stop the following. */
const NEAR = 32
const KEPT = 3

export function ChatThread({ children, label, empty, labels, ref, ...rest }: ChatThreadProps) {
  const { locale } = useExperience()
  const words = { ...pickLabels<ChatLabels>(locale, CHAT_LABELS), ...labels }
  const viewport = useRef<HTMLDivElement>(null)
  const refs = useMergedRefs(viewport, ref)
  const content = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  /** Where the last scroll left the reader, ours or theirs. */
  const at = useRef(0)
  const [away, setAway] = useState(false)
  const [said, setSaid] = useState<ReadonlyArray<{ key: number; text: string }>>([])
  const shown = useRef(false)
  const count = useRef(0)

  const toEnd = useCallback(() => {
    following.current = true
    setAway(false)
    if (!viewport.current) return
    viewport.current.scrollTop = viewport.current.scrollHeight
    at.current = viewport.current.scrollTop
  }, [])
  const follow = useCallback(() => {
    const element = viewport.current
    if (!element || !following.current) return
    element.scrollTop = element.scrollHeight
    at.current = element.scrollTop
  }, [])
  useLayoutEffect(follow)
  useEffect(() => {
    shown.current = true
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(follow)
    observer.observe(viewport.current!)
    observer.observe(content.current!)
    return () => observer.disconnect()
  }, [follow])

  const separator = listSeparator(locale)
  const api = useMemo<ThreadApi>(
    () => ({
      toEnd,
      isNew: (message) => shown.current && [...(content.current?.querySelectorAll("[data-hz='chat-message']") ?? [])].at(-1) === message,
      announce: (author, text) => setSaid((before) => [...before.slice(1 - KEPT), { key: ++count.current, text: `${author}${separator}${text}` }]),
    }),
    [toEnd, separator],
  )

  return (
    <ThreadContext value={api}>
      <div {...rest} data-hz="chat-thread">
        <div
          ref={refs}
          data-slot="viewport"
          role="log"
          aria-label={label ?? words.thread}
          // The log itself is silent: a reply arrives in hundreds of pieces. The region below speaks for it.
          aria-live="off"
          tabIndex={0}
          onScroll={(event) => {
            const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
            if (scrollHeight - scrollTop - clientHeight <= NEAR) following.current = true
            // Our own scroll is reported a frame later, when a table or a code block may already have arrived below it.
            // Only a reader who moved up has left the end.
            else if (scrollTop < at.current) following.current = false
            at.current = scrollTop
            setAway(!following.current)
          }}
        >
          <div ref={content} data-slot="messages">{children}</div>
          {empty && Children.toArray(children).length === 0 ? <div data-slot="empty">{empty}</div> : null}
        </div>
        {away ? (
          <div data-slot="jump">
            <Button
              variant="outline"
              tone="neutral"
              size="sm"
              iconStart={<Icon name="arrow-down" />}
              onPress={() => {
                toEnd()
                // The button is about to go away with the focus on it.
                viewport.current?.focus({ preventScroll: true })
              }}
            >
              {words.jump}
            </Button>
          </div>
        ) : null}
        <div data-slot="announcer" aria-live="polite" aria-relevant="additions" style={visuallyHiddenStyle}>
          {said.map((entry) => <p key={entry.key}>{entry.text}</p>)}
        </div>
      </div>
    </ThreadContext>
  )
}
