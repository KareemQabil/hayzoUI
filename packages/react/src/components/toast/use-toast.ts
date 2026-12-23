/**
 * The imperative side of the toasts: `const toast = useToast()`, then `toast('تم الحفظ')`.
 * The queue itself (limit, priorities, timers, duplicates, promises) is @hayzo/headless/toast.
 */
import { createContext, useContext, type ReactNode } from 'react'
import type { Toaster, ToastDismissReason, ToastTone } from '@hayzo/headless/toast'
import type { ToastLabels } from './labels'

export interface ToastAction {
  label: string
  /** A returned promise keeps the toast (and its button busy) until it settles; a rejection leaves the toast open. */
  onPress: () => void | Promise<unknown>
  /** Close the toast after the action. Default true. */
  dismissOnPress?: boolean
}

/** What a toast shows. A string is a message with only a title. */
export interface ToastMessage {
  title: ReactNode
  description?: ReactNode
  /** One action. The toast can expire, so the same action must exist somewhere else in the interface. */
  action?: ToastAction
}
export type ToastContent = string | ToastMessage

export interface ToastOptions extends Partial<Omit<ToastMessage, 'title'>> {
  id?: string
  /** Default `info`. `danger` stays until someone closes it, whatever `durationMs` says. */
  tone?: ToastTone
  /** Toasts with the same key are one toast with a counter, so a repeated failure does not fill the screen. */
  key?: string
  /** Higher leaves the queue first. Default 0. */
  priority?: number
  /** Milliseconds; `null` = until closed. Default: by tone (5 s info, 4 s success, 8 s warning). */
  durationMs?: number | null
  /** Called once when the toast goes away: `timeout`, `user`, `swipe` or `programmatic`. */
  onDismiss?: (reason: ToastDismissReason) => void
}

export interface ToastPromiseContent<V> {
  loading?: ToastContent
  success?: ToastContent | ((value: V) => ToastContent)
  error?: ToastContent | ((reason: unknown) => ToastContent)
}
export type ToastPromiseOptions = Pick<ToastOptions, 'id' | 'key' | 'priority' | 'onDismiss'>
export type ToastUpdate = Partial<ToastMessage> & Pick<ToastOptions, 'tone' | 'priority' | 'durationMs' | 'onDismiss'>

type Show = (content: ToastContent, options?: Omit<ToastOptions, 'tone'>) => string

/** Stable for the life of the provider: safe in dependency lists. Every call returns the toast's id. */
export interface ToastApi {
  (content: ToastContent, options?: ToastOptions): string
  info: Show
  success: Show
  warning: Show
  /** Stays until closed, and is announced at once. */
  danger: Show
  /** Loading, then success or danger. Works with no messages: `toast.promise(save())`. */
  promise: <V>(promise: PromiseLike<V>, content?: ToastPromiseContent<V>, options?: ToastPromiseOptions) => string
  update: (id: string, change: string | ToastUpdate) => void
  /** Closes one toast, or all of them when called without an id. */
  dismiss: (id?: string) => void
}

/** What the queue carries for each toast. */
export interface ToastPayload extends ToastMessage {
  onDismiss?: (reason: ToastDismissReason) => void
}

function payloadOf(content: ToastContent, { description, action, onDismiss }: ToastOptions = {}): ToastPayload {
  const message: ToastMessage = typeof content === 'string' ? { title: content } : content
  return { title: message.title, description: message.description ?? description, action: message.action ?? action, onDismiss }
}

export function createToastApi(toaster: Toaster<ToastPayload>, labels: () => ToastLabels): ToastApi {
  const show = (content: ToastContent, options: ToastOptions = {}): string => {
    const { id, tone, key, priority, durationMs } = options
    return toaster.add({ payload: payloadOf(content, options), id, tone, key, priority, durationMs })
  }
  const toned = (tone: ToastTone): Show => (content, options) => show(content, { ...options, tone })
  return Object.assign(show, {
    info: toned('info'),
    success: toned('success'),
    warning: toned('warning'),
    danger: toned('danger'),
    promise<V>(promise: PromiseLike<V>, content: ToastPromiseContent<V> = {}, options: ToastPromiseOptions = {}): string {
      // The queue does not catch errors of the message functions; a broken message must not leave a toast loading forever.
      const settled = <A>(message: ToastContent | ((arg: A) => ToastContent) | undefined, fallback: () => string) => (arg: A): ToastPayload => {
        try {
          return payloadOf((typeof message === 'function' ? message(arg) : message) ?? fallback(), options)
        } catch (error) {
          console.error('[hz] A toast.promise message function threw; the built-in message is shown instead.', error)
          return payloadOf(fallback(), options)
        }
      }
      const { id, key, priority } = options
      const onError = settled<unknown>(content.error, () => labels().failed)
      let failure: ToastPayload | undefined
      const shown = toaster.promise<V>(
        promise,
        { loading: payloadOf(content.loading ?? labels().pending, options), success: settled(content.success, () => labels().done), error: (reason) => (failure = onError(reason)) },
        { id, key, priority },
      )
      // Closing «جارٍ الحفظ» does not mean agreeing to miss that it failed. Runs after the queue has settled the promise.
      // Without the key: a newer attempt under it has a toast of its own.
      promise.then(undefined, () => {
        if (failure && !toaster.getState().toasts.some((item) => item.id === shown)) toaster.add({ id: shown, payload: { ...failure, onDismiss: undefined }, tone: 'danger', priority })
      })
      return shown
    },
    update(id: string, change: string | ToastUpdate): void {
      const current = toaster.getState().toasts.find((item) => item.id === id)
      if (!current) return
      const { tone, priority, durationMs, ...message } = typeof change === 'string' ? { title: change } as ToastUpdate : change
      const payload = Object.keys(message).length > 0 ? { payload: { ...current.payload, ...message } } : {}
      toaster.update(id, { ...payload, ...(tone === undefined ? {} : { tone, loading: false }), ...(priority === undefined ? {} : { priority }), ...(durationMs === undefined ? {} : { durationMs }) })
    },
    dismiss(id?: string): void {
      if (id === undefined) toaster.dismissAll()
      else toaster.dismiss(id)
    },
  })
}

export const ToastContext = createContext<ToastApi | null>(null)

/** `const toast = useToast()` anywhere under `<ToastProvider>`. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext)
  if (!api) {
    throw new Error('[hz] useToast() needs a <ToastProvider> above it: <ExperienceScope><ToastProvider>…</ToastProvider></ExperienceScope>. — يحتاج useToast() إلى <ToastProvider> في مكان أعلى داخل <ExperienceScope>.')
  }
  return api
}
