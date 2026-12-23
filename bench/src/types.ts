/** Shared shapes of the benchmark. Everything a case says about what is right stays in the parent process. */

export type CaseClass = 'core' | 'edge' | 'convention'
export type Condition = 'A' | 'B' | 'C'
export type Lang = 'ar' | 'en'

/**
 * Why an expected result is the right one. A scored case needs one of these two:
 * - `task-text`: `en` and `ar` are literal quotes from the two prompts of the task;
 * - `standard`: an id of `STANDARDS` in fairness.ts.
 */
export type Basis = { kind: 'task-text'; en: string; ar: string } | { kind: 'standard'; id: string; note?: string }

/** Where the input came from: `blind-spot:E1`, `fixture:amounts.json#AM-007`, or `new`. */
export type Source = string

/** What an answer is compared with. Always a rule about what is acceptable, never one library's exact string. */
export type Expect =
  /** Deep-equal to any of the values. `orThrow`: refusing by throwing is as good as returning null (ambiguous input only). */
  | { kind: 'any-of'; values: unknown[]; orThrow?: boolean }
  /** A list of records: these ids must be there, those must not. Order must follow the input. */
  | { kind: 'rows'; include: number[]; exclude: number[]; exact?: boolean }
  /** An amount for display: the exact value, the currency's own number of decimals, a recognisable currency. */
  | { kind: 'money'; minor: number; currency: CurrencyCode; grouped?: boolean }
  /** The number inside the output is drawn in reading order in a right-to-left line. */
  | { kind: 'money-drawn'; minor: number }
  /** A counted label: a number that must or may be written, and the accepted wordings after marks are removed. */
  | { kind: 'label'; count: number; wordings: string[]; number: 'required' | 'optional' }
  /** A label that writes an accusative ending: `text` with or without the tanween mark itself. */
  | { kind: 'label-ending'; count: number; endings: string[] }
  /** A date in words: day, any of the month spellings, year. */
  | { kind: 'date'; field: 'gregorian' | 'hijri'; day: number; months: string[]; year: number }
  /** A shortened text. `minKeep` stops an implementation that throws everything away from passing. */
  | { kind: 'cut'; text: string; max: number; minKeep: number }
  /** Facts reported by the React driver: each key equal to one of the listed values. */
  | { kind: 'facts'; facts: Record<string, unknown[]> }
  /** Markup whose text reads as `text` when controls are ignored. */
  | { kind: 'markup-text'; text: string }
  /** Markup in which each of these is drawn left to right, unbroken, in a right-to-left page. */
  | { kind: 'markup-drawn'; ltr: string[] }

export type CurrencyCode = 'EGP' | 'SAR' | 'KWD'

/** Steps for the React driver, run in jsdom in the sandbox. */
export type Step =
  | { do: 'render'; props: Record<string, unknown> }
  | { do: 'type'; text: string }
  | { do: 'clear' }
  | { do: 'blur' }

export interface BenchCase {
  id: string
  cls: CaseClass
  /** Name of the exported function, or of the component. */
  call: string
  /** Arguments (functions), or one props object (components rendered to markup). JSON only. */
  args?: unknown[]
  /** For interactive components. */
  steps?: Step[]
  /** Read the arguments again after the call; the result is then `{ result, argsAfter }`. */
  watchArgs?: boolean
  /** Time zone of the machine. Default Asia/Riyadh. */
  tz?: string
  expect: Expect
  basis: Basis | null
  sources: Source[]
  /** One sentence: what goes wrong without it. */
  why: string
}

export interface TaskRequest {
  en: string
  ar: string
}

export interface BenchTask {
  id: string
  title: { ar: string; en: string }
  file: 'solution.ts' | 'solution.tsx'
  /** How the sandbox runs it. */
  runtime: 'function' | 'markup' | 'interactive'
  /** The module signature, given in the prompt as it is. */
  signature: string
  request: TaskRequest
  cases: BenchCase[]
}

export interface RejectedCase {
  id: string
  task: string
  /** Arabic, for FAIRNESS.md. */
  what: string
  why: string
  /** `for`: leaving it out helps hayzo; `against`: leaving it out hurts hayzo; `none`. */
  favours: 'hayzo' | 'others' | 'nobody'
}

/** What the sandbox reports for one case. */
export type Outcome =
  | { status: 'returned'; value: unknown }
  | { status: 'threw'; error: string }
  | { status: 'timeout' }
  | { status: 'crashed'; error: string }
  | { status: 'not-run'; error: string }

export interface Verdict {
  pass: boolean
  /** Readable form of what was accepted. */
  expected: string
  /** Readable form of what came back. */
  actual: string
  reason?: string
}
