/**
 * Adversarial tests added by the independent review of @hayzo/headless/stepper.
 * Same conventions as stepper.test.ts; IDs continue from STP-24.
 */
import { describe, expect, test } from 'vitest'
import {
  StepperUsageError,
  createStepper,
  describeStepper,
  initialStepper,
  stepChevron,
  stepperReducer,
  stepperView,
  type StepDefinition,
  type StepperAction,
  type StepperState,
} from './index'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('stepper — review: step keys are opaque', () => {
  test('STP-25 steps named constructor, toString, __proto__ and hasOwnProperty behave like any other step', () => {
    const names = ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'x']
    const stepper = createStepper(names)
    // Before anything is visited the view holds plain data, not inherited functions.
    for (const step of stepper.view(stepper.initial).steps.slice(1)) {
      expect([step.visited, step.validity, step.state], step.key).toEqual([false, 'unknown', 'upcoming'])
    }
    // A forward jump over them is refused for the right reason, naming the first unvisited one.
    expect(stepper.goTo(stepper.initial, 'x').effects).toEqual([{ type: 'blocked', code: 'STEP_UNREACHABLE', step: 'toString' }])

    let state = stepper.initial
    for (let i = 1; i < names.length; i++) {
      const moved = stepper.next(state)
      expect(moved.effects).toEqual([{ type: 'change', from: names[i - 1], to: names[i] }])
      state = moved.state
    }
    expect(Object.keys(state.status).sort()).toEqual([...names].sort())
    for (const name of names) expect(state.status[name]).toEqual({ visited: true, validity: 'unknown' })

    // Validity of such a step blocks and unblocks like any other.
    state = stepper.setValidity(state, '__proto__', 'invalid')
    expect(stepper.view(state).steps[2]).toMatchObject({ key: '__proto__', state: 'error', validity: 'invalid' })
    expect(stepper.complete(state).effects).toEqual([{ type: 'blocked', code: 'INCOMPLETE', step: '__proto__' }])
    state = stepper.setValidity(state, '__proto__', 'valid')
    expect(stepper.complete(state).effects).toEqual([{ type: 'complete' }])
  })

  test('STP-26 sync keeps the status of oddly named steps as own entries and never rewires the status object', () => {
    const before: StepDefinition[] = [{ key: 'a' }, { key: '__proto__' }, { key: 'toString' }, { key: 'gone' }]
    let state = initialStepper({ steps: before })
    for (let i = 0; i < 3; i++) state = stepperReducer(state, { type: 'next' }, { steps: before }).state
    expect(state.current).toBe('gone')
    state = stepperReducer(state, { type: 'setValidity', key: '__proto__', validity: 'valid' }, { steps: before }).state

    const after = before.slice(0, 3)
    const synced = stepperReducer(state, { type: 'sync' }, { steps: after })
    expect(synced.effects).toEqual([{ type: 'change', from: 'gone', to: 'toString' }])
    expect(Object.keys(synced.state.status).sort()).toEqual(['__proto__', 'a', 'toString'])
    expect(Object.getPrototypeOf(synced.state.status)).toBe(Object.prototype)
    expect(synced.state.status['__proto__']).toEqual({ visited: true, validity: 'valid' })
    expect(stepperView(synced.state, { steps: after }).steps.map((step) => step.state)).toEqual(['complete', 'complete', 'current'])
  })

  test('STP-27 Arabic step keys with tashkeel, tatweel, digits and bidi marks are distinct steps, never normalised', () => {
    const names = ['البيانات', 'البَيَانات', 'البيـانات', 'خطوة١', 'خطوة1', '\u200fخطوة1']
    const stepper = createStepper(names)
    let state = stepper.initial
    const seen: (string | null)[] = [state.current]
    for (let i = 1; i < names.length; i++) {
      state = stepper.next(state).state
      seen.push(state.current)
    }
    expect(seen).toEqual(names)
    expect(stepper.view(state)).toMatchObject({ position: 6, count: 6, isLast: true })
    expect(describeStepper(stepper.view(state))).toBe('الخطوة ٦ من ٦')
    // setValidity on the look-alike does not touch its neighbour.
    state = stepper.setValidity(state, 'خطوة١', 'invalid')
    expect(state.status['خطوة1']).toEqual({ visited: true, validity: 'unknown' })
    expect(state.status['خطوة١']).toEqual({ visited: true, validity: 'invalid' })
  })
})

describe('stepper — review: guard results', () => {
  test('STP-28 a guard that returns nothing (or anything that is not a verdict) is a typed error with a code and a fix', () => {
    for (const answer of [undefined, null, 1, 'yes', {}, { allowed: 'true' }]) {
      const stepper = createStepper(['a', 'b'], { canAdvance: (() => answer) as never })
      let caught: unknown
      try {
        stepper.next(stepper.initial)
      } catch (error) {
        caught = error
      }
      expect(caught, JSON.stringify(answer)).toBeInstanceOf(StepperUsageError)
      expect((caught as StepperUsageError).code).toBe('INVALID_GUARD_RESULT')
      expect((caught as StepperUsageError).fix).toContain('allowed')
      expect((caught as StepperUsageError).message).toContain('[hayzo/stepper:INVALID_GUARD_RESULT]')
    }
  })

  test('STP-29 every documented verdict shape works: true, false, { allowed: true }, { allowed: false, reason }', () => {
    const run = (answer: boolean | { allowed: boolean; reason?: unknown }) => {
      const stepper = createStepper(['a', 'b'], { canAdvance: () => answer })
      return stepper.next(stepper.initial)
    }
    expect(run(true).state.current).toBe('b')
    expect(run({ allowed: true }).state.current).toBe('b')
    expect(run({ allowed: true, reason: 'ignored' }).effects).toEqual([{ type: 'change', from: 'a', to: 'b' }])
    expect(run(false).effects).toEqual([{ type: 'blocked', code: 'GUARD_REJECTED', step: 'a' }])
    expect(run({ allowed: false }).effects).toEqual([{ type: 'blocked', code: 'GUARD_REJECTED', step: 'a' }])
    expect(run({ allowed: false, reason: { field: 'الاسم' } }).effects).toEqual([
      { type: 'blocked', code: 'GUARD_REJECTED', step: 'a', reason: { field: 'الاسم' } },
    ])
    expect(run(false).state.current).toBe('a')
  })
})

describe('stepper — review: symmetry, repetition and invariants', () => {
  test('STP-30 direction changes the chevrons only: the reducer and the view have no direction at all', () => {
    expect([stepChevron('next', 'rtl'), stepChevron('prev', 'rtl')]).toEqual(['left', 'right'])
    expect([stepChevron('next', 'ltr'), stepChevron('prev', 'ltr')]).toEqual(['right', 'left'])
    for (const move of ['next', 'prev'] as const) expect(stepChevron(move, 'rtl')).not.toBe(stepChevron(move, 'ltr'))
    for (const numerals of ['arab', 'latn'] as const) {
      const text = describeStepper({ position: 12, count: 1500 }, { numerals })
      expect(/[0-9\u0660-\u0669] [0-9\u0660-\u0669]/.test(text), text).toBe(false)
    }
    expect(describeStepper({ position: 2, count: 4 }, { language: 'en' })).toBe('Step 2 of 4')
  })

  test('STP-31 an action that cannot change anything returns the same state object, however often it is repeated', () => {
    const stepper = createStepper(['a', { key: 'b', disabled: true }, 'c'])
    const start = stepper.initial
    for (let i = 0; i < 3; i++) {
      expect(stepper.prev(start).state).toBe(start)
      expect(stepper.goTo(start, 'a').state).toBe(start)
      expect(stepper.goTo(start, 'b').state).toBe(start)
      expect(stepper.goTo(start, 'nowhere').state).toBe(start)
      expect(stepper.setValidity(start, 'a', 'unknown')).toBe(start)
      expect(stepper.reduce(start, { type: 'reset' }).state).toBe(start)
      expect(stepper.reduce(start, { type: 'sync' }).state).toBe(start)
    }
    const end = stepper.next(start).state
    expect(end.current).toBe('c')
    expect(stepper.next(end).state).toBe(end)
    const done = stepper.complete(end).state
    for (const action of [{ type: 'next' }, { type: 'prev' }, { type: 'goTo', key: 'a' }, { type: 'complete' }] satisfies StepperAction[]) {
      expect(stepper.reduce(done, action)).toEqual({ state: done, effects: [] })
    }
  })

  test('STP-32 seed 0x57ea, 1200 actions in both modes: current is always an enabled step that is marked visited, and completion is earned', () => {
    const random = mulberry32(0x57ea)
    for (const linear of [true, false]) {
      const steps: StepDefinition[] = [
        { key: 's1' },
        { key: 's2', optional: true },
        { key: 's3', disabled: true },
        { key: 's4' },
        { key: 's5', optional: true },
        { key: 's6' },
      ]
      const options = { steps, linear }
      let state: StepperState = initialStepper(options)
      for (let i = 0; i < 600; i++) {
        const key = steps[Math.floor(random() * steps.length)]!.key
        const roll = random()
        const action: StepperAction =
          roll < 0.3
            ? { type: 'next' }
            : roll < 0.45
              ? { type: 'prev' }
              : roll < 0.65
                ? { type: 'goTo', key }
                : roll < 0.9
                  ? { type: 'setValidity', key, validity: (['unknown', 'valid', 'invalid'] as const)[Math.floor(random() * 3)]! }
                  : roll < 0.97
                    ? { type: 'complete' }
                    : { type: 'reset' }
        const result = stepperReducer(state, action, options)
        const next = result.state

        expect(next.current).not.toBeNull()
        expect(next.current).not.toBe('s3')
        expect(next.status[next.current!]?.visited, `${String(linear)} ${JSON.stringify(action)}`).toBe(true)
        // A blocked move changes nothing; a change effect reports exactly the move that happened.
        for (const effect of result.effects) {
          if (effect.type === 'blocked') expect(next).toBe(state)
          if (effect.type === 'change') expect([effect.from, effect.to]).toEqual([state.current, next.current])
        }
        if (next.current !== state.current) expect(result.effects.some((effect) => effect.type === 'change')).toBe(true)
        if (next.completed && !state.completed) {
          for (const step of steps) {
            if (step.disabled === true) continue
            const status = next.status[step.key]
            expect(status?.validity).not.toBe('invalid')
            if (step.optional !== true) expect(status?.visited, step.key).toBe(true)
          }
        }
        if (linear && action.type === 'goTo' && next.current === key && next.current !== state.current) {
          // A linear jump never lands beyond a required step that was not visited.
          const target = steps.findIndex((step) => step.key === key)
          for (let j = 0; j < target; j++) {
            const step = steps[j]!
            if (step.disabled === true || step.optional === true) continue
            expect(next.status[step.key]?.visited, `${key} over ${step.key}`).toBe(true)
          }
        }
        state = next
      }
    }
  })
})
