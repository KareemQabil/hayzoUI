/**
 * The state of a grid and its saved form. The engine's TableState has no pinning (a pin is part of its column
 * definition), so the grid keeps the user's pins beside it and wraps the engine's versioned JSON.
 */
import { DEFAULT_TABLE_STATE, parseTableState, serializeTableState, type TableState } from '@hayzo/headless/table'

export type DataGridPin = 'start' | 'end' | null

/** `page` is carried for views shared with Table; the grid scrolls instead of paging, so it does not use it. */
export interface DataGridState extends TableState {
  /** Pins the user changed, by column key; `null` means unpinned on purpose. Other columns keep `column.pin`. */
  pins: Readonly<Record<string, DataGridPin>>
}

export const DEFAULT_DATA_GRID_STATE: DataGridState = Object.freeze({ ...DEFAULT_TABLE_STATE, pins: Object.freeze({}) })

/** The global search in a state, exactly as typed; null when there is none. */
export function searchOf(state: Pick<TableState, 'filters'>): string | null {
  const found = state.filters.find((filter) => filter.type === 'global')
  return found?.type === 'global' && found.query !== '' ? found.query : null
}

/** One line of JSON for local storage, a URL or a server. Equal views give equal text. */
export function serializeDataGridState(state: DataGridState): string {
  const pins = Object.fromEntries(Object.entries(state.pins).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
  return JSON.stringify({ ...(JSON.parse(serializeTableState(state)) as object), pins })
}

/** Reads a saved view. Anything malformed is `{ error }`, never a throw; a view saved by Table is accepted. */
export function parseDataGridState(json: string): DataGridState | { error: string } {
  const table = parseTableState(json)
  if ('error' in table) return table
  const pins = (JSON.parse(json) as { pins?: unknown }).pins ?? {}
  if (typeof pins !== 'object' || Array.isArray(pins) || !Object.values(pins).every((pin) => pin === null || pin === 'start' || pin === 'end')) return { error: 'Invalid pins.' }
  return { ...table, pins: pins as DataGridState['pins'] }
}
