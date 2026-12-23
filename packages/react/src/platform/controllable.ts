/**
 * F1 platform adapter: controlled/uncontrolled state with one contract —
 * `value` (controlled) or `defaultValue` (uncontrolled), and `onValueChange(next, details)`.
 *
 * Contract (AGENTS.md, "Public API conventions")
 *   - Controlled when `value !== undefined`, so `null` is a controlled empty value.
 *   - `onValueChange` is never called when `next` is Object.is-equal to the current value, and never on a prop change.
 *   - Uncontrolled: two equal sets in the same tick emit once (the current value is tracked in a ref, not only in state).
 */
import { useCallback, useRef, useState } from 'react'

export function useControllableState<T, D = undefined>(
  value: T | undefined,
  defaultValue: T,
  onValueChange?: (next: T, details: D) => void,
): [T, (next: T, details: D) => void] {
  const controlled = value !== undefined
  // Wrapped: a value that is itself a function must be stored, not called as a lazy initialiser or an updater.
  const [inner, setInner] = useState(() => defaultValue)
  const current = controlled ? (value as T) : inner
  const latest = useRef(current)
  latest.current = current
  const callback = useRef(onValueChange)
  callback.current = onValueChange
  const set = useCallback(
    (next: T, details: D) => {
      if (Object.is(next, latest.current)) return
      if (!controlled) {
        latest.current = next
        setInner(() => next)
      }
      callback.current?.(next, details)
    },
    [controlled],
  )
  return [current, set]
}
