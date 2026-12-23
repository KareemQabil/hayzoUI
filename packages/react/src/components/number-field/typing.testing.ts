/** Test-only: edits an <input> the way a browser does — native value, caret, then the `input` event. */
import { act, createEvent, fireEvent } from '@testing-library/react'
import type { NumericScheduler } from './use-numeric-core'

const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!

export function edit(el: HTMLInputElement, text: string, caret: number, composing = false): void {
  act(() => {
    setValue.call(el, text)
    el.setSelectionRange(caret, caret)
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', isComposing: composing }))
  })
}

/** Types `text` at the selection, one character at a time. */
export function type(el: HTMLInputElement, text: string): void {
  for (const ch of text) {
    const [start, end] = [el.selectionStart!, el.selectionEnd!]
    edit(el, el.value.slice(0, start) + ch + el.value.slice(end), start + ch.length)
  }
}

export function backspace(el: HTMLInputElement): void {
  const [start, end] = [el.selectionStart!, el.selectionEnd!]
  const from = start === end ? Math.max(0, start - 1) : start
  edit(el, el.value.slice(0, from) + el.value.slice(end), from)
}

export const focus = (el: HTMLElement): void => act(() => el.focus())
export const blur = (el: HTMLElement): void => act(() => el.blur())
export const caretOf = (el: HTMLInputElement): [number, number] => [el.selectionStart!, el.selectionEnd!]

/** Focus, select everything, type, leave. */
export function fill(el: HTMLInputElement, text: string): void {
  focus(el)
  el.setSelectionRange(0, el.value.length)
  if (text === '') edit(el, '', 0)
  else type(el, text)
  blur(el)
}

/** Fires a paste. Returns true when the field handled it. */
export function paste(el: HTMLInputElement, text: string): boolean {
  const event = createEvent.paste(el, { clipboardData: { getData: () => text } })
  fireEvent(el, event)
  return event.defaultPrevented
}

/** Timers that run only when told to. */
export function manualScheduler(): NumericScheduler & { pending: Map<number, { callback: () => void; ms: number }>; tick: () => void } {
  let id = 0
  const pending = new Map<number, { callback: () => void; ms: number }>()
  return {
    pending,
    setTimeout: (callback, ms) => {
      pending.set(++id, { callback, ms })
      return id
    },
    clearTimeout: (handle) => void pending.delete(handle as number),
    tick: () => {
      const due = [...pending.values()]
      pending.clear()
      act(() => due.forEach((timer) => timer.callback()))
    },
  }
}
