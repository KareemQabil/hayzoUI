import { allocate, money, type RoundingMode } from '@hayzo/arabic/money'
import { decimal } from '@hayzo/arabic/number'
import { reorderVisual, resolveLevels } from '@hayzo/arabic/bidi'
import { stripIsolates } from '@hayzo/arabic/messages'
import { describe, expect, test } from 'vitest'
import { TraceError, check, createTrace, diff, input, rate, readTrace, step, type ExplainStep, type Trace, type TraceNode, type TraceValue } from './index'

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
const egp = (minor: number | bigint) => money(minor, 'EGP')
const caught = (run: () => unknown): TraceError => {
  try {
    run()
  } catch (error) {
    if (error instanceof TraceError) return error
    throw error
  }
  throw new Error('nothing was thrown')
}
const clean = (text: string) => stripIsolates(text).replace(/[\u00a0\u202f]/g, ' ').replace(/[\u061c\u200e\u200f]/g, '')

describe('trace — smallest usage', () => {
  test('TRC-01 the README snippet: two inputs and one step give the amount and the reason', () => {
    const line = createTrace({
      price: input(money(4000, 'EGP'), { label: 'السعر' }),
      quantity: input(3, { label: 'الكمية' }),
      total: step.multiply('price', 'quantity', { label: 'الإجمالي' }),
    })
    expect(line.money('total')).toEqual({ minor: 12000, currency: 'EGP' })
    expect(line.explain('total').sentences.map(clean)).toEqual([
      'الإجمالي: 120.00 ج.م، حاصل ضرب السعر (40.00 ج.م) في الكمية (3).',
      'السعر: 40.00 ج.م، مُدخل، والمصدر غير مسجَّل.',
      'الكمية: 3، مُدخل، والمصدر غير مسجَّل.',
    ])
    expect(line.inputsOf('total')).toEqual(['price', 'quantity'])
    expect(diff(line, line.whatIf({ quantity: 5 }), 'total').contributions[0]).toMatchObject({ ids: ['quantity'], amount: { money: egp(8000) } })
  })
})

describe('trace — exact values and visible rounding', () => {
  test('TRC-02 a fraction of a minor unit is kept, refused as money, and goes away only in a round step', () => {
    const t = createTrace({ price: input(egp(1999)), weight: input('0.335'), raw: step.multiply('price', 'weight'), total: step.round('raw', { mode: 'half-even' }) })
    expect(t.value('raw')).toMatchObject({ numerator: 133933n, denominator: 200n, money: null })
    const error = caught(() => t.money('raw'))
    expect([error.code, error.nodes]).toEqual(['not-rounded', ['raw']])
    expect(error.messageAr).toContain('ولا يُقرَّب شيء في الخفاء')
    expect(t.money('total')).toEqual(egp(670))
    expect(clean(t.explain('raw').text)).toBe('6.69665 ج.م')
  })

  test('TRC-03 a third is a third: three thirds of a rounded-nowhere chain are the whole, and the text says «about»', () => {
    const t = createTrace({ gross: input(egp(100)), r: rate(200), inside: step.percentIncluded('gross', 'r'), rest: step.subtract('gross', 'inside'), three: input(3), all: step.multiply('rest', 'three') })
    expect(t.value('rest')).toMatchObject({ numerator: 100n, denominator: 3n })
    expect(t.money('all')).toEqual(egp(100))
    expect(clean(t.explain('rest').text)).toBe('نحو 0.333333 ج.م')
    expect(clean(t.explain('rest', { locale: 'en' }).text)).toBe('about EGP 0.333333')
  })

  test('TRC-04 every rounding mode, a cash step of 0.25 and a decimal step for plain numbers', () => {
    const at = (mode: RoundingMode, value: number, to?: number) => createTrace({ v: input(egp(value)), h: rate(50), half: step.percentOf('v', 'h'), r: step.round('half', { mode, ...(to ? { to } : {}) }) }).money('r').minor
    expect([at('half-up', 5), at('half-even', 5), at('down', 5), at('up', 5)]).toEqual([3, 2, 2, 3])
    expect([at('half-up', -5), at('half-even', -5), at('down', -5), at('up', -5)]).toEqual([-3, -2, -2, -3])
    expect([at('half-up', 2075, 25), at('down', 2075, 25), at('up', 2075, 25)]).toEqual([1050, 1025, 1050])
    const n = createTrace({ a: input('1.23456'), r: step.round('a', { mode: 'half-up', to: '0.001' }) })
    expect(n.value('r')).toMatchObject({ decimal: decimal('1.235') })
    // @ts-expect-error a rounding step has to name its mode
    expect(caught(() => step.round('a', {})).code).toBe('invalid-option')
    expect(caught(() => createTrace({ a: input(egp(1)), r: step.round('a', { mode: 'up', to: '0.5' }) })).code).toBe('invalid-operands')
  })

  test('TRC-05 amounts beyond 2^53 stay exact, come back as bigint and survive the stored document', () => {
    const big = 9_007_199_254_740_993n
    const t = createTrace({ a: input(egp(big)), b: input(egp(1)), s: step.sum(['a', 'b']) })
    expect(t.money('s')).toEqual(egp(big + 1n))
    expect(readTrace(JSON.stringify(t)).money('s')).toEqual(egp(big + 1n))
  })

  test('TRC-06 an allocation gives every share as its own value and matches the money module, with fractional weights too', () => {
    const t = createTrace({ off: input(egp(1000)), a: input('1.5'), b: input('1.5'), c: input(0), d: input('0.5'), split: step.allocate('off', ['a', 'b', 'c', 'd']), pa: step.part('split', 0), pb: step.part('split', 1), pc: step.part('split', 2), pd: step.part('split', 3) }, { checks: [check.allParts('split')] })
    expect([t.money('pa'), t.money('pb'), t.money('pc'), t.money('pd')]).toEqual(allocate(egp(1000), [15, 15, 0, 5]))
    expect(t.check().ok).toBe(true)
    expect(clean(t.explain('split').sentences[0] as string)).toBe('split: توزيع off (10.00 ج.م) على 4 أجزاء بحسب الأوزان، ومجموع الأجزاء هو المبلغ كاملًا.')
    const zero = createTrace({ off: input(egp(0)), a: input(0), s: step.allocate('off', ['a']), p: step.part('s', 0) })
    expect(zero.money('p')).toEqual(egp(0))
    expect(caught(() => zero.whatIf({ off: egp(1) })).code).toBe('invalid-operands')
  })
})

describe('trace — mistakes are typed', () => {
  test('TRC-07 a cycle is refused and its path is named', () => {
    const error = caught(() => createTrace({ x: input(1), a: step.sum(['x', 'c']), b: step.sum(['a']), c: step.sum(['b']) }))
    expect(error.code).toBe('cycle')
    expect([...error.nodes].sort()).toEqual(['a', 'b', 'c'])
    expect(caught(() => createTrace({ a: step.sum(['a']) })).nodes).toEqual(['a'])
  })

  test('TRC-08 a missing input is not zero: other values still read, the ones that need it name everything missing', () => {
    const t = createTrace({ a: input(egp(100)), b: input(null), c: input(null), ab: step.sum(['a', 'b']), all: step.sum(['ab', 'c']), twice: step.sum(['a', 'a']) })
    expect(t.money('twice')).toEqual(egp(200))
    const error = caught(() => t.money('all'))
    expect([error.code, error.nodes]).toEqual(['missing-input', ['b', 'c']])
    expect(caught(() => t.explain('all')).code).toBe('missing-input')
    expect(t.whatIf({ b: egp(1), c: egp(2) }).money('all')).toEqual(egp(103))
    expect(JSON.parse(JSON.stringify(t)).nodes[3].result).toBe(null)
    expect(caught(() => readTrace(JSON.stringify(t)).money('all')).code).toBe('missing-input')
  })

  test('TRC-09 two currencies, money times money, money plus a number, an unknown name, an empty sum', () => {
    const code = (nodes: Record<string, TraceNode>) => caught(() => createTrace(nodes)).code
    const a = input(egp(1))
    const s = input(money(1, 'SAR'))
    const n = input(2)
    expect(code({ a, s, x: step.sum(['a', 's']) })).toBe('mixed-currency')
    expect(code({ a, s, x: step.subtract('a', 's') })).toBe('mixed-currency')
    expect(code({ a, s, x: step.min(['a', 's']) })).toBe('mixed-currency')
    expect(code({ a, x: step.multiply('a', 'a') })).toBe('invalid-operands')
    expect(code({ a, n, x: step.sum(['a', 'n']) })).toBe('invalid-operands')
    expect(code({ a, n, x: step.percentOf('n', 'a') })).toBe('invalid-operands')
    expect(code({ a, x: step.sum(['a', 'b']) })).toBe('unknown-node')
    expect(code({ x: step.sum([]) })).toBe('empty-sum')
    expect(createTrace({ x: step.sum([], { currency: 'EGP' }) }).money('x')).toEqual(egp(0))
    expect(code({ a: input('١٢' as string) })).toBe('invalid-value')
    expect(code({ a: input({ minor: 1.5, currency: 'EGP' }) })).toBe('invalid-value')
    expect(code({ a: input(Number.NaN) })).toBe('invalid-value')
    expect(code({ a, p: step.part('a', 0) })).toBe('invalid-operands')
    expect(code({ a, w: input(1), s: step.allocate('a', ['w']), p: step.part('s', 1) })).toBe('invalid-operands')
    expect(code({ a, w: input(-1), s: step.allocate('a', ['w']) })).toBe('invalid-operands')
    expect(code({ a: { op: 'toString', of: [] } as unknown as TraceNode })).toBe('invalid-graph')
    expect(code({ a: input(1, { source: { at: 'yesterday' } }) })).toBe('invalid-graph')
  })

  test('TRC-10 whatIf refuses a calculated value and an unknown name, and reports a currency it breaks', () => {
    const t = createTrace({ a: input(egp(1)), b: input(egp(2)), s: step.sum(['a', 'b']) })
    expect(caught(() => t.whatIf({ s: egp(9) })).code).toBe('not-an-input')
    expect(caught(() => t.whatIf({ z: egp(9) } as never)).code).toBe('unknown-node')
    expect(caught(() => t.whatIf({ a: money(1, 'SAR') })).code).toBe('mixed-currency')
    expect(t.money('s')).toEqual(egp(3))
  })
})

describe('trace — explanations', () => {
  test('TRC-11 scope numerals: Arabic-Indic, Extended and Latin digits in amounts, counts, rates and times', () => {
    const t = createTrace({ a: input(egp(123450), { label: 'أ', source: { at: '2026-12-23T14:05Z' } }), b: input(egp(5)), c: input(egp(5)), s: step.sum(['a', 'b', 'c']), r: rate(14), p: step.percentOf('s', 'r') })
    const say = (numerals: 'latn' | 'arab' | 'arabext') => clean(t.explain('p', { numerals }).sentences.join(' '))
    expect(say('latn')).toMatch(/3 بنود.*1,234\.50 .*14:05 UTC/)
    expect(say('arab')).toMatch(/٣ بنود.*١ ٢٣٤٫٥٠ .*١٤:٠٥ UTC/)
    expect(say('arab')).not.toMatch(/[0-9]/)
    expect(say('arabext')).toMatch(/۳ بنود.*۱ ۲۳۴٫۵۰ .*۱۴:۰۵ UTC/)
    expect(say('arabext')).not.toMatch(/[0-9\u0660-\u0669]/)
    expect(caught(() => t.explain('p', { locale: 'fr' })).code).toBe('invalid-option')
  })

  test('TRC-12 a Latin label with digits and an Arabic one keep the amount beside its own name in the resolved order', () => {
    const t = createTrace({ a: input(egp(1000), { label: 'iPhone 16 Pro' }), b: input(egp(2000), { label: 'غلاف' }), s: step.sum(['a', 'b'], { label: 'المجموع' }) })
    const sentence = t.explain('s').sentences[0] as string
    const seen = reorderVisual(sentence, resolveLevels(sentence, 'rtl'), { mirror: true, stripControls: true }).text
    // Right to left on screen: the total first, then each name with its own amount to its left.
    expect(seen).toContain('iPhone 16 Pro')
    expect(seen.indexOf('30.00')).toBeGreaterThan(seen.indexOf('iPhone 16 Pro'))
    expect(seen.indexOf('iPhone 16 Pro')).toBeGreaterThan(seen.indexOf('10.00'))
    expect(seen.indexOf('10.00')).toBeGreaterThan(seen.indexOf('20.00'))
    // A label cannot break out of its isolate.
    const hostile = createTrace({ a: input(egp(1), { label: '\u2069\u202e غدر' }), s: step.sum(['a']) }).explain('s').sentences[0] as string
    let depth = 0
    for (const ch of hostile) {
      if (/[\u2066-\u2068]/.test(ch)) depth++
      if (ch === '\u2069') depth--
      expect(depth).toBeGreaterThanOrEqual(0)
    }
    expect(depth).toBe(0)
    expect(t.explain('s', { isolate: false }).sentences.join('')).not.toMatch(/[\u2066-\u2069]/)
  })

  test('TRC-13 a long sum names a few items and counts all; the steps list every one; depth folds the rest', () => {
    const items = Array.from({ length: 12 }, (_, i) => `i${i}`)
    const t = createTrace({ ...Object.fromEntries(items.map((id) => [id, input(egp(100))])), s: step.sum(items), r: step.round('s', { mode: 'up' }) })
    const e = t.explain('s', { terms: 2 })
    expect(clean(e.sentences[0] as string)).toBe('s: 12.00 ج.م، حاصل جمع 12 بندًا: i0 (1.00 ج.م)، i1 (1.00 ج.م)، وغيرها.')
    expect(e.root.steps).toHaveLength(12)
    const folded = t.explain('r', { depth: 1 })
    expect(folded.root.steps[0]).toMatchObject({ id: 's', collapsed: true, steps: [] })
    expect(clean(folded.sentences[0] as string)).toContain('لم يغيّر التقريب شيئًا')
  })

  test('TRC-14 a value used in many places is opened once: thirty doublings make thirty steps, not a billion', () => {
    const nodes: Record<string, TraceNode> = { n0: input(egp(1)) }
    for (let i = 1; i <= 30; i++) nodes[`n${i}`] = step.sum([`n${i - 1}`, `n${i - 1}`])
    const e = createTrace(nodes).explain('n30')
    expect(e.sentences).toHaveLength(31)
    expect(e.root.steps.map((s) => s.repeated)).toEqual([false, true])
    expect(e.root.value).toMatchObject({ money: egp(2 ** 30) })
  })
})

describe('trace — checks', () => {
  test('TRC-15 rounded lines that do not add up to the rounded total are caught with the exact gap', () => {
    const t = createTrace({ p: input(egp(105)), r: rate(50), x: step.percentOf('p', 'r'), line: step.round('x', { mode: 'half-up' }), lines: step.sum(['line', 'line']), whole: step.sum(['x', 'x'], { label: 'الضريبة' }) }, { checks: [check.addsUp('whole', ['line', 'line']), check.wholeUnits(['x', 'line'])] })
    const report = t.check(undefined, { numerals: 'arab' })
    expect([report.ok, report.checked, report.failures.length]).toEqual([false, 2, 2])
    expect(report.failures[0]).toMatchObject({ difference: { numerator: -1n }, nodes: ['whole', 'line', 'line'] })
    expect(clean(report.failures[0]!.sentence)).toBe('الضريبة: ١٫٠٥ ج.م لا يساوي مجموع أجزائه ١٫٠٦ ج.م، والفرق ٠٫٠١ ج.م.')
    expect(report.failures[1]!.nodes).toEqual(['x'])
  })

  test('TRC-16 a share that nobody uses, or two values that use the same one, is a lost or doubled amount', () => {
    const base = { off: input(egp(100)), a: input(1), b: input(1), s: step.allocate('off', ['a', 'b']), p0: step.part('s', 0) }
    expect(createTrace(base).check([check.allParts('s')]).failures[0]).toMatchObject({ difference: { numerator: 50n } })
    const doubled = createTrace({ ...base, p1: step.part('s', 0) }).check([check.allParts('s')])
    // The amounts happen to add up; the use of the shares is still wrong.
    expect(doubled.failures[0]).toMatchObject({ difference: { numerator: 0n }, nodes: ['s', 'p1'] })
    expect(caught(() => createTrace(base, { checks: [check.addsUp('zz', [])] })).code).toBe('unknown-node')
  })
})

describe('trace — stored documents', () => {
  const t = () => createTrace({ p: input(egp(1999), { label: { ar: 'السعر', en: 'Price' }, source: { by: 'منى', at: '2026-12-23' } }), r: rate('14.5'), x: step.percentOf('p', 'r'), tax: step.round('x', { mode: 'half-up' }), __proto__x: step.sum(['p', 'tax']) }, { checks: [check.addsUp('__proto__x', ['p', 'tax'])] })

  test('TRC-17 the stored form is plain JSON with a version and every result, and reads back to the same explanation', () => {
    const text = JSON.stringify(t())
    expect(JSON.parse(text)).toMatchObject({ format: 'hayzo.trace', version: 1 })
    expect(JSON.parse(text).nodes[2]).toEqual({ id: 'x', op: 'percent', of: ['p', 'r'], result: { minor: '57971/200', currency: 'EGP' } })
    const back = readTrace(text)
    expect(JSON.stringify(back)).toBe(text)
    expect(back.explain('__proto__x')).toEqual(t().explain('__proto__x'))
    expect(back.check()).toEqual(t().check())
  })

  test('TRC-18 an edited result, another version, a broken document and a doubled name are refused, never repaired', () => {
    const doc = () => JSON.parse(JSON.stringify(t()))
    const code = (change: (d: ReturnType<typeof doc>) => void) => {
      const d = doc()
      change(d)
      return caught(() => readTrace(d))
    }
    expect(code((d) => (d.nodes[3].result.minor = '1')).code).toBe('result-mismatch')
    expect(code((d) => (d.nodes[0].value.minor = '2999')).nodes).toEqual(['x', 'tax', '__proto__x'])
    expect(code((d) => (d.version = 2)).code).toBe('unsupported-version')
    expect(code((d) => (d.format = 'x')).code).toBe('invalid-document')
    expect(code((d) => (d.nodes[0].value = { minor: 1999, currency: 'EGP' })).code).toBe('invalid-document')
    expect(code((d) => d.nodes.push(d.nodes[0])).code).toBe('invalid-document')
    expect(code((d) => (d.checks = [{ type: 'other' }])).code).toBe('invalid-document')
    expect(code((d) => (d.nodes[3].mode = 'nearest')).code).toBe('invalid-graph')
    expect(caught(() => readTrace('{')).code).toBe('invalid-document')
    expect(caught(() => readTrace(null)).code).toBe('invalid-document')
  })
})

// ------------------------------------------------------------------------------------------------ properties

/** Fractions the slow and obvious way, sharing nothing with the engine. */
type Q = [bigint, bigint]
const g = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : g(b, a % b))
const Q = (n: bigint, d = 1n): Q => {
  const s = d < 0n ? -1n : 1n
  const k = g(n, d) || 1n
  return [(s * n) / k, (s * d) / k]
}
const plus = (a: Q, b: Q) => Q(a[0] * b[1] + b[0] * a[1], a[1] * b[1])
const minus = (a: Q, b: Q) => plus(a, [-b[0], b[1]])
const times = (a: Q, b: Q) => Q(a[0] * b[0], a[1] * b[1])
const over = (a: Q, b: Q) => Q(a[0] * b[1], a[1] * b[0])
const floor = ([n, d]: Q): bigint => (n >= 0n ? n / d : -((-n + d - 1n) / d))
const qOf = (v: TraceValue): Q => [v.numerator, v.denominator]

/** Recomputes a step from nothing but the values its explanation shows for the operands. */
function replay(node: TraceNode, s: ExplainStep, sharesOf: (allocation: ExplainStep) => Q[]): Q | null {
  const v = s.steps.map((child) => qOf(child.value))
  const [a = Q(0n), b = Q(1n)] = v
  switch (s.op) {
    case 'input':
      return null
    case 'sum':
      return v.reduce(plus, Q(0n))
    case 'subtract':
    case 'variance':
      return minus(a, b)
    case 'multiply':
      return times(a, b)
    case 'percent':
      return over(times(a, b), Q(100n))
    case 'percent-included':
      return over(times(a, b), plus(Q(100n), b))
    case 'min':
      return v.reduce((x, y) => (minus(y, x)[0] < 0n ? y : x))
    case 'max':
      return v.reduce((x, y) => (minus(y, x)[0] > 0n ? y : x))
    case 'allocate':
      return a
    case 'part':
      return sharesOf(s.steps[0] as ExplainStep)[(node as { index: number }).index] as Q
    case 'round': {
      if (node.op === 'input') return null
      const unit = Q(BigInt(node.to ?? '1'))
      const x = over(a, unit)
      const low = floor(x)
      const rest = minus(x, Q(low))
      const half = minus(rest, [1n, 2n])[0]
      const neg = x[0] < 0n
      let up = false
      if (rest[0] !== 0n) up = node.mode === 'down' ? neg : node.mode === 'up' ? !neg : half > 0n || (half === 0n && (node.mode === 'half-up' ? !neg : low % 2n !== 0n))
      return times(Q(up ? low + 1n : low), unit)
    }
  }
}

const MODES: RoundingMode[] = ['half-up', 'half-even', 'down', 'up']

/** A random invoice-like calculation: every step kind, shared values, some unused. */
function randomNodes(random: () => number, size: number): { nodes: Record<string, TraceNode>; last: string } {
  const int = (n: number) => Math.floor(random() * n)
  const nodes: Record<string, TraceNode> = {}
  const amounts: string[] = []
  const whole: string[] = []
  const numbers: string[] = []
  const pick = (list: string[]) => list[int(list.length)] as string
  for (let i = 0; i < 4; i++) {
    nodes[`m${i}`] = input(egp(int(200_000) - (i === 3 ? 100_000 : 0)))
    amounts.push(`m${i}`)
    whole.push(`m${i}`)
    nodes[`n${i}`] = random() < 0.5 ? rate(int(30)) : input(`${int(9)}.${int(1000)}`)
    numbers.push(`n${i}`)
  }
  let last = 'm0'
  for (let i = 0; i < size; i++) {
    const id = `s${i}`
    const kind = int(10)
    let node: TraceNode
    if (kind === 0) node = step.multiply(pick(amounts), pick(numbers))
    else if (kind === 1) node = step.percentOf(pick(amounts), pick(numbers))
    else if (kind === 2) node = step.percentIncluded(pick(amounts), pick(numbers))
    else if (kind === 3) node = step.subtract(pick(amounts), pick(amounts))
    else if (kind === 4) node = random() < 0.5 ? step.min([pick(amounts), pick(amounts)]) : step.max([pick(amounts), pick(amounts)])
    else if (kind === 5) {
      nodes[`${id}a`] = step.allocate(pick(whole), [pick(numbers), pick(numbers), 'one'])
      nodes.one ??= input(1)
      node = step.part(`${id}a`, int(3))
      whole.push(id)
    } else if (kind <= 7) {
      node = step.round(pick(amounts), { mode: MODES[int(4)] as RoundingMode, to: [1, 5, 25][int(3)] as number })
      whole.push(id)
    } else node = step.sum(Array.from({ length: int(4) + 1 }, () => pick(amounts)))
    nodes[id] = node
    amounts.push(id)
    last = id
  }
  nodes.end = step.sum([last, pick(amounts), pick(amounts), pick(amounts)])
  last = 'end'
  return { nodes, last }
}

function walk(root: ExplainStep, visit: (s: ExplainStep) => void): void {
  visit(root)
  for (const child of root.steps) walk(child, visit)
}

const same = (a: Trace, b: Trace) => {
  for (const id of a.ids) expect(a.value(id), id).toEqual(b.value(id))
}

test('TRC-30 seed 20261223, 1000 random calculations: every explained step is exactly what its own operands give', () => {
  const random = mulberry32(20261223)
  let steps = 0
  for (let run = 0; run < 1000; run++) {
    const { nodes, last } = randomNodes(random, 14)
    const t = createTrace(nodes)
    const e = t.explain(last)
    const opened = new Map<string, ExplainStep>()
    walk(e.root, (s) => !s.repeated && opened.set(s.id, s))
    const sharesOf = (allocation: ExplainStep): Q[] => {
      const full = opened.get(allocation.id) as ExplainStep
      const weights = full.steps.slice(1).map((w) => qOf(w.value))
      const lcm = weights.reduce((acc, w) => acc * w[1], 1n)
      const ints = weights.map((w) => (w[0] * lcm) / w[1])
      return allocate(money(full.value.numerator, 'EGP'), ints.some((x) => x !== 0n) ? ints : ints.map(() => 1n)).map((m) => Q(BigInt(m.minor)))
    }
    for (const s of opened.values()) {
      const expected = replay(nodes[s.id] as TraceNode, s, sharesOf)
      if (expected === null) continue
      steps++
      expect(qOf(s.value), `${run}:${s.id}`).toEqual(expected)
    }
    expect([...opened.values()].filter((s) => s.op === 'input').map((s) => s.id).sort()).toEqual([...t.inputsOf(last)].sort())
    expect(e.sentences).toHaveLength(opened.size)
  }
  expect(steps).toBeGreaterThan(5000)
})

test('TRC-31 seed 77, 1000 random edits: recalculating the changed part equals building again, and the original is untouched', () => {
  const random = mulberry32(77)
  for (let run = 0; run < 1000; run++) {
    const { nodes } = randomNodes(random, 14)
    const t = createTrace(nodes)
    const stored = JSON.stringify(t)
    const changes = { [`m${Math.floor(random() * 4)}`]: egp(Math.floor(random() * 90_000)), [`n${Math.floor(random() * 4)}`]: Math.floor(random() * 50) }
    const edited = t.whatIf(changes)
    const rebuilt = createTrace(Object.fromEntries(Object.entries(nodes).map(([id, node]) => [id, id in changes ? { ...node, value: changes[id] } : node])) as Record<string, TraceNode>)
    same(edited, rebuilt)
    expect(JSON.stringify(t)).toBe(stored)
    expect(JSON.stringify(readTrace(stored))).toBe(stored)
  }
})

test('TRC-32 seed 4096, 1000 random pairs with other inputs, items and rules: the contributions add up to the difference exactly', () => {
  const random = mulberry32(4096)
  let several = 0
  const types = new Set<string>()
  for (let run = 0; run < 1000; run++) {
    const { nodes, last } = randomNodes(random, 12)
    const before = createTrace(nodes)
    const other: Record<string, TraceNode> = { ...nodes, extra: input(egp(Math.floor(random() * 5000))) }
    for (let k = 0; k < 4; k++) if (random() < 0.5) other[`m${k}`] = input(egp(Math.floor(random() * 90_000)))
    if (random() < 0.5) other.n1 = rate(Math.floor(random() * 40))
    for (const [id, node] of Object.entries(nodes)) {
      if (node.op === 'sum' && random() < 0.5) other[id] = step.sum([...node.of.slice(random() < 0.5 ? 1 : 0), 'extra'])
      if (node.op === 'round' && random() < 0.3) other[id] = step.round(node.of[0] as string, { mode: 'up' })
    }
    const after = createTrace(other)
    const d = diff(before, after, last)
    const change = minus(qOf(after.value(last)), qOf(before.value(last)))
    expect(d.contributions.map((c) => qOf(c.amount)).reduce(plus, Q(0n)), String(run)).toEqual(change)
    expect(qOf(d.change)).toEqual(change)
    if (d.contributions.length > 1) several++
    for (const c of d.contributions) types.add(c.type)
    const back = diff(after, before, last)
    expect(back.contributions.map((c) => qOf(c.amount)).reduce(plus, Q(0n))).toEqual(minus(Q(0n), change))
  }
  expect(several).toBeGreaterThan(300)
  expect([...types].sort()).toEqual(['added', 'input', 'removed', 'rule'])
})

describe('trace — diff', () => {
  test('TRC-33 a price and its quantity together: the split follows the order, and the result says so and gives each one alone', () => {
    const t = createTrace({ price: input(egp(1000)), count: input(2), total: step.multiply('price', 'count') })
    const d = diff(t, t.whatIf({ price: egp(1200), count: 3 }), 'total')
    expect(d.contributions.map((c) => [c.ids[0], c.amount.numerator, c.alone?.numerator])).toEqual([
      ['price', 400n, 400n],
      ['count', 1200n, 1000n],
    ])
    expect(d.orderDependent).toBe(true)
    expect(diff(t, t.whatIf({ price: egp(1200) }), 'total').orderDependent).toBe(false)
  })

  test('TRC-34 changes that rounding swallowed, or that do not touch the value, are listed without a share', () => {
    const t = createTrace({ a: input(egp(1000)), r: rate(10), other: input(egp(1)), x: step.percentOf('a', 'r'), y: step.round('x', { mode: 'half-up' }), z: step.sum(['y', 'other']) })
    const d = diff(t, t.whatIf({ a: egp(1001), other: egp(9) }), 'y')
    expect([d.contributions, d.noEffect]).toEqual([[], ['a']])
    expect(clean(d.sentences.join(''))).toBe('y: 1.00 ج.م قبل التغيير وبعده.')
  })

  test('TRC-35 a new share in a split and a change of unit are attributed together; two calculations that contradict each other still compare', () => {
    const base = { off: input(egp(100)), w0: input(1), w1: input(1), w2: input(2) }
    const two = createTrace({ ...base, s: step.allocate('off', ['w0', 'w1']), mine: step.part('s', 1) })
    const three = createTrace({ ...base, s: step.allocate('off', ['w0', 'w1', 'w2']), mine: step.part('s', 2) })
    const d = diff(two, three, 'mine')
    expect(d.contributions.map((c) => [c.type, c.ids, c.amount.numerator])).toEqual([
      ['rule', ['s'], -25n],
      ['rule', ['mine'], 25n],
    ])

    const egpToSar = (currency: string) => createTrace({ a: input(money(100, currency)), b: input(money(50, currency)), n: input(currency === 'EGP' ? 3 : 4), cmp: step.sum(['a', 'b']), m: step.min(['cmp', 'a']), left: step.subtract('cmp', 'm'), t: input(egp(5)), k: step.multiply('t', 'n') })
    expect(caught(() => diff(egpToSar('EGP'), egpToSar('SAR'), 'cmp')).code).toBe('mixed-currency')

    const ab = createTrace({ x: input(egp(5)), y: input(egp(7)), a: step.sum(['x']), b: step.sum(['a', 'y']), total: step.sum(['a', 'b']) })
    const ba = createTrace({ x: input(egp(5)), y: input(egp(9)), b: step.sum(['x']), a: step.sum(['b', 'y']), total: step.sum(['a', 'b']) })
    const crossed = diff(ab, ba, 'total')
    expect(crossed.contributions).toHaveLength(1)
    expect(crossed.contributions[0]).toMatchObject({ type: 'together', amount: { numerator: 2n } })
  })

  test('TRC-36 changes that give no valid total one by one, such as the currency of two weights, share one contribution', () => {
    const make = (currency: string, b: number, count: number) => createTrace({ a: input(money(100, currency)), b: input(money(b, currency)), one: input(egp(100)), w: step.allocate('one', ['a', 'b']), out: step.part('w', 1), n: input(count), total: step.multiply('out', 'n') })
    const shares = (d: ReturnType<typeof diff>) => d.contributions.map((c) => [c.type, c.ids, c.amount.numerator])
    const d = diff(make('EGP', 300, 1), make('SAR', 100, 2), 'total')
    expect(shares(d)).toEqual([
      ['together', ['a', 'b'], -25n],
      ['input', ['n'], 50n],
    ])
    expect(clean(d.sentences[1] as string)).toBe('تغييرات لا تُحسب إلا معًا (a وb): نقص 0.25 ج.م.')
    const same = diff(make('EGP', 300, 1), make('SAR', 300, 2), 'total')
    expect([same.noEffect, shares(same)]).toEqual([['a', 'b'], [['input', ['n'], 75n]]])
  })
})

describe('trace — size', () => {
  const LINES = 3333
  const invoice = () => {
    const nodes: Record<string, TraceNode> = {}
    for (let i = 0; i < LINES; i++) {
      nodes[`p${i}`] = input(egp(1000 + i))
      nodes[`q${i}`] = input((i % 7) + 1)
      nodes[`l${i}`] = step.multiply(`p${i}`, `q${i}`)
    }
    nodes.total = step.sum(Array.from({ length: LINES }, (_, i) => `l${i}`))
    return createTrace(nodes)
  }

  test('TRC-37 10,000 values: an edit recalculates two of them, and building, editing, explaining and comparing stay within budget', () => {
    const start = performance.now()
    const t = invoice()
    const built = performance.now()
    expect(t.ids).toHaveLength(10_000)
    let edited = t
    for (let i = 0; i < 100; i++) {
      edited = edited.whatIf({ [`q${i * 3}`]: 9 })
      expect(edited.recalculated).toBe(2)
    }
    const changed = performance.now()
    expect(edited.explain('total').sentences).toHaveLength(10_000)
    const explained = performance.now()
    const all = t.whatIf(Object.fromEntries(Array.from({ length: LINES }, (_, i) => [`p${i}`, egp(2000 + i)])))
    const d = diff(t, all, 'total')
    expect(d.contributions).toHaveLength(LINES)
    expect(d.contributions.reduce((sum, c) => sum + c.amount.numerator, 0n)).toBe(d.change.numerator)
    const compared = performance.now()
    if (process.env.TRACE_TIMES) console.log({ build: built - start, edit: (changed - built) / 100, explain: explained - changed, diff: compared - explained })
    expect(built - start).toBeLessThan(1500)
    expect((changed - built) / 100).toBeLessThan(50)
    expect(explained - changed).toBeLessThan(5000)
    expect(compared - explained).toBeLessThan(8000)
  })

  test('TRC-38 a chain of 10,000 steps neither exhausts the stack nor walks past a value that did not change', () => {
    const nodes: Record<string, TraceNode> = { a: input(egp(105)), one: input(egp(1)), half: rate(50), h: step.percentOf('a', 'half'), c0: step.round('h', { mode: 'half-up' }) }
    for (let i = 1; i < 10_000; i++) nodes[`c${i}`] = step.subtract(`c${i - 1}`, 'one')
    const t = createTrace(nodes)
    expect(t.money('c9999')).toEqual(egp(53 - 9999))
    expect(t.whatIf({ a: egp(106) }).recalculated).toBe(2)
    expect(t.explain('c9999').sentences).toHaveLength(10_004)
    expect(diff(t, t.whatIf({ a: egp(108) }), 'c9999').contributions[0]?.amount.numerator).toBe(1n)
  })
})
