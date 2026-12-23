import type { Money, RoundingMode } from '@hayzo/arabic/money'
import type { Decimal, DecimalInput } from '@hayzo/arabic/number'

/** One text for both languages, or one per language. Default: the name of the value. */
export type TraceLabel = string | { readonly ar: string; readonly en: string }

/** Where an input came from. Everything is injected: the engine never reads a clock or a user. */
export interface TraceSource {
  /** The person or system that entered it: «منى», 'POS-3'. */
  readonly by?: string
  /** What it was taken from: «قائمة الأسعار», «العدّ اليدوي للدرج». */
  readonly from?: string
  /** When, as ISO 8601: '2026-12-23' or '2026-12-23T14:05+02:00'. Shown as written, never converted. */
  readonly at?: string
  /** A document or line identifier, shown left to right: 'INV-1042'. */
  readonly ref?: string
}

export interface StepMeta {
  readonly label?: TraceLabel
}
export interface InputMeta extends StepMeta {
  readonly source?: TraceSource
}

/** Money, an exact number, or null for «not known yet» (never zero). */
export type InputValue = Money | DecimalInput | null

export type StepOp = 'sum' | 'subtract' | 'multiply' | 'percent' | 'percent-included' | 'round' | 'allocate' | 'part' | 'min' | 'max' | 'variance'
export type NodeOp = 'input' | StepOp

export interface InputNode extends InputMeta {
  readonly op: 'input'
  readonly value: InputValue
  readonly unit?: 'percent'
}
export interface StepNode extends StepMeta {
  readonly op: StepOp
  /** Names of the values it uses, in order. */
  readonly of: readonly string[]
  /** `sum` only: the currency of an empty list. */
  readonly currency?: string
  /** `round` only. */
  readonly mode?: RoundingMode
  /** `round` only: the step to round to. Whole minor units for money, a plain decimal for a number. Default '1'. */
  readonly to?: string
  /** `part` only: which share of the allocation, from 0. */
  readonly index?: number
}
/** A plain, JSON-friendly description of one value. Build it with `input`, `rate` and `step.*`. */
export type TraceNode = InputNode | StepNode
export type TraceNodes = Readonly<Record<string, TraceNode>>

/** An exact value. The fraction is always complete; `money`/`decimal` are the convenient readings of it. */
export type TraceValue =
  | {
      readonly kind: 'money'
      readonly currency: string
      /** Minor units, as a reduced fraction. */
      readonly numerator: bigint
      readonly denominator: bigint
      /** Null while the value still has a fraction of a minor unit. */
      readonly money: Money | null
    }
  | {
      readonly kind: 'number'
      readonly numerator: bigint
      readonly denominator: bigint
      /** Null when no finite decimal equals it. */
      readonly decimal: Decimal | null
    }

export interface TraceTextOptions {
  /** 'ar' (default) or 'en'; 'ar-EG', 'ar-SA' and 'en-US' are accepted. */
  locale?: string
  /** Default 'latn'. The React binding passes the scope's. */
  numerals?: 'latn' | 'arab' | 'arabext'
  /** Calendar for `source.at`. Default 'gregory'. */
  calendar?: 'gregory' | 'islamic-umalqura'
  /** Default true: labels and values are wrapped in directional isolates. False only for sinks that cannot take them. */
  isolate?: boolean
  /** Your own reading of `source.at`. */
  formatTime?: (iso: string) => string
}

export interface ExplainOptions extends TraceTextOptions {
  /** How many levels below the result to open. Default: all of them. */
  depth?: number
  /** How many operands one sentence names before it says «and others». Default 5; the steps always list all. */
  terms?: number
}

export interface ExplainStep {
  readonly id: string
  readonly op: NodeOp
  readonly label: string
  readonly value: TraceValue
  /** The value as text, in the requested numerals. */
  readonly text: string
  /** One sentence: what this value is and how it came to be. */
  readonly sentence: string
  readonly source: TraceSource | null
  /** The operands, in the order the step uses them. */
  readonly steps: readonly ExplainStep[]
  /** This value was already opened earlier in the tree, so its steps are not repeated here. */
  readonly repeated: boolean
  /** `depth` stopped here although the value has steps. */
  readonly collapsed: boolean
}

export interface Explanation {
  readonly id: string
  readonly text: string
  readonly root: ExplainStep
  /** The sentences of the tree in reading order: the result first, then what it is made of. */
  readonly sentences: readonly string[]
}

export type TraceCheck =
  /** The parts add up to the total exactly. */
  | { readonly type: 'adds-up'; readonly total: string; readonly parts: readonly string[]; readonly label?: TraceLabel }
  /** Every share of the allocation is used exactly once and together they are the whole amount. */
  | { readonly type: 'all-parts'; readonly allocation: string; readonly label?: TraceLabel }
  /** The values are whole minor units: no fraction is left unrounded. */
  | { readonly type: 'whole-units'; readonly of: readonly string[]; readonly label?: TraceLabel }

export interface CheckFailure {
  readonly check: TraceCheck
  /** total − parts for 'adds-up', the unclaimed amount for 'all-parts', null for 'whole-units'. */
  readonly difference: TraceValue | null
  /** The values to look at. */
  readonly nodes: readonly string[]
  readonly sentence: string
}
export interface CheckReport {
  readonly ok: boolean
  readonly checked: number
  readonly failures: readonly CheckFailure[]
}

/** A new input value, or a value with the source of the change. */
export type InputChange = InputValue | { readonly value: InputValue; readonly source?: TraceSource }
