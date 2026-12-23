/**
 * @hayzo/headless/range — slider and range-slider math.
 *
 * Value ↔ position with a step, any number of thumbs that block each other (or swap, by option), keyboard steps,
 * and logical direction: in RTL the minimum of a horizontal slider is on the right. Vertical and inverted
 * orientations are options. Steps are exact decimals (`@hayzo/arabic/number`): 0 + 0.1 + 0.1 + 0.1 is 0.3.
 *
 * Pure: positions are fractions (0…1) of the track measured from its left edge (horizontal) or top edge
 * (vertical); the binding measures the track and the pointer.
 *
 * See README.md. Evidence level: unit-verified only.
 */
import { decimal, fromUnscaled, padDecimal, toNumber, unscaledValue } from '@hayzo/arabic/number'
import type { KeyInput } from '../keyboard/index'
import type { Dir } from '../types'

export type { Dir, KeyInput }

/** The direction used when none is given. hayzoUI is Arabic-first; the React binding always passes the scope's direction. */
export const DEFAULT_RANGE_DIR: Dir = 'rtl'

export type RangeOrientation = 'horizontal' | 'vertical'

export interface RangeOptions {
  /** Default 0. */
  min?: number
  /** Default 100. */
  max?: number
  /** Default 1. Any positive decimal; stepping is exact. */
  step?: number
  /** PageUp / PageDown / Shift+arrow distance, in value units. Default 10 × step. */
  largeStep?: number
  /** Default 'rtl'. Only horizontal sliders (and the horizontal arrow keys) depend on it. */
  dir?: Dir
  /** Default 'horizontal'. */
  orientation?: RangeOrientation
  /**
   * Flip the value axis: the minimum moves to inline-end (horizontal) or to the top (vertical).
   * For a slider whose axis is physical rather than textual (audio balance, a timeline that stays left to
   * right) in an RTL interface, pass `dir: 'ltr'` instead.
   */
  inverted?: boolean
  /** What happens when one thumb meets another. 'block' (default): it stops. 'swap': it passes and they trade places. */
  crossing?: 'block' | 'swap'
  /** 'block' only: the smallest allowed distance between neighbouring thumbs, in value units. Default 0. */
  minDistance?: number
}

export type RangeErrorCode = 'INVALID_BOUNDS' | 'INVALID_STEP' | 'TOO_MANY_STEPS'

/** Thrown for developer mistakes in the options. Values and pointer positions never throw: they are clamped. */
export class RangeUsageError extends Error {
  readonly code: RangeErrorCode
  readonly fix: string
  constructor(code: RangeErrorCode, problem: string, fix: string) {
    super(`[hayzo/range:${code}] ${problem} Fix: ${fix}`)
    this.name = 'RangeUsageError'
    this.code = code
    this.fix = fix
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

export interface RangeThumb {
  index: number
  value: number
  /** 0…1 along the value axis (0 = min). */
  percent: number
  /** 0…1 from the left edge (horizontal) or the top edge (vertical): what to position the thumb with. */
  position: number
  /** aria-valuemin / aria-valuemax of this thumb: narrowed by its neighbours when thumbs block each other. */
  min: number
  max: number
}

export interface RangeMove {
  values: number[]
  /** Where the moved thumb is now (it changes only when thumbs swap). */
  index: number
}

export interface RangeKeyResult extends RangeMove {
  /** False when the key is not the slider's: do not call preventDefault. */
  handled: boolean
}

export interface RangeState {
  readonly values: readonly number[]
  /** The thumb being dragged or last focused. */
  readonly active: number | null
  readonly dragging: boolean
}

export type RangeAction =
  /** `position` is the pointer's fraction along the track from its left / top edge. Picks the nearest thumb. */
  | { type: 'pointerDown'; position: number }
  | { type: 'pointerMove'; position: number }
  | { type: 'pointerUp' }
  | { type: 'key'; index: number; key: KeyInput }
  | { type: 'setValues'; values: readonly number[] }
  | { type: 'focus'; index: number }
  | { type: 'blur' }

export type RangeEffect =
  /** The values changed (fires during a drag). */
  | { type: 'change'; values: readonly number[] }
  /** The interaction ended: a key press, or the pointer was released. */
  | { type: 'commit'; values: readonly number[] }
  /** Move DOM focus to this thumb (after a pointer press, or when thumbs swapped). */
  | { type: 'focusThumb'; index: number }

export interface RangeTransition {
  readonly state: RangeState
  readonly effects: readonly RangeEffect[]
}

/** The intent of a key, before it is applied to a thumb. */
export type RangeKeyIntent = { type: 'step'; steps: number } | { type: 'min' } | { type: 'max' }

export interface Range {
  readonly min: number
  /** The highest reachable value: `max` itself when it is on a step, otherwise the last step below it. */
  readonly max: number
  readonly step: number
  /** Number of steps between min and max. */
  readonly steps: number
  readonly dir: Dir
  readonly orientation: RangeOrientation
  readonly inverted: boolean
  readonly crossing: 'block' | 'swap'
  /** The nearest allowed value (ties go up). NaN counts as the minimum. */
  snap(value: number): number
  /** Snapped, clamped, sorted ascending, and spread to `minDistance` when thumbs block. */
  normalize(values: readonly number[]): number[]
  percentOf(value: number): number
  positionOf(value: number): number
  /** The value under a pointer at this fraction of the track (from the left / top edge). */
  valueAt(position: number): number
  /** Moves one thumb toward `target`, respecting the other thumbs. */
  move(values: readonly number[], index: number, target: number): RangeMove
  keyIntent(e: KeyInput): RangeKeyIntent | null
  key(values: readonly number[], index: number, e: KeyInput): RangeKeyResult
  /** The thumb a pointer press at `value` should grab. */
  nearestThumb(values: readonly number[], value: number): number
  thumbs(values: readonly number[]): RangeThumb[]
  /** The filled part of the track as two positions (from ≤ to): min→thumb for one thumb, first→last for several. */
  fill(values: readonly number[]): { from: number; to: number }
  initial(values?: readonly number[]): RangeState
  reduce(state: RangeState, action: RangeAction): RangeTransition
}

const NO_EFFECTS: readonly RangeEffect[] = Object.freeze([])

function sameValues(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

/**
 * `createRange()` is a 0…100 slider with step 1 in an RTL interface. Everything else is an option.
 * Throws {@link RangeUsageError} when the options cannot describe a slider.
 */
export function createRange(options: RangeOptions = {}): Range {
  const min = options.min ?? 0
  const maxOption = options.max ?? 100
  const step = options.step ?? 1
  if (!Number.isFinite(min) || !Number.isFinite(maxOption) || !(maxOption > min)) {
    throw new RangeUsageError('INVALID_BOUNDS', `min (${String(min)}) must be a finite number below max (${String(maxOption)}).`, 'pass finite numbers with min < max, e.g. { min: 0, max: 100 }.')
  }
  if (!Number.isFinite(step) || !(step > 0)) {
    throw new RangeUsageError('INVALID_STEP', `step must be a finite number above 0, got ${String(step)}.`, 'pass a positive step such as 1, 0.5 or 0.01.')
  }

  // Exact integer scaling: every value is min + k·step with k a whole number, computed on integers.
  const dMin = decimal(min)
  const dMax = decimal(maxOption)
  const dStep = decimal(step)
  const scale = Math.max(dMin.scale, dMax.scale, dStep.scale)
  const minU = unscaledValue(padDecimal(dMin, scale))
  const stepU = unscaledValue(padDecimal(dStep, scale))
  const spanU = unscaledValue(padDecimal(dMax, scale)) - minU
  const stepsBig = spanU / stepU
  if (stepsBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeUsageError('TOO_MANY_STEPS', `(max − min) / step is ${stepsBig.toString()} steps, beyond exact integer range.`, 'use a larger step or a narrower range.')
  }
  const steps = Number(stepsBig)
  const valueOfIndex = (k: number): number => toNumber(fromUnscaled(minU + BigInt(k) * stepU, scale)).value
  const max = valueOfIndex(steps)

  const clampIndex = (k: number): number => (k < 0 ? 0 : k > steps ? steps : k)

  /** Nearest step index of any number, computed exactly (ties go up). */
  const indexOf = (value: number): number => {
    if (Number.isNaN(value)) return 0
    if (value === Infinity) return steps
    if (value === -Infinity) return 0
    const d = decimal(value)
    const s = Math.max(scale, d.scale)
    const lift = 10n ** BigInt(s - scale)
    const offset = unscaledValue(padDecimal(d, s)) - minU * lift
    const unit = stepU * lift
    if (offset <= 0n) return 0
    const k = (2n * offset + unit) / (2n * unit)
    return k >= stepsBig ? steps : Number(k)
  }

  const dir = options.dir ?? DEFAULT_RANGE_DIR
  const orientation = options.orientation ?? 'horizontal'
  const inverted = options.inverted === true
  const crossing = options.crossing ?? 'block'
  /** True when the minimum sits at the left edge (horizontal) or the top edge (vertical). */
  const minAtOrigin = orientation === 'horizontal' ? (dir === 'ltr') !== inverted : inverted

  const stepsOf = (distance: number | undefined, fallback: number): number => {
    if (distance === undefined || !Number.isFinite(distance) || distance <= 0) return fallback
    return Math.max(1, Math.round(distance / step))
  }
  const largeSteps = Math.min(Math.max(1, steps), stepsOf(options.largeStep, 10))
  const gap = crossing === 'block' ? Math.min(steps, stepsOf(options.minDistance, 0)) : 0

  const fraction = (n: number): number => (Number.isNaN(n) ? 0 : n < 0 ? 0 : n > 1 ? 1 : n)
  const percentOfIndex = (k: number): number => (valueOfIndex(k) - min) / (maxOption - min)
  const positionOfIndex = (k: number): number => {
    const p = percentOfIndex(k)
    return minAtOrigin ? p : 1 - p
  }

  const toIndices = (values: readonly number[]): number[] => {
    const out = values.map(indexOf).sort((a, b) => a - b)
    if (gap > 0) {
      for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i]!, out[i - 1]! + gap)
      for (let i = out.length - 1; i >= 0; i--) {
        const ceiling = i === out.length - 1 ? steps : out[i + 1]! - gap
        out[i] = clampIndex(Math.min(out[i]!, ceiling))
      }
    }
    return out
  }

  const moveIndices = (indices: readonly number[], index: number, target: number): { indices: number[]; index: number } => {
    const current = indices[index]
    if (current === undefined) return { indices: [...indices], index }
    const wanted = clampIndex(target)
    if (crossing === 'block') {
      const floor = index === 0 ? 0 : indices[index - 1]! + gap
      const ceiling = index === indices.length - 1 ? steps : indices[index + 1]! - gap
      const next = [...indices]
      next[index] = Math.max(floor, Math.min(ceiling, wanted))
      // Thumbs squeezed closer than the gap (too many for the track) never move backwards.
      if (floor > ceiling) next[index] = current
      return { indices: next, index }
    }
    const others = indices.filter((_, i) => i !== index)
    // Passing a thumb that sits exactly on the target: the moving thumb ends up beyond it in its direction of travel.
    const place = wanted >= current ? others.filter((k) => k <= wanted).length : others.filter((k) => k < wanted).length
    const next = [...others]
    next.splice(place, 0, wanted)
    return { indices: next, index: place }
  }

  const keyIntent = (e: KeyInput): RangeKeyIntent | null => {
    if (e.alt || e.ctrl || e.meta) return null
    const size = e.shift ? largeSteps : 1
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowLeft': {
        // The arrow that points toward the maximum increases. On a vertical slider the horizontal arrows
        // follow the text direction only.
        const rightIncreases = orientation === 'horizontal' ? minAtOrigin : dir === 'ltr'
        return { type: 'step', steps: (e.key === 'ArrowRight') === rightIncreases ? size : -size }
      }
      case 'ArrowUp':
      case 'ArrowDown': {
        const upIncreases = orientation === 'vertical' ? !inverted : true
        return { type: 'step', steps: (e.key === 'ArrowUp') === upIncreases ? size : -size }
      }
      case 'PageUp':
        return { type: 'step', steps: largeSteps }
      case 'PageDown':
        return { type: 'step', steps: -largeSteps }
      case 'Home':
        return { type: 'min' }
      case 'End':
        return { type: 'max' }
      default:
        return null
    }
  }

  const nearestIndexThumb = (indices: readonly number[], target: number): number => {
    let best = -1
    let bestDistance = Infinity
    for (let i = 0; i < indices.length; i++) {
      const distance = Math.abs(indices[i]! - target)
      // Stacked thumbs: pressing above them grabs the last one, pressing below (or on) them the first.
      if (distance < bestDistance || (distance === bestDistance && target > indices[i]!)) {
        best = i
        bestDistance = distance
      }
    }
    return best
  }

  const range: Range = {
    min,
    max,
    step,
    steps,
    dir,
    orientation,
    inverted,
    crossing,
    snap: (value) => valueOfIndex(indexOf(value)),
    normalize: (values) => toIndices(values).map(valueOfIndex),
    percentOf: (value) => percentOfIndex(indexOf(value)),
    positionOf: (value) => positionOfIndex(indexOf(value)),
    valueAt(position) {
      const f = fraction(position)
      const p = minAtOrigin ? f : 1 - f
      return valueOfIndex(clampIndex(Math.round((p * (maxOption - min)) / step)))
    },
    move(values, index, target) {
      const moved = moveIndices(toIndices(values), index, indexOf(target))
      return { values: moved.indices.map(valueOfIndex), index: moved.index }
    },
    keyIntent,
    key(values, index, e) {
      const indices = toIndices(values)
      const intent = keyIntent(e)
      const current = indices[index]
      if (intent === null || current === undefined) return { values: indices.map(valueOfIndex), index, handled: false }
      const target = intent.type === 'min' ? 0 : intent.type === 'max' ? steps : current + intent.steps
      const moved = moveIndices(indices, index, target)
      return { values: moved.indices.map(valueOfIndex), index: moved.index, handled: true }
    },
    nearestThumb: (values, value) => nearestIndexThumb(toIndices(values), indexOf(value)),
    thumbs(values) {
      const indices = toIndices(values)
      return indices.map((k, index) => {
        const floor = crossing === 'swap' || index === 0 ? 0 : indices[index - 1]! + gap
        const ceiling = crossing === 'swap' || index === indices.length - 1 ? steps : indices[index + 1]! - gap
        return {
          index,
          value: valueOfIndex(k),
          percent: percentOfIndex(k),
          position: positionOfIndex(k),
          min: valueOfIndex(Math.min(floor, k)),
          max: valueOfIndex(Math.max(ceiling, k)),
        }
      })
    },
    fill(values) {
      const indices = toIndices(values)
      if (indices.length === 0) return { from: 0, to: 0 }
      const a = positionOfIndex(indices.length === 1 ? 0 : indices[0]!)
      const b = positionOfIndex(indices[indices.length - 1]!)
      return { from: Math.min(a, b), to: Math.max(a, b) }
    },
    initial(values = [min]) {
      return { values: range.normalize(values), active: null, dragging: false }
    },
    reduce(state, action) {
      const effects: RangeEffect[] = []
      const apply = (moved: RangeMove, patch: Partial<RangeState>, commit: boolean): RangeTransition => {
        const changed = !sameValues(moved.values, state.values)
        if (changed) effects.push({ type: 'change', values: moved.values })
        if (changed && commit) effects.push({ type: 'commit', values: moved.values })
        const next: RangeState = { ...state, ...patch, values: changed ? moved.values : state.values }
        const same = !changed && next.active === state.active && next.dragging === state.dragging
        return { state: same ? state : next, effects: effects.length === 0 ? NO_EFFECTS : effects }
      }
      switch (action.type) {
        case 'pointerDown': {
          if (state.values.length === 0) return { state, effects: NO_EFFECTS }
          const target = range.valueAt(action.position)
          const moved = range.move(state.values, range.nearestThumb(state.values, target), target)
          effects.push({ type: 'focusThumb', index: moved.index })
          return apply(moved, { active: moved.index, dragging: true }, false)
        }
        case 'pointerMove': {
          if (!state.dragging || state.active === null) return { state, effects: NO_EFFECTS }
          const moved = range.move(state.values, state.active, range.valueAt(action.position))
          if (moved.index !== state.active) effects.push({ type: 'focusThumb', index: moved.index })
          return apply(moved, { active: moved.index }, false)
        }
        case 'pointerUp':
          if (!state.dragging) return { state, effects: NO_EFFECTS }
          return { state: { ...state, dragging: false }, effects: [{ type: 'commit', values: state.values }] }
        case 'key': {
          const result = range.key(state.values, action.index, action.key)
          if (!result.handled) return { state, effects: NO_EFFECTS }
          if (result.index !== action.index) effects.push({ type: 'focusThumb', index: result.index })
          return apply(result, { active: result.index }, true)
        }
        case 'setValues': {
          // A value pushed in from outside (a controlled prop) is not a user change: no effects.
          const values = range.normalize(action.values)
          if (sameValues(values, state.values)) return { state, effects: NO_EFFECTS }
          // Fewer thumbs than before: the active thumb may be gone, and a drag of it ends with it.
          const orphaned = state.active !== null && state.active >= values.length
          return { state: orphaned ? { values, active: null, dragging: false } : { ...state, values }, effects: NO_EFFECTS }
        }
        case 'focus':
          if (!Number.isInteger(action.index) || action.index < 0 || action.index >= state.values.length || state.active === action.index) return { state, effects: NO_EFFECTS }
          return { state: { ...state, active: action.index }, effects: NO_EFFECTS }
        case 'blur':
          if (state.dragging || state.active === null) return { state, effects: NO_EFFECTS }
          return { state: { ...state, active: null }, effects: NO_EFFECTS }
        default: {
          const exhaustive: never = action
          void exhaustive
          return { state, effects: NO_EFFECTS }
        }
      }
    },
  }
  return range
}
