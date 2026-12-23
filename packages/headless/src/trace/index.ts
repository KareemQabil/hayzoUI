/**
 * @hayzo/headless/trace — amounts that can answer «why this amount?».
 *
 * Inputs with a source, derived values as named steps, exact arithmetic, and rounding only where a step says so.
 * See README.md.
 */
import { readDocument, verifyResults } from './document'
import { fromEntries, internalOf, type Trace } from './trace'

export { TraceError, type TraceErrorCode } from './errors'
export { check, input, rate, step, type RoundStepOptions } from './steps'
export { createTrace, type Trace, type TraceOptions } from './trace'
export { diff, type Contribution, type ContributionType, type TraceDiff } from './diff'
export { TRACE_FORMAT, TRACE_VERSION, type StoredNode, type StoredValue, type TraceDocument } from './document'
export type * from './types'

/**
 * Reads what `JSON.stringify(trace)` wrote, as text or as an object. Everything is calculated again and compared
 * with the stored results; a difference is `result-mismatch`, never a quiet correction.
 */
export function readTrace(stored: unknown): Trace {
  const { entries, checks, results } = readDocument(stored)
  const trace = fromEntries(entries, checks)
  verifyResults(internalOf(trace), results)
  return trace
}
