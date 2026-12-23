/**
 * Keeps typed work from being lost by leaving. Knows no router: give it whatever navigates.
 *
 *   const leaving = useUnsavedChanges(form)
 *   <a href="/customers" onClick={(e) => { e.preventDefault(); leaving.guard(() => router.push('/customers')) }}>…</a>
 *   <Dialog open={leaving.pending} title={leaving.title} …>  leaving.leave() / leaving.stay()
 *
 * Closing or reloading the tab asks through the browser's own dialog, whose text and language belong to the browser.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { equalFormValues, type FormApi } from './form-api'
import { formSentence } from './messages'
import { useFormContext, useFormLanguage, useFormState } from './use-form'

export interface UnsavedChanges {
  dirty: boolean
  /** Runs the action now when nothing would be lost, otherwise keeps it until `leave()`. True when it ran. */
  guard(action: () => void): boolean
  /** An action is waiting for an answer: show your dialog. */
  pending: boolean
  /** Runs the waiting action. */
  leave(): void
  /** Forgets it. */
  stay(): void
  /** Ready text for that dialog. */
  title: string
  description: string
}

export function useUnsavedChanges(form?: FormApi<any>, { enabled = true }: { enabled?: boolean } = {}): UnsavedChanges {
  const found = useFormContext(form)
  const language = useFormLanguage(found)
  const { dirty } = useFormState(found)
  const blocks = enabled && dirty
  // Wrapped in an object: a function in state would be called as an updater.
  const [waiting, setWaiting] = useState<{ action: () => void } | null>(null)
  /** The values someone agreed to lose: leaving with them is not asked about twice. */
  const given = useRef<unknown>(null)

  useEffect(() => {
    if (!blocks) return
    const ask = (event: BeforeUnloadEvent) => {
      if (given.current !== null && equalFormValues(given.current, found.getValues())) return
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [blocks, found])

  const guard = useCallback(
    (action: () => void) => {
      // Asked of the form and not of the last render: it may have been saved a moment ago.
      if (enabled && found.getState().dirty) {
        setWaiting({ action })
        return false
      }
      action()
      return true
    },
    [enabled, found],
  )
  return {
    dirty,
    guard,
    pending: waiting !== null,
    leave() {
      if (!waiting) return
      given.current = found.getValues()
      setWaiting(null)
      waiting.action()
    },
    stay: () => setWaiting(null),
    title: formSentence('form.unsaved-title', undefined, language)!,
    description: formSentence('form.unsaved-description', undefined, language)!,
  }
}
