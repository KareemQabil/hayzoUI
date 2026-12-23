/**
 * The form object behind `useForm`: one FormStore (@hayzo/headless/form) plus what a page needs around it — which
 * fields are on screen, where they are, which issues came from outside, and what to do after a failed submit.
 * No React here: the hooks subscribe to it, so one keystroke re-renders one field and not the form.
 *
 * What the store does: values, validation runs, cancellation, debounce, list identity, one submission at a time.
 * What is added here, because the store has no place for it:
 *   - issues with params (`{ code, params }`) and issues set from outside (a server, a schema)
 *   - a form-level schema whose errors are shared out to the fields by path
 *   - "checking" that is true only while an asynchronous validator is really running
 *   - an empty field nobody has edited is not called an error before the first submit attempt
 *   - values edited while a submission is validating are validated again before they are submitted
 *   - a page may disable or remove its fields while it submits: they are judged as they were when it was pressed
 *   - "dirty" where a missing value and `null` are the same thing
 *   - focus: the first invalid field in the order of the page, not of registration
 */
import { createFormStore, type FormStore } from '@hayzo/headless/form'
import type { ReactNode } from 'react'
import { UNREADABLE, decodeIssue, encodeIssue, type FormErrors, type FormIssue, type FormMessages } from './messages'
import { isEmptyFormValue } from './rules'

type MaybePromise<T> = T | Promise<T>

/** Returns an issue, or null when the value is accepted. `signal` is aborted when the value changes meanwhile. */
// `any` on purpose: a field knows its own value type, the form does not.
export type FormValidator = (value: any, values: Readonly<Record<string, any>>, signal: AbortSignal) => MaybePromise<FormIssue | null | undefined>
/** Validates the whole form at once: values in, issues by path out. This is where zod, valibot or yup plug in. */
export type FormSchema<V extends object = Record<string, unknown>> = (values: V, signal: AbortSignal) => MaybePromise<FormErrors | null | undefined>
export type FormValidateOn = 'change' | 'blur' | 'submit'

export interface FormFieldState {
  /** The canonical value; `null` is empty. */
  value: unknown
  issue: FormIssue | null
  /** An asynchronous validator is running for the current value. */
  checking: boolean
  touched: boolean
  dirty: boolean
}

export interface FormState {
  /** From the submit attempt until `onSubmit` settles, validation included. */
  submitting: boolean
  /** Submit attempts since the last reset. */
  submitCount: number
  /** The last attempt succeeded and nothing was reset since. */
  submitted: boolean
  /** The values differ from the initial ones, or from the last ones submitted successfully. */
  dirty: boolean
  /** No registered field shows an issue and none is being checked. Fields never validated count as valid. */
  valid: boolean
  /** Paths that failed the last submit attempt and still have an issue, in page order. */
  invalidPaths: readonly string[]
  /** Issues that belong to no field. */
  formIssues: readonly FormIssue[]
}

export type FormSubmitResult = { ok: true } | { ok: false; reason: 'invalid'; firstInvalid: string | null } | { ok: false; reason: 'error'; error: unknown } | { ok: false; reason: 'reset' }

export interface FormRow {
  /** Stable while the row lives, wherever it moves. Use it as the React key. */
  key: string
  index: number
  /** `items.0` — prefix of the names of the fields in this row. */
  name: string
}

export type FormSubmitHandler<V extends object> = (values: V, form: FormApi<V>) => unknown

export interface FormBehavior<V extends object> {
  /** Runs with valid values only. A returned promise keeps the form submitting. Call `form.setErrors` for server errors. */
  onSubmit?: FormSubmitHandler<V> | undefined
  /** `onSubmit` threw or rejected. Without it the error is logged; either way the form says it was not submitted. */
  onSubmitError?: ((error: unknown) => void) | undefined
  validate?: FormSchema<V> | undefined
  /** When fields validate, unless a field says otherwise. Default `'blur'`. */
  validateOn?: FormValidateOn | undefined
  messages?: FormMessages | undefined
  disabled?: boolean | undefined
  /** Default: the experience scope's, or Arabic with Latin digits where there is no scope. */
  locale?: string | undefined
  numerals?: 'latn' | 'arab' | undefined
}

/** What a mounted field tells the form. Internal: hooks write it, the form reads it when it needs it. */
export interface FormFieldEntry {
  controlId: string
  rootId: string
  label: ReactNode
  required: boolean
  disabled: boolean
  validators: readonly FormValidator[]
  /** The field was given an error at its last commit, so its `aria-invalid` repeats what the form already knows. */
  showsError: boolean
}

export interface FormApi<V extends object = Record<string, unknown>> {
  getState(): FormState
  getValues(): V
  getValue(path: string): unknown
  /** Sets one value and marks the field as edited. */
  setValue(path: string, value: unknown): void
  /** Shows issues that were found elsewhere. Each goes away when its field changes or on the next submit. */
  setErrors(errors: FormErrors | null | undefined): void
  /** Validates and submits. A second call while one is running returns the same promise and submits once. */
  submit(): Promise<FormSubmitResult>
  /** Back to the initial values, or to new ones that become the initial values. Clears issues and attempts. */
  reset(values?: V): void
  /** Moves focus to a field. False when it is not on the page or cannot take focus. */
  focus(path: string): boolean
  subscribe(listener: () => void): () => void
  /** For a plain `<form {...form.getFormProps()}>` without the hayzo component. */
  getFormProps(): { ref: (element: HTMLFormElement | null) => void; noValidate: true; onSubmit: (event: FormEventLike) => void; onReset: (event: FormEventLike) => void }
  /** Used by the hooks and components of this folder. Not for applications: it may change without notice. */
  readonly internal: FormInternals<V>
}
interface FormEventLike {
  target: unknown
  currentTarget: unknown
  preventDefault(): void
}
export interface FormInternals<V extends object> {
  /** `useForm` and `<Form>` each state their options; what `<Form>` states wins. */
  configure(source: 'hook' | 'component', options: FormBehavior<V>): void
  behavior<K extends keyof FormBehavior<V>>(key: K): FormBehavior<V>[K]
  register(path: string, entry: FormFieldEntry, config: { validateOn: FormValidateOn; debounceMs?: number | undefined; dependsOn?: readonly string[] | undefined }): () => void
  entry(path: string): FormFieldEntry | undefined
  getFieldState(path: string): FormFieldState
  touch(path: string): void
  rows(path: string): readonly FormRow[]
  append(path: string, value: unknown): void
  remove(path: string, row: string | number): void
  move(path: string, from: number, to: number): void
  focusFirst(prefix: string): boolean
  /** What to call a field in the summary: its label, else what the page names it with, else its path. */
  labelOf(path: string): ReactNode
  summary: { current: HTMLElement | null }
  /** The <form> on the page, when `getFormProps` is in use. */
  element(): HTMLFormElement | null
  /** Changes on every reset: fields use it to drop text that never became a value. */
  generation(): number
  /** Something the form shows changed without a value changing: a label, a disabled field. */
  notify(): void
}

/** Where issues that belong to no field are kept in the store, so that they stop a submission like any other. */
const FORM_LEVEL = '$form'
const FOCUSABLE = 'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href], [contenteditable="true"], [tabindex]:not([tabindex="-1"])'

/** Controls a person types text into. */
const TYPED = 'textarea, input:not([type="hidden"], [type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="file"], [type="range"], [type="color"])'
const INVALID = '[aria-invalid="true"]'

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
const isPromise = (value: unknown): value is Promise<unknown> => typeof (value as { then?: unknown } | null | undefined)?.then === 'function'
const within = (path: string, parent: string) => path === parent || path.startsWith(`${parent}.`)

/** Equal as form values: a missing key, null, '' and an empty list all mean "nothing here". */
export function equalFormValues(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  const none = (value: unknown) => value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)
  if (none(a) || none(b)) return none(a) && none(b)
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => equalFormValues(item, b[i]))
  if (isObject(a) && isObject(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => equalFormValues(a[key], b[key]))
  return false
}
function readPath(root: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => (typeof node === 'object' && node !== null ? (node as Record<string, unknown>)[key] : undefined), root)
}
function sameShallow<T extends object>(a: T, b: T): boolean {
  return (Object.keys(b) as (keyof T)[]).every((key) => {
    const x = a[key]
    const y = b[key]
    return Object.is(x, y) || (Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((item, i) => Object.is(item, y[i])))
  })
}
/** Enough microtasks for React to commit what a store change scheduled. No timer, so fake timers cannot stall it. */
async function committed(): Promise<void> {
  for (let i = 0; i < 4; i++) await Promise.resolve()
}

export function createFormApi<V extends object>(initialValues: V | undefined): FormApi<V> {
  let initial = (initialValues ?? {}) as Record<string, unknown>
  const store: FormStore = createFormStore({
    initialValues: initial,
    // Looked up at call time, so a test or a host that replaces the timers is respected.
    scheduler: { setTimeout: ((run: () => void, ms?: number) => globalThis.setTimeout(run, ms)) as typeof setTimeout, clearTimeout: ((id?: number) => globalThis.clearTimeout(id)) as typeof clearTimeout },
  })
  const listeners = new Set<() => void>()
  const emit = () => {
    for (const listener of [...listeners]) listener()
  }
  store.subscribe(emit)

  const stated: Record<'hook' | 'component', FormBehavior<V>> = { hook: {}, component: {} }
  const behavior: FormInternals<V>['behavior'] = (key) => stated.component[key] ?? stated.hook[key]

  const fields = new Map<string, FormFieldEntry[]>()
  const entryOf = (path: string) => fields.get(path)?.at(-1)
  const checking = new Map<string, object>()
  const external = new Map<string, string>()
  let edited = new Set<string>()
  let touched = new Set<string>()
  let failed: readonly string[] = []
  let formIssues: readonly FormIssue[] = []
  let submitCount = 0
  let submitting = false
  let submitted = false
  let judgeEmpty = false
  /**
   * `disabled={submitting}` and fields replaced by a spinner are ordinary pages. So while a submission runs, a field
   * counts as disabled when it was disabled at the press, and one that leaves stays registered until the end —
   * unless an edit after the press is what removed it (`at`: the version of the values it left at).
   */
  let offAtPress: Map<string, boolean> | null = null
  /** From the press until every validator has answered. */
  let judging = false
  let leavers: { at: number; go: () => void }[] = []
  const leftUnread = new Map<string, FormIssue>()
  const isOff = (path: string): boolean => offAtPress?.get(path) ?? !!entryOf(path)?.disabled
  /** Whether an issue at this path has a field to be shown on. */
  const hasField = (path: string): boolean => !!entryOf(path) && !isOff(path)
  let generation = 0
  /** Bumped by every change of a value. */
  let version = 0
  const changed = () => {
    version++
    schemaRun?.controller.abort()
  }
  let baseline: Record<string, unknown> = store.getSnapshot().values

  // -------------------------------------------------------------------------------------------------- validation

  type SchemaAnswer = FormErrors | 'failed'
  let schemaRun: { version: number; answer: MaybePromise<SchemaAnswer>; controller: AbortController } | null = null
  /** One schema run per state of the values, shared by every field that validates in it. */
  const runSchema = () => {
    const schema = behavior('validate')
    if (!schema) return null
    if (schemaRun?.version === version) return schemaRun
    schemaRun?.controller.abort()
    const controller = new AbortController()
    const crash = (error: unknown): SchemaAnswer => {
      if (!controller.signal.aborted) console.error('[hayzo form] `validate` of the form failed.', error)
      return 'failed'
    }
    let answer: MaybePromise<SchemaAnswer>
    try {
      const errors = schema(store.getSnapshot().values as V, controller.signal)
      answer = isPromise(errors) ? errors.then((late) => late ?? {}, crash) : (errors ?? {})
    } catch (error) {
      answer = crash(error)
    }
    return (schemaRun = { version, controller, answer })
  }
  /** Reads one answer out of the shared schema run. If the values moved on meanwhile, the newer run answers. */
  const fromSchema = (pick: (answer: SchemaAnswer) => string | null, signal: AbortSignal): MaybePromise<string | null> => {
    const run = runSchema()
    if (!run) return null
    if (!isPromise(run.answer)) return pick(run.answer)
    return (async () => {
      for (let current = run; ; current = runSchema() ?? current) {
        const answer = await current.answer
        if (current.version === version || signal.aborted) return pick(answer)
      }
    })()
  }
  const required: FormValidator = (value) => (isEmptyFormValue(value) ? 'required' : null)

  const validateField = (path: string, value: unknown, values: Readonly<Record<string, unknown>>, signal: AbortSignal): MaybePromise<string | null> => {
    const entry = entryOf(path)
    if (!entry || isOff(path)) return null
    if (!judgeEmpty && submitCount === 0 && !edited.has(path) && isEmptyFormValue(value)) return null
    const rules = entry.required ? [required, ...entry.validators] : entry.validators
    const from = (start: number): MaybePromise<string | null> => {
      for (let i = start; i < rules.length; i++) {
        const issue = rules[i]!(value, values, signal)
        if (isPromise(issue)) return issue.then((late) => (late ? encodeIssue(late) : signal.aborted ? null : from(i + 1)))
        if (issue) return encodeIssue(issue)
      }
      return fromSchema((errors) => (errors !== 'failed' && errors[path] ? encodeIssue(errors[path]) : null), signal)
    }
    let outcome: MaybePromise<string | null>
    try {
      outcome = from(0)
    } catch (error) {
      console.error(`[hayzo form] A validator of "${path}" threw.`, error)
      throw error
    }
    if (!isPromise(outcome)) return outcome
    const token = {}
    const done = () => {
      if (checking.get(path) === token) checking.delete(path)
    }
    checking.set(path, token)
    signal.addEventListener('abort', done, { once: true })
    outcome.then(done, (error) => {
      done()
      if (!signal.aborted) console.error(`[hayzo form] A validator of "${path}" failed.`, error)
    })
    emit()
    // Settles on abort even when the validator does not listen to its signal, so nothing waits for a stale answer.
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => resolve(null), { once: true })
      ;(outcome as Promise<string | null>).then(resolve, reject)
    })
  }

  store.register(FORM_LEVEL, {
    validators: [
      (_value, _values, signal) =>
        fromSchema((errors) => {
          if (errors === 'failed') {
            formIssues = ['form.check-failed']
            return FORM_LEVEL
          }
          const orphans = Object.entries(errors).filter(([path, issue]) => issue && !hasField(path))
          formIssues = orphans.map(([, issue]) => issue!)
          return orphans.length > 0 ? FORM_LEVEL : null
        }, signal),
    ],
  })

  // ------------------------------------------------------------------------------------------------------- state

  const issueText = (path: string): string | null => external.get(path) ?? store.getField(path).error

  const fieldCache = new Map<string, { state: FormFieldState; text: string | null }>()
  const getFieldState = (path: string): FormFieldState => {
    const { value, validating } = store.getField(path)
    const text = issueText(path)
    const known = fieldCache.get(path)
    const next: FormFieldState = {
      // The store copies lists and records on every read; the same content keeps the same reference.
      value: known && value !== null && known.state.value !== null && equalFormValues(known.state.value, value) ? known.state.value : value,
      issue: text === null ? null : known?.text === text ? known.state.issue : decodeIssue(text),
      checking: validating && checking.has(path),
      touched: touched.has(path),
      dirty: !equalFormValues(value, readPath(baseline, path)),
    }
    if (known && sameShallow(known.state, next)) return known.state
    fieldCache.set(path, { state: next, text })
    return next
  }

  let dirtyAt: { version: number; baseline: unknown; dirty: boolean } | null = null
  const isDirty = () => {
    if (dirtyAt?.version !== version || dirtyAt.baseline !== baseline) dirtyAt = { version, baseline, dirty: !equalFormValues(store.getSnapshot().values, baseline) }
    return dirtyAt.dirty
  }
  let lastState: FormState | null = null
  const getState = (): FormState => {
    const paths = [...fields.keys()].filter((path) => !entryOf(path)!.disabled)
    const next: FormState = {
      submitting,
      submitCount,
      submitted,
      dirty: isDirty(),
      valid: formIssues.length === 0 && paths.every((path) => issueText(path) === null && !checking.has(path)),
      invalidPaths: failed.filter((path) => entryOf(path) && issueText(path) !== null),
      formIssues,
    }
    return (lastState = lastState && sameShallow(lastState, next) ? lastState : next)
  }

  // -------------------------------------------------------------------------------------------------- the page

  let formElement: HTMLFormElement | null = null
  const summary: { current: HTMLElement | null } = { current: null }
  const byId = (id: string): HTMLElement | null => {
    if (typeof document === 'undefined') return null
    const root = formElement?.isConnected ? (formElement.getRootNode() as Document | ShadowRoot) : document
    return root.getElementById(id) ?? document.getElementById(id)
  }
  const elementOf = (path: string): HTMLElement | null => {
    const entry = entryOf(path)
    const found = entry && (byId(entry.controlId) ?? byId(entry.rootId))
    if (found) return found
    const named = formElement?.elements.namedItem(path)
    return named instanceof HTMLElement ? named : ((named as RadioNodeList | null | undefined)?.[0] as HTMLElement | undefined) ?? null
  }
  /** The whole field where it has a root of its own: a date is three inputs, and only the first is its control. */
  const areaOf = (path: string): HTMLElement | null => byId(entryOf(path)?.rootId ?? '') ?? elementOf(path)
  const focusElement = (element: HTMLElement | null): boolean => {
    if (!element) return false
    const target = element.matches(FOCUSABLE) ? element : (element.querySelector<HTMLElement>('input:checked:not(:disabled)') ?? element.querySelector<HTMLElement>(FOCUSABLE))
    if (!target) {
      if (!element.hasAttribute('tabindex')) return false
      element.focus()
      return element.ownerDocument.activeElement === element
    }
    target.focus()
    return target.ownerDocument.activeElement === target || (target.getRootNode() as ShadowRoot).activeElement === target
  }
  const inPageOrder = (paths: readonly string[]): string[] => {
    const at = new Map(paths.map((path) => [path, elementOf(path)]))
    return [...paths].sort((a, b) => {
      const [x, y] = [at.get(a), at.get(b)]
      if (!x || !y || x === y) return Number(!x) - Number(!y)
      return x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    })
  }
  const activePath = (): string | null => {
    const active = typeof document === 'undefined' ? null : document.activeElement
    if (!active || active === document.body) return null
    return [...fields.keys()].find((path) => areaOf(path)?.contains(active)) ?? null
  }

  // Leaving a field with the mouse: the error would appear between pointer down and pointer up, push the page down,
  // and the button under the pointer would miss its click. Validation waits for the pointer to come up.
  let pointerDown = false
  const waiting = new Set<string>()
  const commitTouch = (path: string) => {
    touched.add(path)
    // Cleared again since: nothing left to complain about, and the field had no change of value to report.
    if (external.get(path)?.includes(UNREADABLE) && entryOf(path) && !unreadIssue(path)) external.delete(path)
    // The submission is validating this field already; starting over would cancel the answer it waits for.
    if (judging) emit()
    else store.blur(path)
  }
  const releaseTouches = () => {
    pointerDown = false
    const paths = [...waiting]
    waiting.clear()
    paths.forEach(commitTouch)
  }
  const onPointerDown = () => {
    releaseTouches()
    pointerDown = true
  }
  const onPointerUp = () => {
    if (pointerDown) globalThis.setTimeout(releaseTouches, 0)
  }
  const attach = (element: HTMLFormElement | null) => {
    if (element === formElement) return
    if (formElement) {
      formElement.removeEventListener('pointerdown', onPointerDown, true)
      for (const type of ['pointerup', 'pointercancel']) formElement.ownerDocument.removeEventListener(type, onPointerUp, true)
    }
    formElement = element
    // The pointer that was down on the old element will not be heard coming up.
    pointerDown = false
    waiting.clear()
    if (element) {
      element.addEventListener('pointerdown', onPointerDown, true)
      for (const type of ['pointerup', 'pointercancel']) element.ownerDocument.addEventListener(type, onPointerUp, true)
    }
  }

  // ------------------------------------------------------------------------------------------------------- lists

  const lists = new Set<string>()
  const lengthOf = (path: string) => {
    const value = store.getField(path).value
    return Array.isArray(value) ? value.length : 0
  }
  /** The store names rows only through list operations; a list replaced as a whole gets new rows here. */
  const renewRows = (path: string) => {
    const value = store.getField(path).value
    if (!Array.isArray(value)) return // the row that held this list is gone; writing would bring it back
    const list = store.list(path)
    const step = (change: () => void) => {
      changed()
      change()
    }
    for (const key of list.keys()) step(() => list.remove(key))
    step(() => store.setValue(path, []))
    for (const item of value) step(() => list.append(item))
  }
  const rowCache = new Map<string, readonly FormRow[]>()
  const rows = (path: string): readonly FormRow[] => {
    lists.add(path)
    const keys = store.list(path).keys().slice(0, lengthOf(path)).map((key) => `${generation}:${key}`)
    const known = rowCache.get(path)
    if (known && known.length === keys.length && known.every((row, i) => row.key === keys[i])) return known
    const next = keys.map((key, index) => ({ key, index, name: `${path}.${index}` }))
    rowCache.set(path, next)
    return next
  }
  /** Runs a list operation and moves what the form knows about each row (issues, edited, touched) with its row. */
  const changeRows = (path: string, change: () => void) => {
    lists.add(path)
    const before = store.list(path).keys()
    const split = (field: string) => {
      const [index, ...rest] = field.slice(path.length + 1).split('.')
      return { key: before[Number(index)], rest }
    }
    const inside = (field: string) => field.startsWith(`${path}.`)
    const issues = [...new Set([...fields.keys(), ...external.keys()])].filter(inside).flatMap((field) => {
      const text = issueText(field)
      external.delete(field)
      return text === null ? [] : [{ field, text }]
    })
    changed()
    submitted = false
    edited.add(path)
    change()
    if (store.list(path).keys().length !== lengthOf(path)) renewRows(path)
    external.delete(path)
    const after = store.list(path).keys()
    const moved = (field: string): string | null => {
      const { key, rest } = split(field)
      const index = key === undefined ? -1 : after.indexOf(key)
      return index < 0 ? null : [path, index, ...rest].join('.')
    }
    const follow = (paths: Iterable<string>) => [...paths].flatMap((field) => (inside(field) ? (moved(field) ?? []) : field))
    for (const { field, text } of issues) {
      const target = moved(field)
      if (target) external.set(target, text)
    }
    edited = new Set(follow(edited))
    touched = new Set(follow(touched))
    failed = follow(failed)
    for (const list of lists) if (inside(list)) renewRows(list)
    emit()
  }
  const keyAt = (path: string, row: string | number) => (typeof row === 'number' ? store.list(path).keys()[row] : row.slice(row.indexOf(':') + 1))

  // -------------------------------------------------------------------------------------------------- operations

  const setValue = (path: string, value: unknown) => {
    changed()
    submitted = false
    edited.add(path)
    for (const known of [...external.keys()]) if (within(known, path) || within(path, known)) external.delete(known)
    store.setValue(path, value)
    for (const list of lists) {
      if (within(list, path) || (within(path, list) && store.list(list).keys().length !== lengthOf(list))) renewRows(list)
    }
    emit()
  }

  /**
   * Text someone typed that never became a value: «٠١٠١٢» in a phone field, two parts of a date, a name typed in a
   * combobox and not chosen. The field reports null for it, so without this the form would submit "empty" and lose it.
   * Known by the control saying it is invalid on its own account, or by text on screen where the form holds nothing.
   */
  const unreadIssue = (path: string): FormIssue | null => {
    const entry = entryOf(path)!
    const element = areaOf(path)
    if (!element) return null
    const invalid = entry.showsError ? null : element.matches(INVALID) ? element : element.querySelector(INVALID)
    if (invalid) {
      const reason = invalid.getAttribute('aria-describedby')?.split(/\s+/)[0]
      const text = reason ? byId(reason)?.textContent?.trim() : ''
      return text ? { code: UNREADABLE, params: { text } } : UNREADABLE
    }
    if ((element as HTMLInputElement).validity?.badInput) return UNREADABLE
    const typed = (element.matches(TYPED) ? [element] : [...element.querySelectorAll(TYPED)]) as HTMLInputElement[]
    return isEmptyFormValue(store.getField(path).value) && typed.some((control) => (!control.disabled || entry.disabled) && !isEmptyFormValue(control.value)) ? UNREADABLE : null
  }
  const findUnreadable = (): boolean => {
    let found = false
    for (const [path] of fields) {
      if (isOff(path) || issueText(path) !== null || lists.has(path)) continue
      const issue = leftUnread.get(path) ?? unreadIssue(path)
      if (!issue) continue
      external.set(path, encodeIssue(issue))
      found = true
    }
    return found
  }

  const releaseLeavers = (which: (leaver: { at: number }) => boolean) => {
    const gone = leavers.filter(which)
    leavers = leavers.filter((leaver) => !gone.includes(leaver))
    for (const { go } of gone) go()
  }
  const broken = () => [...fields.keys()].filter((path) => !isOff(path) && issueText(path) !== null)

  const runSubmit = async (): Promise<FormSubmitResult> => {
    const startedAt = generation
    const pressedAt = version
    const startFocus = document.activeElement
    offAtPress = new Map([...fields.keys()].map((path) => [path, entryOf(path)!.disabled]))
    judging = true
    submitCount++
    submitted = false
    external.clear()
    formIssues = []
    for (const path of waiting) touched.add(path)
    waiting.clear()
    emit()

    let thrown: { error: unknown } | null = null
    let saved: Record<string, unknown> | null = null
    let sent = false
    for (;;) {
      schemaRun = null
      const validated = version
      judgeEmpty = true
      const attempt = store.submit(async (values) => {
        await committed()
        // An edit while validators were running cancels that field's check, so these values were not all checked.
        if (version !== validated || findUnreadable()) return
        sent = true
        judging = false
        try {
          await behavior('onSubmit')?.(values as V, api)
          saved = values
        } catch (error) {
          thrown = { error }
        }
      })
      judgeEmpty = false
      await attempt
      if (sent || generation !== startedAt || version === validated) break
      releaseLeavers(({ at }) => at !== pressedAt)
      if (formIssues.length > 0 || broken().length > 0) break
    }
    judging = false
    const failure = thrown as { error: unknown } | null
    // The form was reset meanwhile, usually by onSubmit itself to take the next entry: nothing left to point at.
    if (generation !== startedAt && !failure) return saved ? { ok: true } : { ok: false, reason: 'reset' }
    if (failure) formIssues = [...formIssues, 'form.submit-failed']
    // Once saved, only what onSubmit reported counts: an error typed during the save is about the next one.
    const invalid = inPageOrder(saved ? broken().filter((path) => external.has(path)) : broken())
    if (saved && invalid.length === 0 && formIssues.length === 0) {
      failed = []
      submitted = true
      baseline = saved
      return { ok: true }
    }
    failed = invalid
    submitting = false
    releaseLeavers(() => true)
    emit()
    await committed()
    // Reported for a field that did not come back: said by the form, rather than by nobody.
    const homeless = invalid.filter((path) => external.has(path) && !entryOf(path))
    if (homeless.length > 0) {
      formIssues = [...formIssues, ...homeless.map((path) => decodeIssue(external.get(path)!))]
      for (const path of homeless) external.delete(path)
      emit()
      await committed()
    }
    // Someone who already moved on to another field keeps their place; the summary still announces the problem.
    const active = document.activeElement
    const movedOn = active !== startFocus && active !== null && active !== document.body && formElement?.contains(active)
    if (!movedOn && !invalid.some((path) => focusElement(elementOf(path)))) summary.current?.focus()
    if (failure) {
      const { error } = failure
      const report = behavior('onSubmitError')
      if (report) report(error)
      else console.error('[hayzo form] onSubmit failed.', error)
      return { ok: false, reason: 'error', error }
    }
    return { ok: false, reason: 'invalid', firstInvalid: invalid[0] ?? null }
  }

  let inFlight: Promise<FormSubmitResult> | null = null
  const submit = (): Promise<FormSubmitResult> => {
    if (inFlight) return inFlight
    submitting = true
    inFlight = runSubmit().finally(() => {
      submitting = false
      judging = false
      offAtPress = null
      releaseLeavers(() => true)
      leftUnread.clear()
      inFlight = null
      emit()
    })
    return inFlight
  }

  const api: FormApi<V> = {
    getState,
    getValues: () => store.getSnapshot().values as V,
    getValue: (path) => getFieldState(path).value,
    setValue,
    setErrors(errors) {
      const loose: FormIssue[] = []
      for (const [path, issue] of Object.entries(errors ?? {})) {
        if (!issue) external.delete(path)
        else if (hasField(path)) external.set(path, encodeIssue(issue))
        else loose.push(issue)
      }
      formIssues = loose
      if (!submitting) failed = inPageOrder([...fields.keys()].filter((path) => issueText(path) !== null))
      emit()
    },
    submit,
    reset(values) {
      const place = activePath()
      if (values) initial = values as Record<string, unknown>
      generation++
      changed()
      checking.clear()
      external.clear()
      edited.clear()
      touched.clear()
      waiting.clear()
      schemaRun?.controller.abort()
      schemaRun = null
      failed = []
      formIssues = []
      submitCount = 0
      submitted = false
      fieldCache.clear()
      rowCache.clear()
      store.reset(initial)
      baseline = store.getSnapshot().values
      emit()
      // Fields are rebuilt so that half-typed text goes too; whoever was typing in one keeps their place.
      if (place) void committed().then(() => (document.activeElement === document.body ? focusElement(elementOf(place)) : false))
    },
    focus: (path) => focusElement(elementOf(path)),
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    getFormProps: () => ({
      ref: attach,
      noValidate: true,
      // A form inside a dialog inside this form bubbles its submit through React, not through the page.
      onSubmit(event) {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        void submit()
      },
      onReset(event) {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        api.reset()
      },
    }),
    internal: {
      configure: (source, options) => void (stated[source] = options),
      behavior,
      register(path, entry, { validateOn, debounceMs, dependsOn }) {
        const stack = fields.get(path) ?? []
        fields.set(path, [...stack, entry])
        const leave = store.register(path, {
          validators: [(value, values, signal) => validateField(path, value, values, signal)],
          validateOn,
          ...(debounceMs === undefined ? {} : { debounceMs }),
          ...(dependsOn === undefined ? {} : { dependsOn }),
        })
        return () => {
          const go = () => {
            const rest = [...(fields.get(path) ?? [])]
            rest.splice(rest.indexOf(entry), 1) // one of them: options that change register the same entry again
            if (rest.length > 0) fields.set(path, rest)
            else fields.delete(path)
            leave()
          }
          if (!offAtPress) return go()
          leavers.push({ at: version, go })
          // Its element is still there now, and with it any text that never became a value.
          const unread = judging && hasField(path) ? unreadIssue(path) : null
          if (unread) leftUnread.set(path, unread)
        }
      },
      entry: entryOf,
      getFieldState,
      touch(path) {
        if (pointerDown) waiting.add(path)
        else commitTouch(path)
      },
      rows,
      append: (path, value) => changeRows(path, () => store.list(path).append(value)),
      remove(path, row) {
        const key = keyAt(path, row)
        if (key !== undefined && store.list(path).keys().includes(key)) changeRows(path, () => store.list(path).remove(key))
      },
      move: (path, from, to) => changeRows(path, () => store.list(path).move(from, to)),
      focusFirst: (prefix) => inPageOrder([...fields.keys()].filter((path) => within(path, prefix))).some((path) => focusElement(elementOf(path))),
      summary,
      element: () => formElement,
      generation: () => generation,
      labelOf(path) {
        const label = entryOf(path)?.label
        if (label !== undefined && label !== null && label !== '') return label
        const element = elementOf(path)
        const named = (element as HTMLInputElement | null)?.labels?.[0] ?? byId(element?.getAttribute('aria-labelledby')?.split(/\s+/)[0] ?? '')
        const text = named?.cloneNode(true) as HTMLElement | undefined
        text?.querySelectorAll("[data-slot='required']").forEach((mark) => mark.remove())
        return text?.textContent?.trim() || element?.getAttribute('aria-label') || path
      },
      notify: emit,
    },
  }
  return api
}
