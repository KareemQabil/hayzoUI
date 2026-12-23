import type { Money } from '@hayzo/arabic/money'
import { buildGraph, evaluate, inputCell, propagate, toValue, validateNode, type Cell } from './engine'
import { TraceError, errors } from './errors'
import { add, subtract, type Exact } from './exact'
import { directionOf, explainNode, magnitude } from './explain'
import { voice } from './format'
import { say } from './sentences'
import { cellOf, cone, plain, type Internal } from './state'
import { isInputValue, isMoneyLike } from './steps'
import { writeDocument, type TraceDocument } from './document'
import type { CheckFailure, CheckReport, Explanation, ExplainOptions, InputChange, InputNode, InputValue, TraceCheck, TraceNode, TraceNodes, TraceSource, TraceTextOptions, TraceValue } from './types'

/** A finished calculation. Immutable: `whatIf` gives another one. */
export interface Trace<Id extends string = string> {
  /** Every name, in the order of definition. */
  readonly ids: readonly Id[]
  /** Derived values calculated to build this trace. After `whatIf`, only those the change could reach. */
  readonly recalculated: number
  /** The description of one value. */
  node(id: Id): TraceNode
  /** The exact value, fraction included. */
  value(id: Id): TraceValue
  /** The value as money in whole minor units; throws `not-rounded` while it has a fraction. */
  money(id: Id): Money
  /** The inputs it depends on, in the order of definition. */
  inputsOf(id: Id): Id[]
  /** Why it is this amount: a tree of steps and one sentence for each. */
  explain(id: Id, options?: ExplainOptions): Explanation
  /** The same calculation with other inputs. This one does not change. */
  whatIf(changes: { readonly [K in Id]?: InputChange }): Trace<Id>
  /** Runs the checks given to `createTrace`, or the ones given here. */
  check(rules?: readonly TraceCheck[], options?: TraceTextOptions): CheckReport
  /** The document to store beside the number. `JSON.stringify(trace)` calls it. */
  toJSON(): TraceDocument
}

const internals = new WeakMap<object, Internal>()
export function internalOf(trace: Trace<never> | Trace): Internal {
  const state = internals.get(trace)
  if (!state) throw errors.option('This is not a trace made by createTrace or readTrace.', 'Read a stored document with readTrace(json) first.', 'هذا ليس حسابًا من createTrace. يُقرأ المستند المحفوظ بـ readTrace أولًا.')
  return state
}
export function positionOf(state: Internal, id: string): number {
  const at = state.graph.index.get(id)
  if (at === undefined) throw errors.unknownNode(id, null)
  return at
}

const isWrapped = (change: unknown): change is { value: InputValue; source?: TraceSource } => change !== null && typeof change === 'object' && 'value' in change && !isMoneyLike(change) && !isInputValue(change)

/** A mistake in the calculation is reported at once; an input that is still missing waits until somebody asks. */
function refuse(cells: readonly Cell[]): void {
  for (const cell of cells) if (cell instanceof TraceError && cell.code !== 'missing-input') throw cell
}

function runChecks(state: Internal, rules: readonly TraceCheck[], options?: TraceTextOptions): CheckReport {
  const said = voice(options)
  const failures: CheckFailure[] = []
  const value = (id: string) => plain(state, positionOf(state, id))
  const name = (id: string) => said.label((state.defs[positionOf(state, id)] as TraceNode).label, id)
  for (const rule of rules) {
    if (rule.type === 'adds-up') {
      const total = value(rule.total)
      let parts: Exact = { ...total, n: 0n, d: 1n }
      for (const id of rule.parts) {
        const part = value(id)
        if (part.currency !== total.currency) throw errors.operands(rule.total, `is checked against ${JSON.stringify(id)}, which is in another unit.`, 'Check values of one currency.', 'تُقارَن بقيمة من وحدة أخرى. تكون المقارنة بعملة واحدة.')
        parts = add(parts, part)
      }
      const difference = subtract(total, parts)
      if (difference.n === 0n) continue
      failures.push({
        check: rule,
        difference: toValue(difference),
        nodes: [rule.total, ...rule.parts],
        sentence: say(said, 'check.adds-up', { label: said.label(rule.label, name(rule.total)), total: said.value(total), parts: said.value(parts), size: said.value(magnitude(difference)), direction: directionOf(difference) }),
      })
    } else if (rule.type === 'all-parts') {
      const at = positionOf(state, rule.allocation)
      const cell = cellOf(state, at)
      if (!('parts' in cell)) throw errors.operands(rule.allocation, 'is not an allocation.', 'Name a step.allocate value.', 'ليست توزيعًا.')
      const uses = cell.parts.map(() => 0)
      let left = cell.total
      const wrong: string[] = []
      for (const user of state.graph.dependents[at]?.keys() ?? []) {
        const def = state.defs[user] as TraceNode
        if (def.op !== 'part') continue
        left = subtract(left, plain(state, user))
        if (++uses[def.index as number]! > 1) wrong.push(state.graph.ids[user] as string)
      }
      if (uses.every((times) => times === 1)) continue
      failures.push({ check: rule, difference: toValue(left), nodes: [rule.allocation, ...wrong], sentence: say(said, 'check.all-parts', { label: said.label(rule.label, name(rule.allocation)), size: said.value(magnitude(left)) }) })
    } else if (rule.type === 'whole-units') {
      const broken = rule.of.filter((id) => value(id).d !== 1n)
      if (broken.length > 0) failures.push({ check: rule, difference: null, nodes: broken, sentence: say(said, 'check.whole-units', { items: broken.map(name) }) })
    } else throw errors.option(`Unknown check ${JSON.stringify((rule as { type?: unknown } | null)?.type)}.`, 'Use check.addsUp, check.allParts or check.wholeUnits.', 'فحص غير معروف. المتاح: check.addsUp وcheck.allParts وcheck.wholeUnits.')
  }
  return { ok: failures.length === 0, checked: rules.length, failures }
}

function wrap<Id extends string>(state: Internal, recalculated: number): Trace<Id> {
  const { graph } = state
  const at = (id: string) => positionOf(state, id)
  const trace: Trace<Id> = {
    ids: graph.ids as readonly Id[],
    recalculated,
    node: (id) => state.defs[at(id)] as TraceNode,
    value: (id) => toValue(cellOf(state, at(id))),
    money: (id) => {
      const value = toValue(cellOf(state, at(id)))
      if (value.kind !== 'money') throw errors.operands(id, 'is a plain number, not an amount of money.', 'Read it with trace.value(id).', 'عدد مجرَّد لا مبلغ. يُقرأ بـ trace.value.')
      if (value.money === null) throw errors.notRounded(id)
      return value.money
    },
    inputsOf: (id) =>
      [...cone(graph, at(id))]
        .filter((node) => state.defs[node]?.op === 'input')
        .sort((a, b) => a - b)
        .map((node) => graph.ids[node] as Id),
    explain: (id, options) => explainNode(state, at(id), options),
    whatIf: (changes) => {
      const defs = [...state.defs]
      const cells = [...state.cells]
      const next: [number, Cell][] = []
      for (const [id, change] of Object.entries(changes) as [string, InputChange | undefined][]) {
        if (change === undefined) continue
        const node = at(id)
        const old = defs[node] as TraceNode
        if (old.op !== 'input') throw errors.notAnInput(id)
        const { value, source } = isWrapped(change) ? change : { value: change as InputValue, source: undefined }
        // The old source described the old value; it does not vouch for the new one.
        const { source: _previous, ...rest } = old
        const def: InputNode = source === undefined ? { ...rest, value } : { ...rest, value, source }
        validateNode(id, def)
        defs[node] = def
        next.push([node, inputCell(id, value)])
      }
      const changed: Internal = { graph, defs, cells, checks: state.checks }
      const count = propagate(changed, next)
      refuse(cells)
      return wrap<Id>(changed, count)
    },
    check: (rules, options) => runChecks(state, rules ?? state.checks, options),
    toJSON: () => writeDocument(state),
  }
  internals.set(trace, state)
  return Object.freeze(trace)
}

export interface TraceOptions {
  /** Statements that must hold; stored with the trace and run by `trace.check()`. */
  checks?: readonly TraceCheck[]
}

/** Builds from name/description pairs, in order. `createTrace` and `readTrace` both end here. */
export function fromEntries(entries: readonly (readonly [string, TraceNode])[], checks: readonly TraceCheck[]): Trace {
  const ids = entries.map(([id]) => id)
  const defs = entries.map(([, node]) => node)
  entries.forEach(([id, node]) => validateNode(id, node))
  const graph = buildGraph(ids, defs)
  const cells = new Array<Cell>(ids.length)
  for (const node of graph.order) cells[node] = evaluate(ids, node, defs[node] as TraceNode, graph.ops[node] as number[], cells)
  refuse(cells)
  const state: Internal = { graph, defs, cells, checks }
  for (const rule of checks) for (const id of rule.type === 'adds-up' ? [rule.total, ...rule.parts] : rule.type === 'all-parts' ? [rule.allocation] : rule.type === 'whole-units' ? rule.of : []) positionOf(state, id)
  return wrap(state, defs.filter((def) => def.op !== 'input').length)
}

/**
 * A calculation that can say why. Name the inputs and the steps; everything is calculated at once, exactly.
 *
 * ```ts
 * const bill = createTrace({ price: input(money(4000, 'EGP')), quantity: input(3), total: step.multiply('price', 'quantity') })
 * bill.money('total')              // { minor: 12000, currency: 'EGP' }
 * bill.explain('total').sentences  // what it is, and what it is made of
 * ```
 */
export function createTrace<const N extends TraceNodes>(nodes: N, options: TraceOptions = {}): Trace<keyof N & string> {
  if (nodes === null || typeof nodes !== 'object') throw errors.option('createTrace() needs an object of named values.', 'Pass { price: input(…), total: step.multiply(…) }.', 'تحتاج createTrace إلى كائن فيه القيم بأسمائها.')
  return fromEntries(Object.entries(nodes), options.checks ?? []) as Trace<keyof N & string>
}
