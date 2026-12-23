import { plain, type Internal } from './state'
import { toValue, type Parts } from './engine'
import { subtract, type Exact } from './exact'
import { voice, type Voice } from './format'
import { say, term, type Direction } from './sentences'
import type { ExplainOptions, ExplainStep, Explanation, InputNode, StepNode, TraceNode, TraceSource } from './types'

export const directionOf = (value: Exact): Direction => (value.n === 0n ? 'none' : value.n > 0n ? 'up' : 'down')
export const magnitude = (value: Exact): Exact => (value.n < 0n ? { ...value, n: -value.n } : value)

export function sourceParts(said: Voice, source: TraceSource | undefined | null): { origin?: string; by?: string; at?: string; ref?: string } {
  if (!source) return {}
  return {
    ...(source.from ? { origin: source.from } : {}),
    ...(source.by ? { by: source.by } : {}),
    ...(source.at ? { at: said.time(source.at) } : {}),
    ...(source.ref ? { ref: `\u2066${source.ref}\u2069` } : {}),
  }
}

const isPercent = (def: TraceNode): boolean => def.op === 'input' && def.unit === 'percent'

export function valueText(state: Internal, i: number, said: Voice): string {
  return said.value(plain(state, i), isPercent(state.defs[i] as TraceNode))
}

function sentenceOf(state: Internal, i: number, said: Voice, terms: number): string {
  const def = state.defs[i] as TraceNode
  const ops = state.graph.ops[i] as number[]
  const id = (k: number) => state.graph.ids[k] as string
  const label = said.label(def.label, id(i))
  const value = valueText(state, i, said)
  const named = (node: number, percent?: boolean) => term(said, said.label((state.defs[node] as TraceNode).label, id(node)), percent ? said.value(plain(state, node), true) : valueText(state, node, said))
  const operand = (k: number, percent?: boolean) => named(ops[k] as number, percent)
  const some = () => ({ write: said.digits, count: ops.length, items: ops.slice(0, ops.length > terms ? terms : ops.length).map((op) => named(op)), more: ops.length > terms })

  switch (def.op) {
    case 'input':
      return say(said, 'input', { label, value, ...sourceParts(said, (def as InputNode).source) })
    case 'sum':
    case 'min':
    case 'max':
      return say(said, def.op, { label, value, ...some() })
    case 'subtract':
    case 'multiply':
      return say(said, def.op, { label, value, a: operand(0), b: operand(1) })
    case 'percent':
      return say(said, def.op, { label, value, a: operand(0), b: operand(1, true) })
    case 'percent-included': {
      const rate = plain(state, ops[1] as number)
      return say(said, def.op, { label, value, a: operand(0), b: operand(1, true), rate: said.value(rate), whole: said.value({ n: rate.n + 100n * rate.d, d: rate.d, currency: null }) })
    }
    case 'round': {
      const before = plain(state, ops[0] as number)
      const [int = '1', fraction = ''] = (def.to ?? '1').split('.')
      const to: Exact = { n: BigInt(int + fraction), d: 10n ** BigInt(fraction.length), currency: before.currency }
      const change = subtract(plain(state, i), before)
      return say(said, 'round', { label, value, a: operand(0), to: said.value(to), mode: def.mode, direction: directionOf(change), amount: said.value(magnitude(change)) })
    }
    case 'allocate':
      return say(said, 'allocate', { label, value, a: operand(0), count: ops.length - 1, write: said.digits })
    case 'part': {
      const allocation = ops[0] as number
      return say(said, 'part', { label, value, a: named(allocation), weight: named((state.graph.ops[allocation] as number[])[((def as StepNode).index as number) + 1] as number) })
    }
    case 'variance': {
      const change = plain(state, i)
      return say(said, 'variance', { label, value, a: operand(0), b: operand(1), size: said.value(magnitude(change)), direction: directionOf(change) })
    }
  }
}

type Growing = { -readonly [K in keyof ExplainStep]: ExplainStep[K] } & { steps: ExplainStep[] }

/** Iterative, and each value is opened once: a value used in a hundred places does not make a hundred copies of its tree. */
export function explainNode(state: Internal, target: number, options: ExplainOptions = {}): Explanation {
  const said = voice(options)
  const depth = options.depth ?? Infinity
  const terms = Math.max(1, options.terms ?? 5)
  const opened = new Set<number>()
  const mentioned = new Set<number>()
  const visible: string[] = []

  const open = (i: number, level: number): { step: Growing; next: readonly number[] } => {
    const def = state.defs[i] as TraceNode
    const ops = state.graph.ops[i] as number[]
    const repeated = opened.has(i)
    const collapsed = !repeated && ops.length > 0 && level >= depth
    const sentence = sentenceOf(state, i, said, terms)
    if (!mentioned.has(i)) visible.push(sentence)
    mentioned.add(i)
    if (!collapsed) opened.add(i)
    return {
      step: {
        id: state.graph.ids[i] as string,
        op: def.op,
        label: said.label(def.label, state.graph.ids[i] as string),
        value: toValue(state.cells[i] as Exact | Parts),
        text: valueText(state, i, said),
        sentence,
        source: def.op === 'input' ? (def.source ?? null) : null,
        steps: [],
        repeated: repeated && ops.length > 0,
        collapsed,
      },
      next: repeated || collapsed ? [] : ops,
    }
  }

  const root = open(target, 0)
  const stack = [{ ...root, at: 0, level: 0 }]
  while (stack.length > 0) {
    const top = stack[stack.length - 1] as (typeof stack)[number]
    if (top.at >= top.next.length) {
      stack.pop()
      continue
    }
    const child = open(top.next[top.at++] as number, top.level + 1)
    top.step.steps.push(child.step)
    stack.push({ ...child, at: 0, level: top.level + 1 })
  }
  return { id: root.step.id, text: root.step.text, root: root.step, sentences: visible }
}
