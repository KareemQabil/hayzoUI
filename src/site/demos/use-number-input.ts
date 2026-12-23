import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createNumericInput, type NumericInputConfig, type NumericInputState } from '@hayzo/headless/numeric-input'

/**
 * The engine on a bare `<input>`. This is site code, short on purpose: it shows how little a binding needs. The
 * library's own field hooks are being written in @hayzo/react.
 */
export function useNumberInput(config: NumericInputConfig, initial: string | null = null) {
  const key = JSON.stringify(config)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const field = useMemo(() => createNumericInput(config), [key])
  const [state, setState] = useState<NumericInputState>(() => field.initial(initial))
  const ref = useRef<HTMLInputElement>(null)
  const caret = useRef<number | 'all' | null>(null)

  // Show a resting value in the new numerals when the display preference changes.
  const last = useRef(field)
  if (last.current !== field) {
    last.current = field
    if (!state.focused && state.status === 'valid') setState(field.setValue(state, state.value).state)
  }
  useLayoutEffect(() => {
    const el = ref.current
    if (el && caret.current !== null && document.activeElement === el) {
      if (caret.current === 'all') el.select()
      else el.setSelectionRange(caret.current, caret.current)
    }
    caret.current = null
  })
  const apply = (next: { state: NumericInputState; caret: number }) => {
    caret.current = next.caret
    setState(next.state)
  }
  const position = () => ref.current?.selectionStart ?? undefined
  return {
    state,
    inputProps: {
      ref,
      value: state.text,
      inputMode: 'decimal' as const,
      dir: 'ltr' as const,
      onChange: (e: { target: HTMLInputElement }) => apply(field.input(state, e.target.value, e.target.selectionStart ?? undefined)),
      onPaste: (e: React.ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault()
        const el = e.currentTarget
        apply(field.paste(state, e.clipboardData.getData('text'), { start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 }))
      },
      onFocus: () => {
        const el = ref.current
        // Tab selects the whole value; rewriting the text for editing must not lose that.
        const all = el !== null && el.value !== '' && el.selectionStart === 0 && el.selectionEnd === el.value.length
        // Finish the rewrite inside the focus event, so a selection made right after it (mouse, autofill) survives.
        flushSync(() => {
          apply(field.focus(state, position()))
          if (all) caret.current = 'all'
        })
      },
      onBlur: () => apply(field.blur(state, position())),
    },
  }
}
