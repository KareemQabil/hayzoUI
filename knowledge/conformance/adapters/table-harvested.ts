import type { NoAdapter } from '../types'

/**
 * table-harvested (16 cases, verified) — no adapter yet.
 *
 * Each case applies a table state (filters, sort) to `set.shared.rows` and expects the resulting row ids. The
 * function is the table model of @hayzo/headless, not @hayzo/arabic, and it needs column definitions; the fixture
 * describes the columns in prose (`shared.columns`) only. An adapter has to write those definitions down, which
 * is a decision for the table module's owner.
 */
export const adapter: NoAdapter = {
  kind: 'none',
  set: 'table-harvested',
  reason: 'no-adapter',
  detail: 'needs the table model of @hayzo/headless and column definitions, which the fixture gives only as prose',
}
