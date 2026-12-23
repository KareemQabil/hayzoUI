/**
 * TextArea — atomic.text-area@0.1.0. Contract: ./contract.ts. Behaviour: useTextArea; style: text-area.css.
 *
 *   <TextArea label="ملاحظة للمندوب" maxLength={280} autoGrow />
 *
 * Root passthrough: `ref` → the <textarea>; `className`, `style`, `id`, `data-*` → the root; every other attribute
 * (`name`, `autoFocus`, `spellCheck`, `aria-*`, `onFocus`, …) → the <textarea>.
 */
import type { ReactNode, Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { pickLabels } from '../../internal/locale'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/text-area/text-area.css'
import { FieldShell, splitRest } from '../../internal/field-kit'
import { TEXT_AREA_LABELS, useTextArea, type TextAreaLabels, type UseTextAreaOptions } from './use-text-area'

interface TextAreaOwnProps extends Omit<UseTextAreaOptions, 'locale' | 'numerals'> {
  label: ReactNode
  ref?: Ref<HTMLTextAreaElement>
}

export type TextAreaProps = TextAreaOwnProps & RootDomProps<'textarea', TextAreaOwnProps>

export function TextArea({ label, value, defaultValue, onValueChange, maxLength, counter, autoGrow, rows, maxRows, contentDirection, validateOn, placeholder, labels, id, description, error, invalid, required, disabled, readOnly, ref, ...rest }: TextAreaProps) {
  const { locale } = useExperience()
  const options: UseTextAreaOptions = { value, defaultValue, onValueChange, maxLength, counter, autoGrow, rows, maxRows, contentDirection, validateOn, placeholder, labels, id, description, error, invalid, required, disabled, readOnly }
  const area = useTextArea(options)
  const text = { ...pickLabels<TextAreaLabels>(locale, TEXT_AREA_LABELS), ...labels }
  const { root, control } = splitRest(rest)
  const over = area.remaining !== null && area.remaining < 0
  return (
    <FieldShell
      name="text-area"
      id={id}
      chrome={area}
      label={label}
      requiredLabel={text.required}
      description={description}
      options={options}
      root={root}
      hooks={{ 'data-autogrow': autoGrow ? '' : undefined, 'data-over': over ? '' : undefined }}
      footer={area.counter === null ? null : <p {...area.getCounterProps()} data-slot="counter">{area.counter}</p>}
    >
      <div data-slot="control">
        <textarea {...area.getTextAreaProps({ ...control, ref })} data-slot="input" />
      </div>
      {maxLength === undefined ? null : <VisuallyHidden {...area.getAnnouncementProps()} data-slot="status">{area.announcement}</VisuallyHidden>}
    </FieldShell>
  )
}
