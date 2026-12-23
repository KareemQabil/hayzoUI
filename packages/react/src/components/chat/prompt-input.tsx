/**
 * PromptInput — molecule.prompt-input@0.1.0. Contract: ./contract.ts. Behaviour: usePromptInput.
 *
 *   <PromptInput label="رسالتك" onSubmit={send} />
 *
 * Root passthrough: `ref` → the <textarea>; `className`, `style`, `id`, `data-*` → the root; every other attribute
 * (`name`, `autoFocus`, `aria-*`, `onPaste`, …) → the <textarea>.
 */
import { useLayoutEffect, useRef, type ReactNode, type Ref } from 'react'
import { hasMessage } from '../../behavior/field'
import { pickLabels } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/chat/chat.css'
import { Button } from '../button'
import { Icon } from '../icon'
import { splitRest } from '../phone-field/field-kit'
import { usePromptInput, type UsePromptInputOptions } from './use-prompt-input'

export interface PromptInputLabels {
  send: string
  stop: string
}
export const PROMPT_INPUT_LABELS: { readonly ar: PromptInputLabels; readonly en: PromptInputLabels } = {
  ar: { send: 'إرسال', stop: 'إيقاف' },
  en: { send: 'Send', stop: 'Stop' },
}

interface PromptInputOwnProps extends Omit<UsePromptInputOptions, 'locale' | 'numerals' | 'autoGrow'> {
  /** Names the box for assistive technology, and is its placeholder unless `placeholder` says something else. */
  label: string
  /** What will be sent with the text: file names, images. Shown above it. Set `allowEmpty` to send them alone. */
  attachments?: ReactNode
  /** Buttons beside the text: attach a file, choose a model. */
  actions?: ReactNode
  labels?: Partial<PromptInputLabels>
  ref?: Ref<HTMLTextAreaElement>
}
export type PromptInputProps = PromptInputOwnProps & RootDomProps<'textarea', PromptInputOwnProps>

export function PromptInput({ label, attachments, actions, labels, onSubmit, streaming = false, onStop, allowEmpty, submitOnEnter, value, defaultValue, onValueChange, maxLength, contentDirection, description, error, invalid, disabled, readOnly, placeholder = label, rows = 1, maxRows = 8, id, ref, ...rest }: PromptInputProps) {
  const { locale } = useExperience()
  const words = { ...pickLabels<PromptInputLabels>(locale, PROMPT_INPUT_LABELS), ...labels }
  const prompt = usePromptInput({ onSubmit, streaming, onStop, allowEmpty, submitOnEnter, value, defaultValue, onValueChange, maxLength, contentDirection, description, error, invalid, disabled, readOnly, placeholder, rows, maxRows, id, autoGrow: true })
  const { root, control } = splitRest(rest)
  const stoppable = streaming && onStop !== undefined
  // Send and Stop take each other's place. When a reply ends by itself while the focus is on Stop, the focus would be
  // left on nothing: it goes to the text.
  const onButton = useRef(false)
  const held = { onFocus: () => void (onButton.current = true), onBlur: () => void (onButton.current = false) }
  const refocus = useRef(prompt.focus)
  refocus.current = prompt.focus
  useLayoutEffect(() => {
    if (!onButton.current) return
    onButton.current = false
    refocus.current()
  }, [stoppable])
  return (
    <div {...root} id={id} data-hz="prompt-input" data-invalid={prompt.invalid ? '' : undefined} data-disabled={disabled ? '' : undefined} data-streaming={streaming ? '' : undefined}>
      <VisuallyHidden><label {...prompt.getLabelProps()}>{label}</label></VisuallyHidden>
      <div data-slot="box" onMouseDown={(event) => {
        // The whole box is the target: a press on its empty edge puts the caret in the text.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        prompt.focus()
      }}>
        {attachments ? <div data-slot="attachments">{attachments}</div> : null}
        <textarea {...prompt.getInputProps({ ...control, ref })} data-slot="input" />
        <div data-slot="toolbar">
          <div data-slot="tools">{actions}</div>
          {prompt.counter === null ? null : <span {...prompt.getCounterProps()} data-slot="counter">{prompt.counter}</span>}
          {stoppable ? (
            <Button key="stop" variant="outline" tone="neutral" iconStart={<Icon><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></Icon>} {...prompt.getStopProps(held)}>{words.stop}</Button>
          ) : (
            <Button key="send" iconStart={<Icon name="arrow-up" />} {...prompt.getSubmitProps(held)}>{words.send}</Button>
          )}
        </div>
      </div>
      {maxLength === undefined ? null : <VisuallyHidden {...prompt.getAnnouncementProps()}>{prompt.announcement}</VisuallyHidden>}
      {hasMessage(prompt.errorMessage) ? <p {...prompt.getErrorProps()} data-slot="error" role="alert">{prompt.errorMessage}</p> : null}
      {hasMessage(description) ? <p {...prompt.getDescriptionProps()} data-slot="description">{description}</p> : null}
    </div>
  )
}
