/**
 * useDataGrid — a grid over thousands of rows for any markup: the model, the window that is in the DOM, one Tab stop
 * with arrow keys, selection, column layout and export. DataGrid is a thin shell over it.
 *
 *   const grid = useDataGrid({ label: 'الفواتير', rows, columns })
 *   <input {...grid.getSearchInputProps()} />
 *   <div {...grid.getScrollProps()}><table {...grid.getGridProps()}>…</table></div>
 *
 * Filtering, sorting, grouping and totals are @hayzo/headless/table; windowing is /virtual; keys are /keyboard;
 * ranges are /selection. This file connects them to the DOM and adds no second copy of any of them.
 *
 * Works inside an ExperienceScope (language, direction, digits, calendar, currency come from it) and without one.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type ComponentPropsWithRef, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type Ref, type RefCallback, type UIEvent } from 'react'
import { flushSync } from 'react-dom'
import { stripBidiControls, type DisplayNumerals } from '@hayzo/arabic'
import type { CalendarId } from '@hayzo/arabic/date'
import { formatNumber } from '@hayzo/arabic/number'
import { createCollection, type Collection } from '@hayzo/headless/collection'
import { gridKeyAction, keyInputFromEvent, type GridPos } from '@hayzo/headless/keyboard'
import { selectionReducer, type SelectionAction } from '@hayzo/headless/selection'
import { createTableModel, DEFAULT_TABLE_STATE, type TableColumn, type TableRow } from '@hayzo/headless/table'
import { createSizeCache, denormalizeScrollLeft, normalizeScrollLeft, scrollToIndex } from '@hayzo/headless/virtual'
import { displayNumerals, isArabicLocale, pickLabels } from '../../internal/locale'
import { mergeProps, mergeRefs } from '../../internal/props'
import { useControllableState } from '../../platform/controllable'
import { useExperience, type ExperienceValue } from '../../platform/experience'
import { useSearchField } from '../search-field/use-search-field'
import { engineColumn, formatCell, isNumericColumn, numericWidth, readCell, totalCell, type DataGridColumn, type DataGridFormat, type DataGridText } from './columns'
import { dataGridToCsv, dataGridToTsv, downloadDataGridFile, type DataGridExportOptions } from './export'
import { DATA_GRID_LABELS, type DataGridLabels } from './labels'
import { sizeCache, slotsOf, visibleWindow, type DataGridSlot } from './layout'
import { DEFAULT_DATA_GRID_STATE, searchOf, type DataGridPin, type DataGridState } from './view'

export type DataGridChangeReason = 'search' | 'sort' | 'group' | 'expand' | 'resize' | 'reorder' | 'visibility' | 'pin' | 'reset'
export type DataGridSelectionReason = 'toggle' | 'range' | 'all' | 'clear'
export type DataGridSelectionMode = 'none' | 'single' | 'multiple'

export interface UseDataGridOptions<R> {
  /** Accessible name of the grid. */
  label: string
  rows: readonly R[]
  /** Keep the array, or at least its accessors, outside the component: a new accessor means a new sort. */
  columns: readonly DataGridColumn<R>[]
  /** Default: `row.id`, then `row.key`, then the position in `rows`. */
  rowKey?: (row: R) => string
  state?: DataGridState
  defaultState?: Partial<DataGridState>
  onStateChange?: (state: DataGridState, details: { reason: DataGridChangeReason }) => void
  /** Default `none`. */
  selectionMode?: DataGridSelectionMode
  selectedKeys?: readonly string[]
  defaultSelectedKeys?: readonly string[]
  onSelectionChange?: (keys: readonly string[], details: { reason: DataGridSelectionReason }) => void
  /** Rows that cannot be selected, by hand or by "select all". */
  rowDisabled?: (row: R) => boolean
  /** Enter or a double click on a row. */
  onRowAction?: (row: R) => void
  /** The totals row. Default: shown when a column has `aggregate`. */
  footer?: boolean
  loading?: boolean
  /** Rows the grid is tall before it scrolls, or `fill` to take the height of its container. Default 12. */
  visibleRows?: number | 'fill'
  /** Most rows a printout holds. Default 2000. */
  printRows?: number
  /** Defaults for copying and for the CSV file. */
  exportOptions?: DataGridExportOptions
  /** Width before the first measurement, and where there is no layout (tests, server). Default 960. */
  initialWidth?: number
  labels?: Partial<DataGridLabels>
  id?: string
  locale?: string
  direction?: 'rtl' | 'ltr'
  numerals?: DisplayNumerals
  calendar?: CalendarId
  /** Currency of money columns that do not name one. */
  currency?: string
}

/** One column as it is laid out now. */
export interface DataGridVisibleColumn<R> {
  readonly kind: 'column'
  readonly key: string
  readonly column: DataGridColumn<R>
  /** 1-based, counting the selection column. */
  readonly ariaIndex: number
  readonly width: number
  readonly pin: DataGridPin
  /** Distance from its own pinned edge, selection column included. Logical. */
  readonly offset: number
  /** The last column pinned to the start, or the first pinned to the end. */
  readonly pinEdge: boolean
}
export interface DataGridGap {
  readonly kind: 'gap'
  readonly key: string
  readonly size: number
}
export type DataGridColumnSlot<R> = DataGridVisibleColumn<R> | DataGridGap
export interface DataGridRowItem<R> {
  readonly kind: 'row'
  readonly key: string
  /** 0-based position among the visible rows. */
  readonly index: number
  readonly item: TableRow<R>
}
export type DataGridRowSlot<R> = DataGridRowItem<R> | DataGridGap

/** Which column a cell prop-getter is about: a laid-out column, or the selection column. */
type CellColumn<R> = DataGridVisibleColumn<R> | 'select'
type Area = 'header' | 'body' | 'footer'
interface Active {
  area: Area
  /** Row key while `area` is body. */
  key: string | null
  /** Last known body index, for when that row is filtered away. */
  index: number
  /** Column key, or SELECT. */
  column: string | null
}

const SELECT = '\u0000select'
/** Fits the 44px touch target of the POS context with its border. */
export const DATA_GRID_SELECT_WIDTH = 48
const DEFAULT_ROW_HEIGHT = 40
/** A container that forgot to bound its height must not put 100,000 rows in the DOM. */
const MAX_VIEWPORT_ROWS = 200
const ROW_OVERSCAN = 6
const COLUMN_OVERSCAN = 2
const RESIZE_STEP = 16
const NO_KEYS: readonly string[] = []
const ALL_FIELDS: readonly never[] = []
const SHOWN_ONLY = ['cell', 'header', 'rowHeader'] as const

/** `useExperience` throws outside a scope, after its only hook has run, so the hook order never changes. */
function useScopeOrNull(): ExperienceValue | null {
  try {
    return useExperience()
  } catch {
    return null
  }
}

/** Equal lists, sets or records, one level deep: a change that changes nothing is not reported. */
function sameEntries(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((entry) => b.has(entry))
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || a instanceof Set || b instanceof Set) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}

const warned = new Set<string>()
function warnOnce(message: string): void {
  if (warned.has(message)) return
  warned.add(message)
  console.warn(message)
}

/** The same columns written inline again are the same columns: no re-sort when a parent re-renders. `ignore`: fields that do not count. */
function useStableColumns<R>(columns: readonly DataGridColumn<R>[], ignore: readonly (keyof DataGridColumn<R>)[]): readonly DataGridColumn<R>[] {
  const [kept, setKept] = useState(columns)
  if (kept === columns) return kept
  const same = kept.length === columns.length && kept.every((a, i) => {
    const b = columns[i]!
    const keys = Object.keys(a) as (keyof DataGridColumn<R>)[]
    return keys.length === Object.keys(b).length && keys.every((key) => ignore.includes(key) || Object.is(a[key], b[key]))
  })
  if (same) return kept
  setKept(columns)
  return columns
}

export function useDataGrid<R>(options: UseDataGridOptions<R>) {
  const { label, rows, selectionMode = 'none', rowDisabled, loading = false, visibleRows = 12, printRows = 2000, initialWidth = 960 } = options

  // ── Where it is ────────────────────────────────────────────────────────────────────────────────────────────────
  const scope = useScopeOrNull()
  const locale = options.locale ?? scope?.locale ?? 'ar-EG'
  const direction = options.direction ?? scope?.direction ?? (isArabicLocale(locale) ? 'rtl' : 'ltr')
  const numerals = options.numerals ?? (scope ? displayNumerals(scope) : /^ar[-_](eg|sa)$/i.test(locale) ? 'arab' : 'latn')
  const calendar = options.calendar ?? (scope?.calendar === 'islamic-umalqura' ? 'islamic-umalqura' : 'gregory')
  const currency = options.currency ?? scope?.defaultCurrency ?? (scope === null && /^ar-EG$/i.test(locale) ? 'EGP' : undefined)
  const format = useMemo<DataGridFormat>(() => ({ locale, numerals, calendar, currency }), [locale, numerals, calendar, currency])
  const text: DataGridLabels = { ...pickLabels(locale, DATA_GRID_LABELS), ...options.labels }
  const generatedId = useId()
  const id = options.id ?? generatedId
  const count = (n: number) => formatNumber(n, { numerals })

  // ── What it holds ──────────────────────────────────────────────────────────────────────────────────────────────
  const columns = useStableColumns(options.columns, ALL_FIELDS)
  /** For the model: a new `cell` function changes what is drawn, never the rows. */
  const dataColumns = useStableColumns(columns, SHOWN_ONLY)
  const [initialState] = useState<DataGridState>(() => ({ ...DEFAULT_DATA_GRID_STATE, ...options.defaultState }))
  const [state, setState] = useControllableState<DataGridState, { reason: DataGridChangeReason }>(options.state, initialState, options.onStateChange)
  const [selected, setSelected] = useControllableState<readonly string[], { reason: DataGridSelectionReason }>(options.selectedKeys, options.defaultSelectedKeys ?? NO_KEYS, options.onSelectionChange)
  const selectedSet = useMemo(() => new Set(selected), [selected])

  const rowKeyRef = useRef(options.rowKey)
  rowKeyRef.current = options.rowKey
  const hasRowKey = options.rowKey !== undefined
  const keyOf = useMemo<(row: R) => string>(() => {
    if (hasRowKey) return (row) => rowKeyRef.current!(row)
    const first = rows[0] as Record<string, unknown> | undefined
    for (const field of ['id', 'key']) {
      const value = first?.[field]
      if (typeof value === 'string' || typeof value === 'number') return (row) => String((row as Record<string, unknown>)[field])
    }
    const position = new Map(rows.map((row, index) => [row, index] as const))
    return (row) => `#${position.get(row)}`
  }, [rows, hasRowKey])
  if (selectionMode !== 'none' && !hasRowKey && rows.length > 0 && keyOf(rows[0]!) === '#0') {
    warnOnce('[hz] DataGrid: rows have no `id` or `key`, so a row is identified by its position and a selection moves to another row when the data changes. Pass rowKey={(row) => …}.')
  }

  const pinOf = (column: DataGridColumn<R>): DataGridPin => (state.pins[column.key] !== undefined ? state.pins[column.key]! : (column.pin ?? null))

  const { sort, filters, groupBy, expanded, hidden, columnOrder, columnWidths, pins } = state
  const buildRows = useCallback(
    (by: readonly string[]) => {
      // A phone number pasted with its direction marks matches no digits in the engine. The state keeps what was typed.
      const asked = filters.map((filter) => (filter.type === 'global' ? { ...filter, query: stripBidiControls(filter.query).text } : filter))
      return createTableModel<R>({ rows, rowKey: keyOf, columns: dataColumns.map((column) => engineColumn(column, { hidden: hidden.has(column.key) })), state: { ...DEFAULT_TABLE_STATE, sort, filters: asked, groupBy: by, expanded }, locale, availableWidth: 0 })
    },
    [rows, keyOf, dataColumns, hidden, sort, filters, expanded, locale],
  )
  const model = useMemo(() => buildRows(groupBy), [buildRows, groupBy])
  const grouped = model.rows.length > 0 && model.rows[0]!.group !== undefined
  const items = model.rows
  /** Every row the filters let through, whether or not its group is open. */
  const scopeRows = useMemo(() => (grouped && selectionMode === 'multiple' ? buildRows([]).rows : items), [grouped, selectionMode, buildRows, items])
  const filteredItems = () => (grouped ? (selectionMode === 'multiple' ? scopeRows : buildRows([]).rows) : items)

  const numbers = useMemo(() => new Map(dataColumns.filter(isNumericColumn).map((column) => [column.key, numericWidth(column, rows, format)] as const)), [dataColumns, rows, format])

  const numberWidths = useMemo(() => {
    const out = new Map(numbers)
    for (const column of dataColumns) {
      const total = model.aggregates[column.key]
      const known = out.get(column.key)
      if (!known || total === undefined || total === null) continue
      const as = totalCell(column, total)
      out.set(column.key, { digits: Math.max(known.digits, formatCell(as.column, as.value, format).text.length), negative: known.negative || total < 0 })
    }
    return out
  }, [numbers, dataColumns, model.aggregates, format])

  // ── What was measured ──────────────────────────────────────────────────────────────────────────────────────────
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const gridRef = useRef<HTMLTableElement | null>(null)
  const [metrics, setMetrics] = useState({ width: 0, height: 0, row: 0, head: 0, foot: 0 })
  const [scroll, setScroll] = useState({ top: 0, left: 0 })
  const [printing, setPrinting] = useState(false)
  const rowHeight = metrics.row || DEFAULT_ROW_HEIGHT
  const headHeight = metrics.head || rowHeight
  const hasFooter = (options.footer ?? columns.some((column) => column.aggregate !== undefined)) && items.length > 0
  const footHeight = hasFooter ? metrics.foot || rowHeight : 0
  const width = metrics.width || initialWidth
  const fallbackRows = visibleRows === 'fill' ? 12 : visibleRows
  const rowsViewport = metrics.height ? Math.max(rowHeight, Math.min(metrics.height - headHeight - footHeight, MAX_VIEWPORT_ROWS * rowHeight)) : fallbackRows * rowHeight

  const measure = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const heightOf = (selector: string) => el.querySelector(selector)?.getBoundingClientRect().height ?? 0
    setMetrics((old) => {
      const next = { width: el.clientWidth, height: el.clientHeight, row: heightOf('tbody > tr[aria-rowindex]') || old.row, head: heightOf('thead'), foot: heightOf('tfoot') }
      return (Object.keys(next) as (keyof typeof next)[]).every((key) => next[key] === old[key]) ? old : next
    })
  }, [])
  const hasRows = items.length > 0
  useLayoutEffect(() => {
    if (!printing) measure()
  }, [measure, hasRows, hasFooter, printing])
  useEffect(() => {
    const el = scrollRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => measure())
    observer.observe(el)
    const head = el.querySelector('thead')
    if (head) observer.observe(head)
    return () => observer.disconnect()
  }, [measure])

  // A virtual list prints as the few rows on screen. Just before the browser lays the page out, all of them go in.
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true))
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])

  // ── Columns ────────────────────────────────────────────────────────────────────────────────────────────────────
  const selectWidth = selectionMode === 'none' ? 0 : DATA_GRID_SELECT_WIDTH
  const available = Math.max(0, width - selectWidth)
  const layout = useMemo(() => {
    const byKey = new Map(columns.map((column) => [column.key, column] as const))
    const defs = columns.map((column) => engineColumn(column, { pin: pins[column.key] !== undefined ? pins[column.key] : column.pin, scale: rowHeight / DEFAULT_ROW_HEIGHT, resized: columnWidths[column.key] !== undefined }))
    const laid: readonly TableColumn<R>[] = createTableModel<R>({ rows: [], rowKey: String, columns: defs, state: { ...DEFAULT_TABLE_STATE, columnOrder, columnWidths, hidden }, locale, availableWidth: available }).columns
    const widthOf = (pin: DataGridPin) => laid.reduce((sum, c) => (c.pin === pin ? sum + c.width : sum), 0)
    // On a narrow screen pinned columns would leave no room for the others to scroll in: they stay first and last.
    const sticky = selectWidth + widthOf('start') + widthOf('end') <= width * 0.6
    const visible = laid.map((c, index): DataGridVisibleColumn<R> => {
      const pin = sticky ? c.pin : null
      return {
        kind: 'column',
        key: c.def.key,
        column: byKey.get(c.def.key)!,
        ariaIndex: index + 1 + (selectWidth ? 1 : 0),
        width: c.width,
        pin,
        offset: c.offset + (pin === 'start' ? selectWidth : 0),
        pinEdge: pin !== null && (pin === 'start' ? laid[index + 1]?.pin !== 'start' : laid[index - 1]?.pin !== 'end'),
      }
    })
    const start = visible.filter((c) => c.pin === 'start')
    const middle = visible.filter((c) => c.pin === null)
    const end = visible.filter((c) => c.pin === 'end')
    const sum = (list: readonly DataGridVisibleColumn<R>[]) => list.reduce((total, c) => total + c.width, 0)
    const total = selectWidth + sum(visible)
    const fixed = (sticky ? selectWidth : 0) + sum(start) + sum(end)
    return { visible, start, middle, end, sticky, sizes: sizeCache(middle.map((c) => c.width)), total: Math.max(total, width), filler: Math.max(0, width - total), viewport: Math.max(0, width - fixed), lead: sticky ? 0 : selectWidth }
  }, [columns, pins, columnOrder, columnWidths, hidden, locale, available, width, selectWidth, rowHeight])

  /** Every column in its order, hidden ones too: what `columnOrder` has to say to be complete. */
  const fullOrder = useMemo(() => {
    const known = new Set(columns.map((column) => column.key))
    return [...new Set([...columnOrder.filter((key) => known.has(key)), ...known])]
  }, [columns, columnOrder])

  // ── The one Tab stop ───────────────────────────────────────────────────────────────────────────────────────────
  const [active, setActive] = useState<Active>({ area: 'header', key: null, index: 0, column: null })
  const columnKeys = useMemo(() => [...(selectWidth ? [SELECT] : []), ...layout.visible.map((c) => c.key)], [layout, selectWidth])
  const activeColumn = active.column !== null && columnKeys.includes(active.column) ? active.column : (columnKeys[0] ?? null)
  const activeIndex = useMemo(() => {
    if (active.area !== 'body') return -1
    if (items[active.index]?.key === active.key) return active.index
    const found = items.findIndex((row) => row.key === active.key)
    return found >= 0 ? found : Math.min(active.index, items.length - 1)
  }, [active, items])
  /** Where focus really is: a row or footer that is gone hands over to what is left. */
  const area: Area = active.area === 'body' && activeIndex < 0 ? 'header' : active.area === 'footer' && !hasFooter ? 'header' : active.area
  const gridRows = items.length + 1 + (hasFooter ? 1 : 0)
  const position: GridPos = { row: area === 'header' ? 0 : area === 'footer' ? gridRows - 1 : activeIndex + 1, col: Math.max(0, activeColumn === null ? 0 : columnKeys.indexOf(activeColumn)) }

  // ── What is in the DOM ─────────────────────────────────────────────────────────────────────────────────────────
  const rowSizes = useMemo(() => createSizeCache(items.length, rowHeight), [items.length, rowHeight])
  const rowWindow = printing ? { start: 0, end: Math.min(items.length, printRows) } : visibleWindow(rowSizes, items.length, rowsViewport, scroll.top, ROW_OVERSCAN)
  const columnWindow = printing ? { start: 0, end: layout.middle.length } : visibleWindow(layout.sizes, layout.middle.length, layout.viewport, Math.max(0, scroll.left - layout.lead), COLUMN_OVERSCAN)
  const keepRow = printing || area !== 'body' || (activeIndex >= rowWindow.start && activeIndex < rowWindow.end) ? -1 : activeIndex
  const middleIndex = layout.middle.findIndex((c) => c.key === activeColumn)
  const keepColumn = printing || (middleIndex >= columnWindow.start && middleIndex < columnWindow.end) ? -1 : middleIndex
  const rowSlots = useMemo<readonly DataGridRowSlot<R>[]>(
    () => slotsOf(rowSizes, printing ? rowWindow.end : items.length, rowWindow, keepRow).map((slot) => (slot.kind === 'gap' ? slot : { kind: 'row', key: items[slot.index]!.key, index: slot.index, item: items[slot.index]! })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rowSizes, items, rowWindow.start, rowWindow.end, keepRow, printing],
  )
  const columnSlots = useMemo<readonly DataGridColumnSlot<R>[]>(
    () => [...layout.start, ...slotsOf(layout.sizes, layout.middle.length, columnWindow, keepColumn, printing ? 0 : layout.filler).map((slot: DataGridSlot): DataGridColumnSlot<R> => (slot.kind === 'gap' ? slot : layout.middle[slot.index]!)), ...layout.end],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout, columnWindow.start, columnWindow.end, keepColumn, printing],
  )

  // ── Handlers read the latest render, so a memoized row never acts on an old one ────────────────────────────────
  const [status, setStatus] = useState('')
  // Said before a reload, it would be said again when the reload ends.
  if (loading && status !== '') setStatus('')
  const [request, setRequest] = useState(0)
  /** Renders again after a change was asked for: a controlling parent may refuse it, and then `now` must forget it. */
  const [, settle] = useState(0)
  const [drop, setDrop] = useState<{ column: string; side: 'before' | 'after' } | null>(null)
  const pending = useRef(false)
  const hasFocus = useRef(false)
  const anchor = useRef<string | null>(null)
  const suppressClick = useRef(false)
  const session = useRef<(() => void) | null>(null)
  useEffect(() => () => session.current?.(), [])
  const latest = { width, state, items, scopeRows, layout, scroll, position, columnKeys, rowSizes, rowsViewport, selected, selectedSet, text, count, direction, fullOrder, rowDisabled, selectionMode, numerals, gridRows, hasFooter, filteredItems, options, columns, format, keyOf, initialState, activeColumn, area, activeIndex, pinOf }
  const now = useRef(latest)
  now.current = latest

  const [actions] = useState(() => {
    const update = (patch: Partial<DataGridState>, reason: DataGridChangeReason) => {
      if ((Object.keys(patch) as (keyof DataGridState)[]).every((field) => sameEntries(now.current.state[field], patch[field]))) return
      const next = { ...now.current.state, ...patch }
      now.current.state = next // two changes in one event build on each other
      setState(next, { reason })
      settle((n) => n + 1)
    }
    const headerOf = (key: string) => now.current.columns.find((column) => column.key === key)?.header ?? key

    // ── Focus ──
    const cellAt = ({ row, col }: GridPos): HTMLElement | null => {
      const line = gridRef.current?.querySelector(`tr[aria-rowindex="${row + 1}"]`)
      return (line?.querySelector<HTMLElement>(`:scope > [aria-colindex="${col + 1}"]`) ?? line?.querySelector<HTMLElement>(':scope > [data-group-cell]')) ?? null
    }
    const targetIn = (cell: HTMLElement | null) => cell?.querySelector<HTMLElement>('[data-cell-focus]') ?? cell
    const placeAt = ({ row, col }: GridPos): Active => {
      const { items: list, gridRows: total, hasFooter: foot, columnKeys: keys } = now.current
      const column = keys[col] ?? null
      if (row === 0) return { area: 'header', key: null, index: 0, column }
      if (foot && row === total - 1) return { area: 'footer', key: null, index: 0, column }
      return { area: 'body', key: list[row - 1]?.key ?? null, index: row - 1, column }
    }
    /** Moves the Tab stop, brings it into view and focuses it once it is rendered. */
    const moveTo = (to: GridPos) => {
      const { layout: l, rowSizes: sizes, rowsViewport: viewport, scroll: from, items: list, columnKeys: keys } = now.current
      const el = scrollRef.current
      let { top, left } = el ? { top: el.scrollTop, left: normalizeScrollLeft(el.scrollLeft, { dir: now.current.direction, max: Math.max(0, l.total - now.current.width) }) } : from
      if (to.row > 0 && to.row <= list.length) top = scrollToIndex({ index: to.row - 1, align: 'nearest', viewport, scroll: top, sizes })
      const index = l.middle.findIndex((c) => c.key === keys[to.col])
      if (index >= 0) {
        const reached = scrollToIndex({ index, align: 'nearest', viewport: Math.max(0, l.viewport - l.lead), scroll: Math.max(0, left - l.lead), sizes: l.sizes })
        left = index === 0 ? 0 : reached + (reached > 0 ? l.lead : 0)
      } else if (l.lead > 0 && keys[to.col] === SELECT) left = 0 // not pinned here, so it scrolls away with the rest
      pending.current = true
      setActive(placeAt(to))
      setScroll({ top, left })
      setRequest((n) => n + 1)
    }

    /** For a control outside the grid that is about to disappear: the page must not get its focus. */
    const focusGrid = () => targetIn(cellAt(now.current.position))?.focus({ preventScroll: true })

    // ── Selection ──
    let cached: { rows: unknown; disabled: unknown; collection: Collection<null> } | null = null
    const collectionOf = (list: readonly TableRow<R>[]) => {
      const { rowDisabled: disabled } = now.current
      if (!cached || cached.rows !== list || cached.disabled !== disabled) {
        cached = { rows: list, disabled, collection: createCollection(list.filter((row) => !row.group).map((row) => ({ key: row.key, value: null, textValue: '', disabled: disabled?.(row.row) ?? false }))) }
      }
      return cached.collection
    }
    /**
     * What an action cannot reach it does not change: a selected row that the filter hides, that sits in a closed
     * group or that is disabled stays selected.
     */
    const select = (action: SelectionAction, list: readonly TableRow<R>[], reason: DataGridSelectionReason) => {
      const { selected: keys, selectionMode: mode } = now.current
      if (mode === 'none') return
      const collection = collectionOf(list)
      const reachable = (key: string) => collection.get(key)?.disabled === false
      const before = new Set(keys.filter(reachable))
      const after = selectionReducer({ selected: before, anchor: anchor.current }, action, { mode, collection })
      anchor.current = after.anchor
      const result = after.selected as ReadonlySet<string>
      if (result.size === before.size && [...result].every((key) => before.has(key))) return
      const next = mode === 'single' ? [...result] : [...keys.filter((key) => !reachable(key)), ...result]
      now.current.selected = next
      setSelected(next, { reason })
      settle((n) => n + 1)
      if (reason === 'all' || reason === 'clear') setStatus(now.current.text.selected(next.length, now.current.numerals))
    }
    const toggleRow = (key: string, extend = false) => select(extend && now.current.selectionMode === 'multiple' ? { type: 'extendTo', key } : { type: 'toggle', key }, now.current.items, extend ? 'range' : 'toggle')
    const selectAll = () => select({ type: 'selectAll' }, now.current.scopeRows, 'all')
    const clearSelection = () => {
      anchor.current = null
      if (now.current.selected.length === 0) return
      now.current.selected = NO_KEYS
      setSelected(NO_KEYS, { reason: 'clear' })
      settle((n) => n + 1)
      setStatus(now.current.text.selected(0, now.current.numerals))
    }

    // ── Rows ──
    const setSearch = (query: string | null) => {
      if ((query || null) === searchOf(now.current.state)) return
      const rest = now.current.state.filters.filter((filter) => filter.type !== 'global')
      update({ filters: query === null || query === '' ? rest : [...rest, { type: 'global', query }] }, 'search')
    }
    const toggleSort = (key: string, additive = false) => {
      const { sort: list } = now.current.state
      const found = list.find((s) => s.column === key)
      const dir = !found ? 'asc' : found.dir === 'asc' ? 'desc' : null
      // A column that is already part of a multi-column sort keeps its rank while it changes direction.
      const next = additive ? (found ? list.flatMap((s) => (s.column !== key ? [s] : dir ? [{ column: key, dir } as const] : [])) : [...list, { column: key, dir: 'asc' as const }]) : dir ? [{ column: key, dir } as const] : []
      update({ sort: next }, 'sort')
      const { text: t } = now.current
      setStatus((dir === 'asc' ? t.sortAscending : dir === 'desc' ? t.sortDescending : t.sortNone)(headerOf(key)))
    }
    const setGrouped = (key: string, on: boolean) => update({ groupBy: on ? [...now.current.state.groupBy.filter((k) => k !== key), key] : now.current.state.groupBy.filter((k) => k !== key) }, 'group')
    const toggleGroup = (key: string) => {
      const next = new Set(now.current.state.expanded)
      if (!next.delete(key)) next.add(key)
      update({ expanded: next }, 'expand')
    }

    // ── Columns ──
    /** Fixes every column at its present width first, so the neighbours of a resized one do not move under the pointer. */
    const resizeColumn = (key: string, size: number | null) => {
      const { layout: l, columns: all, state: s } = now.current
      if (size === null) {
        const { [key]: _gone, ...others } = s.columnWidths
        return update({ columnWidths: others }, 'resize')
      }
      const column = all.find((c) => c.key === key)
      if (!column) return
      const next = Math.round(Math.min(column.maxWidth ?? Infinity, Math.max(column.minWidth ?? 48, size)))
      update({ columnWidths: { ...s.columnWidths, ...Object.fromEntries(l.visible.map((c) => [c.key, Math.round(c.width)])), [key]: next } }, 'resize')
      return next
    }
    const announceWidth = (key: string, size: number) => setStatus(now.current.text.resized(headerOf(key), now.current.count(size)))
    /** The width that shows the longest of the rendered values in full. */
    const fitColumn = (key: string) => {
      let widest = 0
      for (const cell of gridRef.current?.querySelectorAll<HTMLElement>('[data-column]') ?? []) {
        if (cell.dataset.column !== key) continue
        const style = getComputedStyle(cell)
        const inside = [...cell.querySelectorAll<HTMLElement>('[data-fit]')].reduce((sum, part) => sum + part.scrollWidth, 0)
        const extra = cell.tagName === 'TH' && cell.dataset.slot === 'header-cell' ? 28 : 0
        if (inside > 0) widest = Math.max(widest, inside + extra + parseFloat(style.paddingInlineStart) + parseFloat(style.paddingInlineEnd) + 2)
      }
      const size = resizeColumn(key, widest > 0 ? widest : null)
      if (size !== undefined) announceWidth(key, size)
    }
    const setHidden = (key: string, hide: boolean) => {
      const next = new Set(now.current.state.hidden)
      if (hide) {
        if (now.current.layout.visible.length <= 1) return // a grid with no columns has no way back
        next.add(key)
      } else next.delete(key)
      update({ hidden: next }, 'visibility')
    }
    const setPin = (key: string, pin: DataGridPin) => update({ pins: { ...now.current.state.pins, [key]: pin } }, 'pin')
    /** By the pin itself, not by what sticks: on a narrow screen nothing sticks, and pinned columns still come first and last. */
    const zoneOf = (key: string) => {
      const { layout: l, pinOf: pin } = now.current
      const own = l.visible.find((c) => c.key === key)
      return own ? l.visible.filter((c) => pin(c.column) === pin(own.column)) : []
    }
    const moveColumn = (key: string, target: string, side: 'before' | 'after') => {
      if (key === target) return
      const order = now.current.fullOrder.filter((k) => k !== key)
      order.splice(order.indexOf(target) + (side === 'after' ? 1 : 0), 0, key)
      if (order.every((k, i) => k === now.current.fullOrder[i])) return
      update({ columnOrder: order }, 'reorder')
      const { text: t, count: n, layout: l } = now.current
      const seen = l.visible.map((c) => c.key).filter((k) => k !== key)
      setStatus(t.moved(headerOf(key), n(seen.indexOf(target) + (side === 'after' ? 2 : 1)), n(l.visible.length)))
    }
    const moveColumnBy = (key: string, step: 1 | -1) => {
      const zone = zoneOf(key)
      const target = zone[zone.findIndex((c) => c.key === key) + step]
      if (target) moveColumn(key, target.key, step === 1 ? 'after' : 'before')
    }
    const resetColumns = () => {
      const { columnOrder: order, columnWidths: widths, hidden: hide, pins: pinned } = now.current.initialState
      update({ columnOrder: order, columnWidths: widths, hidden: hide, pins: pinned }, 'reset')
    }

    // ── Pointer: one session at a time, ended by release, cancel or Escape ──
    const track = (move: (event: globalThis.PointerEvent) => void, finish: (cancelled: boolean) => void) => {
      session.current?.()
      const end = (cancelled: boolean) => {
        session.current = null
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('keydown', key, true)
        finish(cancelled)
      }
      const up = () => end(false)
      const cancel = () => end(true)
      const key = (event: globalThis.KeyboardEvent) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        end(true)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', cancel)
      window.addEventListener('keydown', key, true)
      session.current = cancel
    }
    const startResize = (event: PointerEvent<HTMLElement>, key: string) => {
      if (event.button !== 0) return
      event.preventDefault() // no text selection, and focus stays where it was
      event.stopPropagation()
      const column = now.current.layout.visible.find((c) => c.key === key)
      if (!column) return
      // The handle is on the edge that moves: the inline end, or the inline start of a column pinned to the end.
      const grows = (now.current.direction === 'rtl' ? -1 : 1) * (column.pin === 'end' ? -1 : 1)
      const from = event.clientX
      const before = now.current.state.columnWidths
      let size = column.width
      track(
        (e) => void (size = resizeColumn(key, column.width + (e.clientX - from) * grows) ?? size),
        (cancelled) => (cancelled ? update({ columnWidths: before }, 'resize') : announceWidth(key, size)),
      )
    }
    const startReorder = (event: PointerEvent<HTMLElement>, key: string) => {
      suppressClick.current = false
      // A finger on the header scrolls the grid; touch users move columns from the Columns menu.
      if (event.button !== 0 || event.pointerType === 'touch') return
      const from = event.clientX
      let target: { column: string; side: 'before' | 'after' } | null = null
      let dragging = false
      track(
        (e) => {
          if (!dragging && Math.abs(e.clientX - from) < 6) return
          dragging = true
          target = null
          const zone = new Set(zoneOf(key).map((c) => c.key))
          for (const cell of gridRef.current?.querySelectorAll<HTMLElement>('thead [data-column]') ?? []) {
            const box = cell.getBoundingClientRect()
            const over = cell.dataset.column!
            if (!zone.has(over) || over === key || e.clientX < box.left || e.clientX > box.right) continue
            const firstHalf = e.clientX < box.left + box.width / 2
            target = { column: over, side: firstHalf === (now.current.direction === 'ltr') ? 'before' : 'after' }
          }
          setDrop(target)
        },
        (cancelled) => {
          // The click that follows this release is part of the drag; the next one is not.
          suppressClick.current = dragging
          setTimeout(() => void (suppressClick.current = false), 0)
          setDrop(null)
          if (!cancelled && target) moveColumn(key, target.column, target.side)
        },
      )
    }

    // ── Export ──
    const source = (list: readonly R[]) => {
      const { layout: l, format: f, text: t } = now.current
      return { rows: list, columns: l.visible.map((c) => c.column), format: f, yes: t.yes, no: t.no }
    }
    const rowsFor = (which: 'all' | 'selected'): R[] => {
      const list = now.current.filteredItems()
      if (which === 'all') return list.map((row) => row.row)
      const wanted = new Set(now.current.selected)
      const shown = list.filter((row) => wanted.delete(row.key)).map((row) => row.row)
      // Selected, then filtered out of sight: still selected, so still exported.
      return wanted.size === 0 ? shown : [...shown, ...now.current.options.rows.filter((row) => wanted.has(now.current.keyOf(row)))]
    }
    const toCsv = ({ rows: which = 'all', ...rest }: DataGridExportOptions & { rows?: 'all' | 'selected' } = {}) => dataGridToCsv(source(rowsFor(which)), { ...now.current.options.exportOptions, ...rest })
    const toTsv = ({ rows: which = 'selected', ...rest }: DataGridExportOptions & { rows?: 'all' | 'selected' } = {}) => dataGridToTsv(source(rowsFor(which)), { ...now.current.options.exportOptions, ...rest })
    const downloadCsv = ({ fileName, ...rest }: DataGridExportOptions & { rows?: 'all' | 'selected'; fileName?: string } = {}) => downloadDataGridFile(fileName ?? now.current.options.label, toCsv({ bom: now.current.options.exportOptions?.bom ?? true, ...rest }))
    const copySelection = async () => {
      const { text: t, selected: keys, numerals: digits } = now.current
      try {
        await navigator.clipboard.writeText(toTsv({ bom: false }))
        setStatus(t.copied(keys.length, digits))
      } catch {
        setStatus(t.copyFailed)
      }
    }

    // ── Events of the grid element ──
    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
      if (event.defaultPrevented) return
      const { position: at, columnKeys: keys, items: list, layout: l, selectionMode: mode, direction: dir, gridRows: total, rowSizes: sizes } = now.current
      const from = event.target as HTMLElement
      const cell = from.closest<HTMLElement>('[aria-colindex]')
      if (!cell || !event.currentTarget.contains(cell)) return
      if (from !== targetIn(cell)) {
        // Inside something the page put in a cell: its keys are its own. Escape comes back to the grid.
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        targetIn(cell)?.focus()
        return
      }
      const input = keyInputFromEvent(event)
      const chord = Boolean(input.ctrl || input.meta)
      const key = keys[at.col]
      const row = at.row > 0 ? list[at.row - 1] : undefined

      // Ctrl+A by its place on the keyboard when the layout is not Latin: under an Arabic layout the key is «ش».
      if (chord && !input.alt && !input.shift && mode === 'multiple' && (/^[a-z]$/i.test(event.key) ? event.key.toLowerCase() === 'a' : event.code === 'KeyA')) {
        event.preventDefault()
        return selectAll()
      }
      if (at.row === 0 && key !== undefined && key !== SELECT) {
        if (input.shift && !input.alt && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
          event.preventDefault()
          const later = (event.key === 'ArrowRight') === (dir === 'ltr')
          if (chord) return moveColumnBy(key, later ? 1 : -1)
          const size = resizeColumn(key, (l.visible.find((c) => c.key === key)?.width ?? 0) + (later ? RESIZE_STEP : -RESIZE_STEP))
          if (size !== undefined) announceWidth(key, size)
          return
        }
        if (event.key === 'Enter' && input.shift) {
          event.preventDefault()
          if (now.current.columns.find((c) => c.key === key)?.sortable !== false) toggleSort(key, true)
          return
        }
      }
      if (row && !row.group && key !== SELECT && !chord && !input.alt) {
        if (event.key === ' ' && mode !== 'none') {
          event.preventDefault()
          return toggleRow(row.key, input.shift)
        }
        if (event.key === 'Enter' || event.key === 'F2') {
          const inner = cell.querySelector<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]')
          if (inner) {
            event.preventDefault()
            inner.focus()
          } else if (event.key === 'Enter' && now.current.options.onRowAction) {
            event.preventDefault()
            now.current.options.onRowAction(row.row)
          }
          return
        }
      }
      const page = Math.max(1, Math.floor(now.current.rowsViewport / (sizes.total() / Math.max(1, list.length) || 1)) - 1)
      const to = gridKeyAction(input, { dir, rows: total, cols: keys.length, pos: at, pageSize: page })
      if (!to) return
      event.preventDefault()
      if (input.shift && mode === 'multiple' && row && !row.group && to.row !== at.row) {
        const reached = list[to.row - 1]
        if (anchor.current === null) select({ type: 'extendTo', key: row.key }, list, 'range')
        if (reached && !reached.group) select({ type: 'extendTo', key: reached.key }, list, 'range')
      }
      moveTo(to)
    }
    const onFocus = (event: FocusEvent<HTMLElement>) => {
      hasFocus.current = true
      const cell = (event.target as HTMLElement).closest<HTMLElement>('[aria-colindex]')
      const line = cell?.closest<HTMLElement>('tr[aria-rowindex]')
      if (!cell || !line) return
      const { position: at } = now.current
      const row = Number(line.getAttribute('aria-rowindex')) - 1
      // A group row is one cell across every column: moving through it keeps the column you came from.
      const col = cell.hasAttribute('data-group-cell') ? at.col : Number(cell.getAttribute('aria-colindex')) - 1
      if (row !== at.row || col !== at.col || now.current.activeColumn === null) setActive(placeAt({ row, col }))
    }
    const onBlur = (event: FocusEvent<HTMLElement>) => {
      if (event.relatedTarget || document.hasFocus()) hasFocus.current = event.currentTarget.contains(event.relatedTarget)
    }
    const onCopy = (event: ClipboardEvent<HTMLElement>) => {
      const from = event.target as HTMLElement
      if (from.closest('input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable]') || document.getSelection()?.isCollapsed === false) return
      const { selected: keys, layout: l, position: at, columnKeys, items: list, text: t, numerals: digits } = now.current
      const row = at.row > 0 ? list[at.row - 1] : undefined
      const column = l.visible.find((c) => c.key === columnKeys[at.col])
      if (keys.length > 0) event.clipboardData.setData('text/plain', toTsv({ bom: false }))
      else if (row && !row.group && column) event.clipboardData.setData('text/plain', dataGridToTsv({ ...source([row.row]), columns: [column.column] }, { ...now.current.options.exportOptions, bom: false }))
      else return
      event.preventDefault()
      setStatus(keys.length > 0 ? t.copied(keys.length, digits) : t.cellCopied)
    }
    const onDoubleClick = (event: MouseEvent<HTMLElement>) => {
      const line = (event.target as HTMLElement).closest<HTMLElement>('tbody > tr[aria-rowindex]')
      if ((event.target as HTMLElement).closest('a, button, input, select, textarea, label')) return
      const row = line ? now.current.items[Number(line.getAttribute('aria-rowindex')) - 2] : undefined
      if (row && !row.group) now.current.options.onRowAction?.(row.row)
    }
    return { moveTo, cellAt, targetIn, focusGrid, toggleRow, selectAll, clearSelection, setSearch, toggleSort, setGrouped, toggleGroup, resizeColumn, fitColumn, setHidden, setPin, moveColumn, moveColumnBy, resetColumns, startResize, startReorder, toCsv, toTsv, downloadCsv, copySelection, onKeyDown, onFocus, onBlur, onCopy, onDoubleClick, select }
  })

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!pending.current || !el) return
    pending.current = false
    el.scrollTop = now.current.scroll.top
    el.scrollLeft = denormalizeScrollLeft(now.current.scroll.left, { dir: direction, max: Math.max(0, layout.total - width) })
    actions.targetIn(actions.cellAt(now.current.position))?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])
  // The browser pulls the scroll back when the content gets shorter, and what it shows then is the window already in the
  // DOM, so onScroll has nothing to do. Remember the offset all the same, or the rows are wrong once the list is long again.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || printing) return
    const top = Math.max(0, el.scrollTop)
    const left = normalizeScrollLeft(el.scrollLeft, { dir: direction, max: Math.max(0, layout.total - width) })
    setScroll((old) => (old.top === top && old.left === left ? old : { top, left }))
  }, [items.length, rowHeight, layout.total, width, direction, printing])
  // The focused row was filtered, sorted or taken away: focus goes to the cell that is now the Tab stop, not to the page.
  useLayoutEffect(() => {
    if (hasFocus.current && document.activeElement === document.body) actions.targetIn(actions.cellAt(now.current.position))?.focus({ preventScroll: true })
  })

  const onScroll = (event: UIEvent<HTMLElement>) => {
    const el = event.currentTarget
    if (event.target !== el || printing) return
    const top = Math.max(0, el.scrollTop)
    const left = normalizeScrollLeft(el.scrollLeft, { dir: direction, max: Math.max(0, layout.total - width) })
    const nextRows = visibleWindow(rowSizes, items.length, rowsViewport, top, ROW_OVERSCAN)
    const nextColumns = visibleWindow(layout.sizes, layout.middle.length, layout.viewport, Math.max(0, left - layout.lead), COLUMN_OVERSCAN)
    if (nextRows.start === rowWindow.start && nextRows.end === rowWindow.end && nextColumns.start === columnWindow.start && nextColumns.end === columnWindow.end) return
    // In the same frame as the scroll, or a fast one shows an empty band first.
    flushSync(() => setScroll({ top, left }))
  }

  // ── Search ─────────────────────────────────────────────────────────────────────────────────────────────────────
  const query = searchOf(state)
  const [typed, setTyped] = useState({ query, value: query, asked: query })
  // A search applied from outside (a saved view, a cleared filter) shows in the field; our own never rewrites the typing.
  if (typed.query !== query) setTyped({ query, value: query === typed.asked ? typed.value : query, asked: query })
  const searchField = {
    value: typed.value,
    onValueChange: (value: string | null) => setTyped((old) => ({ ...old, value })),
    onSearch: (value: string | null) => {
      setTyped((old) => ({ ...old, asked: value }))
      actions.setSearch(value)
    },
    resultCount: query === null ? null : model.filteredRows,
  }
  const search = useSearchField({ ...searchField, locale, numerals })

  // ── Selection summary ──────────────────────────────────────────────────────────────────────────────────────────
  const allSelected = useMemo<boolean | 'mixed'>(() => {
    if (selectionMode !== 'multiple' || selectedSet.size === 0) return false
    let eligible = 0
    let chosen = 0
    for (const row of scopeRows) {
      if (row.group || rowDisabled?.(row.row)) continue
      eligible++
      if (selectedSet.has(row.key)) chosen++
    }
    return chosen === 0 ? false : chosen === eligible ? true : 'mixed'
  }, [selectionMode, selectedSet, scopeRows, rowDisabled])

  const nameColumn = useMemo(() => {
    const seen = layout.visible.map((c) => c.column)
    return seen.find((c) => c.rowHeader) ?? seen.find((c) => c.type === undefined || c.type === 'text') ?? seen.find((c) => c.type === 'code') ?? null
  }, [layout])

  const [refs] = useState(() => new Map<string, { theirs: unknown; merged: unknown }>())
  /** One ref callback per element for as long as the caller's ref is the same, so theirs is not re-run every render. */
  const joined = <T,>(slot: string, own: Ref<T>, theirs: Ref<T> | undefined): RefCallback<T> => {
    const known = refs.get(slot)
    if (known && known.theirs === theirs) return known.merged as RefCallback<T>
    const merged = mergeRefs<T>(own, theirs)
    refs.set(slot, { theirs, merged })
    return merged
  }

  // ── Prop getters ───────────────────────────────────────────────────────────────────────────────────────────────
  const stop = (here: boolean): 0 | -1 => (here ? 0 : -1)
  const isActive = (where: Area, column: string, index = -1) => area === where && activeColumn === column && (where !== 'body' || index === activeIndex)
  const place = (column: CellColumn<R>): { 'data-pin': 'start' | 'end' | undefined; 'data-pin-edge': '' | undefined; style: CSSProperties | undefined } => {
    if (column === 'select') return layout.sticky ? { 'data-pin': 'start', 'data-pin-edge': layout.start.length === 0 ? '' : undefined, style: { insetInlineStart: 0 } } : { 'data-pin': undefined, 'data-pin-edge': undefined, style: undefined }
    return { 'data-pin': column.pin ?? undefined, 'data-pin-edge': column.pinEdge ? '' : undefined, style: column.pin === 'start' ? { insetInlineStart: column.offset } : column.pin === 'end' ? { insetInlineEnd: column.offset } : undefined }
  }
  const cellBase = (column: CellColumn<R>) => ({ 'aria-colindex': column === 'select' ? 1 : column.ariaIndex, 'data-column': column === 'select' ? undefined : column.key, 'data-numeric': column !== 'select' && isNumericColumn(column.column) ? ('' as const) : undefined, ...place(column) })

  return {
    // The model
    state,
    /** Rows after filter, sort and grouping. */
    rows: items,
    totalRows: model.totalRows,
    filteredRows: model.filteredRows,
    aggregates: model.aggregates,
    /** Every column as given, in its present order, hidden ones included. */
    columnOrder: fullOrder,
    visibleColumns: layout.visible,
    // What to render
    rowSlots,
    columnSlots,
    hasFooter,
    hasSelection: selectWidth > 0,
    selectionMode,
    /** Total inline size of the table, in px. */
    tableWidth: layout.total,
    viewportWidth: width,
    /** How many cells a row that spans them all covers, gaps and the selection column included. */
    columnSpan: columnSlots.length + (selectWidth && !printing ? 1 : 0),
    printing,
    drop,
    nameColumn,
    pinOf,
    columnOf: (key: string) => columns.find((column) => column.key === key),
    /** «٣ صفوف», "3 rows". */
    rowCount: (n: number) => text.rows(n, numerals),
    locale,
    direction,
    numerals,
    format,
    text,
    status,
    selectedKeys: selected,
    isSelected: (key: string) => selectedSet.has(key),
    allSelected,
    /** The value of a cell as text and the direction of its island. */
    formatCell: (column: DataGridColumn<R>, value: unknown): DataGridText => formatCell(column, value, format),
    /** Width of a numeric column's numbers in digits, its total included, and whether any of them is negative. */
    numberWidth: (key: string) => numberWidths.get(key),
    /** The name of a row for assistive technology: the text of its naming column. */
    rowName: (row: R, index: number) => (nameColumn ? formatCell(nameColumn, readCell(nameColumn, row), format).text : '') || count(index + 1),
    /** Key of the column holding the Tab stop when it is in this body row; null otherwise. */
    activeColumnIn: (index: number) => (area === 'body' && index === activeIndex ? activeColumn : null),
    // Actions
    setSearch: actions.setSearch,
    toggleSort: actions.toggleSort,
    setGrouped: actions.setGrouped,
    toggleGroup: actions.toggleGroup,
    resizeColumn: actions.resizeColumn,
    fitColumn: actions.fitColumn,
    setHidden: actions.setHidden,
    setPin: actions.setPin,
    moveColumn: actions.moveColumn,
    moveColumnBy: actions.moveColumnBy,
    resetColumns: actions.resetColumns,
    toggleRow: actions.toggleRow,
    selectAll: actions.selectAll,
    clearSelection: actions.clearSelection,
    /** Focuses the cell that holds the Tab stop, without scrolling. */
    focusGrid: actions.focusGrid,
    toCsv: actions.toCsv,
    toTsv: actions.toTsv,
    downloadCsv: actions.downloadCsv,
    copySelection: actions.copySelection,
    // Elements
    searchField,
    getSearchInputProps: (props: ComponentPropsWithRef<'input'> = {}) => search.getInputProps({ 'aria-label': text.search, placeholder: text.searchPlaceholder, ...props }),
    getScrollProps: ({ ref, ...props }: ComponentPropsWithRef<'div'> = {}): ComponentPropsWithRef<'div'> => ({
      ...mergeProps(props, {
        onScroll,
        style: {
          // Focus reached with Tab must not end up under the sticky header, totals or pinned columns.
          scrollPaddingBlock: `${headHeight}px ${footHeight}px`,
          scrollPaddingInline: `${layout.sticky ? selectWidth + layout.start.reduce((sum, c) => sum + c.width, 0) : 0}px ${layout.end.reduce((sum, c) => sum + c.width, 0)}px`,
          ...(visibleRows === 'fill' ? {} : { '--_rows': visibleRows + (hasFooter ? 2 : 1) }),
        } as CSSProperties,
      }),
      ref: joined<HTMLDivElement>('scroll', scrollRef, ref),
    }),
    getGridProps: ({ ref, ...props }: Omit<ComponentPropsWithRef<'table'>, 'ref'> & { ref?: Ref<HTMLTableElement> } = {}): ComponentPropsWithRef<'table'> => ({
      ...mergeProps(props, {
        role: 'grid',
        'aria-label': label,
        'aria-describedby': `${id}-hint`,
        'aria-rowcount': gridRows,
        'aria-colcount': columnKeys.length,
        'aria-multiselectable': selectionMode === 'multiple' || undefined,
        'aria-busy': loading || undefined,
        style: printing ? undefined : { inlineSize: layout.total },
        onKeyDown: actions.onKeyDown,
        onFocus: actions.onFocus,
        onBlur: actions.onBlur,
        onCopy: actions.onCopy,
        onDoubleClick: actions.onDoubleClick,
      }),
      ref: joined<HTMLTableElement>('grid', gridRef, ref),
    }),
    /** Keep the element this goes on mounted: the grid's description. */
    getHintProps: () => ({ id: `${id}-hint` }),
    /** Keep the element mounted while the text is empty: a live region has to exist before it changes. */
    getStatusProps: () => ({ role: 'status' as const }),
    getHeaderRowProps: () => ({ 'aria-rowindex': 1 }),
    getHeaderCellProps: (column: DataGridVisibleColumn<R>) => {
      const found = sort.find((s) => s.column === column.key)
      const sortable = column.column.sortable !== false
      return {
        scope: 'col' as const,
        ...cellBase(column),
        'aria-sort': sortable ? (found?.dir === 'asc' ? ('ascending' as const) : found?.dir === 'desc' ? ('descending' as const) : ('none' as const)) : undefined,
        'data-drop': drop?.column === column.key ? drop.side : undefined,
        ...(sortable ? {} : { tabIndex: stop(isActive('header', column.key)), 'data-cell-focus': '' }),
        onPointerDown: (event: PointerEvent<HTMLElement>) => actions.startReorder(event, column.key),
      }
    },
    getSortButtonProps: (column: DataGridVisibleColumn<R>) => ({
      type: 'button' as const,
      tabIndex: stop(isActive('header', column.key)),
      'data-cell-focus': '',
      onClick: (event: MouseEvent<HTMLElement>) => {
        if (!suppressClick.current) actions.toggleSort(column.key, event.shiftKey)
      },
    }),
    /** 1-based rank in a multi-column sort; null when there is nothing to tell apart. */
    sortRank: (key: string) => {
      const rank = sort.findIndex((s) => s.column === key)
      return sort.length > 1 && rank >= 0 ? rank + 1 : null
    },
    /** A handle for the pointer only; the keyboard resizes from the header itself. */
    getResizerProps: (column: DataGridVisibleColumn<R>) => ({
      'aria-hidden': true as const,
      onPointerDown: (event: PointerEvent<HTMLElement>) => actions.startResize(event, column.key),
      onDoubleClick: () => actions.fitColumn(column.key),
    }),
    getRowProps: ({ index, item }: DataGridRowItem<R>) => {
      const disabled = !item.group && (rowDisabled?.(item.row) ?? false)
      return {
        'aria-rowindex': index + 2,
        'aria-selected': selectWidth && !item.group && !disabled ? selectedSet.has(item.key) : undefined,
        'aria-disabled': disabled || undefined,
        'data-selected': selectWidth && !item.group && selectedSet.has(item.key) ? '' : undefined,
        'data-disabled': disabled ? '' : undefined,
        'data-group': item.group ? '' : undefined,
      }
    },
    getCellProps: ({ index }: DataGridRowItem<R>, column: CellColumn<R>) => ({
      ...cellBase(column),
      ...(column === 'select' ? {} : { scope: column.column === nameColumn ? ('row' as const) : undefined, tabIndex: stop(isActive('body', column.key, index)), 'data-cell-focus': '' as const }),
    }),
    /** The single cell of a group row. */
    getGroupCellProps: () => ({ 'aria-colindex': 1, 'aria-colspan': columnKeys.length, 'data-group-cell': '' }),
    getGroupToggleProps: ({ index, item }: DataGridRowItem<R>) => ({
      type: 'button' as const,
      'aria-expanded': expanded.has(item.key),
      tabIndex: stop(area === 'body' && index === activeIndex),
      'data-cell-focus': '',
      onClick: () => actions.toggleGroup(item.key),
    }),
    getSelectHeaderCellProps: () => ({ scope: 'col' as const, ...cellBase('select'), ...(selectionMode === 'single' ? { tabIndex: stop(isActive('header', SELECT)), 'data-cell-focus': '' as const } : {}) }),
    getSelectAllProps: () => ({
      type: 'checkbox' as const,
      'aria-label': text.selectAll,
      checked: allSelected === true,
      ref: (el: HTMLInputElement | null) => {
        if (el) el.indeterminate = allSelected === 'mixed'
      },
      tabIndex: stop(isActive('header', SELECT)),
      'data-cell-focus': '',
      onChange: () => (allSelected === true ? actions.select({ type: 'clear' }, now.current.scopeRows, 'clear') : actions.selectAll()),
    }),
    getSelectRowProps: ({ index, item }: DataGridRowItem<R>, name: string) => {
      const checked = selectedSet.has(item.key)
      const single = selectionMode === 'single'
      return {
        type: single ? ('radio' as const) : ('checkbox' as const),
        name: single ? `${id}-row` : undefined,
        'aria-label': text.selectRow(name),
        // Focusable though disabled: arrow keys must be able to pass over it, and to say that it is.
        'aria-disabled': rowDisabled?.(item.row) || undefined,
        checked,
        tabIndex: stop(isActive('body', SELECT, index)),
        'data-cell-focus': '',
        onChange: (event: { nativeEvent: Event }) => actions.toggleRow(item.key, (event.nativeEvent as globalThis.MouseEvent).shiftKey === true),
        // A radio does not switch itself off; choosing the chosen row again clears it.
        onClick: single && checked ? () => actions.toggleRow(item.key) : undefined,
      }
    },
    getFooterRowProps: () => ({ 'aria-rowindex': gridRows }),
    getFooterCellProps: (column: CellColumn<R>) => ({ ...cellBase(column), tabIndex: stop(isActive('footer', column === 'select' ? SELECT : column.key)), 'data-cell-focus': '' as const }),
  }
}

export type UseDataGridResult<R> = ReturnType<typeof useDataGrid<R>>
