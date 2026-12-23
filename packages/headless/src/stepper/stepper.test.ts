import { describe, expect, test } from 'vitest'
import {
  StepperUsageError,
  createStepper,
  describeStepper,
  describeStepperBlock,
  initialStepper,
  stepChevron,
  stepperReducer,
  stepperView,
  type StepDefinition,
  type StepValidity,
  type StepperBlockCode,
  type StepperOptions,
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

const STEPS = ['details', 'address', 'payment', 'review'] as const

describe('stepper — smallest usage', () => {
  test('STP-01 the README snippet: a list of keys is a linear wizard; next moves on and the view gives the numbers', () => {
    const stepper = createStepper(['details', 'address', 'payment'])
    const { state } = stepper.next(stepper.initial)

    expect(state.current).toBe('address')
    const view = stepper.view(state)
    expect([view.position, view.count]).toEqual([2, 3])
    expect(describeStepper(view)).toBe('الخطوة ٢ من ٣')
  })
})

describe('stepper — linear flow', () => {
  test('STP-02 the first step starts current and visited; the others are upcoming', () => {
    const stepper = createStepper(STEPS)
    expect(stepper.initial).toEqual({ current: 'details', status: { details: { visited: true, validity: 'unknown' } }, completed: false })
    expect(stepper.view(stepper.initial).steps.map((s) => s.state)).toEqual(['current', 'upcoming', 'upcoming', 'upcoming'])
  })

  test('STP-03 next and prev walk the steps and report a change effect; the ends are no-ops', () => {
    const stepper = createStepper(STEPS)
    const moved = stepper.next(stepper.initial)
    expect(moved.effects).toEqual([{ type: 'change', from: 'details', to: 'address' }])
    const back = stepper.prev(moved.state)
    expect(back.state.current).toBe('details')
    const atStart = stepper.prev(back.state)
    expect(atStart.state).toBe(back.state)
    expect(atStart.effects).toEqual([])
    let state = stepper.initial
    for (let i = 0; i < 3; i++) state = stepper.next(state).state
    expect(state.current).toBe('review')
    expect(stepper.next(state).state).toBe(state)
  })

  test('STP-04 an invalid step blocks next with STEP_INVALID and names itself; fixing it unblocks', () => {
    const stepper = createStepper(STEPS)
    const invalid = stepper.setValidity(stepper.initial, 'details', 'invalid')
    const blocked = stepper.next(invalid)
    expect(blocked.state).toBe(invalid)
    expect(blocked.effects).toEqual([{ type: 'blocked', code: 'STEP_INVALID', step: 'details' }])
    const fixed = stepper.setValidity(invalid, 'details', 'valid')
    expect(stepper.next(fixed).state.current).toBe('address')
  })

  test('STP-05 an unvalidated step (validity unknown) does not block: zero configuration still lets the wizard run', () => {
    const stepper = createStepper(STEPS)
    let state = stepper.initial
    for (let i = 0; i < 3; i++) state = stepper.next(state).state
    expect(state.current).toBe('review')
    expect(stepper.complete(state).state.completed).toBe(true)
  })

  test('STP-06 goTo cannot jump over a step that was never visited, and says which one', () => {
    const stepper = createStepper(STEPS)
    const jump = stepper.goTo(stepper.initial, 'payment')
    expect(jump.state).toBe(stepper.initial)
    expect(jump.effects).toEqual([{ type: 'blocked', code: 'STEP_UNREACHABLE', step: 'address' }])
    expect(stepper.goTo(stepper.initial, 'address').state.current).toBe('address')
  })

  test('STP-07 going back is always allowed, and jumping forward again over visited steps works', () => {
    const stepper = createStepper(STEPS)
    let state = stepper.initial
    for (let i = 0; i < 3; i++) state = stepper.next(state).state
    state = stepper.goTo(state, 'details').state
    expect(state.current).toBe('details')
    expect(stepper.goTo(state, 'review').state.current).toBe('review')
    // …unless a step in between has become invalid.
    const broken = stepper.setValidity(state, 'address', 'invalid')
    expect(stepper.goTo(broken, 'review').effects).toEqual([{ type: 'blocked', code: 'STEP_INVALID', step: 'address' }])
    expect(stepper.goTo(broken, 'address').state.current).toBe('address')
  })

  test('STP-08 an optional step can be skipped by a forward jump; a required one cannot', () => {
    const stepper = createStepper(['a', { key: 'b', optional: true }, 'c', 'd'])
    const skipped = stepper.goTo(stepper.initial, 'c')
    expect(skipped.state.current).toBe('c')
    expect(skipped.state.status.b).toBeUndefined()
    expect(stepper.goTo(stepper.initial, 'd').effects).toEqual([{ type: 'blocked', code: 'STEP_UNREACHABLE', step: 'c' }])
  })

  test('STP-09 a disabled step is passed over by next and prev and cannot be opened', () => {
    const stepper = createStepper(['a', { key: 'b', disabled: true }, 'c'])
    const moved = stepper.next(stepper.initial)
    expect(moved.state.current).toBe('c')
    expect(stepper.prev(moved.state).state.current).toBe('a')
    expect(stepper.goTo(stepper.initial, 'b').effects).toEqual([{ type: 'blocked', code: 'STEP_DISABLED', step: 'b' }])
    expect(stepper.goTo(stepper.initial, 'zzz').effects).toEqual([{ type: 'blocked', code: 'UNKNOWN_STEP', step: 'zzz' }])
    const view = stepper.view(moved.state)
    expect([view.position, view.count, view.isLast, view.canNext]).toEqual([3, 3, true, false])
  })
})

describe('stepper — non-linear flow', () => {
  test('STP-10 linear false: any enabled step opens at any time, even leaving an invalid step behind', () => {
    const stepper = createStepper(STEPS, { linear: false })
    const invalid = stepper.setValidity(stepper.initial, 'details', 'invalid')
    const jumped = stepper.goTo(invalid, 'review')
    expect(jumped.state.current).toBe('review')
    expect(stepper.view(jumped.state).steps.map((s) => s.state)).toEqual(['error', 'upcoming', 'upcoming', 'current'])
    expect(stepper.view(jumped.state).steps.every((s) => s.reachable)).toBe(true)
  })

  test('STP-11 completion still needs every required step visited and no invalid step, in both modes', () => {
    const stepper = createStepper(['a', { key: 'b', optional: true }, 'c'], { linear: false })
    const early = stepper.complete(stepper.initial)
    expect(early.effects).toEqual([{ type: 'blocked', code: 'INCOMPLETE', step: 'c' }])
    const atC = stepper.goTo(stepper.initial, 'c').state
    expect(stepper.complete(stepper.setValidity(atC, 'b', 'invalid')).effects).toEqual([{ type: 'blocked', code: 'INCOMPLETE', step: 'b' }])
    const done = stepper.complete(atC)
    expect(done.state.completed).toBe(true)
    expect(done.effects).toEqual([{ type: 'complete' }])
  })
})

describe('stepper — guards', () => {
  test('STP-12 canAdvance is asked on forward moves with from / to / state, and false blocks with GUARD_REJECTED', () => {
    const calls: Array<[string, string | null]> = []
    const stepper = createStepper(STEPS, {
      canAdvance: ({ from, to }) => {
        calls.push([from, to])
        return from !== 'address'
      },
    })
    const first = stepper.next(stepper.initial)
    expect(first.state.current).toBe('address')
    const refused = stepper.next(first.state)
    expect(refused.state).toBe(first.state)
    expect(refused.effects).toEqual([{ type: 'blocked', code: 'GUARD_REJECTED', step: 'address' }])
    expect(calls).toEqual([['details', 'address'], ['address', 'payment']])
  })

  test('STP-13 a guard can explain itself, is not asked on the way back, and is asked with to = null on complete', () => {
    const asked: Array<string | null> = []
    const stepper = createStepper(['a', 'b'], {
      canAdvance: ({ to }) => {
        asked.push(to)
        return to === null ? { allowed: false, reason: { field: 'terms' } } : { allowed: true }
      },
    })
    const atB = stepper.next(stepper.initial).state
    stepper.prev(atB)
    expect(asked).toEqual(['b'])
    const done = stepper.complete(atB)
    expect(done.effects).toEqual([{ type: 'blocked', code: 'GUARD_REJECTED', step: 'b', reason: { field: 'terms' } }])
    expect(asked).toEqual(['b', null])
  })

  test('STP-14 the guard is not consulted when validity already blocks the move', () => {
    let asked = 0
    const stepper = createStepper(STEPS, {
      canAdvance: () => {
        asked += 1
        return true
      },
    })
    stepper.next(stepper.setValidity(stepper.initial, 'details', 'invalid'))
    expect(asked).toBe(0)
  })
})

describe('stepper — status, completion, sync', () => {
  test('STP-15 the view separates current, complete, error and upcoming, and marks what is reachable', () => {
    const stepper = createStepper(STEPS)
    let state = stepper.next(stepper.next(stepper.initial).state).state // at payment
    state = stepper.setValidity(state, 'details', 'valid')
    state = stepper.goTo(state, 'address').state
    state = stepper.setValidity(state, 'payment', 'invalid')
    const view = stepper.view(state)
    expect(view.steps.map((s) => [s.key, s.state, s.reachable])).toEqual([
      ['details', 'complete', true],
      ['address', 'current', true],
      ['payment', 'error', true],
      ['review', 'upcoming', false],
    ])
    expect(view.steps.filter((s) => s.current).map((s) => s.key)).toEqual(['address'])
    expect([view.isFirst, view.isLast, view.canPrev, view.canNext]).toEqual([false, false, true, true])
  })

  test('STP-16 setValidity on an unknown step, or to the same value, returns the same state', () => {
    const stepper = createStepper(STEPS)
    expect(stepper.setValidity(stepper.initial, 'nope', 'valid')).toBe(stepper.initial)
    expect(stepper.setValidity(stepper.initial, 'details', 'unknown')).toBe(stepper.initial)
    const marked = stepper.setValidity(stepper.initial, 'review', 'valid') // validity can arrive before the visit
    expect(marked.status.review).toEqual({ visited: false, validity: 'valid' })
  })

  test('STP-17 completed is terminal until reset: moves and a second complete do nothing', () => {
    const stepper = createStepper(['a', 'b'])
    const done = stepper.complete(stepper.next(stepper.initial).state).state
    expect(stepper.prev(done).state).toBe(done)
    expect(stepper.goTo(done, 'a').state).toBe(done)
    expect(stepper.complete(done).effects).toEqual([])
    expect(stepper.view(done)).toMatchObject({ completed: true, canPrev: false, canNext: false })
    const reset = stepper.reduce(done, { type: 'reset' })
    expect(reset.state).toEqual(stepper.initial)
    expect(reset.effects).toEqual([{ type: 'change', from: 'b', to: 'a' }])
    expect(stepper.reduce(stepper.initial, { type: 'reset' }).state).toBe(stepper.initial)
  })

  test('STP-18 sync leaves a removed step for the last visited one and forgets state of removed steps', () => {
    const stepper = createStepper(STEPS)
    let state = stepper.next(stepper.next(stepper.initial).state).state // details, address visited; at payment
    state = stepper.setValidity(state, 'payment', 'invalid')
    const fewer: StepperOptions = { steps: [{ key: 'details' }, { key: 'address' }, { key: 'review' }] }
    const synced = stepperReducer(state, { type: 'sync' }, fewer)
    expect(synced.state.current).toBe('address')
    expect(Object.keys(synced.state.status).sort()).toEqual(['address', 'details'])
    expect(synced.effects).toEqual([{ type: 'change', from: 'payment', to: 'address' }])
    expect(stepperReducer(synced.state, { type: 'sync' }, fewer).state).toBe(synced.state)
  })

  test('STP-19 no enabled step: current is null and every action is a no-op', () => {
    const options: StepperOptions = { steps: [{ key: 'a', disabled: true }] }
    const state = initialStepper(options)
    expect(state.current).toBeNull()
    for (const action of [{ type: 'next' }, { type: 'prev' }, { type: 'complete' }] as const) {
      expect(stepperReducer(state, action, options).state).toBe(state)
    }
    expect(stepperView(state, options)).toMatchObject({ position: 0, count: 1, canNext: false, canPrev: false })
    expect(createStepper([]).initial.current).toBeNull()
  })

  test('STP-20 duplicate or empty step keys throw a typed error with a code and a fix', () => {
    const codeOf = (run: () => unknown): string => {
      try {
        run()
      } catch (error) {
        expect(error).toBeInstanceOf(StepperUsageError)
        expect((error as StepperUsageError).fix.length).toBeGreaterThan(0)
        return (error as StepperUsageError).code
      }
      return 'no error'
    }
    expect(codeOf(() => createStepper(['a', 'a']))).toBe('DUPLICATE_STEP')
    expect(codeOf(() => createStepper(['a', { key: '' }]))).toBe('INVALID_STEP')
  })
})

describe('stepper — direction and wording', () => {
  test('STP-21 RTL: the next chevron points left (inline-end) and the previous one right; LTR is the opposite', () => {
    expect([stepChevron('next', 'rtl'), stepChevron('prev', 'rtl')]).toEqual(['left', 'right'])
    expect([stepChevron('next', 'ltr'), stepChevron('prev', 'ltr')]).toEqual(['right', 'left'])
  })

  test('STP-22 the progress label is numbers; the default wording uses Arabic-Indic digits in Arabic and Latin on request', () => {
    expect(describeStepper({ position: 2, count: 12 })).toBe('الخطوة ٢ من ١٢')
    expect(describeStepper({ position: 2, count: 12 }, { numerals: 'latn' })).toBe('الخطوة 2 من 12')
    expect(describeStepper({ position: 2, count: 12 }, { language: 'en' })).toBe('Step 2 of 12')
  })

  test('STP-23 every block code has an Arabic and an English sentence', () => {
    const codes: StepperBlockCode[] = ['STEP_INVALID', 'STEP_UNREACHABLE', 'STEP_DISABLED', 'UNKNOWN_STEP', 'INCOMPLETE', 'GUARD_REJECTED']
    for (const code of codes) {
      expect(describeStepperBlock(code)).toMatch(/[\u0600-\u06ff]/)
      expect(describeStepperBlock(code, 'en')).toMatch(/^[A-Z]/)
    }
    expect(describeStepperBlock('STEP_UNREACHABLE')).toBe('أكمل الخطوات السابقة أولًا.')
  })
})

describe('stepper — property', () => {
  test('STP-24 seed 0x57e9, 1500 actions: a linear wizard agrees with a naive index-and-arrays model', () => {
    const random = mulberry32(0x57e9)
    for (let round = 0; round < 50; round++) {
      const n = 2 + Math.floor(random() * 5)
      const defs: StepDefinition[] = Array.from({ length: n }, (_, i) => ({
        key: `s${i}`,
        optional: random() < 0.25,
        disabled: i > 0 && random() < 0.15,
      }))
      const stepper = createStepper(defs)
      // Naive model.
      let at = 0
      const visited = defs.map((_, i) => i === 0)
      const validity: StepValidity[] = defs.map(() => 'unknown')
      let completed = false
      const ok = (i: number): boolean => validity[i] !== 'invalid' && (visited[i]! || defs[i]!.optional === true)
      const canOpen = (j: number): boolean => {
        if (defs[j]!.disabled) return false
        if (j <= at) return true
        for (let i = at; i < j; i++) {
          if (defs[i]!.disabled) continue
          if (i === at ? validity[i] === 'invalid' : !ok(i)) return false
        }
        return true
      }
      let state: StepperState = stepper.initial
      for (let step = 0; step < 30; step++) {
        const roll = random()
        if (roll < 0.3) {
          state = stepper.next(state).state
          let j = at + 1
          while (j < n && defs[j]!.disabled) j++
          if (!completed && j < n && canOpen(j)) at = j
        } else if (roll < 0.45) {
          state = stepper.prev(state).state
          let j = at - 1
          while (j >= 0 && defs[j]!.disabled) j--
          if (!completed && j >= 0) at = j
        } else if (roll < 0.65) {
          const j = Math.floor(random() * n)
          state = stepper.goTo(state, `s${j}`).state
          if (!completed && canOpen(j)) at = j
        } else if (roll < 0.92) {
          const j = Math.floor(random() * n)
          const value = (['unknown', 'valid', 'invalid'] as const)[Math.floor(random() * 3)]!
          state = stepper.setValidity(state, `s${j}`, value)
          validity[j] = value
        } else {
          state = stepper.complete(state).state
          if (!completed && defs.every((d, i) => d.disabled || ok(i))) completed = true
        }
        visited[at] = true
        const where = `round ${round} step ${step}`
        expect(state.current, where).toBe(`s${at}`)
        expect(state.completed, where).toBe(completed)
        expect(defs.map((d) => state.status[d.key]?.visited ?? false), where).toEqual(visited)
        expect(stepper.view(state).steps.map((s) => s.reachable), where).toEqual(defs.map((_, j) => !completed && canOpen(j)))
      }
    }
  })
})
