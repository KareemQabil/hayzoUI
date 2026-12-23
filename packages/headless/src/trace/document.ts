/** The stored form: plain JSON, versioned, with every result written beside the step that made it. */
import { decimal, isDecimal, toCanonical } from '@hayzo/arabic/number'
import { plain, type Internal } from './state'
import { TraceError, errors } from './errors'
import { ratioText } from './exact'
import { isMoneyLike } from './steps'
import type { InputNode, InputValue, StepNode, TraceCheck, TraceNode } from './types'

export const TRACE_FORMAT = 'hayzo.trace'
export const TRACE_VERSION = 1

/** Money keeps its minor units as text, so an amount beyond 2^53 survives JSON. */
export type StoredValue = { readonly minor: string; readonly currency: string } | { readonly number: string }

export type StoredNode = (Omit<InputNode, 'value'> & { readonly id: string; readonly value: StoredValue | null }) | (StepNode & { readonly id: string; readonly result: StoredValue | null })

export interface TraceDocument {
  readonly format: typeof TRACE_FORMAT
  readonly version: typeof TRACE_VERSION
  readonly nodes: readonly StoredNode[]
  readonly checks: readonly TraceCheck[]
}

function storeInput(value: InputValue): StoredValue | null {
  if (value === null) return null
  return isMoneyLike(value) ? { minor: String(value.minor), currency: value.currency } : { number: toCanonical(decimal(value)) }
}

function storeResult(state: Internal, i: number): StoredValue | null {
  if (state.cells[i] instanceof TraceError) return null
  const value = plain(state, i)
  return value.currency === null ? { number: ratioText(value) } : { minor: ratioText(value), currency: value.currency }
}

export function writeDocument(state: Internal): TraceDocument {
  return {
    format: TRACE_FORMAT,
    version: TRACE_VERSION,
    nodes: state.defs.map((def, i): StoredNode => {
      const id = state.graph.ids[i] as string
      return def.op === 'input' ? { id, ...def, value: storeInput(def.value) } : { id, ...def, result: storeResult(state, i) }
    }),
    checks: state.checks,
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)

function readValue(id: string, stored: unknown): InputValue {
  if (stored === null) return null
  if (isObject(stored)) {
    if (typeof stored.minor === 'string' && /^-?\d+$/.test(stored.minor) && typeof stored.currency === 'string') {
      const minor = BigInt(stored.minor)
      const small = Number(stored.minor)
      return { minor: Number.isSafeInteger(small) ? small : minor, currency: stored.currency }
    }
    if (typeof stored.number === 'string' && /^-?\d+(\.\d+)?$/.test(stored.number)) return decimal(stored.number)
  }
  throw errors.document(`the value of ${JSON.stringify(id)} is not an amount or a number.`, `قيمة ${JSON.stringify(id)} ليست مبلغًا ولا عددًا.`, [id])
}

export interface ReadDocument {
  readonly entries: readonly (readonly [string, TraceNode])[]
  readonly checks: readonly TraceCheck[]
  readonly results: ReadonlyMap<string, unknown>
}

const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string')

export function readDocument(source: unknown): ReadDocument {
  let json = source
  if (typeof source === 'string') {
    try {
      json = JSON.parse(source)
    } catch {
      throw errors.document('it is not JSON.', 'النص ليس JSON.')
    }
  }
  if (!isObject(json) || json.format !== TRACE_FORMAT) throw errors.document(`its format is not "${TRACE_FORMAT}".`, `الصيغة ليست "${TRACE_FORMAT}".`)
  if (json.version !== TRACE_VERSION) {
    throw new TraceError('unsupported-version', [], `This trace was stored as version ${JSON.stringify(json.version)}; this release reads version ${TRACE_VERSION}.`, 'Read it with the release that wrote it, or a later one.', `هذا الحساب محفوظ بالإصدار ${JSON.stringify(json.version)}، وهذه النسخة تقرأ الإصدار ${TRACE_VERSION}. يُقرأ بالنسخة التي كتبته أو بأحدث منها.`)
  }
  if (!Array.isArray(json.nodes)) throw errors.document('the list of values is missing.', 'قائمة القيم ناقصة.')
  const seen = new Set<string>()
  const results = new Map<string, unknown>()
  const entries = json.nodes.map((stored: unknown): [string, TraceNode] => {
    if (!isObject(stored) || typeof stored.id !== 'string') throw errors.document('a value has no name.', 'قيمة بلا اسم.')
    const { id, result, ...rest } = stored
    const name = id as string
    if (seen.has(name)) throw errors.document(`${JSON.stringify(name)} is defined twice.`, `القيمة ${JSON.stringify(name)} معرَّفة مرتين.`, [name])
    seen.add(name)
    if (rest.op === 'input') return [name, { ...rest, value: readValue(name, rest.value) } as unknown as TraceNode]
    results.set(name, result)
    return [name, rest as unknown as TraceNode]
  })
  const checks = json.checks ?? []
  const known = (rule: unknown) => isObject(rule) && ((rule.type === 'adds-up' && typeof rule.total === 'string' && isTextList(rule.parts)) || (rule.type === 'all-parts' && typeof rule.allocation === 'string') || (rule.type === 'whole-units' && isTextList(rule.of)))
  if (!Array.isArray(checks) || !checks.every(known)) throw errors.document('a check is not one of the known kinds.', 'أحد الفحوص غير معروف.')
  return { entries, checks: checks as TraceCheck[], results }
}

/** The recalculated results must be the stored ones: a difference means the document or the engine changed. */
export function verifyResults(state: Internal, results: ReadonlyMap<string, unknown>): void {
  const wrong = state.graph.ids.filter((id, i) => {
    if (!results.has(id)) return false
    const stored = results.get(id)
    const now = storeResult(state, i)
    if (now === null || stored === null || !isObject(stored)) return now !== stored
    return 'minor' in now ? stored.minor !== now.minor || stored.currency !== now.currency : stored.number !== now.number
  })
  if (wrong.length === 0) return
  const list = wrong.map((id) => JSON.stringify(id))
  throw new TraceError('result-mismatch', wrong, `The stored result of ${list.join(', ')} is not what its steps give.`, 'Do not trust the stored number: the document was edited, or it was written by a different version.', `الناتج المحفوظ لـ ${list.join('، ')} لا يطابق ما تعطيه خطواته. لا يُعتمد الرقم المحفوظ: عُدِّل المستند أو كتبته نسخة أخرى.`)
}
