/**
 * Which change moved the total, and by exactly how much.
 *
 * The changes are applied one after the other on the way from `before` to `after`, and each one owns the movement it
 * made. The movements therefore add up to the difference exactly, with nothing left over and nothing spread by
 * estimate. When two changes multiply each other (a price and its quantity) the split depends on the order; the result
 * says so (`orderDependent`) and gives what each change would have done alone (`alone`).
 */
import { evaluate, inputCell, link, propagate, sortNodes, toValue, type Cell, type Graph } from './engine'
import { TraceError, errors } from './errors'
import { add, same, subtract, type Exact } from './exact'
import { directionOf, magnitude, sourceParts } from './explain'
import { voice } from './format'
import { say } from './sentences'
import { cone, plain, type Internal } from './state'
import { internalOf, positionOf, type Trace } from './trace'
import type { InputNode, TraceNode, TraceSource, TraceTextOptions, TraceValue } from './types'

export type ContributionType =
  /** An input has another value. */
  | 'input'
  /** A sum has a new item. */
  | 'added'
  /** A sum lost an item. */
  | 'removed'
  /** A value is calculated in another way. */
  | 'rule'
  /** Several changes that give no valid total one by one (a new share in a split, a change of unit). */
  | 'together'

export interface Contribution {
  readonly type: ContributionType
  /** The input, the item, or the value whose rule changed. Several for 'together'. */
  readonly ids: readonly string[]
  readonly label: string
  /** 'input' only. */
  readonly from: TraceValue | null
  readonly to: TraceValue | null
  readonly source: TraceSource | null
  /** Its share of the difference. The shares add up to `change` exactly. */
  readonly amount: TraceValue
  /** What it would have done if it were the only change; null when it cannot happen alone. */
  readonly alone: TraceValue | null
  readonly sentence: string
}

export interface TraceDiff {
  readonly id: string
  readonly before: TraceValue
  readonly after: TraceValue
  readonly change: TraceValue
  /** Changes that moved the value, inputs first in the order of definition, then the structure. */
  readonly contributions: readonly Contribution[]
  /** Inputs, items and rules that changed without moving it. */
  readonly noEffect: readonly string[]
  /** True when some change would have had another effect alone. */
  readonly orderDependent: boolean
  readonly sentences: readonly string[]
}

type Move =
  | { type: 'input'; node: number; before: InputNode; after: InputNode }
  | { type: 'added' | 'removed'; node: number; sum: number }
  | { type: 'rule'; node: number; before: TraceNode; after: TraceNode }

const sameRule = (a: TraceNode, b: TraceNode): boolean =>
  a.op !== 'input' && b.op !== 'input' && a.op === b.op && a.mode === b.mode && (a.to ?? '1') === (b.to ?? '1') && a.index === b.index && a.of.length === b.of.length && a.of.every((ref, k) => ref === b.of[k])

/** One calculation that walks from `before` to `after` a change at a time. Every change can be undone. */
class Walk {
  readonly graph: Graph
  readonly defs: TraceNode[]
  readonly cells: Cell[]
  private readonly index: ReadonlyMap<string, number>
  constructor(ids: readonly string[], index: ReadonlyMap<string, number>, defs: readonly TraceNode[], order: readonly number[], rank: Int32Array) {
    this.index = index
    this.defs = [...defs]
    const ops = defs.map((def) => this.operands(def))
    const dependents: (Map<number, number> | undefined)[] = new Array(ids.length)
    ops.forEach((list, i) => list.forEach((op) => link(dependents, op, i, 1)))
    this.graph = { ids, index, ops, dependents, order, rank }
    this.cells = new Array<Cell>(ids.length)
    for (const node of order) this.cells[node] = evaluate(ids, node, this.defs[node] as TraceNode, ops[node] as number[], this.cells)
  }
  private operands(def: TraceNode): number[] {
    return def.op === 'input' ? [] : def.of.map((ref) => this.index.get(ref) as number)
  }
  private set(node: number, def: TraceNode): void {
    const old = this.graph.ops[node] as number[]
    for (const op of old) link(this.graph.dependents, op, node, -1)
    const ops = this.operands(def)
    for (const op of ops) link(this.graph.dependents, op, node, 1)
    this.graph.ops[node] = ops
    this.defs[node] = def
    propagate(this, [[node, evaluate(this.graph.ids, node, def, ops, this.cells)]])
  }
  /** Adds or drops one item of a sum by the difference it makes: a sum of thousands is not added up again. */
  private item(sum: number, node: number, adding: boolean): void {
    const ops = this.graph.ops[sum] as number[]
    if (adding) ops.push(node)
    else {
      ops[ops.indexOf(node)] = ops[ops.length - 1] as number
      ops.pop()
    }
    link(this.graph.dependents, node, sum, adding ? 1 : -1)
    const total = this.cells[sum] as Cell
    const part = this.cells[node] as Cell
    const quick = !(total instanceof TraceError) && !(part instanceof TraceError) && !('parts' in total) && !('parts' in part) && total.currency === part.currency
    propagate(this, [[sum, quick ? (adding ? add(total, part) : subtract(total, part)) : evaluate(this.graph.ids, sum, this.defs[sum] as TraceNode, ops, this.cells)]])
  }
  apply(move: Move, undo = false): void {
    if ('sum' in move) this.item(move.sum, move.node, (move.type === 'added') !== undo)
    else if (move.type === 'rule') this.set(move.node, undo ? move.before : move.after)
    else {
      const def = undo ? move.before : move.after
      this.defs[move.node] = def
      propagate(this, [[move.node, inputCell(this.graph.ids[move.node] as string, def.value)]])
    }
  }
  read(node: number): Exact | null {
    const cell = this.cells[node] as Cell
    return cell instanceof TraceError ? null : 'parts' in cell ? cell.total : cell
  }
}

function countOf(list: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const ref of list) counts.set(ref, (counts.get(ref) ?? 0) + 1)
  return counts
}

/** The changes between the two calculations, limited to what `target` is made of in either of them. */
function movesBetween(a: Internal, b: Internal, ids: readonly string[], index: ReadonlyMap<string, number>, order: readonly number[]): Move[] {
  const inputs: Move[] = []
  const structure: Move[] = []
  const position = new Map(order.map((node, k) => [node, k]))
  ids.forEach((id, node) => {
    const i = a.graph.index.get(id)
    const j = b.graph.index.get(id)
    if (i === undefined || j === undefined) return
    const before = a.defs[i] as TraceNode
    const after = b.defs[j] as TraceNode
    if (before.op === 'input' && after.op === 'input') {
      const x = a.cells[i] as Cell
      const y = b.cells[j] as Cell
      if (!(x instanceof TraceError) && !(y instanceof TraceError) && !('parts' in x) && !('parts' in y) && same(x, y)) return
      inputs.push({ type: 'input', node, before, after })
    } else if (before.op === 'sum' && after.op === 'sum') {
      const had = countOf(before.of)
      const has = countOf(after.of)
      for (const [ref, times] of had) for (let k = has.get(ref) ?? 0; k < times; k++) structure.push({ type: 'removed', node: index.get(ref) as number, sum: node })
      for (const [ref, times] of has) for (let k = had.get(ref) ?? 0; k < times; k++) structure.push({ type: 'added', node: index.get(ref) as number, sum: node })
    } else if (!sameRule(before, after)) structure.push({ type: 'rule', node, before, after })
  })
  const place = (move: Move) => position.get('sum' in move ? move.sum : move.node) as number
  return [...inputs, ...structure.sort((x, y) => place(x) - place(y))]
}

/**
 * What changed `id` between two calculations: `diff(before, after, 'total')`. They may be a trace and its `whatIf`, or
 * two calculations built separately (an order before and after an item was added), matched by the names of the values.
 */
export function diff<Id extends string>(before: Trace<Id> | Trace, after: Trace<NoInfer<Id>> | Trace, id: Id, options: TraceTextOptions = {}): TraceDiff {
  const a = internalOf(before as Trace)
  const b = internalOf(after as Trace)
  const from = plain(a, positionOf(a, id))
  const to = plain(b, positionOf(b, id))
  if (from.currency !== to.currency) {
    if (from.currency !== null && to.currency !== null) throw errors.mixedCurrency(id, from.currency, to.currency)
    throw errors.operands(id, 'is money on one side and a plain number on the other.', 'Compare two amounts, or two numbers.', 'مبلغ في أحد الحسابين وعدد مجرَّد في الآخر.')
  }

  // The union of the two calculations, reduced to what this value is made of on either side.
  const ids: string[] = []
  const index = new Map<string, number>()
  const include = (state: Internal) => {
    for (const node of [...cone(state.graph, positionOf(state, id))].sort((x, y) => x - y)) {
      const name = state.graph.ids[node] as string
      if (index.has(name)) continue
      index.set(name, ids.length)
      ids.push(name)
    }
  }
  include(b)
  include(a)
  const defOf = (state: Internal, name: string) => {
    const at = state.graph.index.get(name)
    return at === undefined ? undefined : (state.defs[at] as TraceNode)
  }
  // A value that sits outside the other side's cone may use names that are not in the union: add those too.
  for (let k = 0; k < ids.length; k++) {
    for (const def of [defOf(a, ids[k] as string), defOf(b, ids[k] as string)]) {
      if (!def || def.op === 'input') continue
      for (const ref of def.of) if (!index.has(ref)) index.set(ref, ids.push(ref) - 1)
    }
  }
  const start = ids.map((name) => (defOf(a, name) ?? defOf(b, name)) as TraceNode)
  const edges = ids.map((name) => {
    const both = new Set<number>()
    for (const def of [defOf(a, name), defOf(b, name)]) if (def && def.op !== 'input') for (const ref of def.of) both.add(index.get(ref) as number)
    return [...both]
  })
  // Two sound calculations can still contradict each other step by step (a from b here, b from a there). Then no order
  // of changes exists and the whole difference belongs to all of them together.
  let sorted: { order: number[]; rank: Int32Array } | null = null
  try {
    sorted = sortNodes(ids, edges)
  } catch (error) {
    if (!(error instanceof TraceError) || error.code !== 'cycle') throw error
  }
  const target = index.get(id) as number

  const said = voice(options)
  const labelOf = (node: number) => {
    const def = (defOf(b, ids[node] as string) ?? defOf(a, ids[node] as string)) as TraceNode
    return said.label(def.label, ids[node] as string)
  }
  const contributions: Contribution[] = []
  const noEffect: string[] = []
  let orderDependent = false

  const record = (group: readonly Move[], amount: Exact, alone: Exact | null) => {
    if (alone === null || !same(alone, amount)) orderDependent = true
    const names = [...new Set(group.map((each) => ids[each.node] as string))]
    if (amount.n === 0n && alone?.n === 0n) {
      noEffect.push(...names)
      return
    }
    const only = group.length === 1 ? (group[0] as Move) : null
    const labels = [...new Set(group.map((each) => labelOf(each.node)))]
    const effect = { direction: directionOf(amount), amount: said.value(magnitude(amount)) }
    const input = only?.type === 'input' ? only : null
    const [old, now] = input ? ([input.before, input.after].map((def) => inputCell(id, def.value)) as [Exact, Exact]) : [null, null]
    const source = input?.after.source ?? null
    const percent = input?.after.unit === 'percent'
    contributions.push({
      type: only ? only.type : 'together',
      ids: names,
      label: labels.join(said.language === 'ar' ? '، ' : ', '),
      from: old && toValue(old),
      to: now && toValue(now),
      source,
      amount: toValue(amount),
      alone: alone && toValue(alone),
      sentence: !only
        ? say(said, 'diff.together', { labels, ...effect })
        : old && now
          ? say(said, 'diff.input', { label: labels[0], from: said.value(old, percent), to: said.value(now, percent), ...effect, ...sourceParts(said, source) })
          : say(said, `diff.${only.type}` as 'diff.added', { label: labels[0], ...effect }),
    })
  }

  const moves = movesBetween(a, b, ids, index, sorted?.order ?? ids.map((_, k) => k))
  if (sorted === null) record(moves, subtract(to, from), subtract(to, from))
  else {
    const walk = new Walk(ids, index, start, sorted.order, sorted.rank)
    const solo = new Walk(ids, index, start, sorted.order, sorted.rank)
    let reached = from
    let group: Move[] = []
    for (const move of moves) {
      walk.apply(move)
      group.push(move)
      const now = walk.read(target)
      // No valid total yet, or one in another unit: this change only means something together with the next.
      if (now === null || now.currency !== from.currency) continue
      for (const each of group) solo.apply(each)
      const single = solo.read(target)
      for (const each of [...group].reverse()) solo.apply(each, true)
      record(group, subtract(now, reached), single !== null && single.currency === from.currency ? subtract(single, from) : null)
      reached = now
      group = []
    }
    // Cannot happen: after the last change every step in use is the one `after` uses. A guard, because the promise is exactness.
    if (!same(reached, to)) throw errors.graph(id, 'the changes do not lead from one calculation to the other.', 'Report this as a defect of the engine.', 'التغييرات لا تصل بين الحسابين. هذا عيب في المحرك يستحق البلاغ.')
  }

  const change = subtract(to, from)
  const total = say(said, 'diff.total', { label: labelOf(target), from: said.value(from), to: said.value(to), direction: directionOf(change), amount: said.value(magnitude(change)) })
  return {
    id,
    before: toValue(from),
    after: toValue(to),
    change: toValue(change),
    contributions,
    noEffect,
    orderDependent,
    sentences: [total, ...contributions.map((each) => each.sentence), ...(orderDependent ? [say(said, 'diff.order')] : [])],
  }
}
