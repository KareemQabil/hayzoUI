/**
 * F3 molecule: SegmentedControl — atomic.segmented-control@0.1.0. Contract: ./contract.ts (SEGMENTED_CONTROL_CONTRACT).
 * One choice from a few that are all in view: native radios drawn as joined segments. Behaviour: `useSegmentedControl`.
 */
import type { ReactNode, Ref } from 'react'
import { hasMessage } from '../../behavior/field'
import { pickLabels } from '../../internal/locale'
import { mergeProps, type RootDomProps } from '../../internal/props'
import { RequiredMark } from '../../internal/required-mark'
import { VisuallyHidden, visuallyHiddenStyle } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/segmented-control/segmented-control.css'
import { content, joinIds, splitRootProps } from '../../internal/nav-kit'
import { useSegmentedControl, type UseSegmentedControlOptions } from './use-segmented-control'

/** Internal strings of SegmentedControl. Override any of them through `labels`. */
export const SEGMENTED_CONTROL_LABELS = { ar: { required: 'مطلوب' }, en: { required: 'required' } }
export type SegmentedControlLabels = (typeof SEGMENTED_CONTROL_LABELS)['ar']

interface SegmentedControlOwnProps<V extends string = string> extends Omit<UseSegmentedControlOptions<V>, 'direction'> {
  label: ReactNode
  /** Keeps the label for assistive technology only. */
  hideLabel?: boolean
  size?: 'sm' | 'md' | 'lg'
  /** Stretches the segments over the width of the container, in equal parts. */
  fullWidth?: boolean
  labels?: Partial<SegmentedControlLabels>
  /** The radiogroup. */
  ref?: Ref<HTMLDivElement>
}
export type SegmentedControlProps<V extends string = string> = SegmentedControlOwnProps<V> & RootDomProps<'div', SegmentedControlOwnProps>

export function SegmentedControl<V extends string = string>(props: SegmentedControlProps<V>) {
  const {
    options: _options, value: _value, defaultValue: _default, onValueChange: _change, name: _name, invalid: _invalid,
    label, hideLabel = false, description, error, size = 'md', fullWidth = false, disabled, readOnly, required, labels, id, ref, ...rest
  } = props
  const text = { ...pickLabels(useExperience().locale, SEGMENTED_CONTROL_LABELS), ...labels }
  const state = useSegmentedControl(props)
  const { root, control: passed } = splitRootProps(rest)
  const { autoFocus, ...control } = passed // Focus belongs to a radio: the group itself cannot take it.
  const group = state.getGroupProps()

  return (
    <div {...root} id={id} data-hz="segmented-control" data-size={size} data-full-width={fullWidth ? '' : undefined} data-invalid={state.invalid ? '' : undefined} data-disabled={disabled ? '' : undefined} data-readonly={readOnly ? '' : undefined}>
      <span {...state.getLabelProps()} data-slot="label" style={hideLabel ? visuallyHiddenStyle : undefined}>
        {content(label)}
        <RequiredMark required={required} text={text.required} />
      </span>
      <div {...mergeProps(control, group)} aria-describedby={joinIds(group['aria-describedby'], control['aria-describedby'])} ref={ref} data-slot="control">
        {state.options.map((option) => {
          const input = state.getInputProps(option.value)
          return (
            <label key={option.value} data-slot="segment" data-selected={option.value === state.value ? '' : undefined} data-disabled={option.disabled ? '' : undefined}>
              <input {...input} autoFocus={input.tabIndex === 0 ? (autoFocus as boolean | undefined) : undefined} data-slot="input" />
              {option.icon ? <span data-slot="icon" aria-hidden="true">{option.icon}</span> : null}
              {option.iconOnly && option.icon ? <VisuallyHidden>{content(option.label)}</VisuallyHidden> : <span data-slot="segment-label">{content(option.label)}</span>}
            </label>
          )
        })}
      </div>
      {hasMessage(error) ? <p {...state.getErrorProps()} data-slot="error">{error}</p> : null}
      {hasMessage(description) ? <p {...state.getDescriptionProps()} data-slot="description">{description}</p> : null}
    </div>
  )
}
