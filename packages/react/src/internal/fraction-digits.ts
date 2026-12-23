/**
 * How many decimals an input takes, for whoever types into it from outside (NumericKeypad). The numeric fields say it
 * here and not in the DOM: it is a rule of the field, not something a page or its styles should build on.
 */
import { useSyncExternalStore } from 'react'

const limits = new WeakMap<HTMLInputElement, number>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function declareFractionDigits(input: HTMLInputElement, digits: number | undefined): void {
  if (limits.get(input) === digits) return
  if (digits === undefined) limits.delete(input)
  else limits.set(input, digits)
  listeners.forEach((listener) => listener())
}

/** Undefined when the input says nothing: a plain `<input>`, a field without a limit, or no input yet. */
export function useFractionDigitsOf(input: () => HTMLInputElement | null): number | undefined {
  return useSyncExternalStore(subscribe, () => {
    const el = input()
    return el === null ? undefined : limits.get(el)
  }, () => undefined)
}
