/**
 * @hayzo/headless/stepper — the state of a wizard: which step is current, which were visited, which are valid,
 * and whether the person may move on.
 *
 * Pure reducer. A move that is not allowed changes nothing and says why (a `blocked` effect with a code and the
 * step at fault), so the binding can focus the error instead of guessing. Next / previous are logical: "next" is
 * the later step, drawn at inline-end (the left in RTL).
 *
 * See README.md. Evidence level: unit-verified only.
 */
import { formatCount, type DisplayNumerals } from '@hayzo/arabic'
import type { Dir } from '../types'

export type { Dir, DisplayNumerals }

export type StepValidity = 'unknown' | 'valid' | 'invalid'

export interface StepDefinition {
  key: string
  /** May be skipped: an unvisited optional step does not stop a forward jump or completion. */
  optional?: boolean
  /** Not part of the flow right now: next / prev pass over it and it cannot be opened. */
  disabled?: boolean
}

export interface StepStatus {
  readonly visited: boolean
  readonly validity: StepValidity
}

export interface StepperState {
  /** null only when there is no enabled step. */
  readonly current: string | null
  readonly status: Readonly<Record<string, StepStatus>>
  /** Set by `complete`. Terminal until `reset`. */
  readonly completed: boolean
}

export type StepperBlockCode =
  /** Linear: the step being left is marked invalid. */
  | 'STEP_INVALID'
  /** Linear: a required step before the target was not passed. */
  | 'STEP_UNREACHABLE'
  | 'STEP_DISABLED'
  | 'UNKNOWN_STEP'
  /** `complete`: a required step was never visited, or a step is invalid. */
  | 'INCOMPLETE'
  /** The `canAdvance` guard said no. */
  | 'GUARD_REJECTED'

export interface StepMove {
  from: string
  /** null = completing the wizard. */
  to: string | null
  state: StepperState
}

export interface StepperOptions {
  steps: readonly StepDefinition[]
  /** Default true: steps are passed in order. False: any enabled step can be opened at any time. */
  linear?: boolean
  /**
   * Asked before every forward move (next, a forward goTo, complete), in both modes. Return false — or an
   * object describing why — to refuse. Must be synchronous and free of side effects; for async validation, set
   * the step's validity when the answer arrives and dispatch the move then.
   */
  canAdvance?: (move: StepMove) => boolean | { allowed: boolean; reason?: unknown }
}

export type StepperAction =
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'goTo'; key: string }
  | { type: 'setValidity'; key: string; validity: StepValidity }
  | { type: 'complete' }
  | { type: 'reset' }
  /** The step list changed: drop state of removed steps and leave a step that is gone or disabled. */
  | { type: 'sync' }

export type StepperEffect =
  | { type: 'change'; from: string | null; to: string }
  /** `step` is the step at fault (focus its first error). `reason` is whatever the guard returned. */
  | { type: 'blocked'; code: StepperBlockCode; step: string; reason?: unknown }
  | { type: 'complete' }

export interface StepperTransition {
  readonly state: StepperState
  readonly effects: readonly StepperEffect[]
}

const NO_EFFECTS: readonly StepperEffect[] = Object.freeze([])
const UNSEEN: StepStatus = Object.freeze({ visited: false, validity: 'unknown' })

function statusOf(state: StepperState, key: string): StepStatus {
  // Own entries only: a step may be called "constructor" or "toString", and those names exist on every object.
  return Object.prototype.hasOwnProperty.call(state.status, key) ? (state.status[key] ?? UNSEEN) : UNSEEN
}

function enabledKeys(options: StepperOptions): string[] {
  return options.steps.filter((step) => step.disabled !== true).map((step) => step.key)
}

/** The state a wizard starts in: the first enabled step is current and visited. */
export function initialStepper(options: StepperOptions): StepperState {
  const first = enabledKeys(options)[0] ?? null
  return {
    current: first,
    status: first === null ? {} : { [first]: { visited: true, validity: 'unknown' } },
    completed: false,
  }
}

/** A step counts as passed when nothing in it stops the person from being beyond it. */
function passed(state: StepperState, step: StepDefinition): boolean {
  const status = statusOf(state, step.key)
  if (status.validity === 'invalid') return false
  return status.visited || step.optional === true
}

/** Why opening `key` from the current step is not allowed (ignoring the guard), or null when it is. */
function obstacle(state: StepperState, key: string, options: StepperOptions): { code: StepperBlockCode; step: string } | null {
  const steps = options.steps
  const target = steps.findIndex((step) => step.key === key)
  if (target < 0) return { code: 'UNKNOWN_STEP', step: key }
  if (steps[target]!.disabled === true) return { code: 'STEP_DISABLED', step: key }
  if (options.linear === false || state.current === null) return null
  const from = steps.findIndex((step) => step.key === state.current)
  if (target <= from) return null
  for (let i = Math.max(0, from); i < target; i++) {
    const step = steps[i]!
    if (step.disabled === true) continue
    if (i === from) {
      if (statusOf(state, step.key).validity === 'invalid') return { code: 'STEP_INVALID', step: step.key }
    } else if (!passed(state, step)) {
      return { code: statusOf(state, step.key).validity === 'invalid' ? 'STEP_INVALID' : 'STEP_UNREACHABLE', step: step.key }
    }
  }
  return null
}

function guard(state: StepperState, to: string | null, options: StepperOptions): { reason?: unknown } | null {
  if (options.canAdvance === undefined || state.current === null) return null
  const answer: unknown = options.canAdvance({ from: state.current, to, state })
  if (answer === true) return null
  if (answer === false) return {}
  if (typeof answer === 'object' && answer !== null && typeof (answer as { allowed?: unknown }).allowed === 'boolean') {
    const verdict = answer as { allowed: boolean; reason?: unknown }
    return verdict.allowed ? null : { reason: verdict.reason }
  }
  throw new StepperUsageError(
    'INVALID_GUARD_RESULT',
    `canAdvance returned ${answer === null ? 'null' : typeof answer} for the move from "${state.current}".`,
    'return true or false, or { allowed: boolean, reason? } — a guard without a return statement answers undefined.',
  )
}

export function stepperReducer(state: StepperState, action: StepperAction, options: StepperOptions): StepperTransition {
  const same: StepperTransition = { state, effects: NO_EFFECTS }
  const blocked = (code: StepperBlockCode, step: string, reason?: unknown): StepperTransition => ({
    state,
    effects: [reason === undefined ? { type: 'blocked', code, step } : { type: 'blocked', code, step, reason }],
  })
  const enter = (key: string): StepperTransition => {
    const status = statusOf(state, key)
    return {
      state: { ...state, current: key, status: status.visited ? state.status : { ...state.status, [key]: { ...status, visited: true } } },
      effects: [{ type: 'change', from: state.current, to: key }],
    }
  }
  const open = (key: string): StepperTransition => {
    if (key === state.current) return same
    const stop = obstacle(state, key, options)
    if (stop !== null) return blocked(stop.code, stop.step)
    const order = options.steps.map((step) => step.key)
    const forward = state.current !== null && order.indexOf(key) > order.indexOf(state.current)
    if (forward) {
      const refused = guard(state, key, options)
      if (refused !== null) return blocked('GUARD_REJECTED', state.current ?? key, refused.reason)
    }
    return enter(key)
  }

  switch (action.type) {
    case 'next':
    case 'prev': {
      if (state.completed || state.current === null) return same
      const keys = enabledKeys(options)
      const at = keys.indexOf(state.current)
      const target = action.type === 'next' ? keys[at + 1] : at > 0 ? keys[at - 1] : undefined
      return target === undefined ? same : open(target)
    }

    case 'goTo':
      return state.completed ? same : open(action.key)

    case 'setValidity': {
      if (!options.steps.some((step) => step.key === action.key)) return same
      const status = statusOf(state, action.key)
      if (status.validity === action.validity) return same
      return { state: { ...state, status: { ...state.status, [action.key]: { ...status, validity: action.validity } } }, effects: NO_EFFECTS }
    }

    case 'complete': {
      if (state.completed || state.current === null) return same
      for (const step of options.steps) {
        if (step.disabled === true) continue
        if (!passed(state, step)) return blocked('INCOMPLETE', step.key)
      }
      const refused = guard(state, null, options)
      if (refused !== null) return blocked('GUARD_REJECTED', state.current, refused.reason)
      return { state: { ...state, completed: true }, effects: [{ type: 'complete' }] }
    }

    case 'reset': {
      const fresh = initialStepper(options)
      const untouched =
        !state.completed && state.current === fresh.current && Object.keys(state.status).every((key) => key === fresh.current && state.status[key]!.validity === 'unknown')
      return untouched ? same : { state: fresh, effects: fresh.current === null || fresh.current === state.current ? NO_EFFECTS : [{ type: 'change', from: state.current, to: fresh.current }] }
    }

    case 'sync': {
      const known = new Set(options.steps.map((step) => step.key))
      const kept = Object.keys(state.status).filter((key) => known.has(key))
      const enabled = enabledKeys(options)
      const currentOk = state.current !== null && enabled.includes(state.current)
      if (currentOk && kept.length === Object.keys(state.status).length) return same
      // fromEntries defines own entries whatever the key is (assigning to "__proto__" would not).
      const pruned: StepperState = { ...state, status: Object.fromEntries(kept.map((key) => [key, state.status[key]!])) }
      if (currentOk) return { state: pruned, effects: NO_EFFECTS }
      // The current step is gone: fall back to the last visited enabled step, else the first enabled one.
      const fallback = [...enabled].reverse().find((key) => statusOf(pruned, key).visited) ?? enabled[0] ?? null
      const status = fallback === null ? pruned.status : { ...pruned.status, [fallback]: { validity: statusOf(pruned, fallback).validity, visited: true } }
      return {
        state: { ...pruned, current: fallback, status },
        effects: fallback === null ? NO_EFFECTS : [{ type: 'change', from: state.current, to: fallback }],
      }
    }

    default: {
      const exhaustive: never = action
      void exhaustive
      return same
    }
  }
}

// ---------------------------------------------------------------------------
// View model
// ---------------------------------------------------------------------------

export type StepDisplayState = 'current' | 'complete' | 'error' | 'upcoming'

export interface StepView {
  key: string
  /** 1-based position among all steps: the number to print in the step marker. */
  position: number
  /** 'error' wins over 'complete'; the current step is 'current' even when invalid (see `validity`). */
  state: StepDisplayState
  /** aria-current="step". */
  current: boolean
  visited: boolean
  validity: StepValidity
  optional: boolean
  disabled: boolean
  /** Opening this step now would not be blocked (the guard is not consulted). */
  reachable: boolean
}

export interface StepperView {
  steps: StepView[]
  current: string | null
  /** 1-based position of the current step and the number of steps: the numbers of "step 2 of 4". 0 when there is no current step. */
  position: number
  count: number
  isFirst: boolean
  isLast: boolean
  /** There is an enabled step before / after. Says nothing about validity: a blocked `next` explains itself. */
  canPrev: boolean
  canNext: boolean
  completed: boolean
}

export function stepperView(state: StepperState, options: StepperOptions): StepperView {
  const enabled = enabledKeys(options)
  const at = state.current === null ? -1 : enabled.indexOf(state.current)
  const steps = options.steps.map((step, index): StepView => {
    const status = statusOf(state, step.key)
    const current = step.key === state.current
    const display: StepDisplayState = current ? 'current' : status.validity === 'invalid' ? 'error' : status.visited ? 'complete' : 'upcoming'
    return {
      key: step.key,
      position: index + 1,
      state: display,
      current,
      visited: status.visited,
      validity: status.validity,
      optional: step.optional === true,
      disabled: step.disabled === true,
      reachable: !state.completed && (current || obstacle(state, step.key, options) === null),
    }
  })
  return {
    steps,
    current: state.current,
    position: state.current === null ? 0 : options.steps.findIndex((step) => step.key === state.current) + 1,
    count: options.steps.length,
    isFirst: at === 0,
    isLast: at >= 0 && at === enabled.length - 1,
    canPrev: !state.completed && at > 0,
    canNext: !state.completed && at >= 0 && at < enabled.length - 1,
    completed: state.completed,
  }
}

// ---------------------------------------------------------------------------
// Direction and wording
// ---------------------------------------------------------------------------

/**
 * Which way the chevron of a logical move points on screen. "Next" points toward inline-end: left in RTL.
 * (Corpus pattern record `stepper`, needs-review: in RTL step 1 is on the right and Next sits at the left.)
 */
export function stepChevron(move: 'prev' | 'next', dir: Dir): 'left' | 'right' {
  return (move === 'next') === (dir === 'ltr') ? 'right' : 'left'
}

export interface StepperTextOptions {
  /** Default 'ar'. */
  language?: 'ar' | 'en'
  /** Default: 'arab' for Arabic, 'latn' for English. */
  numerals?: DisplayNumerals
}

/** "الخطوة ٢ من ٤" / "Step 2 of 4": default wording for the progress label. */
export function describeStepper(view: Pick<StepperView, 'position' | 'count'>, options: StepperTextOptions = {}): string {
  const language = options.language ?? 'ar'
  const numerals = options.numerals ?? (language === 'ar' ? 'arab' : 'latn')
  const position = formatCount(view.position, numerals)
  const count = formatCount(view.count, numerals)
  return language === 'ar' ? `الخطوة ${position} من ${count}` : `Step ${position} of ${count}`
}

const BLOCK_TEXT: Readonly<Record<StepperBlockCode, { ar: string; en: string }>> = Object.freeze({
  STEP_INVALID: { ar: 'في هذه الخطوة بيانات تحتاج إلى تصحيح قبل المتابعة.', en: 'This step has entries to correct before you continue.' },
  STEP_UNREACHABLE: { ar: 'أكمل الخطوات السابقة أولًا.', en: 'Complete the earlier steps first.' },
  STEP_DISABLED: { ar: 'هذه الخطوة غير متاحة الآن.', en: 'This step is not available right now.' },
  UNKNOWN_STEP: { ar: 'هذه الخطوة غير موجودة.', en: 'This step does not exist.' },
  INCOMPLETE: { ar: 'بقيت خطوة لم تكتمل. راجعها ثم أنهِ.', en: 'One step is not finished. Review it, then finish.' },
  GUARD_REJECTED: { ar: 'لا يمكن المتابعة الآن.', en: 'You cannot continue yet.' },
})

/** A neutral sentence for a `blocked` effect, in Arabic or English. Products usually show their own, more specific text. */
export function describeStepperBlock(code: StepperBlockCode, language: 'ar' | 'en' = 'ar'): string {
  return BLOCK_TEXT[code][language]
}

// ---------------------------------------------------------------------------
// One-call form
// ---------------------------------------------------------------------------

export interface Stepper {
  readonly options: StepperOptions
  readonly initial: StepperState
  reduce(state: StepperState, action: StepperAction): StepperTransition
  next(state: StepperState): StepperTransition
  prev(state: StepperState): StepperTransition
  goTo(state: StepperState, key: string): StepperTransition
  setValidity(state: StepperState, key: string, validity: StepValidity): StepperState
  complete(state: StepperState): StepperTransition
  view(state: StepperState): StepperView
}

export type StepperUsageErrorCode = 'DUPLICATE_STEP' | 'INVALID_STEP' | 'INVALID_GUARD_RESULT'

export class StepperUsageError extends Error {
  readonly code: StepperUsageErrorCode
  readonly fix: string
  constructor(code: StepperUsageErrorCode, problem: string, fix: string) {
    super(`[hayzo/stepper:${code}] ${problem} Fix: ${fix}`)
    this.name = 'StepperUsageError'
    this.code = code
    this.fix = fix
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/**
 * The short form: `createStepper(['details', 'address', 'payment'])` is a linear wizard.
 * Steps are keys or `{ key, optional?, disabled? }`.
 */
export function createStepper(steps: readonly (string | StepDefinition)[], config: Omit<StepperOptions, 'steps'> = {}): Stepper {
  const seen = new Set<string>()
  const definitions = steps.map((step): StepDefinition => {
    const definition = typeof step === 'string' ? { key: step } : step
    if (definition === null || typeof definition !== 'object' || typeof definition.key !== 'string' || definition.key === '') {
      throw new StepperUsageError('INVALID_STEP', 'Every step needs a non-empty string key.', "pass keys or objects such as { key: 'address', optional: true }.")
    }
    if (seen.has(definition.key)) {
      throw new StepperUsageError('DUPLICATE_STEP', `The step key "${definition.key}" appears twice.`, 'give every step its own key.')
    }
    seen.add(definition.key)
    return definition
  })
  const options: StepperOptions = { ...config, steps: definitions }
  return {
    options,
    initial: initialStepper(options),
    reduce: (state, action) => stepperReducer(state, action, options),
    next: (state) => stepperReducer(state, { type: 'next' }, options),
    prev: (state) => stepperReducer(state, { type: 'prev' }, options),
    goTo: (state, key) => stepperReducer(state, { type: 'goTo', key }, options),
    setValidity: (state, key, validity) => stepperReducer(state, { type: 'setValidity', key, validity }, options).state,
    complete: (state) => stepperReducer(state, { type: 'complete' }, options),
    view: (state) => stepperView(state, options),
  }
}
