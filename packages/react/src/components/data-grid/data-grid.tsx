/**
 * DataGrid — atomic.data-grid@0.1.0. Contract: ./contract.ts. Behaviour: useDataGrid; style: data-grid.css.
 *
 *   <DataGrid label="الفواتير" rows={invoices} columns={[{ key: 'customer', header: 'العميل' }, { key: 'total', header: 'المبلغ', type: 'money' }]} />
 *
 * For thousands of rows: only what is on screen is in the DOM. For a page of rows with tree data, use Table.
 *
 * Root passthrough: `ref` → the <table role="grid">; `className`, `style`, `id`, `data-*` and other DOM attributes → the root.
 */
import { memo, useId, type ReactNode, type Ref } from 'react'
import { formatNumber } from '@hayzo/arabic/number'
import type { RootDomProps } from '../../internal/props'
import { MixedText } from '../../internal/mixed-text'
import { VisuallyHidden } from '../../internal/visually-hidden'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/data-grid/data-grid.css'
import { Button } from '../button'
import { DropdownMenu } from '../menu/menu'
import type { MenuItem } from '../menu/model'
import { SearchField } from '../search-field/search-field'
import { columnUnit, isNumericColumn, readCell, totalCell, type DataGridColumn } from './columns'
import { DATA_GRID_SELECT_WIDTH, useDataGrid, type DataGridColumnSlot, type DataGridRowItem, type DataGridVisibleColumn, type UseDataGridOptions, type UseDataGridResult } from './use-data-grid'

interface DataGridOwnProps<R> extends Omit<UseDataGridOptions<R>, 'locale' | 'direction' | 'numerals' | 'calendar'> {
  /** Search, columns and export above the grid. Default true. */
  toolbar?: boolean
  /** Your own controls at the end of the toolbar. */
  toolbarActions?: ReactNode
  /** Name of the exported file. Default: `label`. */
  fileName?: string
  /** Shown instead of the rows, and announced. */
  error?: ReactNode
  /** Adds a "try again" button to the error. */
  onRetry?: () => void
  /** Shown when there are no rows at all; a search with no results has its own message. */
  empty?: ReactNode
  ref?: Ref<HTMLTableElement>
}

export type DataGridProps<R> = DataGridOwnProps<R> & RootDomProps<'div', DataGridOwnProps<unknown>>

export function DataGrid<R>({
  label, rows, columns, rowKey, state, defaultState, onStateChange, selectionMode, selectedKeys, defaultSelectedKeys, onSelectionChange, rowDisabled, onRowAction, footer, loading = false, visibleRows, printRows, exportOptions, initialWidth, labels, id, currency,
  toolbar = true, toolbarActions, fileName, error, onRetry, empty, ref, ...rest
}: DataGridProps<R>) {
  const generatedId = useId()
  const failed = error !== undefined && error !== null && error !== false && error !== ''
  const grid = useDataGrid<R>({ label, rows: failed ? NO_ROWS : rows, columns, rowKey, state, defaultState, onStateChange, selectionMode, selectedKeys, defaultSelectedKeys, onSelectionChange, rowDisabled, onRowAction, footer, loading, visibleRows, printRows, exportOptions, initialWidth, labels, currency, id: id ?? generatedId })
  const of = () => grid
  const { text, columnSlots } = grid
  const filtered = grid.searchField.resultCount !== null
  const body = grid.rows.length > 0
  const shown = grid.rowSlots.reduce((n, slot) => (slot.kind === 'row' ? n + 1 : n), 0)
  const digits = (n: number) => formatNumber(n, { numerals: grid.numerals })
  return (
    <div {...rest} id={id} data-hz="data-grid" data-fill={visibleRows === 'fill' ? '' : undefined} data-printing={grid.printing ? '' : undefined}>
      {toolbar ? (
        <div data-slot="toolbar">
          <div data-slot="search">
            <SearchField label={text.search} hideLabel placeholder={text.searchPlaceholder} disabled={failed} {...grid.searchField} />
          </div>
          <div data-slot="actions">
            <DropdownMenu label={text.columns} items={columnItems(grid)} />
            <DropdownMenu label={text.export} items={exportItems(grid, fileName)} disabled={!body} />
            {toolbarActions}
          </div>
        </div>
      ) : null}
      {grid.selectedKeys.length > 0 && selectionMode === 'multiple' ? (
        <div data-slot="selection-bar">
          <span data-slot="selection-count">{text.selected(grid.selectedKeys.length, grid.numerals)}</span>
          <Button size="sm" variant="ghost" onPress={() => { grid.clearSelection(); grid.focusGrid() }}>{text.clearSelection}</Button>
        </div>
      ) : null}
      <div {...grid.getScrollProps()} data-slot="scroll">
        <table {...grid.getGridProps({ ref })}>
          {grid.printing ? null : (
            <colgroup>
              {grid.hasSelection ? <col style={{ inlineSize: DATA_GRID_SELECT_WIDTH }} /> : null}
              {columnSlots.map((slot) => <col key={slot.kind === 'gap' ? `gap:${slot.key}` : slot.key} style={{ inlineSize: slot.kind === 'gap' ? slot.size : slot.width }} />)}
            </colgroup>
          )}
          <thead>
            <tr {...grid.getHeaderRowProps()}>
              {grid.hasSelection ? (
                <th {...grid.getSelectHeaderCellProps()} data-slot="select">
                  {selectionMode === 'multiple' ? <label><input {...grid.getSelectAllProps()} /></label> : <VisuallyHidden>{text.selection}</VisuallyHidden>}
                </th>
              ) : null}
              {columnSlots.map((slot) => (slot.kind === 'gap' ? <GapCell key={`gap:${slot.key}`} /> : <HeaderCell key={slot.key} of={of} slot={slot} />))}
            </tr>
          </thead>
          <tbody>
            {grid.rowSlots.map((slot) =>
              slot.kind === 'gap' ? (
                <tr key={`gap:${slot.key}`} data-slot="gap" aria-hidden="true"><td colSpan={grid.columnSpan} style={{ blockSize: slot.size }} /></tr>
              ) : slot.item.group ? (
                <GroupRow key={slot.key} of={of} slot={slot} />
              ) : (
                <DataRow key={slot.key} of={of} slot={slot} columnSlots={columnSlots} selected={grid.isSelected(slot.key)} activeColumn={grid.activeColumnIn(slot.index)} disabled={rowDisabled?.(slot.item.row) ?? false} blank={text.blank} />
              ),
            )}
            {!body ? (
              <tr>
                <td colSpan={grid.columnSpan} data-slot="state" data-state={failed ? 'error' : loading ? 'loading' : 'empty'}>
                  <div data-slot="message" role={failed ? 'alert' : undefined} style={{ maxInlineSize: grid.viewportWidth }}>
                    {failed ? <span data-slot="error">{error}</span> : loading ? text.loading : filtered ? text.noMatches : (empty ?? text.empty)}
                    {failed && onRetry ? <Button size="sm" tone="neutral" variant="outline" onPress={onRetry}>{text.retry}</Button> : null}
                    {!failed && !loading && filtered ? <Button size="sm" tone="neutral" variant="outline" onPress={() => grid.setSearch(null)}>{text.clearSearch}</Button> : null}
                  </div>
                </td>
              </tr>
            ) : null}
          </tbody>
          {grid.hasFooter ? (
            <tfoot>
              <tr {...grid.getFooterRowProps()} data-slot="totals">
                {grid.hasSelection ? <td {...grid.getFooterCellProps('select')} /> : null}
                {columnSlots.map((slot) => (slot.kind === 'gap' ? <GapCell key={`gap:${slot.key}`} /> : <FooterCell key={slot.key} of={of} slot={slot} first={slot === grid.visibleColumns[0]} />))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {grid.printing && shown < grid.rows.length ? <p data-slot="print-note">{text.printLimit(digits(shown), digits(grid.rows.length))}</p> : null}
      <VisuallyHidden data-slot="hint" {...grid.getHintProps()}>{text.hint}</VisuallyHidden>
      <VisuallyHidden data-slot="status" {...grid.getStatusProps()}>{loading ? text.loading : grid.status}</VisuallyHidden>
    </div>
  )
}

/**
 * The grid goes down as a function, never as a prop of its own: in development React compares the changed props of
 * every component for its performance track, and this object holds every row.
 */
type GridOf<R> = () => UseDataGridResult<R>

const NO_ROWS: readonly never[] = []

/** Holds the space of the columns that are not rendered. */
const GapCell = () => <td data-slot="gap" aria-hidden="true" />

function HeaderCell<R>({ of, slot }: { of: GridOf<R>; slot: DataGridVisibleColumn<R> }) {
  const grid = of()
  const { column } = slot
  const unit = columnUnit(column, grid.format)
  const rank = grid.sortRank(slot.key)
  const name = (
    <>
      <span data-slot="header-text" data-fit=""><MixedText text={column.header} /></span>
      {unit ? <span data-slot="unit" data-fit="">(<bdi>{unit}</bdi>)</span> : null}
    </>
  )
  return (
    <th {...grid.getHeaderCellProps(slot)} data-slot="header-cell">
      {/* Chromium does not draw a <button> again in the header it repeats on each printed page. */}
      {column.sortable === false || grid.printing ? (
        <span data-slot="header-label">{name}</span>
      ) : (
        <button {...grid.getSortButtonProps(slot)} data-slot="sort">
          {name}
          <svg data-slot="sort-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 3.5v9M4.5 7 8 3.5 11.5 7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {rank !== null ? <span data-slot="sort-rank" aria-hidden="true">{formatNumber(rank, { numerals: grid.numerals })}</span> : null}
        </button>
      )}
      <span {...grid.getResizerProps(slot)} data-slot="resizer" />
    </th>
  )
}

interface DataRowProps<R> {
  of: GridOf<R>
  slot: DataGridRowItem<R>
  columnSlots: readonly DataGridColumnSlot<R>[]
  selected: boolean
  disabled: boolean
  activeColumn: string | null
  blank: string
}

/** Everything a row draws is in its props; `of` is only the way to its prop-getters, whose handlers never go stale. */
const DataRow = memo(DataRowView, (a, b) => {
  if (a.slot.item !== b.slot.item || a.slot.index !== b.slot.index || a.columnSlots !== b.columnSlots || a.selected !== b.selected || a.disabled !== b.disabled || a.activeColumn !== b.activeColumn || a.blank !== b.blank) return false
  const [x, y] = [a.of(), b.of()]
  return x.format === y.format && x.nameColumn === y.nameColumn && x.selectionMode === y.selectionMode && x.printing === y.printing
}) as typeof DataRowView

function DataRowView<R>({ of, slot, columnSlots, activeColumn, blank }: DataRowProps<R>) {
  const grid = of()
  const { row } = slot.item
  return (
    <tr {...grid.getRowProps(slot)}>
      {grid.hasSelection ? (
        <td {...grid.getCellProps(slot, 'select')} data-slot="select">
          <label><input {...grid.getSelectRowProps(slot, grid.rowName(row, slot.index))} /></label>
        </td>
      ) : null}
      {columnSlots.map((c) => {
        if (c.kind === 'gap') return <GapCell key={`gap:${c.key}`} />
        const { column } = c
        const value = readCell(column, row)
        const Cell = column === grid.nameColumn ? 'th' : 'td'
        return (
          <Cell key={c.key} {...grid.getCellProps(slot, c)}>
            {column.cell ? (
              column.cell(row, { value, text: column.type === 'boolean' && typeof value === 'boolean' ? (value ? grid.text.yes : grid.text.no) : grid.formatCell(column, value).text, tabIndex: activeColumn === c.key ? 0 : -1 })
            ) : (
              <CellValue of={of} column={column} value={value} blank={blank} />
            )}
          </Cell>
        )
      })}
    </tr>
  )
}

function CellValue<R>({ of, column, value, blank }: { of: GridOf<R>; column: DataGridColumn<R>; value: unknown; blank?: string }) {
  const grid = of()
  if (typeof value === 'boolean') return <span data-slot="value" data-fit="">{value ? grid.text.yes : grid.text.no}</span>
  const { text, dir } = grid.formatCell(column, value)
  if (text === '') {
    return (
      <>
        <span data-slot="blank" aria-hidden="true">—</span>
        <VisuallyHidden>{blank ?? grid.text.blank}</VisuallyHidden>
      </>
    )
  }
  if (isNumericColumn(column)) {
    const size = grid.numberWidth(column.key)
    return <bdi data-slot="number" data-fit="" dir={dir ?? undefined} data-signed={size?.negative && !(typeof value === 'number' ? value < 0 : String(value).startsWith('-')) ? '' : undefined} style={{ ['--_digits' as string]: size?.digits ?? 0 }}>{text}</bdi>
  }
  return dir ? <bdi data-slot="value" data-fit="" dir={dir}>{text}</bdi> : <MixedText data-slot="value" data-fit="" text={text} />
}

function GroupRow<R>({ of, slot }: { of: GridOf<R>; slot: DataGridRowItem<R> }) {
  const grid = of()
  const { item } = slot
  const group = item.group!
  const column = grid.columnOf(group.column)
  // The engine groups by a normalised value; what is shown is the value as the first row of the group has it.
  const value = column ? readCell(column, item.row) : group.value
  const shown = typeof value === 'boolean' ? (value ? grid.text.yes : grid.text.no) : column ? grid.formatCell(column, value).text : String(value ?? '')
  const name = `${column?.header ?? group.column}: ${shown || grid.text.blank}`
  const open = grid.state.expanded.has(item.key)
  return (
    <tr {...grid.getRowProps(slot)}>
      <td {...grid.getGroupCellProps()} colSpan={grid.columnSpan} data-slot="group-cell">
        <span data-slot="group-label" style={{ ['--_depth' as string]: item.depth }}>
          <button {...grid.getGroupToggleProps(slot)} data-slot="toggle" aria-label={(open ? grid.text.collapse : grid.text.expand)(name)}>
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d={open ? 'M4 6.25 8 10.25 12 6.25' : grid.direction === 'rtl' ? 'M10 4 6 8 10 12' : 'M6 4 10 8 6 12'} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <span data-slot="group-name"><MixedText text={column?.header ?? group.column} />: {column ? <CellValue of={of} column={{ ...column, type: isNumericColumn(column) ? 'code' : column.type }} value={isNumericColumn(column) ? shown : value} /> : shown}</span>
          <span data-slot="group-count">{grid.rowCount(group.count)}</span>
        </span>
      </td>
    </tr>
  )
}

function FooterCell<R>({ of, slot, first }: { of: GridOf<R>; slot: DataGridVisibleColumn<R>; first: boolean }) {
  const grid = of()
  const { column } = slot
  const total = grid.aggregates[column.key]
  const kind = column.aggregate
  return (
    <td {...grid.getFooterCellProps(slot)}>
      {total !== undefined && total !== null ? (
        <span data-slot="aggregate">
          {kind && kind !== 'sum' ? <span data-slot="aggregate-label" data-fit="">{grid.text.aggregates[kind]}</span> : first ? <span data-slot="aggregate-label" data-fit="">{grid.text.total}</span> : null}
          <CellValue of={of} {...totalCell(column, total)} />
        </span>
      ) : first ? (
        grid.text.total
      ) : null}
    </td>
  )
}

// ── Toolbar menus ────────────────────────────────────────────────────────────────────────────────────────────────

/** Everything a header does with a pointer, for touch and for a keyboard that would rather read than remember. */
function columnItems<R>(grid: UseDataGridResult<R>): MenuItem[] {
  const { text, state } = grid
  const visible = grid.visibleColumns
  return [
    ...grid.columnOrder.flatMap((key): MenuItem[] => {
      const column = grid.columnOf(key)
      if (!column) return []
      const hidden = state.hidden.has(key)
      const pin = grid.pinOf(column)
      const zone = visible.filter((c) => grid.pinOf(c.column) === pin)
      const place = zone.findIndex((c) => c.key === key)
      return [
        {
          key,
          label: column.header,
          items: [
            { type: 'checkbox', key: `${key}:show`, label: text.show, checked: !hidden, disabled: !hidden && visible.length === 1, closeOnSelect: false, onCheckedChange: (on) => grid.setHidden(key, !on) },
            { type: 'checkbox', key: `${key}:group`, label: text.group, checked: state.groupBy.includes(key), closeOnSelect: false, onCheckedChange: (on) => grid.setGrouped(key, on) },
            { type: 'separator' },
            { key: `${key}:fit`, label: text.fit, disabled: hidden, onSelect: () => grid.fitColumn(key) },
            { key: `${key}:earlier`, label: text.moveEarlier, disabled: place <= 0, closeOnSelect: false, onSelect: () => grid.moveColumnBy(key, -1) },
            { key: `${key}:later`, label: text.moveLater, disabled: place < 0 || place === zone.length - 1, closeOnSelect: false, onSelect: () => grid.moveColumnBy(key, 1) },
            { type: 'radio-group', key: `${key}:pin`, label: text.pin, value: pin ?? 'none', onValueChange: (to) => grid.setPin(key, to === 'none' ? null : (to as 'start' | 'end')), items: [{ value: 'none', label: text.pinNone }, { value: 'start', label: text.pinStart }, { value: 'end', label: text.pinEnd }] },
          ],
        },
      ]
    }),
    { type: 'separator' },
    { key: ':reset', label: text.reset, onSelect: grid.resetColumns },
  ]
}

function exportItems<R>(grid: UseDataGridResult<R>, fileName: string | undefined): MenuItem[] {
  const { text } = grid
  const items: MenuItem[] = [
    { key: 'csv', label: text.exportCsv, onSelect: () => grid.downloadCsv({ fileName }) },
    { key: 'csv-display', label: text.exportDisplayed, onSelect: () => grid.downloadCsv({ fileName, values: 'display' }) },
  ]
  if (!grid.hasSelection) return items
  const none = grid.selectedKeys.length === 0
  return [...items, { type: 'separator' }, { key: 'copy', label: text.copy, shortcut: 'Ctrl+C', disabled: none, onSelect: () => void grid.copySelection() }, { key: 'csv-selected', label: text.exportSelected, disabled: none, onSelect: () => grid.downloadCsv({ fileName, rows: 'selected' }) }]
}
