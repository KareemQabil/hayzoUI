// What a project on another component library writes to put the number engine behind its own `<input>`.
import { useLayoutEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react'
import { createNumericInput, type NumericInputUpdate } from '@hayzo/headless/numeric-input'

const engine = createNumericInput({ numerals: 'arab' })

export function useAmountInput() {
  const [state, setState] = useState(() => engine.initial())
  const ref = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (caret.current !== null && document.activeElement === ref.current) ref.current?.setSelectionRange(caret.current, caret.current)
    caret.current = null
  })
  const apply = (next: NumericInputUpdate) => {
    caret.current = next.caret
    setState(next.state)
  }
  const selection = () => ({ start: ref.current?.selectionStart ?? 0, end: ref.current?.selectionEnd ?? 0 })
  return {
    value: state.value,
    error: state.error?.code ?? null,
    inputProps: {
      ref,
      dir: 'ltr' as const,
      inputMode: 'decimal' as const,
      value: state.text,
      onChange: (event: FormEvent<HTMLInputElement>) => apply(engine.input(state, event.currentTarget.value, selection().start)),
      onPaste: (event: ClipboardEvent<HTMLInputElement>) => {
        event.preventDefault()
        apply(engine.paste(state, event.clipboardData.getData('text'), selection()))
      },
      onFocus: () => apply(engine.focus(state, selection().start)),
      onBlur: () => apply(engine.blur(state)),
    },
  }
}
