/**
 * F2 behavior primitive: press. No colors, sizes or class names — only semantics and state attributes.
 *
 * Contract
 *   - Activation: native <button> semantics (click, Enter, Space) — the platform owns keyboard activation.
 *   - A held Enter presses once: its repeats are ignored, so the key that opened a dialog does not press the button
 *     that takes the focus there.
 *   - Disabled: the native `disabled` attribute (not focusable, not announced as actionable).
 *   - Loading: stays focusable and in the accessibility tree, announced busy (aria-busy) and unavailable
 *     (aria-disabled), and swallows activation — a second press while loading never reaches onPress or onClick.
 *   - Automatic loading: when onPress returns a promise, the control is loading until it settles, so a
 *     double click or a repeated Enter submits once (R-FLOW-001), whoever renders the button.
 *   - Native handlers: a caller's `onClick` runs before onPress and only when the press is not blocked; calling
 *     `event.preventDefault()` in it skips onPress. Other native handlers are composed by the component (mergeProps).
 *   - State attributes for recipes: data-pressed (pointer down), data-loading.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'

export interface PressOptions {
  onPress?: (event: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>
  /** Native click handler; runs before onPress, never while disabled or loading. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  disabled?: boolean
  /** Externally controlled loading state (e.g. a form submission owned by the caller). */
  loading?: boolean
}

export interface PressResult {
  /** True while `loading` is set or a promise returned by onPress has not settled. */
  loading: boolean
  props: {
    disabled: boolean
    'aria-disabled'?: true
    'aria-busy'?: true
    'data-loading'?: ''
    'data-pressed'?: ''
    onClick: (event: MouseEvent<HTMLButtonElement>) => void
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void
    onPointerUp: () => void
    onPointerLeave: () => void
    onPointerCancel: () => void
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
  }
}

export function usePress({ onPress, onClick: onNativeClick, disabled = false, loading: loadingProp = false }: PressOptions): PressResult {
  const [auto, setAuto] = useState(false)
  const [pressed, setPressed] = useState(false)
  // A ref, not state: two clicks in the same frame must see the first one's loading flag.
  const inFlight = useRef(false)
  const mounted = useRef(true)
  // Set on every mount: StrictMode runs effect → cleanup → effect, and a cleanup-only flag would stay false,
  // leaving the button loading forever after its first async press (caught by BR-AT-02).
  useEffect(() => {
    mounted.current = true
    return () => void (mounted.current = false)
  }, [])

  const loading = loadingProp || auto
  const blocked = disabled || loading

  const onClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (disabled || loadingProp || inFlight.current) {
        event.preventDefault()
        return
      }
      onNativeClick?.(event)
      if (event.defaultPrevented) return
      const result = onPress?.(event)
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        inFlight.current = true
        setAuto(true)
        const settle = () => {
          inFlight.current = false
          if (mounted.current) setAuto(false)
        }
        ;(result as Promise<unknown>).then(settle, settle)
      }
    },
    [disabled, loadingProp, onPress, onNativeClick],
  )

  const release = useCallback(() => setPressed(false), [])
  return {
    loading,
    props: {
      disabled,
      'aria-disabled': loading && !disabled ? true : undefined,
      'aria-busy': loading ? true : undefined,
      'data-loading': loading ? '' : undefined,
      'data-pressed': pressed && !blocked ? '' : undefined,
      onClick,
      onPointerDown: (event) => {
        if (event.button === 0 && !blocked) setPressed(true)
      },
      onPointerUp: release,
      onPointerLeave: release,
      onPointerCancel: release,
      // Enter on a loading button would submit an enclosing form natively; stop it here.
      onKeyDown: (event) => {
        if ((loading && (event.key === 'Enter' || event.key === ' ')) || (event.repeat && event.key === 'Enter')) event.preventDefault()
      },
    },
  }
}
