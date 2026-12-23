/**
 * F3 molecule: Slider and RangeSlider — atomic.slider@0.1.0, atomic.range-slider@0.1.0. Contracts: ./contract.ts.
 * A track with one thumb or two. Each thumb holds a real `<input type="range">` for the keyboard, forms and assistive
 * technology; the track answers the pointer. Behaviour: `useSlider`, `useRangeSlider`.
 */
import { useCallback, useRef, type CSSProperties, type ReactNode, type Ref } from 'react'
import { hasMessage } from '../../behavior/field'
import { mergeProps, useMergedRefs, type RootDomProps } from '../../internal/props'
import { visuallyHiddenStyle } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/slider/slider.css'
import { content, joinIds, splitRootProps } from '../../internal/nav-kit'
import { useRangeSlider, useSlider, type RangeSliderState, type SliderBaseOptions, type SliderInputProps, type SliderState, type UseRangeSliderOptions, type UseSliderOptions } from './use-slider'

export interface SliderMark {
  value: number
  /** Shown under the mark. */
  label?: ReactNode
}

interface SliderLook {
  label: ReactNode
  /** Keeps the label for assistive technology only. */
  hideLabel?: boolean
  /** The value beside the label. Default true. */
  showValue?: boolean
  marks?: readonly (number | SliderMark)[]
  /** For a scale that is physical rather than textual (sound balance, a time line): keeps its own direction. */
  contentDirection?: 'ltr' | 'rtl'
}
type FromScope = 'locale' | 'numerals' | 'direction'

interface SliderOwnProps extends Omit<UseSliderOptions, FromScope>, SliderLook {
  /** The `<input type="range">`. */
  ref?: Ref<HTMLInputElement>
}
export type SliderProps = SliderOwnProps & RootDomProps<'div', SliderOwnProps>

interface RangeSliderOwnProps extends Omit<UseRangeSliderOptions, FromScope>, SliderLook {
  /** The group that holds both inputs. */
  ref?: Ref<HTMLDivElement>
}
export type RangeSliderProps = RangeSliderOwnProps & RootDomProps<'div', RangeSliderOwnProps>

const at = (percent: number) => ({ '--_at': `${percent * 100}%` }) as CSSProperties

type ShellProps = Omit<SliderLook, 'label' | 'hideLabel'> & Pick<SliderBaseOptions, 'orientation' | 'disabled' | 'readOnly' | 'description' | 'error' | 'id'> & {
  name: 'slider' | 'range-slider'
  root: Record<string, unknown>
  state: SliderState | RangeSliderState
  labelNode: ReactNode
  group?: Record<string, unknown>
  inputs: readonly (SliderInputProps & Record<string, unknown>)[]
}

function Shell({ name, root, id, state, labelNode, group, inputs, showValue = true, marks, contentDirection, orientation = 'horizontal', disabled, readOnly, description, error }: ShellProps) {
  const points = (marks ?? []).map((mark): SliderMark => (typeof mark === 'number' ? { value: mark } : mark))
  const withText = points.some((mark) => hasMessage(mark.label))
  return (
    <div {...root} id={id} data-hz={name} data-orientation={orientation} data-disabled={disabled ? '' : undefined} data-readonly={readOnly ? '' : undefined} data-invalid={state.invalid ? '' : undefined} data-dragging={state.dragging ? '' : undefined}>
      <div data-slot="header">
        {labelNode}
        {/* Already read out as the value of the slider itself. */}
        {showValue ? <span data-slot="value" aria-hidden="true"><bdi>{state.valueText}</bdi></span> : null}
      </div>
      <div {...group} data-slot="control" data-marks={withText ? 'labelled' : points.length ? 'plain' : undefined} dir={contentDirection}>
        <div {...state.getTrackProps()} data-slot="track">
          <span data-slot="fill" style={{ '--_from': `${state.fill.from * 100}%`, '--_to': `${state.fill.to * 100}%` } as CSSProperties} />
          {points.map((mark) => {
            const percent = state.percentOf(mark.value)
            return (
              <span key={mark.value} data-slot="mark" data-filled={percent >= state.fill.from && percent <= state.fill.to ? '' : undefined} aria-hidden="true" style={at(percent)}>
                {hasMessage(mark.label) ? <span data-slot="mark-label">{content(mark.label)}</span> : null}
              </span>
            )
          })}
          {inputs.map((input, index) => (
            <span key={index} data-slot="thumb" style={at(state.thumbs[index]!.percent)}>
              <input {...input} data-slot="input" />
            </span>
          ))}
        </div>
      </div>
      {hasMessage(error) ? <p {...state.getErrorProps()} data-slot="error">{error}</p> : null}
      {hasMessage(description) ? <p {...state.getDescriptionProps()} data-slot="description">{description}</p> : null}
    </div>
  )
}

/** The getter returns a new callback each render; a caller's ref must not be detached and attached for that. */
function useStableRef(ref: (node: HTMLInputElement | null) => void) {
  const latest = useRef(ref)
  latest.current = ref
  return useCallback((node: HTMLInputElement | null) => latest.current(node), [])
}

/** Takes the hook's own options out of the props, leaves what goes to the DOM. */
function splitSliderProps(props: SliderProps | RangeSliderProps) {
  const {
    label, hideLabel, showValue, marks, contentDirection, orientation, disabled, readOnly, description, error, id, ref: _ref,
    min: _min, max: _max, step: _step, largeStep: _large, formatValue: _format, name: _name, invalid: _invalid, labels: _labels,
    value: _value, defaultValue: _default, onValueChange: _change, onValueCommit: _commit, minDistance: _distance, ...rest
  } = props as RangeSliderProps
  const { root, control } = splitRootProps(rest)
  return { label, hidden: hideLabel ? visuallyHiddenStyle : undefined, control, shell: { root, showValue, marks, contentDirection, orientation, disabled, readOnly, description, error, id } }
}

export function Slider(props: SliderProps) {
  useExperience()
  const { label, hidden, control, shell } = splitSliderProps(props)
  const state = useSlider({ ...props, direction: props.contentDirection })
  const own = state.getInputProps()
  const input = { ...mergeProps(control, { ...own }), 'aria-describedby': joinIds(own['aria-describedby'], control['aria-describedby']), ref: useMergedRefs(useStableRef(own.ref), props.ref) }
  return <Shell {...shell} name="slider" state={state} inputs={[input]} labelNode={<label {...state.getLabelProps()} data-slot="label" style={hidden}>{content(label)}</label>} />
}

export function RangeSlider(props: RangeSliderProps) {
  useExperience()
  const { label, hidden, control, shell } = splitSliderProps(props)
  const state = useRangeSlider({ ...props, direction: props.contentDirection })
  const { autoFocus, ...onGroup } = control
  return (
    <Shell
      {...shell}
      name="range-slider"
      state={state}
      group={{ ...onGroup, ...state.getGroupProps(), ref: props.ref }}
      inputs={(['from', 'to'] as const).map((which) => ({ ...state.getInputProps(which), autoFocus: which === 'from' ? autoFocus : undefined }))}
      labelNode={<span {...state.getLabelProps()} data-slot="label" style={hidden}>{content(label)}</span>}
    />
  )
}
