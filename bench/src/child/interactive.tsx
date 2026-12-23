/** Drives the amount field the way a person does, key by key, and reports facts. It does not know what is right. */
import { queryAllByRole } from '@testing-library/dom'
import { act, createElement, useState, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import type { Step } from '../types.ts'
import { CURRENCY, dropMarks, EXPONENT, plain } from '../text.ts'
import type { ChildCase } from './harness.ts'

type Props = Record<string, unknown> & { value: number | null }

export async function runInteractive(item: ChildCase, exports: Record<string, unknown>): Promise<unknown> {
  const Component = exports[item.call] as ComponentType<Record<string, unknown>> | undefined
  if (Component === undefined) throw new Error(`the module does not export ${item.call}`)
  const container = document.createElement('div')
  document.body.append(container)
  const errors: unknown[] = []
  const root = createRoot(container, { onUncaughtError: (error) => void errors.push(error) })
  let reported: unknown = null
  let setProps: ((props: Props) => void) | undefined
  let latest: Props = { value: null }

  function Parent({ first }: { first: Props }) {
    const [props, set] = useState(first)
    setProps = set
    return createElement(Component as ComponentType<Record<string, unknown>>, {
      ...props,
      onChange: (value: unknown) => {
        reported = value
        latest = { ...latest, value: value as number | null }
        set(latest)
      },
    })
  }

  try {
    for (const step of (item.steps ?? []) as Step[]) {
      if (step.do === 'render') {
        latest = step.props as Props
        reported = latest.value
        await act(async () => (setProps ? setProps(latest) : root.render(createElement(Parent, { first: latest }))))
      } else {
        const input = inputs(container)[0]
        if (!input) throw new Error('no input to type into')
        if (step.do === 'type') await type(input, step.text)
        else if (step.do === 'clear') await clear(input)
        else await act(async () => input.blur())
      }
      if (errors.length > 0) throw errors[0]
    }
    return facts(container, latest, reported)
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
}

function inputs(container: HTMLElement): HTMLInputElement[] {
  return Array.from(container.querySelectorAll<HTMLInputElement>('input:not([type=hidden])'))
}

const nativeValue = (): ((this: HTMLInputElement, value: string) => void) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set as never

async function edit(input: HTMLInputElement, next: string, caret: number, inputType: string, data: string | null): Promise<void> {
  const allowed = input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType, data }))
  if (!allowed) return
  nativeValue().call(input, next)
  if (input.type !== 'number') input.setSelectionRange(caret, caret)
  input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data }))
}

async function type(input: HTMLInputElement, text: string): Promise<void> {
  await act(async () => input.focus())
  // A number input reports '' while it holds “12.”, but the reader still sees “12.”. Keep what is seen.
  let seen = input.value
  let set = input.value
  for (const key of text) {
    await act(async () => {
      if (!input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))) return
      if (input.type === 'number') {
        if (input.value !== set) seen = input.value
        seen += key
        await edit(input, seen, 0, 'insertText', key)
        set = /^-?\d*\.?\d+(e[-+]?\d+)?$/i.test(seen) ? seen : ''
      } else {
        const start = input.selectionStart ?? input.value.length
        const end = input.selectionEnd ?? start
        await edit(input, input.value.slice(0, start) + key + input.value.slice(end), start + key.length, 'insertText', key)
      }
      input.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
    })
  }
}

async function clear(input: HTMLInputElement): Promise<void> {
  await act(async () => {
    input.focus()
    if (input.type !== 'number') input.select()
  })
  await act(async () => edit(input, '', 0, 'deleteContentBackward', null))
}

function shownMinor(text: string, exponent: number): number | null {
  const number = plain(text).replace(/\u066b/g, '.').replace(/[,\u066c' ]/g, '')
  return /^\d+(\.\d*)?$/.test(number) ? Math.round(Number(number) * 10 ** exponent) : null
}

function facts(container: HTMLElement, props: Props, reported: unknown): Record<string, unknown> {
  const all = inputs(container)
  const input = all[0]
  const label = String(props['label'] ?? '')
  const error = typeof props['error'] === 'string' ? props['error'] : ''
  const currency = props['currency'] as keyof typeof EXPONENT
  const named = (role: string): Element[] => queryAllByRole(container, role, { name: (name) => plain(name).includes(plain(label)) })
  const ids = ['aria-describedby', 'aria-errormessage', 'aria-labelledby'].flatMap((a) => (input?.getAttribute(a) ?? '').split(/\s+/)).filter(Boolean)
  const linked = ids.map((id) => document.getElementById(id)?.textContent ?? '')
  const live = Array.from(container.querySelectorAll('[role=alert],[role=status],[aria-live=polite],[aria-live=assertive],label,output'), (el) => el.textContent ?? '')
  const names = [input?.getAttribute('aria-label') ?? '', input?.placeholder ?? '', ...linked, container.textContent ?? '']
  const has = (texts: string[], what: string): boolean => what !== '' && texts.some((t) => plain(t).includes(plain(what)))
  return {
    inputs: all.length,
    reported,
    named: [...named('textbox'), ...named('spinbutton')].some((el) => el === input),
    errorShown: has([container.textContent ?? ''], error),
    errorLinked: has([...linked, ...live], error),
    invalid: input?.getAttribute('aria-invalid') === 'true',
    shownMinor: input ? shownMinor(input.value, EXPONENT[currency]) : null,
    currencyShown: CURRENCY[currency].test(dropMarks(names.map(plain).join(' '))),
    numericKeyboard: input !== undefined && (/^(decimal|numeric)$/.test(input.getAttribute('inputmode') ?? '') || /^(number|tel)$/.test(input.type)),
    inputDir: input?.getAttribute('dir') ?? (input?.style.direction || null),
  }
}
