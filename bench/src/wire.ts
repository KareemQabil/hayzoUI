/**
 * Values between the sandbox and the judge. Plain JSON turns NaN into null and drops undefined, and null is a right
 * answer in several cases: a solution that returns NaN would pass them. So what JSON cannot say is written out.
 */
const KEY = '$bench'

export function encode(value: unknown, depth = 0): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : { [KEY]: String(value) }
  if (typeof value !== 'object') return { [KEY]: typeof value === 'bigint' ? `bigint ${value}` : typeof value }
  if (depth > 6) return { [KEY]: 'too deep' }
  if (Array.isArray(value)) return Array.from(value, (v) => encode(v, depth + 1))
  const name = Object.getPrototypeOf(value)?.constructor?.name
  if (name !== undefined && name !== 'Object') return { [KEY]: `object ${name}` }
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v, depth + 1)]))
}

/** Marked values come back as text no comparator accepts as null, a number or a list. */
export function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode)
  if (value === null || typeof value !== 'object') return value
  const record = value as Record<string, unknown>
  if (KEY in record) return { notJson: record[KEY] }
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, decode(v)]))
}
