import type { Graph, Cell, Mutable, Parts } from './engine'
import { TraceError, errors } from './errors'
import type { Exact } from './exact'
import type { TraceCheck, TraceNode } from './types'

/** What a Trace holds behind its methods. Frozen by convention: nothing writes to it after it is built. */
export interface Internal extends Mutable {
  readonly graph: Graph
  readonly defs: TraceNode[]
  readonly cells: Cell[]
  readonly checks: readonly TraceCheck[]
}

/** Nodes that `target` is made of, itself included. */
export function cone(graph: Pick<Graph, 'ops'>, target: number): Set<number> {
  const seen = new Set([target])
  for (const node of seen) for (const op of graph.ops[node] as number[]) seen.add(op)
  return seen
}

/** The value of a node, or the typed reason there is none. A missing input names every input that is missing. */
export function cellOf(state: Internal, i: number): Exact | Parts {
  const cell = state.cells[i] as Cell
  if (!(cell instanceof TraceError)) return cell
  if (cell.code !== 'missing-input') throw cell
  const missing = [...cone(state.graph, i)].filter((node) => {
    const def = state.defs[node] as TraceNode
    return def.op === 'input' && def.value === null
  })
  throw errors.missingInput(missing.sort((a, b) => a - b).map((node) => state.graph.ids[node] as string))
}

export function plain(state: Internal, i: number): Exact {
  const cell = cellOf(state, i)
  return 'parts' in cell ? cell.total : cell
}
