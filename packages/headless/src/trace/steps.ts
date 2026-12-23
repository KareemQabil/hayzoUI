import { ROUNDING_MODES, type Money, type RoundingMode } from '@hayzo/arabic/money'
import { decimal, isDecimal, toCanonical, type DecimalInput } from '@hayzo/arabic/number'
import { errors } from './errors'
import type { InputMeta, InputNode, InputValue, StepMeta, StepNode, TraceCheck, TraceLabel } from './types'

export const isMoneyLike = (value: unknown): value is Money => value !== null && typeof value === 'object' && 'minor' in value && 'currency' in value

/** A value somebody entered: `input(money(12000, 'EGP'), { label: 'السعر', source: { by: 'منى' } })`. */
export function input(value: InputValue, meta: InputMeta = {}): InputNode {
  return { op: 'input', value, ...meta }
}

/** A percentage somebody entered: `rate(14)` is 14%. Which rate applies is always the caller's knowledge. */
export function rate(value: DecimalInput | null, meta: InputMeta = {}): InputNode {
  return { op: 'input', value, unit: 'percent', ...meta }
}

export interface RoundStepOptions extends StepMeta {
  /** 'half-up' (ties away from zero), 'half-even', 'down' (toward zero) or 'up'. There is no default on purpose. */
  mode: RoundingMode
  /** Round to a multiple of this: minor units for money (25 is a quarter pound), a decimal for numbers ('0.001'). Default 1. */
  to?: DecimalInput
}

/** The derived values. Each one names what it uses; nothing here computes. */
export const step = {
  /** a + b + c … */
  sum: (of: readonly string[], meta: StepMeta & { currency?: string } = {}): StepNode => ({ op: 'sum', of: [...of], ...meta }),
  /** a − b */
  subtract: (a: string, b: string, meta: StepMeta = {}): StepNode => ({ op: 'subtract', of: [a, b], ...meta }),
  /** price × quantity: exact, not rounded. */
  multiply: (a: string, b: string, meta: StepMeta = {}): StepNode => ({ op: 'multiply', of: [a, b], ...meta }),
  /** rate% of the amount: exact, not rounded. */
  percentOf: (amount: string, percentage: string, meta: StepMeta = {}): StepNode => ({ op: 'percent', of: [amount, percentage], ...meta }),
  /** The part already inside an inclusive amount: amount × rate ÷ (100 + rate). Exact, not rounded. */
  percentIncluded: (amount: string, percentage: string, meta: StepMeta = {}): StepNode => ({ op: 'percent-included', of: [amount, percentage], ...meta }),
  /** The only step that drops a fraction. */
  round: (of: string, options: RoundStepOptions): StepNode => {
    const { mode, to, ...meta } = options ?? ({} as RoundStepOptions)
    if (!ROUNDING_MODES.includes(mode)) {
      throw errors.option(`step.round(): mode is ${JSON.stringify(mode) ?? 'missing'}.`, `Name one of ${ROUNDING_MODES.join(', ')}: a reader has to be able to see which rule was used.`, `step.round(): طريقة التقريب ${JSON.stringify(mode) ?? 'ناقصة'}. تُسمَّى واحدة من ${ROUNDING_MODES.join('، ')} ليرى القارئ القاعدة المستعملة.`)
    }
    return { op: 'round', of: [of], mode, ...(to === undefined ? {} : { to: toCanonical(decimal(to)) }), ...meta }
  },
  /** Splits a whole amount by weights without losing a minor unit. Read the shares with `step.part`. */
  allocate: (amount: string, weights: readonly string[], meta: StepMeta = {}): StepNode => ({ op: 'allocate', of: [amount, ...weights], ...meta }),
  /** One share of an allocation, from 0, in the order of its weights. */
  part: (allocation: string, index: number, meta: StepMeta = {}): StepNode => ({ op: 'part', of: [allocation], index, ...meta }),
  /** The smallest (a discount never larger than the bill). */
  min: (of: readonly string[], meta: StepMeta = {}): StepNode => ({ op: 'min', of: [...of], ...meta }),
  /** The largest (a minimum charge). */
  max: (of: readonly string[], meta: StepMeta = {}): StepNode => ({ op: 'max', of: [...of], ...meta }),
  /** counted − expected, explained as a shortage or an excess. */
  variance: (counted: string, expected: string, meta: StepMeta = {}): StepNode => ({ op: 'variance', of: [counted, expected], ...meta }),
}

/** Statements that must hold. They are stored with the trace and run by `trace.check()`. */
export const check = {
  addsUp: (total: string, parts: readonly string[], label?: TraceLabel): TraceCheck => ({ type: 'adds-up', total, parts: [...parts], ...(label === undefined ? {} : { label }) }),
  allParts: (allocation: string, label?: TraceLabel): TraceCheck => ({ type: 'all-parts', allocation, ...(label === undefined ? {} : { label }) }),
  wholeUnits: (of: readonly string[], label?: TraceLabel): TraceCheck => ({ type: 'whole-units', of: [...of], ...(label === undefined ? {} : { label }) }),
}

export const isInputValue = (value: unknown): value is InputValue =>
  value === null || typeof value === 'number' || typeof value === 'bigint' || typeof value === 'string' || isDecimal(value) || isMoneyLike(value)
