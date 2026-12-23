import { createContext } from 'react'

export interface ThreadApi {
  /** Says one completed message, politely. */
  announce: (author: string, text: string) => void
  /** True for a message that was added at the end after the thread was first shown: not history. */
  isNew: (message: HTMLElement) => boolean
  toEnd: () => void
}
/** Null outside a ChatThread. */
export const ThreadContext = createContext<ThreadApi | null>(null)
