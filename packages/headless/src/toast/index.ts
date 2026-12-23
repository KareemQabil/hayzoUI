/**
 * @hayzo/headless/toast — the toast queue: priorities, a visible limit, timed dismissal that pauses and resumes
 * with the time that was left, de-duplication, promise toasts and the swipe-to-dismiss decision.
 *
 * Pure. The reducer never reads a clock and never starts a timer: every action carries `now`, and the reducer
 * answers with effects (`schedule`, `cancel`) that the host carries out. `createToaster(host)` is the small store
 * that does exactly that with an injected clock and timer.
 *
 * See README.md. Evidence level: unit-verified only.
 */
import type { Dir } from '../types'

export type { Dir }

export type ToastTone = 'info' | 'success' | 'warning' | 'danger'
export type ToastPauseReason = 'hover' | 'focus' | 'window-blur'
export type ToastDismissReason = 'timeout' | 'user' | 'swipe' | 'programmatic'

/**
 * How long a toast stays when the caller gives no duration. `null` = until dismissed.
 * These are design defaults, not researched facts. `danger` is `null` and cannot be given a duration:
 * an error message must not disappear while the person is still reading it.
 */
export const DEFAULT_TOAST_DURATIONS: Readonly<Record<ToastTone, number | null>> = Object.freeze({
  info: 5000,
  success: 4000,
  warning: 8000,
  danger: null,
})

export const DEFAULT_MAX_VISIBLE_TOASTS = 3

export interface ToastConfig {
  /** Default 3. Values below 1 count as 1. */
  maxVisible?: number
  /** Per-tone defaults; missing tones fall back to {@link DEFAULT_TOAST_DURATIONS}. `danger` is ignored. */
  durations?: Partial<Record<ToastTone, number | null>>
}

/** What the caller describes. `payload` is whatever the binding renders (a string, an object with title/action…). */
export interface ToastInput<T = unknown> {
  id: string
  payload: T
  /** Default 'info'. */
  tone?: ToastTone
  /** Toasts with the same key are one toast: the second `add` updates the first and restarts its time. */
  key?: string
  /** Higher leaves the queue first. Default 0. Visible toasts are never pushed out. */
  priority?: number
  /** Milliseconds, or null for "until dismissed". Ignored for `danger` and while `loading`. */
  durationMs?: number | null
  /** A promise toast that is still waiting: never times out. */
  loading?: boolean
}

export interface ToastItem<T = unknown> {
  readonly id: string
  readonly key: string | null
  readonly payload: T
  readonly tone: ToastTone
  readonly priority: number
  readonly loading: boolean
  /** The full duration this toast was given (null = until dismissed). */
  readonly durationMs: number | null
  /** Time still to run. null when it never times out. */
  readonly remainingMs: number | null
  /** The `now` at which the current run started; null while queued, paused, loading or untimed. */
  readonly runningSince: number | null
  readonly visible: boolean
  /** Arrival order. */
  readonly seq: number
  /** Order in which it became visible (null while queued). */
  readonly shownOrder: number | null
  /** How many times the same key was added (1 = no duplicates). */
  readonly count: number
  /** 'assertive' for danger (role="alert"), 'polite' otherwise (role="status"). */
  readonly politeness: 'polite' | 'assertive'
}

export interface ToastState<T = unknown> {
  readonly toasts: readonly ToastItem<T>[]
  readonly paused: readonly ToastPauseReason[]
  readonly seq: number
}

export const EMPTY_TOASTS: ToastState<never> = Object.freeze({
  toasts: Object.freeze([]) as readonly ToastItem<never>[],
  paused: Object.freeze([]) as readonly ToastPauseReason[],
  seq: 0,
})

export type ToastAction<T = unknown> =
  | { type: 'add'; toast: ToastInput<T>; now: number }
  | { type: 'update'; id: string; patch: Partial<Omit<ToastInput<T>, 'id' | 'key'>>; now: number }
  /** A promise toast finished. 'error' becomes `danger` and therefore stays until dismissed. */
  | { type: 'settle'; id: string; outcome: 'success' | 'error'; payload?: T; durationMs?: number | null; now: number }
  | { type: 'dismiss'; id: string; reason?: ToastDismissReason; now: number }
  | { type: 'dismissAll'; reason?: ToastDismissReason; now: number }
  /** A timer fired. Dismisses only if that toast's time has really run out; a stale or early timer does not. */
  | { type: 'expire'; id: string; now: number }
  /** Expire everything that is due. For hosts that drive time themselves instead of one timer per toast. */
  | { type: 'tick'; now: number }
  | { type: 'pause'; reason: ToastPauseReason; now: number }
  | { type: 'resume'; reason: ToastPauseReason; now: number }

export type ToastEffect<T = unknown> =
  /** Start (or replace) the timer of this toast; when it fires dispatch `expire`. */
  | { type: 'schedule'; id: string; delayMs: number }
  | { type: 'cancel'; id: string }
  /** The toast became visible: announce it. */
  | { type: 'shown'; id: string }
  | { type: 'dismissed'; id: string; reason: ToastDismissReason; toast: ToastItem<T> }
  /** `add` hit an existing key: `id` is the toast that was updated, `requestedId` the id that was not used. */
  | { type: 'deduped'; id: string; requestedId: string }

export interface ToastTransition<T = unknown> {
  readonly state: ToastState<T>
  readonly effects: readonly ToastEffect<T>[]
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

type ToastPatch<T> = { -readonly [K in keyof ToastItem<T>]?: ToastItem<T>[K] }

function durationFor(tone: ToastTone, loading: boolean, requested: number | null | undefined, config: ToastConfig): number | null {
  if (loading || tone === 'danger') return null
  const configured = config.durations?.[tone]
  const chosen = requested !== undefined ? requested : configured !== undefined ? configured : DEFAULT_TOAST_DURATIONS[tone]
  if (chosen === null) return null
  return Number.isFinite(chosen) && chosen > 0 ? chosen : null
}

/** A usable priority, or undefined when the caller passed something that cannot be ordered (NaN, a string). */
function priorityOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function maxVisibleOf(config: ToastConfig): number {
  const n = config.maxVisible
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(1, Math.floor(n)) : DEFAULT_MAX_VISIBLE_TOASTS
}

function remainingAt<T>(toast: ToastItem<T>, now: number): number | null {
  if (toast.remainingMs === null) return null
  if (toast.runningSince === null) return toast.remainingMs
  return Math.max(0, toast.remainingMs - Math.max(0, now - toast.runningSince))
}

/** (Re)starts or stops the clock of one visible toast according to the pause state, and says what the host must do. */
function clocked<T>(toast: ToastItem<T>, paused: boolean, now: number, effects: ToastEffect<T>[]): ToastItem<T> {
  if (!toast.visible) return toast
  if (toast.remainingMs === null || paused) {
    if (toast.runningSince !== null) effects.push({ type: 'cancel', id: toast.id })
    return toast.runningSince === null ? toast : { ...toast, runningSince: null }
  }
  effects.push({ type: 'schedule', id: toast.id, delayMs: toast.remainingMs })
  return { ...toast, runningSince: now }
}

/** Fills free visible slots from the queue: highest priority first, then oldest. */
function promote<T>(state: ToastState<T>, config: ToastConfig, now: number, effects: ToastEffect<T>[]): ToastState<T> {
  const limit = maxVisibleOf(config)
  let toasts = state.toasts
  let seq = state.seq
  let shown = toasts.filter((t) => t.visible).length
  while (shown < limit) {
    let best: ToastItem<T> | undefined
    for (const t of toasts) {
      if (t.visible) continue
      if (best === undefined || t.priority > best.priority || (t.priority === best.priority && t.seq < best.seq)) best = t
    }
    if (best === undefined) break
    const chosen = best
    seq += 1
    effects.push({ type: 'shown', id: chosen.id })
    const visible = clocked({ ...chosen, visible: true, shownOrder: seq }, state.paused.length > 0, now, effects)
    toasts = toasts.map((t) => (t === chosen ? visible : t))
    shown += 1
  }
  return toasts === state.toasts ? state : { ...state, toasts, seq }
}

function remove<T>(
  state: ToastState<T>,
  ids: ReadonlySet<string>,
  reason: ToastDismissReason,
  config: ToastConfig,
  now: number,
  effects: ToastEffect<T>[],
): ToastState<T> {
  const kept: ToastItem<T>[] = []
  for (const toast of state.toasts) {
    if (!ids.has(toast.id)) {
      kept.push(toast)
      continue
    }
    if (toast.runningSince !== null) effects.push({ type: 'cancel', id: toast.id })
    effects.push({ type: 'dismissed', id: toast.id, reason, toast })
  }
  if (kept.length === state.toasts.length) return state
  return promote({ ...state, toasts: kept }, config, now, effects)
}

function replaceToast<T>(state: ToastState<T>, next: ToastItem<T>): ToastState<T> {
  return { ...state, toasts: state.toasts.map((t) => (t.id === next.id ? next : t)) }
}

const NO_CONFIG: ToastConfig = Object.freeze({})

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export function toastReducer<T>(state: ToastState<T>, action: ToastAction<T>, config: ToastConfig = NO_CONFIG): ToastTransition<T> {
  const effects: ToastEffect<T>[] = []
  const paused = state.paused.length > 0
  const now = action.now

  const restart = (toast: ToastItem<T>, patch: ToastPatch<T>, requested: number | null | undefined): ToastItem<T> => {
    const tone = patch.tone ?? toast.tone
    const loading = patch.loading ?? toast.loading
    const durationMs = durationFor(tone, loading, requested, config)
    const base: ToastItem<T> = {
      ...toast,
      ...patch,
      tone,
      loading,
      durationMs,
      remainingMs: durationMs,
      politeness: tone === 'danger' ? 'assertive' : 'polite',
    }
    return clocked(base, paused, now, effects)
  }

  switch (action.type) {
    case 'add': {
      const input = action.toast
      const twin = input.key === undefined ? undefined : state.toasts.find((t) => t.key === input.key)
      if (twin !== undefined) {
        effects.push({ type: 'deduped', id: twin.id, requestedId: input.id })
        const patch: ToastPatch<T> = { payload: input.payload, count: twin.count + 1, loading: input.loading === true }
        if (input.tone !== undefined) patch.tone = input.tone
        const priority = priorityOf(input.priority)
        if (priority !== undefined) patch.priority = priority
        return { state: replaceToast(state, restart(twin, patch, input.durationMs)), effects }
      }
      if (state.toasts.some((t) => t.id === input.id)) return { state, effects }
      const tone = input.tone ?? 'info'
      const loading = input.loading === true
      const durationMs = durationFor(tone, loading, input.durationMs, config)
      const seq = state.seq + 1
      const item: ToastItem<T> = {
        id: input.id,
        key: input.key ?? null,
        payload: input.payload,
        tone,
        priority: priorityOf(input.priority) ?? 0,
        loading,
        durationMs,
        remainingMs: durationMs,
        runningSince: null,
        visible: false,
        seq,
        shownOrder: null,
        count: 1,
        politeness: tone === 'danger' ? 'assertive' : 'polite',
      }
      return { state: promote({ ...state, toasts: [...state.toasts, item], seq }, config, now, effects), effects }
    }

    case 'update': {
      const toast = state.toasts.find((t) => t.id === action.id)
      if (toast === undefined) return { state, effects }
      const patch: ToastPatch<T> = {}
      if ('payload' in action.patch) patch.payload = action.patch.payload as T
      if (action.patch.tone !== undefined) patch.tone = action.patch.tone
      const priority = priorityOf(action.patch.priority)
      if (priority !== undefined) patch.priority = priority
      if (action.patch.loading !== undefined) patch.loading = action.patch.loading
      // Same kind of toast: keep the duration it was given. A new tone or loading state: that tone's default.
      const sameKind = patch.tone === undefined && patch.loading === undefined
      const requested = 'durationMs' in action.patch ? action.patch.durationMs : sameKind ? toast.durationMs : undefined
      return { state: replaceToast(state, restart(toast, patch, requested)), effects }
    }

    case 'settle': {
      const toast = state.toasts.find((t) => t.id === action.id)
      if (toast === undefined) return { state, effects }
      const patch: ToastPatch<T> = { loading: false, tone: action.outcome === 'success' ? 'success' : 'danger' }
      if ('payload' in action) patch.payload = action.payload as T
      return { state: replaceToast(state, restart(toast, patch, action.durationMs)), effects }
    }

    case 'dismiss':
      return { state: remove(state, new Set([action.id]), action.reason ?? 'user', config, now, effects), effects }

    case 'dismissAll': {
      if (state.toasts.length === 0) return { state, effects }
      const reason = action.reason ?? 'programmatic'
      for (const toast of state.toasts) {
        if (toast.runningSince !== null) effects.push({ type: 'cancel', id: toast.id })
        effects.push({ type: 'dismissed', id: toast.id, reason, toast })
      }
      return { state: { ...state, toasts: [] }, effects }
    }

    case 'expire': {
      const toast = state.toasts.find((t) => t.id === action.id)
      if (toast === undefined || toast.runningSince === null) return { state, effects }
      const left = remainingAt(toast, now)
      if (left !== 0) {
        // The host's timer fired early (timers and clocks do not agree to the millisecond): wait out the rest.
        if (left !== null) effects.push({ type: 'schedule', id: toast.id, delayMs: left })
        return { state, effects }
      }
      return { state: remove(state, new Set([toast.id]), 'timeout', config, now, effects), effects }
    }

    case 'tick': {
      const due = new Set<string>()
      for (const toast of state.toasts) if (toast.runningSince !== null && remainingAt(toast, now) === 0) due.add(toast.id)
      if (due.size === 0) return { state, effects }
      return { state: remove(state, due, 'timeout', config, now, effects), effects }
    }

    case 'pause': {
      if (state.paused.includes(action.reason)) return { state, effects }
      const reasons = [...state.paused, action.reason]
      if (paused) return { state: { ...state, paused: reasons }, effects }
      // First reason: bank the time every running toast has left and stop its timer.
      const toasts = state.toasts.map((toast) => {
        if (toast.runningSince === null) return toast
        effects.push({ type: 'cancel', id: toast.id })
        return { ...toast, remainingMs: remainingAt(toast, now), runningSince: null }
      })
      return { state: { ...state, paused: reasons, toasts }, effects }
    }

    case 'resume': {
      if (!state.paused.includes(action.reason)) return { state, effects }
      const reasons = state.paused.filter((r) => r !== action.reason)
      if (reasons.length > 0) return { state: { ...state, paused: reasons }, effects }
      // Last reason gone: every visible timed toast runs again for exactly the time it had left.
      const toasts = state.toasts.map((toast) => clocked(toast, false, now, effects))
      return { state: { ...state, paused: reasons, toasts }, effects }
    }

    default: {
      const exhaustive: never = action
      void exhaustive
      return { state, effects }
    }
  }
}

/** The toasts on screen, in the order they appeared (oldest first). The binding decides how to stack them. */
export function visibleToasts<T>(state: ToastState<T>): readonly ToastItem<T>[] {
  return state.toasts.filter((t) => t.visible).sort((a, b) => (a.shownOrder ?? 0) - (b.shownOrder ?? 0))
}

/** The toasts still waiting, in the order they will appear. */
export function queuedToasts<T>(state: ToastState<T>): readonly ToastItem<T>[] {
  return state.toasts.filter((t) => !t.visible).sort((a, b) => b.priority - a.priority || a.seq - b.seq)
}

/** Time left on a toast at `now` (null = it never times out). */
export function toastRemaining<T>(state: ToastState<T>, id: string, now: number): number | null {
  const toast = state.toasts.find((t) => t.id === id)
  return toast === undefined ? null : remainingAt(toast, now)
}

// ---------------------------------------------------------------------------
// Swipe to dismiss — the direction is logical
// ---------------------------------------------------------------------------

export interface ToastSwipeInput {
  /** Pointer movement since the gesture began, in CSS pixels, physical axis: positive = toward the right. */
  deltaX: number
  /** Width of the toast in CSS pixels. */
  width: number
  /** Optional release velocity in px/ms on the same physical axis. */
  velocityX?: number
}

export interface ToastSwipeOptions {
  dir: Dir
  /** Default 'inline-end': rightward in LTR, leftward in RTL. */
  toward?: 'inline-end' | 'inline-start'
  /** Fraction of the width that commits the dismissal. Default 0.5. */
  threshold?: number
  /** Release velocity (px/ms) that commits it regardless of distance. Default 0.5. */
  velocityThreshold?: number
}

export interface ToastSwipe {
  /** Distance travelled in the dismiss direction (≥ 0). Movement the other way is 0: the toast does not follow. */
  distance: number
  /** What to put in `translateX()`, physical pixels: negative when the dismiss direction is leftward. */
  translateX: number
  /** 0…1 toward the threshold. */
  progress: number
  /** True when releasing now should dismiss (`reason: 'swipe'`). */
  dismiss: boolean
}

/** Decides a horizontal swipe. Pure geometry: the binding supplies pointer deltas and applies `translateX`. */
export function toastSwipe(input: ToastSwipeInput, options: ToastSwipeOptions): ToastSwipe {
  const toward = options.toward ?? 'inline-end'
  // inline-end is the right edge in LTR and the left edge in RTL.
  const sign = (toward === 'inline-end') === (options.dir === 'ltr') ? 1 : -1
  const finite = (n: number | undefined): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0)
  const distance = Math.max(0, finite(input.deltaX) * sign)
  const width = Math.max(0, finite(input.width))
  const threshold = Math.min(1, Math.max(0, options.threshold ?? 0.5))
  const needed = width * threshold
  const velocity = finite(input.velocityX) * sign
  const fast = distance > 0 && velocity >= (options.velocityThreshold ?? 0.5)
  return {
    distance,
    translateX: distance === 0 ? 0 : distance * sign,
    progress: needed === 0 ? (distance > 0 ? 1 : 0) : Math.min(1, distance / needed),
    dismiss: width > 0 && (fast || (distance > 0 && distance >= needed)),
  }
}

// ---------------------------------------------------------------------------
// Store — the one-call form
// ---------------------------------------------------------------------------

/** The clock and timer the host lends. `{ now: Date.now, setTimeout, clearTimeout }` fits as is. */
export interface ToastHost {
  now: () => number
  setTimeout: (callback: () => void, delayMs: number) => unknown
  clearTimeout: (handle: never) => void
}

export class ToastUsageError extends Error {
  readonly code: 'MISSING_HOST'
  readonly fix: string
  constructor(code: 'MISSING_HOST', problem: string, fix: string) {
    super(`[hayzo/toast:${code}] ${problem} Fix: ${fix}`)
    this.name = 'ToastUsageError'
    this.code = code
    this.fix = fix
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

export type ToasterInput<T> = Omit<ToastInput<T>, 'id'> & { id?: string }

export interface ToastPromiseMessages<T, V> {
  loading: T
  success: T | ((value: V) => T)
  error: T | ((reason: unknown) => T)
}

export interface Toaster<T = unknown> {
  /** Shows (or queues) a toast and returns its id. With a `key` that already exists, returns that toast's id. */
  add(toast: ToasterInput<T>): string
  update(id: string, patch: Partial<Omit<ToastInput<T>, 'id' | 'key'>>): void
  dismiss(id: string, reason?: ToastDismissReason): void
  dismissAll(): void
  pause(reason: ToastPauseReason): void
  resume(reason: ToastPauseReason): void
  /** A loading toast that turns into success or error when the promise settles. Returns the toast id. */
  promise<V>(promise: PromiseLike<V>, messages: ToastPromiseMessages<T, V>, options?: Omit<ToasterInput<T>, 'payload' | 'loading' | 'tone'>): string
  getState(): ToastState<T>
  /** Called after every change with the new state and the effects that produced it. Returns unsubscribe. */
  subscribe(listener: (state: ToastState<T>, effects: readonly ToastEffect<T>[]) => void): () => void
  /** Cancels every timer. Call when the host goes away. */
  destroy(): void
}

/**
 * A store around the reducer that runs the timers on the host's clock.
 *
 *   const toaster = createToaster({ now: Date.now, setTimeout, clearTimeout })
 *   toaster.add({ payload: 'تم الحفظ' })
 */
export function createToaster<T = unknown>(host: ToastHost, config: ToastConfig = NO_CONFIG): Toaster<T> {
  if (host === null || typeof host !== 'object' || typeof host.now !== 'function' || typeof host.setTimeout !== 'function' || typeof host.clearTimeout !== 'function') {
    throw new ToastUsageError(
      'MISSING_HOST',
      'createToaster needs a clock and a timer; this package never touches global timers itself.',
      'pass createToaster({ now: Date.now, setTimeout, clearTimeout }) — or a fake clock in tests.',
    )
  }
  // Detached on purpose: browsers reject `setTimeout` called with a foreign `this`.
  const readNow = host.now
  const startTimer = host.setTimeout
  const stopTimer = host.clearTimeout as (handle: unknown) => void

  let state: ToastState<T> = EMPTY_TOASTS
  let nextId = 0
  const timers = new Map<string, unknown>()
  const listeners = new Set<(state: ToastState<T>, effects: readonly ToastEffect<T>[]) => void>()

  const clear = (id: string): void => {
    if (!timers.has(id)) return
    stopTimer(timers.get(id))
    timers.delete(id)
  }

  const dispatch = (action: ToastAction<T>): readonly ToastEffect<T>[] => {
    const result = toastReducer(state, action, config)
    const changed = result.state !== state
    state = result.state
    for (const effect of result.effects) {
      if (effect.type === 'cancel' || effect.type === 'dismissed') clear(effect.id)
      else if (effect.type === 'schedule') {
        clear(effect.id)
        const id = effect.id
        timers.set(
          id,
          startTimer(() => {
            timers.delete(id)
            dispatch({ type: 'expire', id, now: readNow() })
          }, effect.delayMs),
        )
      }
    }
    if (changed || result.effects.length > 0) for (const listener of [...listeners]) listener(state, result.effects)
    return result.effects
  }

  const resolve = <A>(message: T | ((arg: A) => T), arg: A): T =>
    typeof message === 'function' ? (message as (arg: A) => T)(arg) : message

  const toaster: Toaster<T> = {
    add(input) {
      const id = input.id ?? `hz-toast-${++nextId}`
      const effects = dispatch({ type: 'add', toast: { ...input, id }, now: readNow() })
      const deduped = effects.find((e) => e.type === 'deduped')
      return deduped === undefined ? id : deduped.id
    },
    update(id, patch) {
      dispatch({ type: 'update', id, patch, now: readNow() })
    },
    dismiss(id, reason = 'programmatic') {
      dispatch({ type: 'dismiss', id, reason, now: readNow() })
    },
    dismissAll() {
      dispatch({ type: 'dismissAll', now: readNow() })
    },
    pause(reason) {
      dispatch({ type: 'pause', reason, now: readNow() })
    },
    resume(reason) {
      dispatch({ type: 'resume', reason, now: readNow() })
    },
    promise(promise, messages, options = {}) {
      const id = toaster.add({ ...options, payload: messages.loading, loading: true })
      promise.then(
        (value) => {
          dispatch({ type: 'settle', id, outcome: 'success', payload: resolve(messages.success, value), now: readNow() })
        },
        (reason: unknown) => {
          dispatch({ type: 'settle', id, outcome: 'error', payload: resolve(messages.error, reason), now: readNow() })
        },
      )
      return id
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    destroy() {
      for (const id of [...timers.keys()]) clear(id)
      listeners.clear()
      // Nothing may start a timer after this: a promise that settles later must find no toast to restart.
      state = EMPTY_TOASTS
    },
  }
  return toaster
}
