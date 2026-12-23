/**
 * Adversarial tests added by the independent review of @hayzo/headless/toast.
 * Same conventions as toast.test.ts; IDs continue from TST-28.
 */
import { describe, expect, test } from 'vitest'
import {
  EMPTY_TOASTS,
  createToaster,
  queuedToasts,
  toastReducer,
  toastRemaining,
  toastSwipe,
  visibleToasts,
  type ToastAction,
  type ToastConfig,
  type ToastHost,
  type ToastState,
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

/** A deterministic clock + timer: `advance(ms)` fires due callbacks in time order. */
function fakeHost() {
  let t = 0
  let nextHandle = 1
  let started = 0
  const timers = new Map<number, { at: number; run: () => void }>()
  const host: ToastHost = {
    now: () => t,
    setTimeout: (run, delay) => {
      const handle = nextHandle++
      started += 1
      timers.set(handle, { at: t + delay, run })
      return handle
    },
    clearTimeout: (handle: never) => {
      timers.delete(handle as number)
    },
  }
  const advance = (ms: number): void => {
    const end = t + ms
    for (;;) {
      let due: [number, { at: number; run: () => void }] | undefined
      for (const entry of timers) if (entry[1].at <= end && (due === undefined || entry[1].at < due[1].at)) due = entry
      if (due === undefined) break
      timers.delete(due[0])
      t = due[1].at
      due[1].run()
    }
    t = end
  }
  return { host, advance, pending: () => timers.size, started: () => started }
}

function run<T>(actions: readonly ToastAction<T>[], config?: ToastConfig): ToastState<T> {
  let state: ToastState<T> = EMPTY_TOASTS
  for (const action of actions) state = toastReducer(state, action, config).state
  return state
}

const ids = (list: readonly { id: string }[]): string[] => list.map((t) => t.id)

describe('toast — review: bad numbers', () => {
  test('TST-29 a priority that is not a finite number never enters the state: 0 on add, the old value on dedupe and update', () => {
    const one: ToastConfig = { maxVisible: 1 }
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 'high', null]) {
      let state = run<string>(
        [
          { type: 'add', toast: { id: 'shown', payload: 'x' }, now: 0 },
          { type: 'add', toast: { id: 'a', payload: 'a', key: 'k', priority: 2 }, now: 0 },
          { type: 'add', toast: { id: 'b', payload: 'b', priority: bad as never }, now: 0 },
          { type: 'add', toast: { id: 'c', payload: 'c', priority: 1 }, now: 0 },
        ],
        one,
      )
      expect(state.toasts.map((t) => t.priority), String(bad)).toEqual([0, 2, 0, 1])
      state = toastReducer(state, { type: 'add', toast: { id: 'dup', payload: 'a2', key: 'k', priority: bad as never }, now: 1 }, one).state
      state = toastReducer(state, { type: 'update', id: 'c', patch: { priority: bad as never }, now: 2 }, one).state
      expect(state.toasts.map((t) => t.priority)).toEqual([0, 2, 0, 1])
      // The queue order is still a total order: highest first, then arrival.
      expect(ids(queuedToasts(state))).toEqual(['a', 'c', 'b'])
      state = toastReducer(state, { type: 'dismiss', id: 'shown', now: 3 }, one).state
      expect(ids(visibleToasts(state))).toEqual(['a'])
    }
  })

  test('TST-30 maxVisible that is zero, negative, fractional or not a number still shows at least one toast', () => {
    const shown = (maxVisible: number): number => {
      const actions: ToastAction<number>[] = [0, 1, 2, 3, 4].map((n) => ({ type: 'add', toast: { id: `t${n}`, payload: n }, now: 0 }))
      return visibleToasts(run(actions, { maxVisible })).length
    }
    expect([0, -3, 0.2, 2.9, 1, Number.NaN, Number.POSITIVE_INFINITY].map(shown)).toEqual([1, 1, 1, 2, 1, 3, 3])
  })

  test('TST-31 a clock that jumps backwards never dismisses early and never reports more time than the toast was given', () => {
    let state = run<string>([{ type: 'add', toast: { id: 'a', payload: 'x', durationMs: 1000 }, now: 5000 }])
    expect(toastRemaining(state, 'a', 4000)).toBe(1000)
    const early = toastReducer(state, { type: 'expire', id: 'a', now: 4000 })
    expect(early.state).toBe(state)
    expect(early.effects).toEqual([{ type: 'schedule', id: 'a', delayMs: 1000 }])
    expect(toastReducer(state, { type: 'tick', now: -1 }).state).toBe(state)
    // Pausing in the "past" banks the full duration, not more.
    state = toastReducer(state, { type: 'pause', reason: 'hover', now: 100 }).state
    expect(state.toasts[0]).toMatchObject({ remainingMs: 1000, runningSince: null })
    const resumed = toastReducer(state, { type: 'resume', reason: 'hover', now: 200 })
    expect(resumed.effects).toEqual([{ type: 'schedule', id: 'a', delayMs: 1000 }])
    expect(toastReducer(resumed.state, { type: 'expire', id: 'a', now: 1200 }).state.toasts).toEqual([])
  })

  test('TST-32 pausing at the very millisecond a toast is due keeps it; on resume it leaves at once', () => {
    let state = run<string>([{ type: 'add', toast: { id: 'a', payload: 'x', durationMs: 100 }, now: 0 }])
    state = toastReducer(state, { type: 'pause', reason: 'focus', now: 100 }).state
    expect(state.toasts[0]).toMatchObject({ remainingMs: 0, runningSince: null })
    // The timer that was already on its way fires while paused: ignored.
    expect(toastReducer(state, { type: 'expire', id: 'a', now: 100 }).state).toBe(state)
    expect(toastReducer(state, { type: 'tick', now: 9999 }).state).toBe(state)
    const resumed = toastReducer(state, { type: 'resume', reason: 'focus', now: 9999 })
    expect(resumed.effects).toEqual([{ type: 'schedule', id: 'a', delayMs: 0 }])
    const gone = toastReducer(resumed.state, { type: 'expire', id: 'a', now: 9999 })
    expect(gone.state.toasts).toEqual([])
    expect(gone.effects.map((e) => e.type)).toEqual(['cancel', 'dismissed'])
  })
})

describe('toast — review: the store after destroy', () => {
  test('TST-33 a promise that settles after destroy starts no timer and finds no toast', async () => {
    const { host, pending, started } = fakeHost()
    const toaster = createToaster<string>(host)
    let resolve!: (value: string) => void
    let reject!: (reason: unknown) => void
    const ok = new Promise<string>((r) => {
      resolve = r
    })
    const failing = new Promise<string>((_, r) => {
      reject = r
    })
    toaster.promise(ok, { loading: 'جارٍ الحفظ', success: 'تم الحفظ', error: 'تعذّر الحفظ' })
    toaster.promise(failing, { loading: 'جارٍ الإرسال', success: 'تم', error: 'تعذّر' })
    toaster.add({ payload: 'معلومة' })
    expect(pending()).toBe(1)
    const before = started()

    toaster.destroy()
    expect(pending()).toBe(0)
    expect(toaster.getState().toasts).toEqual([])

    resolve('x')
    reject(new Error('offline'))
    await ok
    await failing.catch(() => undefined)
    await Promise.resolve()
    await Promise.resolve()
    expect(started()).toBe(before)
    expect(pending()).toBe(0)
    expect(toaster.getState().toasts).toEqual([])
  })

  test('TST-34 the store can be used again after destroy (a remounted host): new toasts show and time out normally', () => {
    const { host, advance, pending } = fakeHost()
    const toaster = createToaster<string>(host)
    toaster.add({ payload: 'قبل' })
    toaster.destroy()
    const seen: string[][] = []
    toaster.subscribe((state) => seen.push(state.toasts.map((t) => t.payload)))
    const id = toaster.add({ payload: 'بعد' })
    expect(ids(visibleToasts(toaster.getState()))).toEqual([id])
    expect(pending()).toBe(1)
    advance(5000)
    expect(toaster.getState().toasts).toEqual([])
    expect(seen).toEqual([['بعد'], []])
  })
})

describe('toast — review: direction, repetition and text', () => {
  test('TST-35 seed 0x70a6, 800 swipes: RTL is the exact mirror of LTR, and swiping away from the dismiss edge never moves the toast', () => {
    const random = mulberry32(0x70a6)
    for (let i = 0; i < 800; i++) {
      const deltaX = (random() - 0.5) * 800
      const width = random() < 0.05 ? 0 : 50 + random() * 400
      const velocityX = random() < 0.3 ? undefined : (random() - 0.5) * 3
      const toward = random() < 0.5 ? ('inline-end' as const) : ('inline-start' as const)
      const threshold = random() < 0.2 ? undefined : random()
      const input = velocityX === undefined ? { deltaX, width } : { deltaX, width, velocityX }
      const mirrored = velocityX === undefined ? { deltaX: -deltaX, width } : { deltaX: -deltaX, width, velocityX: -velocityX }
      const options = threshold === undefined ? { toward } : { toward, threshold }
      const rtl = toastSwipe(input, { ...options, dir: 'rtl' })
      const ltr = toastSwipe(mirrored, { ...options, dir: 'ltr' })
      expect(rtl.distance).toBe(ltr.distance)
      expect(rtl.progress).toBe(ltr.progress)
      expect(rtl.dismiss).toBe(ltr.dismiss)
      expect(rtl.translateX).toBe(ltr.translateX === 0 ? 0 : -ltr.translateX)
      expect(Object.is(rtl.translateX, -0)).toBe(false)
      // In RTL "toward inline-end" is leftward: a rightward drag does nothing.
      const leftward = toward === 'inline-end'
      if ((deltaX > 0) === leftward) expect([rtl.distance, rtl.translateX, rtl.dismiss]).toEqual([0, 0, false])
      if (width === 0) expect(rtl.dismiss).toBe(false)
      expect(rtl.progress).toBeGreaterThanOrEqual(0)
      expect(rtl.progress).toBeLessThanOrEqual(1)
    }
  })

  test('TST-36 actions aimed at a toast that is not there, repeated, return the same state object and no effects', () => {
    const state = run<string>([{ type: 'add', toast: { id: 'a', payload: 'x', tone: 'danger' }, now: 0 }])
    const misses: ToastAction<string>[] = [
      { type: 'dismiss', id: 'ghost', now: 1 },
      { type: 'expire', id: 'ghost', now: 1 },
      { type: 'expire', id: 'a', now: 1e9 }, // danger has no clock to run out
      { type: 'tick', now: 1e9 },
      { type: 'update', id: 'ghost', patch: { payload: 'y' }, now: 1 },
      { type: 'settle', id: 'ghost', outcome: 'success', now: 1 },
      { type: 'resume', reason: 'hover', now: 1 },
      { type: 'add', toast: { id: 'a', payload: 'again' }, now: 1 },
    ]
    for (let round = 0; round < 3; round++) {
      for (const action of misses) {
        const result = toastReducer(state, action)
        expect(result.state, action.type).toBe(state)
        expect(result.effects).toEqual([])
      }
    }
    const empty = toastReducer(EMPTY_TOASTS, { type: 'dismissAll', now: 0 })
    expect(empty.state).toBe(EMPTY_TOASTS)
    // Dismissing twice: the second is a miss.
    const once = toastReducer(state, { type: 'dismiss', id: 'a', now: 2 })
    expect(once.effects.map((e) => e.type)).toEqual(['dismissed'])
    expect(toastReducer(once.state, { type: 'dismiss', id: 'a', now: 3 }).state).toBe(once.state)
  })

  test('TST-37 payloads and keys are kept byte for byte: tashkeel, tatweel, digits and bidi marks are never normalised', () => {
    const payload = '\u2067تمّ حِفْظ ١٢٣ مـلفًّا (v2.1)\u2069'
    let state = run<string>([{ type: 'add', toast: { id: 'a', payload, key: 'حفظ' }, now: 0 }])
    expect(state.toasts[0]!.payload).toBe(payload)
    // «حِفظ» with a kasra, «حـفظ» with tatweel and «حفظ» + RLM are other keys: no silent merging of look-alikes.
    for (const [index, key] of ['حِفظ', 'حـفظ', 'حفظ\u200f'].entries()) {
      const result = toastReducer(state, { type: 'add', toast: { id: `other${index}`, payload: 'x', key }, now: 1 }, { maxVisible: 9 })
      expect(result.effects.some((e) => e.type === 'deduped'), key).toBe(false)
      state = result.state
    }
    expect(state.toasts).toHaveLength(4)
    const same = toastReducer(state, { type: 'add', toast: { id: 'dup', payload: 'جديد', key: 'حفظ' }, now: 2 }, { maxVisible: 9 })
    expect(same.effects[0]).toEqual({ type: 'deduped', id: 'a', requestedId: 'dup' })
    expect(same.state.toasts[0]).toMatchObject({ id: 'a', payload: 'جديد', count: 2 })
  })

  test('TST-38 one thousand toasts queue and drain in order without the visible limit ever being exceeded', () => {
    const { host, advance, pending } = fakeHost()
    const toaster = createToaster<number>(host, { maxVisible: 3 })
    const order: number[] = []
    toaster.subscribe((state, effects) => {
      expect(visibleToasts(state).length).toBeLessThanOrEqual(3)
      for (const effect of effects) if (effect.type === 'shown') order.push(state.toasts.find((t) => t.id === effect.id)!.payload)
    })
    for (let n = 0; n < 1000; n++) toaster.add({ payload: n, durationMs: 10 })
    expect(pending()).toBe(3)
    advance(10 * 400)
    expect(toaster.getState().toasts).toEqual([])
    expect(pending()).toBe(0)
    // Every toast was shown exactly once, strictly in arrival order.
    expect(order).toEqual(Array.from({ length: 1000 }, (_, i) => i))
  })
})
