/**
 * usePromptInput — the behaviour of a chat box for any `<textarea>` or `<input>`: Enter sends, Shift+Enter starts a
 * line, Enter that belongs to an input method does neither, and nothing is sent while a reply is arriving.
 *
 *   const prompt = usePromptInput({ onSubmit: send })
 *   <label {...prompt.getLabelProps()}>رسالتك</label>
 *   <input {...prompt.getInputProps()} />
 *   <button {...prompt.getSubmitProps()}>إرسال</button>
 *
 * The text, its direction, its limit and its height are useTextArea's.
 */
import { useRef, type ComponentPropsWithRef, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref } from 'react'
import { sanitizeForDisplay } from '@hayzo/arabic/security'
import { mergeProps } from '../../internal/props'
import { useControllableState } from '../../platform/controllable'
import { useMergedRef } from '../../internal/field-kit'
import { useTextArea, type UseTextAreaOptions } from '../text-area'

export interface UsePromptInputOptions extends Pick<UseTextAreaOptions, 'id' | 'value' | 'defaultValue' | 'onValueChange' | 'maxLength' | 'contentDirection' | 'description' | 'error' | 'invalid' | 'disabled' | 'readOnly' | 'placeholder' | 'locale' | 'numerals' | 'autoGrow' | 'rows' | 'maxRows'> {
  /**
   * Send. The box is emptied at once; if it throws or a returned promise rejects, the text comes back, unless something else was
   * typed meanwhile.
   */
  onSubmit?: (text: string) => void | Promise<unknown>
  /** A reply is arriving: Enter keeps the text in the box, and the button stops the reply. */
  streaming?: boolean
  onStop?: () => void
  /** Something other than text can be sent, an attachment for example. `onSubmit` is then given `''`. */
  allowEmpty?: boolean
  /** Default true. False: Enter starts a line and Ctrl or ⌘ with Enter sends. */
  submitOnEnter?: boolean
}

type Control = HTMLTextAreaElement | HTMLInputElement
type ButtonGetter = (props?: ComponentPropsWithRef<'button'>) => ComponentPropsWithRef<'button'>
type PartGetter = (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>

export interface UsePromptInputResult {
  value: string | null
  canSubmit: boolean
  /** Sends what is in the box, when it can be sent. */
  submit: () => void
  stop: () => void
  focus: () => void
  errorMessage: ReactNode
  invalid: boolean
  /** «بقي 11 حرفًا», with a `maxLength`. */
  counter: string | null
  announcement: string
  /** For an `<input>` or a `<textarea>`. */
  getInputProps: <P extends object = object>(props?: P) => ComponentPropsWithRef<'textarea'> & ComponentPropsWithRef<'input'>
  getLabelProps: (props?: ComponentPropsWithRef<'label'>) => ComponentPropsWithRef<'label'>
  getDescriptionProps: PartGetter
  getErrorProps: PartGetter
  getCounterProps: PartGetter
  getAnnouncementProps: PartGetter
  getSubmitProps: ButtonGetter
  getStopProps: ButtonGetter
}

/** Enter that chooses a word in an input method. Safari ends the composition first and then sends keyCode 229. */
const belongsToInputMethod = (event: KeyboardEvent): boolean => event.nativeEvent.isComposing || event.keyCode === 229

/** False for spaces and for characters that draw nothing: a lone direction mark is an empty message. */
const hasText = (text: string): boolean => text.trim() !== '' && sanitizeForDisplay(text, 'strip').trim() !== ''

export function usePromptInput(options: UsePromptInputOptions = {}): UsePromptInputResult {
  const { onSubmit, streaming = false, onStop, allowEmpty = false, submitOnEnter = true, value: valueProp, defaultValue, onValueChange, ...rest } = options
  const [value, setValue] = useControllableState<string | null>(valueProp === '' ? null : valueProp, defaultValue || null, onValueChange ? (next) => onValueChange(next) : undefined)
  const area = useTextArea({ ...rest, value, onValueChange: (next) => setValue(next, undefined), validateOn: 'none' })
  const control = useRef<Control | null>(null)
  const refs = useMergedRef(control)
  const latest = useRef(value)
  latest.current = value

  const over = area.remaining !== null && area.remaining < 0
  const canSubmit = !options.disabled && !options.readOnly && !streaming && !over && (allowEmpty || hasText(value ?? ''))
  const focus = () => control.current?.focus()
  const submit = () => {
    if (!canSubmit) return
    const text = value ?? ''
    // Before the caller runs, so that a caller who sets the value in `onSubmit` has the last word.
    setValue(null, undefined)
    const giveBack = () => setValue(text === '' ? null : text, undefined)
    let sent: void | Promise<unknown>
    try {
      sent = onSubmit?.(text)
    } catch (error) {
      // A controlled box has not been drawn empty yet, so to its state the text would be no change.
      if (valueProp === undefined) giveBack()
      else if (value !== null) onValueChange?.(text)
      throw error
    }
    if (sent && typeof sent.then === 'function') sent.then(undefined, () => latest.current === null && giveBack())
  }
  const stop = () => {
    if (streaming) onStop?.()
  }

  const button = (props: ComponentPropsWithRef<'button'> | undefined, own: Record<string, unknown>, act: () => void) =>
    mergeProps(props as Record<string, unknown> | undefined, {
      type: 'button',
      ...own,
      onClick: () => {
        act()
        focus()
      },
    }) as ComponentPropsWithRef<'button'>

  return {
    value,
    canSubmit,
    submit,
    stop,
    focus,
    errorMessage: area.errorMessage,
    invalid: area.invalid,
    counter: area.counter,
    announcement: area.announcement,
    getInputProps: (props) => {
      const caller = (props ?? {}) as ComponentPropsWithRef<'textarea'>
      const merged: Record<string, unknown> = mergeProps(area.getTextAreaProps({ ...caller, ref: refs(caller.ref as Ref<unknown>) }) as Record<string, unknown>, {
        enterKeyHint: submitOnEnter ? 'send' : 'enter',
        onKeyDown: (event: KeyboardEvent<Control>) => {
          if (event.key !== 'Enter' || belongsToInputMethod(event)) return
          const command = event.ctrlKey || event.metaKey
          if (event.shiftKey || event.altKey || !(command || submitOnEnter)) return
          // Also when it cannot be sent: Enter never leaves an empty line behind, and never submits a form around.
          event.preventDefault()
          submit()
        },
      })
      // `rows` belongs to a textarea; an <input> is given none unless it was asked for.
      if (options.rows === undefined && !options.autoGrow) delete merged.rows
      return merged as ReturnType<UsePromptInputResult['getInputProps']>
    },
    getLabelProps: area.getLabelProps,
    getDescriptionProps: area.getDescriptionProps,
    getErrorProps: area.getErrorProps,
    getCounterProps: area.getCounterProps,
    getAnnouncementProps: area.getAnnouncementProps,
    getSubmitProps: (props) => button(props, { disabled: !canSubmit }, submit),
    getStopProps: (props) =>
      mergeProps(button(props, { disabled: !streaming }, () => {}) as Record<string, unknown>, {
        // The second click of a double click on «إرسال» lands on this button when it takes its place.
        onClick: (event: MouseEvent) => {
          if (event.detail <= 1) stop()
        },
      }) as ComponentPropsWithRef<'button'>,
  }
}
