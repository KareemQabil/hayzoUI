/**
 * useStepper — a wizard's state (the stepper engine of @hayzo/headless) with prop-getters for any markup.
 *
 *   const steps = useStepper({ steps: ['address', 'payment', 'review'] })
 *   <button {...steps.getStepProps('payment')}>٢ الدفع</button> <button {...steps.getNextProps()}>التالي</button>
 *
 * A move that is refused changes nothing and leaves its reason in `blocked`.
 */
import { useEffect, useId, useRef, useState } from 'react'
import type { DisplayNumerals } from '@hayzo/arabic'
import {
  createStepper,
  describeStepper,
  describeStepperBlock,
  stepChevron,
  type StepDefinition,
  type StepMove,
  type StepperAction,
  type StepperBlockCode,
  type StepperState as EngineState,
  type StepperView,
  type StepValidity,
  type StepView,
} from '@hayzo/headless/stepper'
import { useNavigationEnvironment, type NavigationEnvironmentOptions } from '../../internal/nav-kit'

export type StepperValidity = StepValidity
export interface StepperBlocked {
  code: StepperBlockCode
  /** The step at fault. */
  step: string
  /** What `canAdvance` gave as its reason. */
  reason?: unknown
  /** A neutral sentence in the interface language, or `reason` when that is a string. */
  message: string
}

export interface UseStepperOptions extends NavigationEnvironmentOptions {
  steps: readonly (string | StepDefinition)[]
  /** Key of the current step. */
  value?: string
  /** Default: the first enabled step. The steps before it count as visited. */
  defaultValue?: string
  onValueChange?: (value: string, details: { from: string | null }) => void
  /** Default true: in order. With false any enabled step can be opened at any time. */
  linear?: boolean
  /** Validity you know, per step. An `invalid` step is marked and, in a linear stepper, cannot be left forwards. */
  validity?: Readonly<Record<string, StepValidity>>
  /** Asked before every forward move. Return false, or `{ allowed: false, reason: 'text shown to the person' }`. */
  canAdvance?: (move: StepMove) => boolean | { allowed: boolean; reason?: unknown }
  onBlocked?: (blocked: StepperBlocked) => void
  onComplete?: () => void
  /** Shows progress only: nothing can be opened. */
  readOnly?: boolean
}

export interface StepperStepProps {
  type: 'button'
  'aria-current'?: 'step'
  'aria-disabled'?: true
  onClick: () => void
}
export interface StepperMoveProps {
  type: 'button'
  disabled: boolean
  onClick: () => void
}

export interface StepperController {
  view: StepperView
  steps: readonly StepView[]
  value: string | null
  numerals: DisplayNumerals
  completed: boolean
  blocked: StepperBlocked | null
  /** «الخطوة ٢ من ٣». */
  progressText: string
  chevrons: { previous: 'left' | 'right'; next: 'left' | 'right' }
  next: () => void
  previous: () => void
  goTo: (key: string) => void
  complete: () => void
  reset: () => void
  getStepProps: (key: string) => StepperStepProps
  getPreviousProps: () => StepperMoveProps
  /** Moves on; on the last step it completes. */
  getNextProps: () => StepperMoveProps
  /** For the content of the current step. Focus it after a move so that the new step is announced. */
  getPanelProps: () => { id: string; role: 'group'; tabIndex: -1; 'aria-labelledby': string }
  /** Put it on the element that names a step. */
  getStepLabelProps: (key: string) => { id: string }
}

const keyOf = (step: string | StepDefinition) => (typeof step === 'string' ? step : step.key)

export function useStepper(options: UseStepperOptions): StepperController {
  const { steps, value, defaultValue, onValueChange, linear, validity, canAdvance, onBlocked, onComplete, readOnly = false } = options
  const { language, numerals, drawn } = useNavigationEnvironment(options)
  const base = `hz-${useId().replace(/:/g, '')}`
  const engine = createStepper(steps, { linear, canAdvance })

  /**
   * `key` becomes the current step. Starting there, or being put there in a linear stepper, means the steps before it
   * are behind the person; a jump in a free stepper says nothing about them.
   */
  const enter = (from: EngineState, key: string | undefined, passEarlier: boolean): EngineState => {
    const at = steps.findIndex((step) => keyOf(step) === key)
    if (key === undefined || at < 0 || from.current === key) return from
    const seen = steps.slice(passEarlier ? 0 : at, at + 1).filter((step) => typeof step === 'string' || !step.disabled)
    // Going to another step after the end opens the wizard again: a parent has no other way to say so.
    return { ...from, current: key, completed: false, status: { ...from.status, ...Object.fromEntries(seen.map((step) => [keyOf(step), { validity: from.status[keyOf(step)]?.validity ?? 'unknown', visited: true }])) } }
  }

  const [inner, setInner] = useState<EngineState>(() => enter(engine.initial, value ?? defaultValue, true))
  const [refusal, setRefusal] = useState<StepperBlocked | null>(null)
  // The parent moved the stepper: remembered now, so the steps it passed stay visited.
  const entered = enter(inner, value, linear !== false)
  // A refusal the person has already seen is about the step they were on. One that made the parent move is kept.
  const seen = useRef<StepperBlocked | null>(null)
  useEffect(() => void (seen.current = refusal), [refusal])
  if (entered !== inner) {
    setInner(entered)
    if (refusal !== null && refusal === seen.current) setRefusal(null)
  }

  // What the props say wins over what was kept: a changed step list and the validity the parent knows.
  let state = engine.reduce(entered, { type: 'sync' }).state
  if (validity) for (const step of steps) state = engine.setValidity(state, keyOf(step), validity[keyOf(step)] ?? 'unknown')
  const latest = useRef(state)
  latest.current = state

  const send = (action: StepperAction) => {
    if (readOnly) return
    const before = latest.current
    const { state: next, effects } = engine.reduce(before, action)
    let refused: StepperBlocked | null = null
    // With a parent in charge the current step only changes when the parent says so.
    const kept = value === undefined || next.current === before.current ? next : action.type === 'reset' ? { ...next, current: before.current } : before
    latest.current = kept
    setInner(kept)
    for (const effect of effects) {
      if (effect.type === 'change') onValueChange?.(effect.to, { from: effect.from })
      else if (effect.type === 'complete') onComplete?.()
      else {
        const reason = effect.reason
        refused = { code: effect.code, step: effect.step, ...(reason === undefined ? null : { reason }), message: typeof reason === 'string' && reason !== '' ? reason : describeStepperBlock(effect.code, language) }
        onBlocked?.(refused)
      }
    }
    setRefusal(refused)
  }
  // «Correct this step first» goes away when the step is corrected, not at the next press.
  const blocked = refusal?.code === 'STEP_INVALID' && state.status[refusal.step]?.validity !== 'invalid' ? null : refusal

  const view = engine.view(state)
  const forward = () => send({ type: view.isLast ? 'complete' : 'next' })
  const labelId = (key: string | null) => `${base}-label-${steps.findIndex((step) => keyOf(step) === key)}`
  return {
    view,
    steps: view.steps,
    value: view.current,
    numerals,
    completed: view.completed,
    blocked,
    progressText: describeStepper(view, { language, numerals }),
    chevrons: { previous: stepChevron('prev', drawn), next: stepChevron('next', drawn) },
    next: () => send({ type: 'next' }),
    previous: () => send({ type: 'prev' }),
    goTo: (key) => send({ type: 'goTo', key }),
    complete: () => send({ type: 'complete' }),
    reset: () => send({ type: 'reset' }),
    getStepProps: (key) => {
      const step = view.steps.find((candidate) => candidate.key === key)
      return {
        type: 'button',
        'aria-current': step?.current && !view.completed ? 'step' : undefined,
        // Focusable on purpose: pressing a step that is not open yet says what is missing.
        'aria-disabled': step?.reachable ? undefined : true,
        onClick: () => send({ type: 'goTo', key }),
      }
    },
    getPreviousProps: () => ({ type: 'button', disabled: readOnly || !view.canPrev, onClick: () => send({ type: 'prev' }) }),
    getNextProps: () => ({ type: 'button', disabled: readOnly || view.completed || view.current === null, onClick: forward }),
    getPanelProps: () => ({ id: `${base}-panel`, role: 'group', tabIndex: -1, 'aria-labelledby': labelId(view.current) }),
    getStepLabelProps: (key) => ({ id: labelId(key) }),
  }
}
