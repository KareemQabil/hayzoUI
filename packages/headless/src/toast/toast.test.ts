import { describe, expect, test } from 'vitest'
import {
  DEFAULT_TOAST_DURATIONS,
  EMPTY_TOASTS,
  ToastUsageError,
  createToaster,
  queuedToasts,
  toastReducer,
  toastRemaining,
  toastSwipe,
  visibleToasts,
  type ToastAction,
  type ToastConfig,
  type ToastEffect,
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
  const timers = new Map<number, { at: number; run: () => void }>()
  const host: ToastHost = {
    now: () => t,
    setTimeout: (run, delay) => {
      const handle = nextHandle++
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
  return { host, advance, pending: () => timers.size, time: () => t }
}

function reduceAll<T>(actions: readonly ToastAction<T>[], config?: ToastConfig, from: ToastState<T> = EMPTY_TOASTS) {
  let state = from
  const effects: ToastEffect<T>[] = []
  for (const action of actions) {
    const result = toastReducer(state, action, config)
    state = result.state
    effects.push(...result.effects)
  }
  return { state, effects }
}

const ids = (list: readonly { id: string }[]): string[] => list.map((t) => t.id)

describe('toast — smallest usage', () => {
  test('TST-01 the README snippet: one store, one call, the toast shows and leaves after its default time', () => {
    const { host, advance } = fakeHost()
    // In an app: createToaster({ now: Date.now, setTimeout, clearTimeout })
    const toaster = createToaster<string>(host)
    toaster.add({ payload: 'تم الحفظ' })

    expect(visibleToasts(toaster.getState()).map((t) => t.payload)).toEqual(['تم الحفظ'])
    advance(DEFAULT_TOAST_DURATIONS.info!)
    expect(toaster.getState().toasts).toEqual([])
  })

  test('TST-02 the real global timer functions satisfy ToastHost, and a missing host is a typed error with a fix', () => {
    const toaster = createToaster({ now: Date.now, setTimeout, clearTimeout })
    const id = toaster.add({ payload: 'x' })
    expect(toaster.getState().toasts).toHaveLength(1)
    toaster.dismiss(id)
    toaster.destroy()
    let caught: unknown
    try {
      createToaster(undefined as unknown as ToastHost)
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ToastUsageError)
    expect((caught as ToastUsageError).code).toBe('MISSING_HOST')
    expect((caught as ToastUsageError).fix).toContain('setTimeout')
  })
})

describe('toast — queue, priority, limit', () => {
  test('TST-03 at most maxVisible toasts are visible; the rest wait in arrival order', () => {
    const { state } = reduceAll(
      ['a', 'b', 'c', 'd', 'e'].map((id) => ({ type: 'add' as const, toast: { id, payload: id }, now: 0 })),
      { maxVisible: 3 },
    )
    expect(ids(visibleToasts(state))).toEqual(['a', 'b', 'c'])
    expect(ids(queuedToasts(state))).toEqual(['d', 'e'])
  })

  test('TST-04 when a slot frees, the highest priority waits least; equal priorities are first in, first out', () => {
    const add = (id: string, priority?: number): ToastAction<string> => ({
      type: 'add',
      toast: priority === undefined ? { id, payload: id } : { id, payload: id, priority },
      now: 0,
    })
    const { state } = reduceAll([add('a'), add('low1'), add('high', 5), add('low2')], { maxVisible: 1 })
    expect(ids(queuedToasts(state))).toEqual(['high', 'low1', 'low2'])
    const after = toastReducer(state, { type: 'dismiss', id: 'a', now: 10 }, { maxVisible: 1 })
    expect(ids(visibleToasts(after.state))).toEqual(['high'])
    expect(after.effects.map((e) => e.type)).toEqual(['cancel', 'dismissed', 'shown', 'schedule'])
  })

  test('TST-05 a visible toast is never pushed out by a later, more urgent one', () => {
    const { state } = reduceAll<string>(
      [
        { type: 'add', toast: { id: 'calm', payload: 'calm' }, now: 0 },
        { type: 'add', toast: { id: 'urgent', payload: 'urgent', priority: 99, tone: 'danger' }, now: 1 },
      ],
      { maxVisible: 1 },
    )
    expect(ids(visibleToasts(state))).toEqual(['calm'])
    expect(ids(queuedToasts(state))).toEqual(['urgent'])
  })

  test('TST-06 a queued toast does not lose time while it waits: its clock starts when it is shown', () => {
    const config = { maxVisible: 1 }
    const first = reduceAll<string>(
      [
        { type: 'add', toast: { id: 'a', payload: 'a', durationMs: 1000 }, now: 0 },
        { type: 'add', toast: { id: 'b', payload: 'b', durationMs: 1000 }, now: 0 },
      ],
      config,
    )
    expect(toastRemaining(first.state, 'b', 900)).toBe(1000)
    const next = toastReducer(first.state, { type: 'expire', id: 'a', now: 1000 }, config)
    expect(next.effects).toContainEqual({ type: 'schedule', id: 'b', delayMs: 1000 })
    expect(toastRemaining(next.state, 'b', 1400)).toBe(600)
  })

  test('TST-07 adding an id that already exists changes nothing', () => {
    const one = reduceAll<string>([{ type: 'add', toast: { id: 'a', payload: 'first' }, now: 0 }])
    const again = toastReducer(one.state, { type: 'add', toast: { id: 'a', payload: 'second' }, now: 5 })
    expect(again.state).toBe(one.state)
    expect(again.effects).toEqual([])
  })
})

describe('toast — durations by tone', () => {
  test('TST-08 each tone gets its default duration and danger gets none', () => {
    const { state, effects } = reduceAll<string>(
      (['info', 'success', 'warning', 'danger'] as const).map((tone) => ({ type: 'add', toast: { id: tone, payload: tone, tone }, now: 0 })),
      { maxVisible: 10 },
    )
    expect(Object.fromEntries(state.toasts.map((t) => [t.id, t.durationMs]))).toEqual({ info: 5000, success: 4000, warning: 8000, danger: null })
    expect(effects.filter((e) => e.type === 'schedule').map((e) => e.id)).toEqual(['info', 'success', 'warning'])
  })

  test('TST-09 danger never auto-dismisses, even when a duration is passed for it', () => {
    const { host, advance, pending } = fakeHost()
    const toaster = createToaster<string>(host, { durations: { danger: 1000 } })
    const id = toaster.add({ payload: 'تعذّر الحفظ', tone: 'danger', durationMs: 2000 })
    expect(pending()).toBe(0)
    advance(24 * 60 * 60 * 1000)
    expect(ids(toaster.getState().toasts)).toEqual([id])
    expect(toaster.getState().toasts[0]).toMatchObject({ durationMs: null, remainingMs: null, politeness: 'assertive' })
    toaster.dismiss(id, 'user')
    expect(toaster.getState().toasts).toEqual([])
  })

  test('TST-10 durations can be configured per tone, and null, zero or NaN mean "until dismissed"', () => {
    const config: ToastConfig = { durations: { info: 1500, success: null } }
    const { state } = reduceAll<string>(
      [
        { type: 'add', toast: { id: 'i', payload: 'i' }, now: 0 },
        { type: 'add', toast: { id: 's', payload: 's', tone: 'success' }, now: 0 },
        { type: 'add', toast: { id: 'z', payload: 'z', durationMs: 0 }, now: 0 },
        { type: 'add', toast: { id: 'n', payload: 'n', durationMs: Number.NaN }, now: 0 },
      ],
      { ...config, maxVisible: 9 },
    )
    expect(state.toasts.map((t) => t.durationMs)).toEqual([1500, null, null, null])
  })

  test('TST-11 a timer that fires early does not dismiss; the reducer asks to wait out the remainder', () => {
    const one = reduceAll<string>([{ type: 'add', toast: { id: 'a', payload: 'a', durationMs: 1000 }, now: 0 }])
    const early = toastReducer(one.state, { type: 'expire', id: 'a', now: 990 })
    expect(early.state).toBe(one.state)
    expect(early.effects).toEqual([{ type: 'schedule', id: 'a', delayMs: 10 }])
    expect(toastReducer(one.state, { type: 'expire', id: 'a', now: 1000 }).state.toasts).toEqual([])
  })

  test('TST-12 tick expires every toast that is due and no other', () => {
    const { state } = reduceAll<string>(
      [
        { type: 'add', toast: { id: 'short', payload: '', durationMs: 100 }, now: 0 },
        { type: 'add', toast: { id: 'long', payload: '', durationMs: 900 }, now: 0 },
        { type: 'add', toast: { id: 'sticky', payload: '', tone: 'danger' }, now: 0 },
      ],
      { maxVisible: 5 },
    )
    const ticked = toastReducer(state, { type: 'tick', now: 500 }, { maxVisible: 5 })
    expect(ids(ticked.state.toasts)).toEqual(['long', 'sticky'])
    expect(ticked.effects.filter((e) => e.type === 'dismissed')).toMatchObject([{ id: 'short', reason: 'timeout' }])
  })
})

describe('toast — pause and resume', () => {
  test('TST-13 pause banks the time left and resume runs exactly that much', () => {
    const { host, advance } = fakeHost()
    const toaster = createToaster<string>(host)
    const id = toaster.add({ payload: 'a', durationMs: 1000 })
    advance(400)
    toaster.pause('hover')
    expect(toaster.getState().toasts[0]).toMatchObject({ remainingMs: 600, runningSince: null })
    advance(60_000)
    expect(ids(toaster.getState().toasts)).toEqual([id])
    toaster.resume('hover')
    advance(599)
    expect(ids(toaster.getState().toasts)).toEqual([id])
    advance(1)
    expect(toaster.getState().toasts).toEqual([])
  })

  test('TST-14 hover, focus and window-blur are independent reasons: the clock runs only when all are gone', () => {
    const { host, advance } = fakeHost()
    const toaster = createToaster<string>(host)
    toaster.add({ payload: 'a', durationMs: 1000 })
    toaster.pause('hover')
    toaster.pause('focus')
    toaster.pause('window-blur')
    toaster.pause('hover') // repeated reason is one reason
    expect(toaster.getState().paused).toEqual(['hover', 'focus', 'window-blur'])
    toaster.resume('hover')
    toaster.resume('window-blur')
    advance(5000)
    expect(toaster.getState().toasts).toHaveLength(1)
    toaster.resume('focus')
    advance(1000)
    expect(toaster.getState().toasts).toHaveLength(0)
  })

  test('TST-15 a toast added while paused is visible but its clock starts only on resume', () => {
    const paused = reduceAll<string>([
      { type: 'pause', reason: 'window-blur', now: 0 },
      { type: 'add', toast: { id: 'a', payload: 'a', durationMs: 700 }, now: 10 },
    ])
    expect(paused.state.toasts[0]).toMatchObject({ visible: true, runningSince: null, remainingMs: 700 })
    expect(paused.effects.map((e) => e.type)).toEqual(['shown'])
    const resumed = toastReducer(paused.state, { type: 'resume', reason: 'window-blur', now: 9000 })
    expect(resumed.effects).toEqual([{ type: 'schedule', id: 'a', delayMs: 700 }])
    expect(resumed.state.toasts[0]!.runningSince).toBe(9000)
  })

  test('TST-16 resuming a reason that is not active, or pausing twice, returns the same state', () => {
    const base = reduceAll<string>([{ type: 'add', toast: { id: 'a', payload: 'a' }, now: 0 }]).state
    expect(toastReducer(base, { type: 'resume', reason: 'hover', now: 5 }).state).toBe(base)
    const paused = toastReducer(base, { type: 'pause', reason: 'hover', now: 5 }).state
    expect(toastReducer(paused, { type: 'pause', reason: 'hover', now: 6 }).state).toBe(paused)
  })
})

describe('toast — dedupe by key', () => {
  test('TST-17 the same key updates the existing toast, counts the repeat and restarts its time', () => {
    const { host, advance } = fakeHost()
    const toaster = createToaster<string>(host)
    const first = toaster.add({ key: 'offline', payload: 'انقطع الاتصال', durationMs: 1000 })
    advance(800)
    const second = toaster.add({ key: 'offline', payload: 'انقطع الاتصال مرة أخرى', durationMs: 1000 })
    expect(second).toBe(first)
    expect(toaster.getState().toasts).toHaveLength(1)
    expect(toaster.getState().toasts[0]).toMatchObject({ count: 2, payload: 'انقطع الاتصال مرة أخرى' })
    advance(800) // 1600 ms after the first add: still here, because the time restarted
    expect(toaster.getState().toasts).toHaveLength(1)
    advance(200)
    expect(toaster.getState().toasts).toHaveLength(0)
  })

  test('TST-18 dedupe reaches a toast that is still queued, and different keys stay separate', () => {
    const config = { maxVisible: 1 }
    const { state, effects } = reduceAll<string>(
      [
        { type: 'add', toast: { id: 'a', payload: 'a' }, now: 0 },
        { type: 'add', toast: { id: 'b', payload: 'b', key: 'k' }, now: 0 },
        { type: 'add', toast: { id: 'c', payload: 'c2', key: 'k' }, now: 0 },
        { type: 'add', toast: { id: 'd', payload: 'd', key: 'other' }, now: 0 },
      ],
      config,
    )
    expect(ids(state.toasts)).toEqual(['a', 'b', 'd'])
    expect(state.toasts[1]).toMatchObject({ payload: 'c2', count: 2, visible: false })
    expect(effects).toContainEqual({ type: 'deduped', id: 'b', requestedId: 'c' })
  })
})

describe('toast — promise toasts', () => {
  test('TST-19 loading never times out; success switches tone and starts the success duration', async () => {
    const { host, advance, pending } = fakeHost()
    const toaster = createToaster<string>(host)
    let finish!: (value: number) => void
    const work = new Promise<number>((resolve) => {
      finish = resolve
    })
    const id = toaster.promise(work, { loading: 'جارٍ الرفع…', success: (n) => `رُفع ${n} ملفات`, error: 'تعذّر الرفع' })
    expect(toaster.getState().toasts[0]).toMatchObject({ id, loading: true, durationMs: null, payload: 'جارٍ الرفع…' })
    advance(60_000)
    expect(pending()).toBe(0)
    finish(3)
    await work
    await Promise.resolve()
    expect(toaster.getState().toasts[0]).toMatchObject({ id, loading: false, tone: 'success', payload: 'رُفع 3 ملفات', durationMs: 4000 })
    advance(4000)
    expect(toaster.getState().toasts).toEqual([])
  })

  test('TST-20 a rejected promise becomes a danger toast that stays until dismissed', async () => {
    const { host, advance } = fakeHost()
    const toaster = createToaster<string>(host)
    const work = Promise.reject(new Error('boom'))
    const id = toaster.promise(work, { loading: '…', success: 'ok', error: (reason) => `فشل: ${(reason as Error).message}` })
    await work.catch(() => undefined)
    await Promise.resolve()
    expect(toaster.getState().toasts[0]).toMatchObject({ id, tone: 'danger', payload: 'فشل: boom', loading: false, politeness: 'assertive' })
    advance(10 * 60 * 1000)
    expect(toaster.getState().toasts).toHaveLength(1)
  })

  test('TST-21 settling a toast that was dismissed while loading is a no-op', () => {
    const loading = reduceAll<string>([{ type: 'add', toast: { id: 'p', payload: '…', loading: true }, now: 0 }])
    const gone = toastReducer(loading.state, { type: 'dismiss', id: 'p', now: 5 }).state
    const settled = toastReducer(gone, { type: 'settle', id: 'p', outcome: 'success', payload: 'done', now: 9 })
    expect(settled.state).toBe(gone)
    expect(settled.effects).toEqual([])
  })
})

describe('toast — swipe direction is logical', () => {
  test('TST-22 RTL: inline-end is leftward, so a leftward swipe past half the width dismisses', () => {
    const swipe = toastSwipe({ deltaX: -180, width: 320 }, { dir: 'rtl' })
    expect(swipe).toEqual({ distance: 180, translateX: -180, progress: 1, dismiss: true })
    // The same finger movement in LTR goes against the dismiss direction: the toast does not follow.
    expect(toastSwipe({ deltaX: -180, width: 320 }, { dir: 'ltr' })).toEqual({ distance: 0, translateX: 0, progress: 0, dismiss: false })
  })

  test('TST-23 LTR: a rightward swipe dismisses; a short one does not unless it is fast', () => {
    expect(toastSwipe({ deltaX: 200, width: 320 }, { dir: 'ltr' }).dismiss).toBe(true)
    expect(toastSwipe({ deltaX: 40, width: 320 }, { dir: 'ltr' })).toMatchObject({ dismiss: false, progress: 0.25, translateX: 40 })
    expect(toastSwipe({ deltaX: 40, width: 320, velocityX: 0.9 }, { dir: 'ltr' }).dismiss).toBe(true)
    // In RTL the fast flick must be leftward (negative velocity).
    expect(toastSwipe({ deltaX: -40, width: 320, velocityX: -0.9 }, { dir: 'rtl' }).dismiss).toBe(true)
    expect(toastSwipe({ deltaX: -40, width: 320, velocityX: 0.9 }, { dir: 'rtl' }).dismiss).toBe(false)
  })

  test('TST-24 toward inline-start flips both directions; bad numbers never dismiss', () => {
    expect(toastSwipe({ deltaX: 200, width: 320 }, { dir: 'rtl', toward: 'inline-start' }).dismiss).toBe(true)
    expect(toastSwipe({ deltaX: -200, width: 320 }, { dir: 'ltr', toward: 'inline-start' }).translateX).toBe(-200)
    expect(toastSwipe({ deltaX: Number.NaN, width: 320 }, { dir: 'rtl' }).dismiss).toBe(false)
    expect(toastSwipe({ deltaX: -500, width: 0 }, { dir: 'rtl' }).dismiss).toBe(false)
  })
})

describe('toast — store and properties', () => {
  test('TST-25 subscribers get the state and the effects; dismissed effects carry the reason and the toast', () => {
    const { host, advance } = fakeHost()
    const toaster = createToaster<string>(host)
    const seen: string[] = []
    const stop = toaster.subscribe((_, effects) => {
      for (const effect of effects) seen.push(effect.type === 'dismissed' ? `dismissed:${effect.reason}:${effect.toast.payload}` : effect.type)
    })
    const a = toaster.add({ payload: 'أ', durationMs: 100 })
    const b = toaster.add({ payload: 'ب', durationMs: null })
    advance(100)
    toaster.dismiss(b, 'swipe')
    stop()
    toaster.add({ payload: 'ج' })
    expect(a).not.toBe(b)
    expect(seen).toEqual(['shown', 'schedule', 'shown', 'cancel', 'dismissed:timeout:أ', 'dismissed:swipe:ب'])
  })

  test('TST-26 update keeps the given duration for the same tone and takes the new default when the tone changes', () => {
    const base = reduceAll<string>([{ type: 'add', toast: { id: 'a', payload: 'a', durationMs: 1234 }, now: 0 }]).state
    const same = toastReducer(base, { type: 'update', id: 'a', patch: { payload: 'b' }, now: 500 })
    expect(same.state.toasts[0]).toMatchObject({ payload: 'b', durationMs: 1234, remainingMs: 1234, runningSince: 500 })
    const warned = toastReducer(base, { type: 'update', id: 'a', patch: { tone: 'warning' }, now: 500 })
    expect(warned.state.toasts[0]!.durationMs).toBe(8000)
    const danger = toastReducer(base, { type: 'update', id: 'a', patch: { tone: 'danger' }, now: 500 })
    expect(danger.state.toasts[0]).toMatchObject({ durationMs: null, runningSince: null })
    expect(danger.effects).toEqual([{ type: 'cancel', id: 'a' }])
  })

  test('TST-27 dismissAll empties the queue too and destroy cancels every timer', () => {
    const { host, pending } = fakeHost()
    const toaster = createToaster<string>(host, { maxVisible: 2 })
    for (const p of ['a', 'b', 'c', 'd']) toaster.add({ payload: p })
    expect(pending()).toBe(2)
    toaster.dismissAll()
    expect(toaster.getState().toasts).toEqual([])
    expect(pending()).toBe(0)
    toaster.add({ payload: 'e' })
    toaster.destroy()
    expect(pending()).toBe(0)
  })

  test('TST-28 seed 0x70a5, 600 random steps: the store matches a naive time-stepping model', () => {
    const random = mulberry32(0x70a5)
    const { host, advance, time } = fakeHost()
    const maxVisible = 3
    const toaster = createToaster<number>(host, { maxVisible })

    // Naive model: every toast is { remaining, visible }; time is applied in one-millisecond-exact slices.
    interface Model { id: string; priority: number; remaining: number | null; visible: boolean; seq: number }
    let model: Model[] = []
    let modelPaused = false
    let seq = 0
    const fill = (): void => {
      while (model.filter((m) => m.visible).length < maxVisible) {
        const waiting = model.filter((m) => !m.visible).sort((x, y) => y.priority - x.priority || x.seq - y.seq)[0]
        if (!waiting) break
        waiting.visible = true
      }
    }
    const pass = (ms: number): void => {
      let left = ms
      while (left > 0 && !modelPaused) {
        const running = model.filter((m) => m.visible && m.remaining !== null)
        const soonest = Math.min(left, ...running.map((m) => m.remaining as number))
        for (const m of running) m.remaining = (m.remaining as number) - soonest
        left -= soonest
        const before = model.length
        model = model.filter((m) => !(m.visible && m.remaining === 0))
        if (model.length !== before) fill()
        if (soonest === 0 && model.length === before) break
      }
    }

    for (let step = 0; step < 600; step++) {
      const roll = random()
      if (roll < 0.35) {
        const priority = Math.floor(random() * 3)
        const durationMs = random() < 0.2 ? null : 50 + Math.floor(random() * 400)
        const id = toaster.add({ payload: step, priority, durationMs })
        model.push({ id, priority, remaining: durationMs, visible: false, seq: seq++ })
        fill()
      } else if (roll < 0.45 && model.length > 0) {
        const victim = model[Math.floor(random() * model.length)]!
        toaster.dismiss(victim.id)
        model = model.filter((m) => m !== victim)
        fill()
      } else if (roll < 0.55) {
        if (modelPaused) toaster.resume('hover')
        else toaster.pause('hover')
        modelPaused = !modelPaused
      } else {
        const ms = Math.floor(random() * 200)
        advance(ms)
        pass(ms)
      }
      const state = toaster.getState()
      expect(ids(state.toasts).sort(), `step ${step}`).toEqual(model.map((m) => m.id).sort())
      expect(ids(visibleToasts(state)).sort(), `step ${step}`).toEqual(model.filter((m) => m.visible).map((m) => m.id).sort())
      expect(visibleToasts(state).length).toBeLessThanOrEqual(maxVisible)
      for (const m of model) expect(toastRemaining(state, m.id, time()), `step ${step} ${m.id}`).toBe(m.remaining)
    }
  })
})
