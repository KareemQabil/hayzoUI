/**
 * useSlider / useRangeSlider — a number, or a from–to pair, on native `<input type="range">` elements, with the range
 * engine of @hayzo/headless doing the arithmetic (exact steps, thumbs that do not pass each other).
 *
 *   const volume = useSlider({ defaultValue: 40 })
 *   <label {...volume.getLabelProps()}>الصوت</label> <input {...volume.getInputProps()} />
 *
 * On a bare input the browser draws and drags; the arrows are answered here, because the minimum of a right-to-left
 * slider is on the right and ArrowLeft must go up. To draw your own, spread `getTrackProps` on the track and place each
 * thumb with `thumbs[n].percent` from the inline start.
 */
import { useReducer, useRef, type ChangeEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import type { DisplayNumerals } from '@hayzo/arabic'
import { formatNumber } from '@hayzo/arabic/number'
import { keyInputFromEvent } from '@hayzo/headless/keyboard'
import { createRange, type RangeAction, type RangeState, type RangeThumb } from '@hayzo/headless/range'
import { fieldControlAria, hasMessage, useFieldIds, type FieldIds } from '../../behavior/field'
import { useControllableState } from '../../platform/controllable'
import { useNavigationEnvironment, type NavigationDirection, type NavigationEnvironmentOptions } from '../../internal/nav-kit'
import { SLIDER_LABELS, type SliderLabels } from './labels'

export interface SliderBaseOptions extends NavigationEnvironmentOptions {
  /** Default 0. */
  min?: number
  /** Default 100. */
  max?: number
  /** Default 1. Any positive decimal; stepping is exact. */
  step?: number
  /** PageUp / PageDown / Shift+arrow. Default 10 × step. */
  largeStep?: number
  orientation?: 'horizontal' | 'vertical'
  /** What is shown and read out for a value. Default: the number in the display numerals. */
  formatValue?: (value: number, numerals: DisplayNumerals) => string
  disabled?: boolean
  readOnly?: boolean
  /** Name in a form. A range sends two entries, the lower first. */
  name?: string
  id?: string
  description?: ReactNode
  error?: ReactNode
  invalid?: boolean
  labels?: Partial<SliderLabels>
}

export interface SliderInputProps {
  ref: (node: HTMLInputElement | null) => void
  type: 'range'
  id: string
  name: string | undefined
  min: number
  max: number
  step: number
  value: number
  disabled: boolean
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-valuetext': string
  'aria-orientation'?: 'vertical'
  'aria-describedby'?: string
  'aria-invalid'?: true
  'aria-readonly'?: true
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
  onPointerUp: () => void
  onBlur: () => void
}

export interface SliderTrackProps {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void
  onPointerMove: (event: PointerEvent<HTMLElement>) => void
  onPointerUp: (event: PointerEvent<HTMLElement>) => void
  onPointerCancel: (event: PointerEvent<HTMLElement>) => void
  onMouseDown: (event: MouseEvent<HTMLElement>) => void
}

interface SliderShared {
  thumbs: readonly RangeThumb[]
  /** 0…1 along the value axis: the part of the track to fill. */
  fill: { from: number; to: number }
  ids: FieldIds
  invalid: boolean
  dragging: boolean
  numerals: DisplayNumerals
  /** The value, or «من ٢٠ إلى ٨٠», as it is read out. */
  valueText: string
  formatValue: (value: number) => string
  /** 0…1 from the minimum. */
  percentOf: (value: number) => number
  /** For an element that has the length of the track; it answers presses and drags anywhere on it. */
  getTrackProps: () => SliderTrackProps
  getDescriptionProps: () => { id: string }
  getErrorProps: () => { id: string }
}

interface CoreOptions extends SliderBaseOptions {
  values: readonly number[] | undefined
  defaultValues: readonly number[]
  minDistance?: number
  onValues: (values: readonly number[]) => void
  onCommit: (values: readonly number[]) => void
}

function useSliderCore(options: CoreOptions): SliderShared & { values: readonly number[]; input: (index: number) => SliderInputProps } {
  const { min, max, step, largeStep, orientation = 'horizontal', minDistance, disabled = false, readOnly = false, name, id, description, error, invalid = false, formatValue } = options
  const { language, numerals, directionAt } = useNavigationEnvironment(options)
  const labels = { ...SLIDER_LABELS[language], ...options.labels }
  const ids = useFieldIds(id)
  const nodes = useRef<(HTMLInputElement | null)[]>([])
  const gesture = useRef<{ active: number | null; dragging: boolean; dir: NavigationDirection; dirty: boolean; pointer: number }>({ active: null, dragging: false, dir: 'rtl', dirty: false, pointer: -1 })
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  // Two views of one engine: `dir` only matters where a pointer or a horizontal arrow is read, and it is known there.
  const rangeIn = (dir: NavigationDirection) => createRange({ min, max, step, largeStep, orientation, minDistance, dir })
  const range = rangeIn('ltr')
  const [stated, setStated] = useControllableState<readonly number[]>(options.values, options.defaultValues, options.onValues)
  const values = range.normalize(stated)
  const latest = useRef<readonly number[]>(values)
  latest.current = values

  const thumbs = range.thumbs(values)
  const say = (value: number) => (formatValue ? formatValue(value, numerals) : formatNumber(value, { numerals }))
  const locked = disabled || readOnly

  const send = (action: RangeAction, dir: NavigationDirection) => {
    const { active, dragging } = gesture.current
    const before: RangeState = { values: latest.current, active, dragging }
    const { state, effects } = rangeIn(dir).reduce(before, action)
    gesture.current = { ...gesture.current, active: state.active, dragging: state.dragging }
    for (const effect of effects) {
      if (effect.type === 'focusThumb') nodes.current[effect.index]?.focus({ preventScroll: true })
      else if (effect.type === 'change') {
        latest.current = effect.values
        gesture.current.dirty = true
        setStated(effect.values, undefined)
      } else commit()
    }
    // A parent that keeps its own value gets it back on screen, and the next move starts from it.
    redraw()
  }
  /** Once per interaction, and only when it changed something. */
  const commit = () => {
    if (!gesture.current.dirty) return
    gesture.current.dirty = false
    options.onCommit(latest.current)
  }

  const positionOf = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (orientation === 'vertical') return box.height > 0 ? (event.clientY - box.top) / box.height : 0
    return box.width > 0 ? (event.clientX - box.left) / box.width : 0
  }
  const release = (event: PointerEvent<HTMLElement>) => {
    if (!gesture.current.dragging || event.pointerId !== gesture.current.pointer) return
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    send({ type: 'pointerUp' }, gesture.current.dir)
  }

  const hasError = hasMessage(error)
  const aria = fieldControlAria({ ids, hasDescription: hasMessage(description), hasError, invalid })
  const several = values.length > 1
  const percents = thumbs.map((thumb) => thumb.percent)

  return {
    values,
    thumbs,
    fill: { from: several ? percents[0]! : 0, to: percents[percents.length - 1] ?? 0 },
    ids,
    invalid: invalid || hasError,
    dragging: gesture.current.dragging,
    numerals,
    valueText: several ? labels.range(say(values[0]!), say(values[values.length - 1]!)) : say(values[0]!),
    formatValue: say,
    percentOf: range.percentOf,
    getTrackProps: () => ({
      onPointerDown: (event) => {
        if (locked || event.button !== 0) return
        // A second finger waits until the first lets go. Without its capture the first drag ended somewhere unseen.
        const { dragging, pointer } = gesture.current
        if (dragging && pointer !== event.pointerId && (event.currentTarget.hasPointerCapture?.(pointer) ?? true)) return
        gesture.current.pointer = event.pointerId
        gesture.current.dir = directionAt(event.currentTarget)
        event.currentTarget.setPointerCapture?.(event.pointerId)
        send({ type: 'pointerDown', position: positionOf(event) }, gesture.current.dir)
      },
      onPointerMove: (event) => {
        if (gesture.current.dragging && !locked && event.pointerId === gesture.current.pointer) send({ type: 'pointerMove', position: positionOf(event) }, gesture.current.dir)
      },
      onPointerUp: release,
      onPointerCancel: release,
      // The press has already put focus on the thumb; the browser would take it away again.
      onMouseDown: (event) => event.preventDefault(),
    }),
    getDescriptionProps: () => ({ id: ids.description }),
    getErrorProps: () => ({ id: ids.error }),
    input: (index) => {
      const thumb = thumbs[index]!
      const own = several ? `${ids.control}-${index}` : ids.control
      return {
        ref: (node) => void (nodes.current[index] = node),
        ...aria,
        type: 'range',
        id: own,
        name,
        min: thumb.min,
        max: thumb.max,
        step: range.step,
        value: thumb.value,
        disabled,
        // «السعر» + «الحد الأدنى»: the input refers to itself for the second half of its name.
        ...(several ? { 'aria-label': index === 0 ? labels.lower : labels.upper, 'aria-labelledby': `${ids.label} ${own}` } : null),
        'aria-valuetext': say(thumb.value),
        'aria-orientation': orientation === 'vertical' ? 'vertical' : undefined,
        'aria-readonly': readOnly ? true : undefined,
        onChange: (event) => {
          // A native drag of a bare input, or a screen reader's own «increase» gesture.
          if (locked) return redraw()
          const moved = range.move(latest.current, index, Number(event.currentTarget.value))
          if (moved.values[index] !== latest.current[index]) {
            latest.current = moved.values
            gesture.current.dirty = true
            setStated(moved.values, undefined)
          }
          redraw()
        },
        onKeyDown: (event) => {
          const key = keyInputFromEvent(event)
          const dir = directionAt(event.currentTarget)
          if (rangeIn(dir).keyIntent(key) === null) return
          event.preventDefault()
          if (!locked) send({ type: 'key', index, key }, dir)
        },
        onPointerUp: commit,
        onBlur: commit,
      }
    },
  }
}

export interface UseSliderOptions extends SliderBaseOptions {
  value?: number
  /** Default: `min`. */
  defaultValue?: number
  /** Called for every step of a drag. */
  onValueChange?: (value: number) => void
  /** Called once when the drag or the key press is over: the one to save. */
  onValueCommit?: (value: number) => void
}
export interface SliderState extends SliderShared {
  value: number
  getLabelProps: () => { id: string; htmlFor: string }
  /** For any `<input>`. */
  getInputProps: () => SliderInputProps
}

export function useSlider(options: UseSliderOptions = {}): SliderState {
  const { value, defaultValue, onValueChange, onValueCommit, ...base } = options
  const { values, input, ...core } = useSliderCore({
    ...base,
    values: value === undefined ? undefined : [value],
    defaultValues: [defaultValue ?? base.min ?? 0],
    onValues: (next) => onValueChange?.(next[0]!),
    onCommit: (next) => onValueCommit?.(next[0]!),
  })
  return { ...core, value: values[0]!, getInputProps: () => input(0), getLabelProps: () => ({ id: core.ids.label, htmlFor: core.ids.control }) }
}

/** `[from, to]`, always in that order. */
export type RangeSliderValue = readonly [from: number, to: number]

export interface UseRangeSliderOptions extends SliderBaseOptions {
  value?: RangeSliderValue
  /** Default: `[min, max]`. */
  defaultValue?: RangeSliderValue
  onValueChange?: (value: RangeSliderValue) => void
  onValueCommit?: (value: RangeSliderValue) => void
  /** Smallest distance between the two values. Default 0. */
  minDistance?: number
}
export interface RangeSliderState extends SliderShared {
  value: RangeSliderValue
  getLabelProps: () => { id: string }
  /** For the element that holds both inputs. */
  getGroupProps: () => { role: 'group'; id: string; 'aria-labelledby': string }
  getInputProps: (which: 'from' | 'to') => SliderInputProps
}

export function useRangeSlider(options: UseRangeSliderOptions = {}): RangeSliderState {
  const { value, defaultValue, onValueChange, onValueCommit, ...base } = options
  const pair = (values: readonly number[]): RangeSliderValue => [values[0]!, values[1]!]
  const { values, input, ...core } = useSliderCore({
    ...base,
    values: value,
    defaultValues: defaultValue ?? [base.min ?? 0, base.max ?? 100],
    onValues: (next) => onValueChange?.(pair(next)),
    onCommit: (next) => onValueCommit?.(pair(next)),
  })
  return {
    ...core,
    value: pair(values),
    getLabelProps: () => ({ id: core.ids.label }),
    getGroupProps: () => ({ role: 'group', id: core.ids.control, 'aria-labelledby': core.ids.label }),
    getInputProps: (which) => input(which === 'from' ? 0 : 1),
  }
}
