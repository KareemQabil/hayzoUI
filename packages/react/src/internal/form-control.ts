/** The form side of a control: what the hidden native inputs of Listbox, Select and Switch share, and form reset. */
import { useEffect, useRef } from 'react'

export type TextControl = HTMLInputElement | HTMLTextAreaElement

type Validatable = Element & { willValidate: boolean; validity: ValidityState }

/** Whether this is the control the browser would take the user to when it refuses to submit the form. */
export function isFirstInvalid(control: HTMLInputElement): boolean {
  const controls = control.form ? (Array.from(control.form.elements) as Validatable[]) : [control]
  return controls.find((element) => element.willValidate && !element.validity.valid) === control
}

/** Runs `reset` when the form the control belongs to is reset. */
export function useFormReset(control: { readonly current: TextControl | null }, reset: () => void): void {
  const latest = useRef(reset)
  latest.current = reset
  useEffect(() => {
    const doc = control.current?.ownerDocument
    if (!doc) return
    const onReset = (event: Event) => {
      if (!event.defaultPrevented && control.current?.form && event.target === control.current.form) latest.current()
    }
    doc.addEventListener('reset', onReset)
    return () => doc.removeEventListener('reset', onReset)
  }, [control])
}
