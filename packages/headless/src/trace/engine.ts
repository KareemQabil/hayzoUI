/** The graph: structure once, values in a flat array, and recalculation that touches only what changed. */
import { ROUNDING_MODES, allocate, money, type Money } from '@hayzo/arabic/money'
import { decimal, unscaledValue } from '@hayzo/arabic/number'
import { add, compare, exact, roundTo, same, subtract, terminating, type Exact } from './exact'
import { TraceError, errors } from './errors'
import { isInputValue, isMoneyLike } from './steps'
import type { InputValue, NodeOp, StepNode, TraceNode, TraceValue } from './types'

export interface Parts {
  readonly parts: readonly Exact[]
  readonly total: Exact
}
/** A computed value, the shares of an allocation, or the reason there is no value. */
export type Cell = Exact | Parts | TraceError

export interface Graph {
  readonly ids: readonly string[]
  readonly index: ReadonlyMap<string, number>
  /** Operands of each node, as positions. */
  readonly ops: number[][]
  /** Who uses each node, and how many times. */
  readonly dependents: (Map<number, number> | undefined)[]
  readonly order: readonly number[]
  readonly rank: Int32Array
}

const ARITY: Record<Exclude<NodeOp, 'input'>, readonly [number, number]> = {
  sum: [0, Infinity],
  subtract: [2, 2],
  multiply: [2, 2],
  percent: [2, 2],
  'percent-included': [2, 2],
  round: [1, 1],
  allocate: [2, Infinity],
  part: [1, 1],
  min: [1, Infinity],
  max: [1, Infinity],
  variance: [2, 2],
}
export const ISO_TIME = /^(\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?:T((?:[01]\d|2[0-3]):[0-5]\d)(?::[0-5]\d(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/
const CURRENCY = /^[A-Z]{3}$/

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const badLabel = (label: unknown) => label !== undefined && typeof label !== 'string' && !(isObject(label) && typeof label.ar === 'string' && typeof label.en === 'string')

/** Refuses a description that does not mean anything, with the name of the value in the message. */
export function validateNode(id: string, node: TraceNode): void {
  if (!isObject(node)) throw errors.graph(id, 'is not a node.', `Build it with input(…), rate(…) or step.sum(…).`, `ليست وصف قيمة. تُبنى بـ input أو rate أو step.sum وأخواتها.`)
  if (badLabel(node.label)) throw errors.graph(id, 'label must be text or { ar, en }.', `Write label: 'السعر' or label: { ar: 'السعر', en: 'Price' }.`, `الخاصية label نص أو { ar, en }.`)
  if (node.op === 'input') {
    if (!isInputValue(node.value)) throw errors.value(id, `the input is ${typeof node.value}.`, 'قيمة المُدخل ليست مبلغًا ولا عددًا.')
    const source: unknown = node.source
    if (source !== undefined) {
      if (!isObject(source)) throw errors.graph(id, 'source must be an object.', `Write source: { by: 'منى', from: 'العدّ اليدوي', at: '2026-12-23T14:05' }.`, 'الخاصية source كائن فيه by وfrom وat وref.')
      for (const key of ['by', 'from', 'at', 'ref']) if (source[key] !== undefined && typeof source[key] !== 'string') throw errors.graph(id, `source.${key} must be text.`, 'Pass a string.', `الخاصية source.${key} نص.`)
      if (source.at !== undefined && !ISO_TIME.test(source.at as string)) throw errors.graph(id, `source.at is ${JSON.stringify(source.at)}.`, `Write ISO 8601: '2026-12-23' or '2026-12-23T14:05+02:00'.`, `الوقت source.at يُكتب بصيغة ISO 8601 مثل '2026-12-23T14:05+02:00'.`)
    }
    return
  }
  const arity = Object.hasOwn(ARITY, node.op) ? ARITY[node.op] : undefined
  if (!arity) throw errors.graph(id, `unknown operation ${JSON.stringify((node as { op: unknown }).op)}.`, `Use one of: input, ${Object.keys(ARITY).join(', ')}.`, 'العملية غير معروفة.')
  if (!Array.isArray(node.of) || node.of.some((ref) => typeof ref !== 'string') || node.of.length < arity[0] || node.of.length > arity[1]) {
    const wanted = arity[1] === Infinity ? `at least ${arity[0]}` : String(arity[0])
    throw errors.graph(id, `${node.op} needs ${wanted} value name(s), got ${Array.isArray(node.of) ? node.of.length : typeof node.of}.`, 'List the names of the values it uses.', `العملية ${node.op} لم تستلم عدد القيم الذي تحتاجه.`)
  }
  if (node.op === 'round') {
    if (node.mode === undefined || !ROUNDING_MODES.includes(node.mode)) throw errors.graph(id, 'the rounding mode is not named.', `Use one of ${ROUNDING_MODES.join(', ')}.`, `طريقة التقريب غير محدَّدة. المتاح: ${ROUNDING_MODES.join('، ')}.`)
    if (node.to !== undefined && !(typeof node.to === 'string' && /^\d+(\.\d+)?$/.test(node.to) && /[1-9]/.test(node.to))) throw errors.graph(id, `cannot round to a multiple of ${JSON.stringify(node.to)}.`, `Use a positive decimal such as '1', '25' or '0.001'.`, `خطوة التقريب عدد عشري موجب مثل '1' أو '25'.`)
  }
  if (node.op === 'part' && !(Number.isInteger(node.index) && (node.index as number) >= 0)) throw errors.graph(id, `the share number is ${JSON.stringify(node.index)}.`, 'Shares are counted from 0.', 'رقم الجزء عدد صحيح يبدأ من 0.')
  if (node.currency !== undefined && !(typeof node.currency === 'string' && CURRENCY.test(node.currency))) throw errors.graph(id, `currency is ${JSON.stringify(node.currency)}.`, `Write a three-letter code such as 'EGP'.`, `العملة رمز من ثلاثة أحرف مثل 'EGP'.`)
}

export function link(dependents: (Map<number, number> | undefined)[], from: number, to: number, times: 1 | -1): void {
  const users = (dependents[from] ??= new Map())
  const next = (users.get(to) ?? 0) + times
  if (next === 0) users.delete(to)
  else users.set(to, next)
}

/** One circle in the graph, as names, for the error. Every node in `left` has an operand in `left`. */
function findCycle(ids: readonly string[], edges: readonly (readonly number[])[], left: ReadonlySet<number>): string[] {
  const seen = new Map<number, number>()
  const path: number[] = []
  let at = left.values().next().value as number
  while (!seen.has(at)) {
    seen.set(at, path.length)
    path.push(at)
    at = (edges[at] as readonly number[]).find((op) => left.has(op)) as number
  }
  return path.slice(seen.get(at)).map((i) => ids[i] as string)
}

/** Operands first. Throws `cycle`. Iterative: a chain of 10,000 steps must not exhaust the stack. */
export function sortNodes(ids: readonly string[], edges: readonly (readonly number[])[]): { order: number[]; rank: Int32Array } {
  const users: number[][] = ids.map(() => [])
  const waiting = new Int32Array(ids.length)
  edges.forEach((ops, i) => {
    waiting[i] = ops.length
    for (const op of ops) (users[op] as number[]).push(i)
  })
  const order: number[] = []
  for (let i = 0; i < ids.length; i++) if (waiting[i] === 0) order.push(i)
  for (let head = 0; head < order.length; head++) for (const user of users[order[head] as number] as number[]) if (--waiting[user]! === 0) order.push(user)
  if (order.length < ids.length) {
    const done = new Set(order)
    throw errors.cycle(findCycle(ids, edges, new Set(ids.map((_, i) => i).filter((i) => !done.has(i)))))
  }
  const rank = new Int32Array(ids.length)
  order.forEach((node, at) => (rank[node] = at))
  return { order, rank }
}

export function buildGraph(ids: readonly string[], defs: readonly TraceNode[]): Graph {
  const index = new Map(ids.map((id, i) => [id, i]))
  const ops = defs.map((def, i) =>
    def.op === 'input'
      ? []
      : def.of.map((ref) => {
          const at = index.get(ref)
          if (at === undefined) throw errors.unknownNode(ref, ids[i] as string)
          return at
        }),
  )
  const { order, rank } = sortNodes(ids, ops)
  const dependents: (Map<number, number> | undefined)[] = new Array(ids.length)
  ops.forEach((list, i) => list.forEach((op) => link(dependents, op, i, 1)))
  return { ids, index, ops, dependents, order, rank }
}

// ------------------------------------------------------------------------------------------------ values

export function inputCell(id: string, value: InputValue): Cell {
  if (value === null) return errors.missingInput([id])
  try {
    if (isMoneyLike(value)) {
      const checked = money(value.minor, value.currency)
      return exact(BigInt(checked.minor), 1n, checked.currency)
    }
    const d = decimal(value)
    return exact(unscaledValue(d), 10n ** BigInt(d.scale), null)
  } catch (cause) {
    const error = errors.value(id, cause instanceof Error ? cause.message : 'not a value.', 'القيمة ليست مبلغًا صحيحًا ولا عددًا عشريًّا.')
    ;(error as { cause?: unknown }).cause = cause
    return error
  }
}

const HUNDRED: Exact = { n: 100n, d: 1n, currency: null }

/** All values must be money of one currency, or all plain numbers. */
function mismatch(id: string, a: Exact, b: Exact): TraceError | null {
  if (a.currency === b.currency) return null
  if (a.currency !== null && b.currency !== null) return errors.mixedCurrency(id, a.currency, b.currency)
  return errors.operands(id, 'combines an amount of money with a plain number.', 'Use two amounts, or two numbers.', 'تجمع بين مبلغ وعدد مجرَّد. يُستعمل مبلغان أو عددان.')
}

export function evaluate(ids: readonly string[], i: number, def: TraceNode, ops: readonly number[], cells: readonly Cell[]): Cell {
  const id = ids[i] as string
  if (def.op === 'input') return inputCell(id, def.value)
  for (const op of ops) {
    const cell = cells[op] as Cell
    if (cell instanceof TraceError) return cell
  }
  if (def.op === 'part') {
    const cell = cells[ops[0] as number] as Exact | Parts
    if (!('parts' in cell)) return errors.operands(id, `${ids[ops[0] as number]} is not an allocation.`, 'step.part reads a share of step.allocate.', 'العملية step.part تقرأ جزءًا من ناتج step.allocate.')
    return cell.parts[def.index as number] ?? errors.operands(id, `share ${def.index} does not exist; there are ${cell.parts.length}, counted from 0.`, 'Use an index below the number of weights.', 'رقم الجزء أكبر من عدد الأجزاء؛ والعدّ من 0.')
  }
  const at = (k: number): Exact => {
    const cell = cells[ops[k] as number] as Exact | Parts
    return 'parts' in cell ? cell.total : cell
  }
  switch (def.op) {
    case 'sum': {
      if (ops.length === 0) return def.currency === undefined ? errors.emptySum(id) : { n: 0n, d: 1n, currency: def.currency }
      let total = at(0)
      if (def.currency !== undefined && total.currency !== def.currency) return mismatch(id, total, { ...total, currency: def.currency }) as TraceError
      for (let k = 1; k < ops.length; k++) {
        const next = at(k)
        const problem = mismatch(id, total, next)
        if (problem) return problem
        total = add(total, next)
      }
      return total
    }
    case 'subtract':
    case 'variance':
      return mismatch(id, at(0), at(1)) ?? subtract(at(0), at(1))
    case 'min':
    case 'max': {
      let best = at(0)
      for (let k = 1; k < ops.length; k++) {
        const next = at(k)
        const problem = mismatch(id, best, next)
        if (problem) return problem
        const order = compare(next, best)
        if (def.op === 'min' ? order < 0 : order > 0) best = next
      }
      return best
    }
    case 'multiply': {
      const a = at(0)
      const b = at(1)
      if (a.currency !== null && b.currency !== null) return errors.operands(id, 'multiplies money by money.', 'Multiply an amount by a plain number.', 'تضرب مبلغًا في مبلغ. يُضرب المبلغ في عدد مجرَّد.')
      return exact(a.n * b.n, a.d * b.d, a.currency ?? b.currency)
    }
    case 'percent':
    case 'percent-included': {
      const a = at(0)
      const r = at(1)
      if (r.currency !== null) return errors.operands(id, 'the percentage is an amount of money.', 'Pass the amount first and the rate second: step.percentOf(amount, rate).', 'النسبة المئوية هنا مبلغ من المال. يأتي المبلغ أولًا ثم النسبة.')
      if (def.op === 'percent') return exact(a.n * r.n, a.d * r.d * 100n, a.currency)
      if (r.n < 0n) return errors.operands(id, 'an included percentage cannot be negative.', 'Pass the rate as a positive percentage, e.g. rate(14).', 'النسبة المتضمَّنة لا تكون سالبة.')
      const whole = add(HUNDRED, r)
      return exact(a.n * r.n * whole.d, a.d * r.d * whole.n, a.currency)
    }
    case 'round': {
      const [int = '1', fraction = ''] = (def.to ?? '1').split('.')
      const scale = 10n ** BigInt(fraction.length)
      const a = at(0)
      if (a.currency !== null && scale !== 1n && BigInt(fraction) !== 0n) return errors.operands(id, `rounds money to ${def.to} of a minor unit.`, `Use whole minor units: to: 25 rounds to 0.25.`, 'تقرّب المال إلى كسر من الوحدة الصغرى. تكون الخطوة وحدات صغرى صحيحة.')
      return roundTo(a, BigInt(int + fraction), scale, def.mode as NonNullable<StepNode['mode']>)
    }
    case 'allocate':
      return shares(id, ids[ops[0] as number] as string, at(0), ops.slice(1).map((_, k) => at(k + 1)))
  }
}

function shares(id: string, amountId: string, amount: Exact, weights: readonly Exact[]): Cell {
  if (amount.currency === null) return errors.operands(id, 'splits a plain number.', 'step.allocate splits an amount of money.', 'توزّع عددًا مجرَّدًا؛ والتوزيع للمبالغ.')
  if (amount.d !== 1n) return errors.notRounded(amountId)
  let scale = 1n
  let total = 0n
  for (const weight of weights) {
    const problem = mismatch(id, weights[0] as Exact, weight)
    if (problem) return problem
    if (weight.n < 0n) return errors.operands(id, 'has a negative weight.', 'Weights are zero or more.', 'فيها وزن سالب. الأوزان صفر أو أكثر.')
    if (scale % weight.d !== 0n) scale *= weight.d
    total += weight.n
  }
  const currency = amount.currency
  if (total === 0n) {
    if (amount.n !== 0n) return errors.operands(id, 'every weight is zero, so there is nothing to split by.', 'Give at least one weight above zero.', 'كل الأوزان صفر فلا أساس للتوزيع. يلزم وزن واحد أكبر من الصفر.')
    return { total: amount, parts: weights.map(() => amount) }
  }
  const split = allocate(
    money(amount.n, currency),
    weights.map((weight) => (weight.n * scale) / weight.d),
  )
  return { total: amount, parts: split.map((share) => ({ n: BigInt(share.minor), d: 1n, currency })) }
}

const sameCell = (a: Cell, b: Cell): boolean => {
  if (a === b) return true
  if (a instanceof TraceError || b instanceof TraceError) return false
  if ('parts' in a) return 'parts' in b && same(a.total, b.total) && a.parts.length === b.parts.length && a.parts.every((part, k) => same(part, b.parts[k] as Exact))
  return !('parts' in b) && same(a, b)
}
const plain = (cell: Cell): Exact | null => (cell instanceof TraceError ? null : 'parts' in cell ? cell.total : cell)

export interface Mutable {
  readonly graph: Graph
  readonly defs: TraceNode[]
  readonly cells: Cell[]
}

/**
 * Puts `next` cells in place and recalculates what depends on them, operands first, stopping wherever a value comes
 * out unchanged. A sum of n values is corrected by the difference instead of being added up again, so one changed line
 * of a 10,000-line total costs one addition. Returns how many derived values were recalculated.
 */
export function propagate(state: Mutable, changes: readonly (readonly [node: number, next: Cell])[]): number {
  const { graph, defs, cells } = state
  const heap: number[] = []
  const queued = new Set<number>()
  /** Pending correction of a sum; null when it has to be added up from its operands. */
  const corrections = new Map<number, Exact | null>()

  const push = (rank: number) => {
    let i = heap.push(rank) - 1
    while (i > 0) {
      const parent = (i - 1) >> 1
      if ((heap[parent] as number) <= rank) break
      heap[i] = heap[parent] as number
      i = parent
    }
    heap[i] = rank
  }
  const pop = (): number => {
    const top = heap[0] as number
    const last = heap.pop() as number
    const size = heap.length
    if (size > 0) {
      let i = 0
      for (;;) {
        let child = 2 * i + 1
        if (child >= size) break
        if (child + 1 < size && (heap[child + 1] as number) < (heap[child] as number)) child++
        if ((heap[child] as number) >= last) break
        heap[i] = heap[child] as number
        i = child
      }
      heap[i] = last
    }
    return top
  }

  const replace = (node: number, next: Cell) => {
    const previous = cells[node] as Cell
    if (sameCell(previous, next)) return
    cells[node] = next
    const users = graph.dependents[node]
    if (!users) return
    const a = plain(previous)
    const b = plain(next)
    const change = a && b && a.currency === b.currency ? subtract(b, a) : null
    for (const [user, times] of users) {
      if (defs[user]?.op === 'sum') {
        const pending = corrections.get(user)
        if (change === null || pending === null || cells[user] instanceof TraceError) corrections.set(user, null)
        else {
          const share = times === 1 ? change : exact(change.n * BigInt(times), change.d, change.currency)
          corrections.set(user, pending === undefined ? share : add(pending, share))
        }
      }
      if (!queued.has(user)) {
        queued.add(user)
        push(graph.rank[user] as number)
      }
    }
  }

  // All the new values first: a node that uses two changed inputs is calculated once.
  for (const [node, next] of changes) replace(node, next)
  let recalculated = 0
  while (heap.length > 0) {
    const node = graph.order[pop()] as number
    queued.delete(node)
    recalculated++
    const correction = corrections.get(node)
    corrections.delete(node)
    replace(node, correction ? add(cells[node] as Exact, correction) : evaluate(graph.ids, node, defs[node] as TraceNode, graph.ops[node] as number[], cells))
  }
  return recalculated
}

export function toValue(cell: Exact | Parts): TraceValue {
  const { n, d, currency } = 'parts' in cell ? cell.total : cell
  if (currency === null) return { kind: 'number', numerator: n, denominator: d, decimal: terminating(n, d) }
  const safe = n <= BigInt(Number.MAX_SAFE_INTEGER) && n >= -BigInt(Number.MAX_SAFE_INTEGER)
  return { kind: 'money', currency, numerator: n, denominator: d, money: d === 1n ? money(safe ? Number(n) : n, currency) : null }
}
