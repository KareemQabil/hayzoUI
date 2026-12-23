/**
 * `validateTask` reports every problem of a task spec without throwing; `defineTask` returns the normalised,
 * frozen spec or throws one `ExperienceError` that carries all of them.
 */
import { ExperienceError, deepFreeze, show, type Bilingual } from '../errors'
import { taskIssue, type TaskIssue } from './issues'
import type {
  ActionSpec,
  InformationItem,
  ItemField,
  TaskConstraint,
  TaskInput,
  TaskSpec,
  TaskState,
  Transition,
} from './types'
import {
  ACTION_IMPORTANCES,
  CAPTURES,
  CONFIRMATIONS,
  CONSTRAINT_KINDS,
  DATA_TYPES,
  FREQUENCIES,
  IMPORTANCES,
  INFORMATION_KINDS,
  RISKS,
  SHORTCUT_INTENTS,
  STATE_KINDS,
  VOLATILITIES,
} from './vocabulary'

const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
const TASK_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*(\.[a-z][a-z0-9]*(-[a-z0-9]+)*)+$/
const MESSAGE_CODE = /^[a-z][a-z0-9]*([.-][a-z0-9]+)*$/
const VERSION = /^\d+\.\d+\.\d+$/

const EXPECTED = {
  object: { en: 'an object', ar: 'كائنًا' },
  array: { en: 'an array', ar: 'قائمة' },
  item: { en: 'an information item', ar: 'معلومة' },
  collection: { en: 'a collection', ar: 'مجموعة' },
  action: { en: 'an action', ar: 'إجراءً' },
  state: { en: 'a state', ar: 'حالة' },
} as const satisfies Record<string, Bilingual>

type Rec = Record<string, unknown>
const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The fields each part of a task spec may carry. Anything else is reported: a misspelt optional field must not pass as "left out". */
const FIELDS = {
  task: ['id', 'version', 'intent', 'information', 'actions', 'states', 'initial', 'transitions', 'constraints'],
  intent: ['goal', 'success', 'completedBy'],
  item: ['id', 'kind', 'dataType', 'importance', 'volatility', 'label', 'group', 'dependsOn', 'summarises', 'feeds', 'cardinality', 'fields', 'capture'],
  cardinality: ['typical', 'max'],
  field: ['id', 'dataType', 'importance', 'label', 'editable'],
  action: ['id', 'label', 'importance', 'frequency', 'risk', 'needs', 'shortcut', 'confirmation'],
  state: ['id', 'kind', 'label', 'unavailableActions', 'hiddenInformation', 'staleInformation'],
  transition: ['from', 'to', 'on'],
} as const satisfies Record<string, readonly string[]>

const CONSTRAINT_FIELDS: Readonly<Record<TaskConstraint['kind'], readonly string[]>> = {
  'always-visible': ['item', 'while'],
  'action-reach': ['action', 'atMost'],
  together: ['items'],
  before: ['first', 'then'],
  'not-adjacent': ['actions'],
  'min-emphasis': ['item', 'level'],
  'action-availability': ['action', 'state', 'available'],
}

const DEFINED = new WeakSet<object>()

/** True for a spec that came out of `defineTask`. */
export function isDefinedTask(value: unknown): value is TaskSpec {
  return typeof value === 'object' && value !== null && DEFINED.has(value)
}

/** Every problem of `input`, in document order. An empty list means `defineTask(input)` succeeds. */
export function validateTask(input: unknown): TaskIssue[] {
  const issues: TaskIssue[] = []
  const add = (...args: Parameters<typeof taskIssue>) => void issues.push(taskIssue(...args))

  if (!isRec(input)) {
    add('task.shape', 'task', { expected: EXPECTED.object })
    return issues
  }

  const id = (value: unknown, path: string, pattern: RegExp = ID): value is string => {
    if (typeof value === 'string' && pattern.test(value)) return true
    add('task.id', path, { value: show(value) })
    return false
  }
  const label = (value: unknown, path: string): void => {
    if (typeof value !== 'string' || !MESSAGE_CODE.test(value)) add('task.label', path, { value: show(value) })
  }
  const oneOf = (value: unknown, allowed: readonly string[], path: string): boolean => {
    if (typeof value === 'string' && allowed.includes(value)) return true
    add('task.value', path, { value: show(value), allowed: allowed.join(', ') })
    return false
  }
  /** Reads a list field: missing is empty when optional, anything but an array is reported. */
  const list = (owner: Rec, key: string, path: string, required = false): unknown[] => {
    const value = owner[key]
    if (value === undefined && !required) return []
    if (Array.isArray(value)) return value as unknown[]
    add('task.shape', path, { expected: EXPECTED.array })
    return []
  }
  const unique = (seen: Set<string>, value: string, path: string): void => {
    if (seen.has(value)) add('task.duplicate-id', path, { value })
    seen.add(value)
  }
  const known = (owner: Rec, allowed: readonly string[], path: string): void => {
    for (const key of Object.keys(owner)) if (!allowed.includes(key)) add('task.unknown-field', path === '' ? key : `${path}.${key}`, { allowed: allowed.join(', ') })
  }

  known(input, FIELDS.task, '')

  id(input.id, 'id', TASK_ID)
  if (typeof input.version !== 'string' || !VERSION.test(input.version)) add('task.version', 'version', { value: show(input.version) })

  // ── information ────────────────────────────────────────────────────────────────────────────────────────────
  const information = list(input, 'information', 'information', true)
  if (Array.isArray(input.information) && information.length === 0) add('task.empty', 'information')
  const itemIds = new Set<string>()
  const kindOf = new Map<string, unknown>()
  information.forEach((raw, i) => {
    const path = `information[${i}]`
    if (!isRec(raw)) return add('task.shape', path, { expected: EXPECTED.object })
    known(raw, FIELDS.item, path)
    if (id(raw.id, `${path}.id`)) {
      unique(itemIds, raw.id, `${path}.id`)
      kindOf.set(raw.id, raw.kind)
    }
    oneOf(raw.kind, INFORMATION_KINDS, `${path}.kind`)
    oneOf(raw.dataType, DATA_TYPES, `${path}.dataType`)
    oneOf(raw.importance, IMPORTANCES, `${path}.importance`)
    oneOf(raw.volatility, VOLATILITIES, `${path}.volatility`)
    label(raw.label, `${path}.label`)
    if (raw.group !== undefined && raw.group !== null) id(raw.group, `${path}.group`)
  })
  // Relationships need every id, so they are checked in a second pass.
  information.forEach((raw, i) => {
    if (!isRec(raw)) return
    const path = `information[${i}]`
    const isCollection = raw.kind === 'collection'
    for (const relation of ['dependsOn', 'summarises', 'feeds'] as const) {
      list(raw, relation, `${path}.${relation}`).forEach((target, j) => {
        const at = `${path}.${relation}[${j}]`
        if (typeof target !== 'string' || !itemIds.has(target)) add('task.unknown-reference', at, { value: show(target), expected: EXPECTED.item })
        else if (target === raw.id) add('task.self-reference', at, { value: target })
        else if (relation === 'feeds' && kindOf.get(target) !== 'collection') add('task.collection-only', at)
      })
    }
    if (raw.kind === 'summary' && list(raw, 'summarises', `${path}.summarises`).length === 0) add('task.summary-sources', path)
    if (!isCollection) {
      if (Array.isArray(raw.feeds) && raw.feeds.length > 0) add('task.collection-only', `${path}.feeds`)
      if (raw.cardinality !== undefined && raw.cardinality !== null) add('task.collection-only', `${path}.cardinality`)
      if (Array.isArray(raw.fields) && raw.fields.length > 0) add('task.collection-only', `${path}.fields`)
    }
    if (isCollection && raw.cardinality !== undefined && raw.cardinality !== null) {
      const c = raw.cardinality
      if (!isRec(c)) add('task.shape', `${path}.cardinality`, { expected: EXPECTED.object })
      else {
        known(c, FIELDS.cardinality, `${path}.cardinality`)
        const typicalOk = typeof c.typical === 'number' && Number.isSafeInteger(c.typical) && c.typical > 0
        if (!typicalOk) add('task.cardinality', `${path}.cardinality.typical`, { value: show(c.typical) })
        const maxOk = c.max === undefined || c.max === null || (typeof c.max === 'number' && Number.isSafeInteger(c.max) && (!typicalOk || c.max >= (c.typical as number)))
        if (!maxOk) add('task.cardinality', `${path}.cardinality.max`, { value: show(c.max) })
      }
    }
    const fieldIds = new Set<string>()
    list(raw, 'fields', `${path}.fields`).forEach((field, j) => {
      const at = `${path}.fields[${j}]`
      if (!isRec(field)) return add('task.shape', at, { expected: EXPECTED.object })
      known(field, FIELDS.field, at)
      if (id(field.id, `${at}.id`)) unique(fieldIds, field.id, `${at}.id`)
      oneOf(field.dataType, DATA_TYPES, `${at}.dataType`)
      oneOf(field.importance, IMPORTANCES, `${at}.importance`)
      label(field.label, `${at}.label`)
      if (field.editable !== undefined && typeof field.editable !== 'boolean') add('task.value', `${at}.editable`, { value: show(field.editable), allowed: 'true, false' })
    })
    const capture = list(raw, 'capture', `${path}.capture`)
    if (capture.length > 0 && raw.kind !== 'input') add('task.input-only', `${path}.capture`)
    capture.forEach((value, j) => oneOf(value, CAPTURES, `${path}.capture[${j}]`))
  })
  const cycle = findDependencyCycle(information)
  if (cycle !== null) add('task.dependency-cycle', 'information', { value: cycle.join(' → ') })

  // ── actions ────────────────────────────────────────────────────────────────────────────────────────────────
  const actions = list(input, 'actions', 'actions', true)
  if (Array.isArray(input.actions) && actions.length === 0) add('task.empty', 'actions')
  const actionIds = new Set<string>()
  const shortcuts = new Set<string>()
  const primary: string[] = []
  let primaryCount = 0
  actions.forEach((raw, i) => {
    const path = `actions[${i}]`
    if (!isRec(raw)) return add('task.shape', path, { expected: EXPECTED.object })
    known(raw, FIELDS.action, path)
    if (id(raw.id, `${path}.id`)) {
      if (itemIds.has(raw.id)) add('task.duplicate-id', `${path}.id`, { value: raw.id })
      unique(actionIds, raw.id, `${path}.id`)
      if (raw.importance === 'primary') primary.push(raw.id)
    }
    if (raw.importance === 'primary') primaryCount += 1
    label(raw.label, `${path}.label`)
    oneOf(raw.importance, ACTION_IMPORTANCES, `${path}.importance`)
    oneOf(raw.frequency, FREQUENCIES, `${path}.frequency`)
    oneOf(raw.risk, RISKS, `${path}.risk`)
    if (raw.confirmation !== undefined) oneOf(raw.confirmation, CONFIRMATIONS, `${path}.confirmation`)
    if (raw.risk === 'destructive' && (raw.confirmation === undefined || raw.confirmation === 'none')) add('task.destructive-unconfirmed', path)
    if (raw.shortcut !== undefined && raw.shortcut !== null && oneOf(raw.shortcut, SHORTCUT_INTENTS, `${path}.shortcut`)) {
      if (shortcuts.has(raw.shortcut as string)) add('task.shortcut-duplicate', `${path}.shortcut`, { value: raw.shortcut as string })
      shortcuts.add(raw.shortcut as string)
    }
    list(raw, 'needs', `${path}.needs`).forEach((target, j) => {
      if (typeof target !== 'string' || !itemIds.has(target)) add('task.unknown-reference', `${path}.needs[${j}]`, { value: show(target), expected: EXPECTED.item })
    })
  })
  if (actions.length > 0 && primaryCount !== 1) add('task.primary-action', 'actions', { value: primaryCount })

  // ── intent ─────────────────────────────────────────────────────────────────────────────────────────────────
  if (!isRec(input.intent)) add('task.shape', 'intent', { expected: EXPECTED.object })
  else {
    known(input.intent, FIELDS.intent, 'intent')
    label(input.intent.goal, 'intent.goal')
    label(input.intent.success, 'intent.success')
    const completedBy = input.intent.completedBy
    if (typeof completedBy !== 'string' || !actionIds.has(completedBy)) add('task.unknown-reference', 'intent.completedBy', { value: show(completedBy), expected: EXPECTED.action })
    else if (primaryCount === 1 && primary[0] !== completedBy) add('task.intent-action', 'intent.completedBy', { value: completedBy })
  }

  // ── states and transitions ─────────────────────────────────────────────────────────────────────────────────
  const states = list(input, 'states', 'states', true)
  if (Array.isArray(input.states) && states.length === 0) add('task.empty', 'states')
  const stateIds = new Set<string>()
  states.forEach((raw, i) => {
    const path = `states[${i}]`
    if (!isRec(raw)) return add('task.shape', path, { expected: EXPECTED.object })
    known(raw, FIELDS.state, path)
    if (id(raw.id, `${path}.id`)) unique(stateIds, raw.id, `${path}.id`)
    oneOf(raw.kind, STATE_KINDS, `${path}.kind`)
    label(raw.label, `${path}.label`)
    list(raw, 'unavailableActions', `${path}.unavailableActions`).forEach((target, j) => {
      if (typeof target !== 'string' || !actionIds.has(target)) add('task.unknown-reference', `${path}.unavailableActions[${j}]`, { value: show(target), expected: EXPECTED.action })
    })
    for (const key of ['hiddenInformation', 'staleInformation'] as const) {
      list(raw, key, `${path}.${key}`).forEach((target, j) => {
        if (typeof target !== 'string' || !itemIds.has(target)) add('task.unknown-reference', `${path}.${key}[${j}]`, { value: show(target), expected: EXPECTED.item })
      })
    }
  })
  const initialOk = typeof input.initial === 'string' && stateIds.has(input.initial)
  if (states.length > 0 && !initialOk) add('task.initial-state', 'initial', { value: show(input.initial) })

  const edges = new Map<string, string[]>()
  list(input, 'transitions', 'transitions').forEach((raw, i) => {
    const path = `transitions[${i}]`
    if (!isRec(raw)) return add('task.shape', path, { expected: EXPECTED.object })
    known(raw, FIELDS.transition, path)
    let ok = true
    for (const end of ['from', 'to'] as const) {
      if (typeof raw[end] !== 'string' || !stateIds.has(raw[end] as string)) {
        add('task.unknown-reference', `${path}.${end}`, { value: show(raw[end]), expected: EXPECTED.state })
        ok = false
      }
    }
    if (!isRec(raw.on)) add('task.shape', `${path}.on`, { expected: EXPECTED.object })
    // A trigger is an action or an event, never both: with an action, a stray `event` is reported, not dropped.
    else if ('action' in raw.on) {
      known(raw.on, ['action'], `${path}.on`)
      if (typeof raw.on.action !== 'string' || !actionIds.has(raw.on.action)) add('task.unknown-reference', `${path}.on.action`, { value: show(raw.on.action), expected: EXPECTED.action })
    } else {
      known(raw.on, ['event'], `${path}.on`)
      label(raw.on.event, `${path}.on.event`)
    }
    if (ok) edges.set(raw.from as string, [...(edges.get(raw.from as string) ?? []), raw.to as string])
  })
  if (initialOk) {
    const reached = new Set<string>([input.initial as string])
    const queue = [input.initial as string]
    for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
      for (const to of edges.get(next) ?? []) if (!reached.has(to)) (reached.add(to), queue.push(to))
    }
    for (const state of stateIds) if (!reached.has(state)) add('task.unreachable-state', 'transitions', { value: state })
  }

  // ── constraints ────────────────────────────────────────────────────────────────────────────────────────────
  const constraintIds = new Set<string>()
  list(input, 'constraints', 'constraints').forEach((raw, i) => {
    const path = `constraints[${i}]`
    if (!isRec(raw)) return add('task.shape', path, { expected: EXPECTED.object })
    if (id(raw.id, `${path}.id`)) unique(constraintIds, raw.id, `${path}.id`)
    label(raw.label, `${path}.label`)
    if (!oneOf(raw.kind, CONSTRAINT_KINDS, `${path}.kind`)) return
    known(raw, ['kind', 'id', 'label', ...CONSTRAINT_FIELDS[raw.kind as TaskConstraint['kind']]], path)
    const item = (value: unknown, at: string): void => {
      if (typeof value !== 'string' || !itemIds.has(value)) add('task.unknown-reference', at, { value: show(value), expected: EXPECTED.item })
    }
    const action = (value: unknown, at: string): void => {
      if (typeof value !== 'string' || !actionIds.has(value)) add('task.unknown-reference', at, { value: show(value), expected: EXPECTED.action })
    }
    const state = (value: unknown, at: string): void => {
      if (typeof value !== 'string' || !stateIds.has(value)) add('task.unknown-reference', at, { value: show(value), expected: EXPECTED.state })
    }
    switch (raw.kind as TaskConstraint['kind']) {
      case 'always-visible':
        item(raw.item, `${path}.item`)
        list(raw, 'while', `${path}.while`).forEach((value, j) => state(value, `${path}.while[${j}]`))
        break
      case 'action-reach':
        action(raw.action, `${path}.action`)
        oneOf(raw.atMost, ['always', 'one-step'], `${path}.atMost`)
        break
      case 'together': {
        const items = list(raw, 'items', `${path}.items`, true)
        if (items.length < 2) add('task.constraint', path, { value: 'together needs at least two items' })
        items.forEach((value, j) => item(value, `${path}.items[${j}]`))
        break
      }
      case 'before':
        item(raw.first, `${path}.first`)
        item(raw.then, `${path}.then`)
        if (raw.first === raw.then) add('task.constraint', path, { value: 'first and then are the same item' })
        break
      case 'not-adjacent': {
        const pair = list(raw, 'actions', `${path}.actions`, true)
        if (pair.length !== 2 || pair[0] === pair[1]) add('task.constraint', path, { value: 'not-adjacent needs two different actions' })
        pair.forEach((value, j) => action(value, `${path}.actions[${j}]`))
        break
      }
      case 'min-emphasis':
        item(raw.item, `${path}.item`)
        if (typeof raw.level !== 'number' || !Number.isInteger(raw.level) || raw.level < 0 || raw.level > 4) add('task.constraint', path, { value: 'level must be an integer from 0 to 4' })
        break
      case 'action-availability':
        action(raw.action, `${path}.action`)
        state(raw.state, `${path}.state`)
        if (typeof raw.available !== 'boolean') add('task.constraint', path, { value: 'available must be true or false' })
        break
    }
  })

  return issues
}

/**
 * A cycle in `dependsOn` as a path of ids (first id repeated at the end), or null. Malformed entries are skipped.
 * Depth-first with an explicit stack, so a chain of any length is walked without recursion.
 */
function findDependencyCycle(information: readonly unknown[]): string[] | null {
  const graph = new Map<string, string[]>()
  for (const raw of information) {
    if (!isRec(raw) || typeof raw.id !== 'string') continue
    graph.set(raw.id, Array.isArray(raw.dependsOn) ? raw.dependsOn.filter((d): d is string => typeof d === 'string') : [])
  }
  const done = new Set<string>()
  for (const root of graph.keys()) {
    if (done.has(root)) continue
    const trail: string[] = [root]
    /** Position of every id that is on the trail. */
    const at = new Map<string, number>([[root, 0]])
    /** For every id on the trail, the next dependency to look at. */
    const cursor: number[] = [0]
    while (trail.length > 0) {
      const depth = trail.length - 1
      const node = trail[depth] as string
      const edges = graph.get(node) ?? []
      const i = cursor[depth] ?? 0
      if (i >= edges.length) {
        trail.pop()
        cursor.pop()
        at.delete(node)
        done.add(node)
        continue
      }
      cursor[depth] = i + 1
      const next = edges[i] as string
      const seenAt = at.get(next)
      if (seenAt !== undefined) return [...trail.slice(seenAt), next]
      if (done.has(next) || !graph.has(next)) continue
      at.set(next, trail.length)
      trail.push(next)
      cursor.push(0)
    }
  }
  return null
}

/** One constraint with exactly the fields of its kind: nothing an author added by mistake travels into the spec. */
function normaliseConstraint(constraint: TaskConstraint, stateIds: readonly string[]): TaskConstraint {
  const base = { id: constraint.id, label: constraint.label }
  switch (constraint.kind) {
    case 'always-visible':
      return { kind: constraint.kind, ...base, item: constraint.item, while: [...(constraint.while ?? stateIds)] }
    case 'action-reach':
      return { kind: constraint.kind, ...base, action: constraint.action, atMost: constraint.atMost }
    case 'together':
      return { kind: constraint.kind, ...base, items: [...constraint.items] }
    case 'before':
      return { kind: constraint.kind, ...base, first: constraint.first, then: constraint.then }
    case 'not-adjacent':
      return { kind: constraint.kind, ...base, actions: [constraint.actions[0], constraint.actions[1]] }
    case 'min-emphasis':
      return { kind: constraint.kind, ...base, item: constraint.item, level: constraint.level }
    case 'action-availability':
      return { kind: constraint.kind, ...base, action: constraint.action, state: constraint.state, available: constraint.available }
  }
}

/**
 * Validates and normalises a task spec. The result is a detached, deeply frozen copy: every optional list is
 * present, every empty value is `null`, and the caller's object is neither changed nor frozen.
 *
 * @throws ExperienceError `invalid-task`, with every finding in `issues`.
 */
export function defineTask(input: TaskInput): TaskSpec {
  if (isDefinedTask(input)) return input
  const issues = validateTask(input)
  const first = issues[0]
  if (first !== undefined) {
    const more = issues.length - 1
    throw new ExperienceError(
      'invalid-task',
      issues,
      { message: `${first.path}: ${first.message}${more > 0 ? ` (and ${more} more in error.issues)` : ''}`, fix: first.fix },
      { message: `\u2068${first.path}\u2069: ${first.ar.message}${more > 0 ? ` (ومعه ${more} في error.issues)` : ''}`, fix: first.ar.fix },
    )
  }

  const information: InformationItem[] = input.information.map((item) => ({
    id: item.id,
    kind: item.kind,
    dataType: item.dataType,
    importance: item.importance,
    volatility: item.volatility,
    label: item.label,
    group: item.group ?? null,
    dependsOn: [...(item.dependsOn ?? [])],
    summarises: [...(item.summarises ?? [])],
    feeds: [...(item.feeds ?? [])],
    cardinality: item.cardinality ? { typical: item.cardinality.typical, max: item.cardinality.max ?? null } : null,
    fields: (item.fields ?? []).map((field): ItemField => ({ id: field.id, dataType: field.dataType, importance: field.importance, label: field.label, editable: field.editable ?? false })),
    capture: item.kind === 'input' ? [...(item.capture ?? ['type'])] : [],
  }))
  const actions: ActionSpec[] = input.actions.map((action) => ({
    id: action.id,
    label: action.label,
    importance: action.importance,
    frequency: action.frequency,
    risk: action.risk,
    needs: [...(action.needs ?? [])],
    shortcut: action.shortcut ?? null,
    confirmation: action.confirmation ?? 'none',
  }))
  const states: TaskState[] = input.states.map((state) => ({
    id: state.id,
    kind: state.kind,
    label: state.label,
    unavailableActions: [...(state.unavailableActions ?? [])],
    hiddenInformation: [...(state.hiddenInformation ?? [])],
    staleInformation: [...(state.staleInformation ?? [])],
  }))
  const transitions: Transition[] = (input.transitions ?? []).map((t) => ({ from: t.from, to: t.to, on: 'action' in t.on ? { action: t.on.action } : { event: t.on.event } }))
  const stateIds = states.map((state) => state.id)
  const constraints = (input.constraints ?? []).map((constraint) => normaliseConstraint(constraint, stateIds))

  const task: TaskSpec = deepFreeze({
    id: input.id,
    version: input.version,
    intent: { goal: input.intent.goal, success: input.intent.success, completedBy: input.intent.completedBy },
    information,
    actions,
    states,
    initial: input.initial,
    transitions,
    constraints,
  })
  DEFINED.add(task)
  return task
}
