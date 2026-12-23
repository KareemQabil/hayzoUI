// @vitest-environment jsdom
import { act, cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef, StrictMode, useState } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { DEFAULT_TABLE_STATE, serializeTableState } from '@hayzo/headless/table'
import { layer } from '@hayzo/styles/components/data-grid'
import { safeLineHeight } from '@hayzo/styles/typography'
import { contrastRatio, parseColor } from '@hayzo/tokens/color'
import { EVERY_SELECTION_TIMEOUT, expectContractMatchesDom, expectIdenticalBehaviorDom, expectRecipeReadsOnlyOwnTokens, expectTokenNamesFollowOwnership, inScope, readStyles, resolveWithComponentLayer } from '../../testing'
import { sizeCache, slotsOf } from './layout'
import { DATA_GRID_CONTRACT, DataGrid, dataGridToCsv, dataGridToTsv, DEFAULT_DATA_GRID_STATE, parseDataGridState, serializeDataGridState, useDataGrid, type DataGridColumn, type DataGridProps, type DataGridState } from './index'

const EN = { language: 'en' as const }
const recipe = readStyles('@hayzo/styles/components/data-grid/data-grid.css')
const ISOLATES = /[\u061c\u200e\u200f\u2066-\u2069]/g

interface Row {
  id: string
  name: string
  total: number
  city?: string
  date?: string | null
  phone?: string
  balance?: number
  qty?: number | string | null
  ok?: boolean
}
const COLUMNS: DataGridColumn<Row>[] = [
  { key: 'name', header: 'العميل' },
  { key: 'city', header: 'المدينة' },
  { key: 'total', header: 'المبلغ', type: 'money', currency: 'EGP', aggregate: 'sum' },
]
const PEOPLE: Row[] = [
  { id: 'a', name: 'أحمد', city: 'القاهرة', total: 125050 },
  { id: 'b', name: 'إبراهيم', city: 'طنطا', total: 9900 },
  { id: 'c', name: 'آدم', city: 'القاهرة', total: 300 },
  { id: 'd', name: 'ابتسام', city: 'أسوان', total: 70000 },
]
const many = (count: number): Row[] => Array.from({ length: count }, (_, i) => ({ id: String(i), name: `عميل ${i}`, city: i % 2 ? 'طنطا' : 'القاهرة', total: (i * 7919) % 100_003 }))

const grid = () => screen.getByRole('grid')
const scroller = () => grid().parentElement!
const bodyRows = () => [...grid().querySelectorAll<HTMLElement>('tbody tr[aria-rowindex]')]
const names = () => bodyRows().map((row) => within(row).getByRole('rowheader').textContent)
const header = (name: string) => screen.getByRole('columnheader', { name: new RegExp(name) })
const sortButton = (name: string) => within(header(name)).getByRole('button')
const status = () => document.querySelector("[data-hz='data-grid'] > [data-slot='status']")!.textContent
/** Where focus is: [aria-rowindex, aria-colindex]. */
const at = () => [Number(document.activeElement?.closest('tr')?.getAttribute('aria-rowindex')), Number(document.activeElement?.closest('[aria-colindex]')?.getAttribute('aria-colindex'))]
/** A browser flushes the focus event before the next key; `act` does the same here. */
const focus = (element: HTMLElement) => act(() => element.focus())
const press = (key: string, init: object = {}) => fireEvent.keyDown(document.activeElement!, { key, ...init })
const show = (props: Partial<DataGridProps<Row>> = {}, selection?: Parameters<typeof inScope>[1]) => inScope(<DataGrid label="العملاء" rows={PEOPLE} columns={COLUMNS} {...props} />, selection)
const search = (query: string) => {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } })
  fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' })
}
const pointer = (type: 'pointermove' | 'pointerup', clientX: number) => act(() => void window.dispatchEvent(new MouseEvent(type, { clientX, bubbles: true })))
const pointerDown = (element: Element, clientX: number) => {
  const event = createEvent.pointerDown(element, { button: 0, clientX })
  if (event.type && (event as MouseEvent).clientX !== clientX) Object.defineProperty(event, 'clientX', { value: clientX })
  fireEvent(element, event)
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('DataGrid — values', () => {
  test('DG-01 README snippet: label, rows and columns are enough — a named grid, Arabic digits, the currency once in the header', () => {
    inScope(<DataGrid label="الفواتير" rows={[{ id: 1, customer: 'أحمد Khaled', total: 125050 }, { id: 2, customer: 'منى', total: null }]} columns={[{ key: 'customer', header: 'العميل' }, { key: 'total', header: 'المبلغ', type: 'money' }]} />)
    const table = screen.getByRole('grid', { name: 'الفواتير' })
    expect([table.tagName, table.getAttribute('aria-rowcount'), table.getAttribute('aria-colcount')]).toEqual(['TABLE', '3', '2'])
    expect(header('المبلغ').textContent).toBe('المبلغ(ج.م)')
    const [first, second] = bodyRows()
    expect(within(first!).getByRole('cell').textContent).toBe('١\u202f٢٥٠٫٥٠')
    expect(within(first!).getByRole('rowheader').querySelector('bdi bdi')?.getAttribute('dir')).toBe('ltr') // Khaled
    expect(within(second!).getByRole('cell').textContent).toBe('—بلا قيمة') // empty is said, not guessed as zero
    expect(table.hasAttribute('dir')).toBe(false)
  })

  const TYPED: DataGridColumn<Row>[] = [
    { key: 'id', header: 'رقم', type: 'code' },
    { key: 'total', header: 'مبلغ', type: 'money', currency: 'KWD' },
    { key: 'qty', header: 'كمية', type: 'number' },
    { key: 'date', header: 'تاريخ', type: 'date' },
    { key: 'phone', header: 'هاتف', type: 'phone' },
    { key: 'ok', header: 'مدفوع', type: 'boolean' },
  ]
  const typed: Row = { id: 'INV-7', name: '', total: -1234567, qty: '1250.5', date: '2026-12-23', phone: '+201012345678', ok: false }
  const cells = () => [...bodyRows()[0]!.querySelectorAll<HTMLElement>('[aria-colindex]')].map((cell) => [cell.textContent!.replace(ISOLATES, ''), cell.querySelector('bdi')?.getAttribute('dir') ?? null])

  test('DG-02 canonical values are formatted for the scope: Kuwaiti dinars keep three decimals, phones and codes are left-to-right islands, codes are never re-digited', () => {
    show({ rows: [typed], columns: TYPED })
    expect(cells()).toEqual([['INV-7', 'ltr'], ['-١\u202f٢٣٤٫٥٦٧', 'rtl'], ['١\u202f٢٥٠٫٥', 'rtl'], ['٢٣/١٢/٢٠٢٦', 'rtl'], ['+٢٠\u00a0١٠\u00a0١٢٣٤٥٦٧٨', 'ltr'], ['لا', null]])
    cleanup()
    show({ rows: [typed], columns: TYPED }, EN)
    expect(cells().map((c) => c[1])).toEqual(['ltr', 'ltr', 'ltr', 'ltr', 'ltr', null])
    expect([cells()[1]![0], cells()[2]![0], cells()[3]![0], cells()[5]![0]]).toEqual(['-1,234.567', '1,250.5', 'Dec 23, 2026', 'No'])
    cleanup()
    // What cannot be formatted is shown as it is: never hidden, corrected or thrown.
    show({ rows: [{ ...typed, total: 12.5, qty: 'كثير', date: '23/12/2026', phone: 'داخلي 7' }], columns: TYPED }, EN)
    expect(cells().slice(1, 5).map((c) => c[0])).toEqual(['12.5', 'كثير', '23/12/2026', 'داخلي 7'])
  })

  test('DG-03 numbers of a column share one width and keep the place of the sign, so units line up under units at the inline end', () => {
    show({ columns: [COLUMNS[0]!, { key: 'balance', header: 'الرصيد', type: 'number', fractionDigits: 1, aggregate: 'sum' }], rows: [{ id: '1', name: 'أ', total: 0, balance: 1250 }, { id: '2', name: 'ب', total: 0, balance: -7.25 }] })
    const numbers = [...grid().querySelectorAll<HTMLElement>("[data-slot='number']")]
    expect(numbers.map((n) => n.textContent!.replace(ISOLATES, ''))).toEqual(['١\u202f٢٥٠٫٠', '-٧٫٣', '١\u202f٢٤٢٫٨'])
    expect(new Set(numbers.map((n) => n.style.getPropertyValue('--_digits'))).size).toBe(1)
    expect(numbers.map((n) => n.hasAttribute('data-signed'))).toEqual([true, false, true])
    expect(numbers.every((n) => n.closest('[data-numeric]'))).toBe(true)
    expect(recipe).toMatch(/\[data-numeric\] \{ text-align: end; \}/)
  })

  test('DG-04 a money column with no currency, in a region with none on record, stops with the fix instead of guessing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => show({ columns: [{ key: 'total', header: 'Amount', type: 'money' }] }, EN)).toThrow(/currency: 'EGP'/)
    cleanup()
    expect(() => show({ columns: [{ key: 'total', header: 'Amount', type: 'money' }], currency: 'SAR' }, EN)).not.toThrow()
  })
})

describe('DataGrid — keyboard and focus', () => {
  const COLS: DataGridColumn<Row>[] = [...COLUMNS, { key: 'id', header: 'رقم', type: 'code' }]
  test.each([['ar' as const, 'ArrowLeft', 'ArrowRight'], ['en' as const, 'ArrowRight', 'ArrowLeft']])('DG-05 one Tab stop; arrows follow the screen, Home/End, Ctrl and Page keys follow the grid (%s)', (language, forward, back) => {
    show({ rows: many(100), columns: COLS }, { language })
    expect(grid().querySelectorAll('[tabindex="0"]')).toHaveLength(1)
    focus(sortButton('العميل'))
    expect(at()).toEqual([1, 1])
    press(forward)
    expect(at()).toEqual([1, 2])
    press('ArrowDown')
    press(forward)
    expect(at()).toEqual([2, 3])
    press(back)
    expect(at()).toEqual([2, 2])
    press('End')
    expect(at()).toEqual([2, 4])
    press('End', { ctrlKey: true })
    expect(at()).toEqual([102, 4]) // the totals row
    press('PageUp')
    const [row] = at()
    expect(row).toBeGreaterThan(85)
    expect(row).toBeLessThan(95)
    press('Home', { ctrlKey: true })
    expect(at()).toEqual([1, 1])
    press('ArrowUp')
    expect(at()).toEqual([1, 1]) // the edge holds
    expect(grid().querySelectorAll('[tabindex="0"]')).toHaveLength(1)
    // Not ours: the browser keeps Alt+Left (history).
    expect(fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft', altKey: true })).toBe(true)
  })

  test('DG-06 focus survives virtualisation: a row scrolled far out of view keeps focus and its place, and the next arrow comes back to it', () => {
    show({ rows: many(5000) })
    focus(sortButton('العميل'))
    for (let i = 0; i < 3; i++) press('ArrowDown')
    const cell = document.activeElement!
    expect(at()).toEqual([4, 1])
    scroller().scrollTop = 100_000
    fireEvent.scroll(scroller())
    expect(bodyRows().map((r) => Number(r.getAttribute('aria-rowindex')))[1]).toBeGreaterThan(2000)
    expect(document.activeElement).toBe(cell) // the very same element
    expect(bodyRows()[0]!.contains(cell)).toBe(true)
    press('ArrowDown')
    expect(at()).toEqual([5, 1])
    expect(scroller().scrollTop).toBeLessThan(200)
    // And the other way: the Tab stop is still in the DOM after focus has left the grid.
    ;(document.activeElement as HTMLElement).blur()
    scroller().scrollTop = 150_000
    fireEvent.scroll(scroller())
    expect(grid().querySelector('[tabindex="0"]')!.closest('tr')!.getAttribute('aria-rowindex')).toBe('5')
  })

  test('DG-07 when the focused row is filtered away, focus goes to the cell that takes its place, not to the page', () => {
    let apply: (state: DataGridState) => void = () => {}
    function Host() {
      const [state, setState] = useState(DEFAULT_DATA_GRID_STATE)
      apply = setState
      return <DataGrid label="العملاء" rows={PEOPLE} columns={COLUMNS} state={state} onStateChange={setState} />
    }
    inScope(<Host />)
    focus(sortButton('العميل'))
    for (let i = 0; i < 4; i++) press('ArrowDown')
    expect(at()).toEqual([5, 1])
    act(() => apply({ ...DEFAULT_DATA_GRID_STATE, filters: [{ type: 'text', column: 'city', query: 'القاهرة' }] }))
    expect(at()).toEqual([3, 1])
    expect(document.activeElement!.textContent).toBe('آدم')
  })

  test('DG-08 a link or button the page puts in a cell: Enter goes in, its keys stay its own, Escape comes back; with nothing inside, Enter runs onRowAction', () => {
    const onRowAction = vi.fn()
    const clicked = vi.fn()
    show({ onRowAction, columns: [COLUMNS[0]!, { key: 'open', header: 'فتح', cell: (row, { tabIndex }) => <button tabIndex={tabIndex} onClick={() => clicked(row.id)}>فتح</button> }] })
    focus(sortButton('العميل'))
    press('ArrowDown')
    press('Enter')
    expect(onRowAction).toHaveBeenCalledExactlyOnceWith(PEOPLE[0])
    press('ArrowLeft')
    press('Enter')
    expect(document.activeElement!.tagName).toBe('BUTTON')
    press('ArrowDown')
    expect(at()).toEqual([2, 2]) // the arrow was the button's
    press('Escape')
    expect([document.activeElement!.tagName, ...at()]).toEqual(['TD', 2, 2])
    fireEvent.doubleClick(within(bodyRows()[2]!).getByRole('rowheader'))
    expect(onRowAction).toHaveBeenLastCalledWith(PEOPLE[2])
    fireEvent.doubleClick(within(bodyRows()[2]!).getByRole('button'))
    expect(onRowAction).toHaveBeenCalledTimes(2)
  })
})

describe('DataGrid — rows', () => {
  test('DG-09 sorting: ascending → descending → none, Arabic alphabetical order, Shift adds a column, aria-sort and the status say so', () => {
    const onStateChange = vi.fn()
    show({ onStateChange })
    fireEvent.click(sortButton('العميل'))
    expect([names(), header('العميل').getAttribute('aria-sort'), status()]).toEqual([['آدم', 'ابتسام', 'إبراهيم', 'أحمد'], 'ascending', 'ترتيب تصاعدي حسب العميل'])
    expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ sort: [{ column: 'name', dir: 'asc' }] }), { reason: 'sort' })
    fireEvent.click(sortButton('العميل'))
    expect([names()[0], header('العميل').getAttribute('aria-sort')]).toEqual(['أحمد', 'descending'])
    fireEvent.click(sortButton('العميل'))
    expect([names(), header('العميل').getAttribute('aria-sort')]).toEqual([PEOPLE.map((p) => p.name), 'none'])
    fireEvent.click(sortButton('المدينة'))
    focus(sortButton('المبلغ'))
    press('Enter', { shiftKey: true })
    expect(names()).toEqual(['ابتسام', 'آدم', 'أحمد', 'إبراهيم']) // أسوان، القاهرة (3.00 then 1250.50)، طنطا
    expect(within(header('المبلغ')).getByText('٢')).toBeTruthy()
    fireEvent.click(sortButton('المدينة'), { shiftKey: true }) // changes direction, keeps its rank
    expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ sort: [{ column: 'city', dir: 'desc' }, { column: 'total', dir: 'asc' }] }), { reason: 'sort' })
  })

  test('DG-10 search forgives hamza, tashkeel and digit systems, finds phones, ignores hidden columns, counts results, and offers a way out of an empty one', () => {
    const rows = [...PEOPLE, { id: 'e', name: 'مُصطفى', total: 1, phone: '+201098765432' }]
    show({ rows, columns: [...COLUMNS, { key: 'phone', header: 'الهاتف', type: 'phone' }], defaultState: { hidden: new Set(['city']) } })
    search('احمد')
    expect([names(), grid().getAttribute('aria-rowcount')]).toEqual([['أحمد'], '3'])
    expect(screen.getAllByRole('status').some((s) => s.textContent === 'نتيجة واحدة')).toBe(true)
    search('٠١٠٩٨٧')
    expect(names()).toEqual(['مُصطفى'])
    search('طنطا') // only in the hidden column
    expect(bodyRows()).toHaveLength(0)
    expect(grid().textContent).toContain('لا نتائج مطابقة.')
    fireEvent.click(within(grid()).getByRole('button', { name: 'مسح البحث' }))
    expect([bodyRows().length, (screen.getByRole('searchbox') as HTMLInputElement).value]).toEqual([5, ''])
  })

  test('DG-11 grouping: one row per value with its count, opened from the keyboard, across the whole width; totals stay those of every row', () => {
    show({ defaultState: { groupBy: ['city'] } })
    expect(bodyRows().map((r) => r.textContent)).toEqual(['المدينة: القاهرةصفّان', 'المدينة: طنطاصف واحد', 'المدينة: أسوانصف واحد'])
    focus(sortButton('المدينة'))
    press('ArrowDown')
    const toggle = screen.getByRole('button', { name: 'توسيع المدينة: القاهرة' })
    expect([document.activeElement === toggle, toggle.getAttribute('aria-expanded'), toggle.closest('td')!.getAttribute('aria-colspan')]).toEqual([true, 'false', '3'])
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'طي المدينة: القاهرة' }).getAttribute('aria-expanded')).toBe('true')
    press('ArrowDown')
    expect([...at(), document.activeElement!.textContent]).toEqual([3, 2, 'القاهرة']) // the column survived the group row
    expect(grid().querySelector('tfoot')!.textContent).toContain('٢\u202f٠٥٢٫٥٠')
  })

  test('DG-12 totals: sum, average, count and extremes of the filtered rows, labelled, exact, and reachable with the arrows', () => {
    show({
      rows: [{ id: '1', name: 'أ', total: 10, qty: 0.1, balance: 1 }, { id: '2', name: 'ب', total: 20, qty: 0.2, balance: 2 }, { id: '3', name: 'ج', total: 31, qty: null, balance: 4 }],
      columns: [{ key: 'name', header: 'الاسم', aggregate: 'count' }, { key: 'total', header: 'مبلغ', type: 'money', aggregate: 'avg' }, { key: 'qty', header: 'كمية', type: 'number', aggregate: 'sum' }, { key: 'balance', header: 'رصيد', type: 'number', aggregate: 'avg' }],
    }, { ...EN, region: 'EG' } as never)
    const cells = () => [...grid().querySelectorAll('tfoot td')].map((td) => td.textContent)
    expect(cells()).toEqual(['Count3', 'Average0.20', '0.3', 'Average2.33'])
    focus(sortButton('مبلغ'))
    press('End', { ctrlKey: true })
    expect([document.activeElement!.closest('tfoot') !== null, ...at()]).toEqual([true, 5, 4])
  })

  test('DG-13 loading, empty and error: each has its own words; an error is an alert with a way to retry; loading keeps the rows and says busy', () => {
    const onRetry = vi.fn()
    show({ rows: [], loading: true })
    expect([grid().getAttribute('aria-busy'), grid().querySelector("[data-slot='message']")!.textContent, status()]).toEqual(['true', 'جارٍ التحميل…', 'جارٍ التحميل…'])
    cleanup()
    show({ rows: [] })
    expect([grid().querySelector("[data-slot='message']")!.textContent, grid().querySelector('tfoot')]).toEqual(['لا توجد بيانات بعد.', null])
    cleanup()
    show({ error: 'تعذّر الاتصال', onRetry })
    expect(screen.getByRole('alert').textContent).toContain('تعذّر الاتصال')
    fireEvent.click(screen.getByRole('button', { name: 'إعادة المحاولة' }))
    expect([onRetry.mock.calls.length, bodyRows().length]).toEqual([1, 0])
    cleanup()
    show({ loading: true })
    expect([bodyRows().length, grid().getAttribute('aria-busy')]).toEqual([4, 'true'])
  })
})

describe('DataGrid — selection', () => {
  const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: `تحديد ${name}` })
  const all = () => screen.getByRole<HTMLInputElement>('checkbox', { name: /كل الصفوف/ })

  test('DG-14 ranges by Shift+click, Shift+Space and Shift+arrow; a disabled row is passed over and says so', () => {
    const onSelectionChange = vi.fn()
    show({ selectionMode: 'multiple', onSelectionChange, rowDisabled: (row) => row.id === 'c' })
    fireEvent.click(box('أحمد'))
    expect(onSelectionChange).toHaveBeenLastCalledWith(['a'], { reason: 'toggle' })
    fireEvent.click(box('ابتسام'), { shiftKey: true })
    expect(onSelectionChange).toHaveBeenLastCalledWith(['a', 'b', 'd'], { reason: 'range' })
    fireEvent.click(box('آدم'))
    expect([onSelectionChange.mock.calls.length, bodyRows()[2]!.getAttribute('aria-disabled'), bodyRows()[2]!.hasAttribute('aria-selected'), bodyRows()[0]!.getAttribute('aria-selected')]).toEqual([2, 'true', false, 'true'])
    // From the keyboard, on any cell of the row.
    fireEvent.click(screen.getByRole('button', { name: 'إلغاء التحديد' }))
    focus(within(bodyRows()[0]!).getByRole('rowheader'))
    press(' ')
    expect(onSelectionChange).toHaveBeenLastCalledWith(['a'], { reason: 'toggle' })
    press('ArrowDown', { shiftKey: true })
    expect([onSelectionChange.mock.lastCall![0], at()]).toEqual([['a', 'b'], [3, 2]])
    press('ArrowDown')
    press('ArrowDown')
    press(' ', { shiftKey: true })
    expect(onSelectionChange).toHaveBeenLastCalledWith(['a', 'b', 'd'], { reason: 'range' })
  })

  test('DG-15 select-all covers every row the filters let through, closed groups included and disabled rows excluded, and leaves alone what is hidden', () => {
    const onSelectionChange = vi.fn()
    show({ selectionMode: 'multiple', onSelectionChange, defaultSelectedKeys: ['b'], rowDisabled: (row) => row.id === 'c', defaultState: { groupBy: ['city'], filters: [{ type: 'text', column: 'city', query: 'القاهرة' }] } })
    expect([all().checked, all().indeterminate]).toEqual([false, false]) // «b» is outside the filter
    fireEvent.click(all())
    expect(onSelectionChange).toHaveBeenLastCalledWith(['b', 'a'], { reason: 'all' })
    expect([all().checked, status()]).toEqual([true, 'صفّان محددان'])
    fireEvent.click(all())
    expect(onSelectionChange).toHaveBeenLastCalledWith(['b'], { reason: 'clear' })
    cleanup()
    show({ selectionMode: 'multiple', defaultSelectedKeys: ['a'] })
    expect([all().checked, all().indeterminate, grid().getAttribute('aria-multiselectable')]).toEqual([false, true, 'true'])
  })

  test('DG-16 Ctrl+A selects all by its place on the keyboard: under an Arabic layout the key is «ش»', () => {
    const onSelectionChange = vi.fn()
    show({ selectionMode: 'multiple', onSelectionChange })
    focus(sortButton('العميل'))
    press('ش', { code: 'KeyA', ctrlKey: true })
    expect(onSelectionChange).toHaveBeenLastCalledWith(['a', 'b', 'c', 'd'], { reason: 'all' })
    press('q', { code: 'KeyA', ctrlKey: true }) // AZERTY: this key is Q
    expect(onSelectionChange).toHaveBeenCalledTimes(1)
  })

  test('DG-17 single selection replaces, and choosing the chosen row again clears it; arrows move without choosing', () => {
    const onSelectionChange = vi.fn()
    show({ selectionMode: 'single', onSelectionChange })
    const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name: `تحديد ${name}` })
    fireEvent.click(radio('أحمد'))
    fireEvent.click(radio('آدم'))
    expect(onSelectionChange.mock.calls.map((c) => c[0])).toEqual([['a'], ['c']])
    focus(radio('آدم'))
    press('ArrowDown')
    expect([document.activeElement === radio('ابتسام'), onSelectionChange.mock.calls.length]).toEqual([true, 2])
    fireEvent.click(radio('آدم'))
    expect(onSelectionChange).toHaveBeenLastCalledWith([], { reason: 'toggle' })
    expect(grid().hasAttribute('aria-multiselectable')).toBe(false)
  })
})

describe('DataGrid — columns', () => {
  const WIDE: DataGridColumn<Row>[] = [{ ...COLUMNS[0]!, width: 200, pin: 'start' }, { ...COLUMNS[1]!, width: 150 }, { ...COLUMNS[2]!, width: 120 }, { key: 'id', header: 'رقم', type: 'code', width: 100, pin: 'end' }]
  const widthOf = (name: string) => [...grid().querySelectorAll<HTMLElement>('col')][[...grid().querySelectorAll('thead tr > *')].indexOf(header(name))]!.style.inlineSize
  const order = () => [...grid().querySelectorAll<HTMLElement>('thead [data-column]')].map((th) => th.dataset.column)

  test('DG-18 pinning is logical: insets from the inline start and end, the selection column counted, identical in RTL and LTR; too narrow a grid stops pinning', () => {
    for (const language of ['ar', 'en'] as const) {
      show({ columns: WIDE, selectionMode: 'multiple' }, { language })
      const cells = [...bodyRows()[0]!.querySelectorAll<HTMLElement>('[aria-colindex]')]
      expect(cells.map((c) => [c.dataset.pin ?? null, c.style.insetInlineStart, c.style.insetInlineEnd])).toEqual([['start', '0', ''], ['start', '48px', ''], [null, '', ''], [null, '', ''], ['end', '', '0']].map((e) => e.map((v) => (v === '0' ? expect.stringMatching(/^0(px)?$/) : v))))
      cleanup()
    }
    show({ columns: WIDE, initialWidth: 360 })
    expect([grid().querySelector('[data-pin]'), order()[0]]).toEqual([null, 'name'])
  })

  test('DG-19 resizing: Shift+arrow towards the inline end widens in both directions, limits hold, a dragged handle follows the pointer and Escape puts the width back', () => {
    for (const [language, wider, sign] of [['ar', 'ArrowLeft', -1], ['en', 'ArrowRight', 1]] as const) {
      show({ columns: WIDE.map((c) => (c.key === 'city' ? { ...c, maxWidth: 190 } : c)) }, { language })
      focus(sortButton('المدينة'))
      press(wider, { shiftKey: true })
      expect(widthOf('المدينة')).toBe('166px')
      expect(status()).toMatch(/166|١٦٦/)
      for (let i = 0; i < 4; i++) press(wider, { shiftKey: true })
      expect(widthOf('المدينة')).toBe('190px')
      const handle = header('المدينة').querySelector("[data-slot='resizer']")!
      pointerDown(handle, 500)
      pointer('pointermove', 500 - 40 * sign)
      expect(widthOf('المدينة')).toBe('150px')
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(widthOf('المدينة')).toBe('190px')
      // A column pinned to the end grows from its other edge.
      pointerDown(header('رقم').querySelector("[data-slot='resizer']")!, 500)
      pointer('pointermove', 500 - 30 * sign)
      pointer('pointerup', 500 - 30 * sign)
      expect(widthOf('رقم')).toBe('130px')
      cleanup()
    }
  })

  test('DG-20 moving a column: Ctrl+Shift+arrow moves it that way on screen and focus goes with it; a drag drops it on the logical side; pinned zones do not mix', () => {
    const plain = WIDE.map(({ pin: _pin, ...column }) => column)
    show({ columns: plain })
    focus(sortButton('العميل'))
    press('ArrowLeft', { shiftKey: true, ctrlKey: true })
    expect([order(), document.activeElement === sortButton('العميل'), status()]).toEqual([['city', 'name', 'total', 'id'], true, 'نُقل عمود العميل إلى الموضع ٢ من ٤'])
    // RTL: the last column is on the left. Box of each header, 100px wide, from the right.
    ;[...grid().querySelectorAll<HTMLElement>('thead [data-column]')].forEach((th, i) => (th.getBoundingClientRect = () => ({ left: 300 - i * 100, right: 400 - i * 100, width: 100 }) as DOMRect))
    pointerDown(sortButton('المدينة'), 350)
    pointer('pointermove', 120) // over «total», its left half: after it
    expect(header('المبلغ').getAttribute('data-drop')).toBe('after')
    pointer('pointerup', 120)
    fireEvent.click(sortButton('المدينة')) // the click a browser sends after the release
    expect([order(), header('المدينة').getAttribute('aria-sort')]).toEqual([['name', 'total', 'city', 'id'], 'none'])
    cleanup()
    show({ columns: WIDE })
    focus(sortButton('العميل'))
    press('ArrowLeft', { shiftKey: true, ctrlKey: true })
    expect(order()[0]).toBe('name')
  })

  test('DG-21 the Columns menu does all of it without a drag: hide, pin, group, move, restore; the last column cannot be hidden', () => {
    show()
    const open = (column: string) => {
      fireEvent.click(screen.getByRole('button', { name: 'الأعمدة' }))
      fireEvent.click(screen.getByRole('menuitem', { name: column }))
    }
    open('المدينة')
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'إظهار العمود' }))
    expect(order()).toEqual(['name', 'total'])
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'إظهار العمود' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'في آخر الجدول' }))
    expect([order(), header('المدينة').getAttribute('data-pin')]).toEqual([['name', 'total', 'city'], 'end'])
    open('المدينة')
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'تجميع الصفوف حسبه' }))
    expect(bodyRows()[0]!.hasAttribute('data-group')).toBe(true)
    fireEvent.click(screen.getByRole('menuitem', { name: 'إعادة الأعمدة كما كانت' }))
    expect(order()).toEqual(['name', 'city', 'total'])
    cleanup()
    show({ defaultState: { hidden: new Set(['city', 'total']) } })
    open('العميل')
    expect(screen.getByRole('menuitemcheckbox', { name: 'إظهار العمود' }).getAttribute('aria-disabled')).toBe('true')
  })

  test('DG-22 state and selection can be controlled, a saved view survives a round trip with its pins, and a broken one is an error, not a throw', () => {
    const onStateChange = vi.fn()
    show({ state: DEFAULT_DATA_GRID_STATE, onStateChange, selectionMode: 'multiple', selectedKeys: ['b'] })
    fireEvent.click(sortButton('العميل'))
    expect([names()[0], onStateChange.mock.calls.length, bodyRows()[1]!.getAttribute('aria-selected')]).toEqual(['أحمد', 1, 'true'])
    const view: DataGridState = { ...DEFAULT_DATA_GRID_STATE, sort: [{ column: 'name', dir: 'desc' }], hidden: new Set(['city']), pins: { total: 'end', name: null }, filters: [{ type: 'global', query: 'أحمد' }] }
    expect(parseDataGridState(serializeDataGridState(view))).toEqual(view)
    expect(serializeDataGridState({ ...view, pins: { name: null, total: 'end' } })).toBe(serializeDataGridState(view))
    expect(parseDataGridState(serializeTableState(DEFAULT_TABLE_STATE))).toEqual(DEFAULT_DATA_GRID_STATE) // a view saved by Table
    for (const broken of ['', '{}', '[]', JSON.stringify({ ...JSON.parse(serializeDataGridState(view)), pins: { a: 'left' } })]) expect(parseDataGridState(broken)).toHaveProperty('error')
    cleanup()
    show({ defaultState: view })
    expect([names(), order(), (screen.getByRole('searchbox') as HTMLInputElement).value]).toEqual([['أحمد'], ['name', 'total'], 'أحمد'])
  })
})

describe('DataGrid — out of the grid', () => {
  const format = { locale: 'ar-EG', numerals: 'arab' as const, calendar: 'gregory' as const, currency: 'EGP' }
  const columns: DataGridColumn<Row>[] = [{ key: 'name', header: 'الاسم' }, { key: 'total', header: 'المبلغ', type: 'money' }, { key: 'qty', header: 'الكمية', type: 'number' }, { key: 'date', header: 'التاريخ', type: 'date' }, { key: 'phone', header: 'الهاتف', type: 'phone' }, { key: 'ok', header: 'مدفوع', type: 'boolean' }]
  const row: Row = { id: '1', name: 'أحمد "Khaled", الابن', total: -123450, qty: 1250.5, date: '2026-02-03', phone: '+201012345678', ok: true }
  const source = { rows: [row], columns, format, yes: 'نعم', no: 'لا' }

  test('DG-23 CSV is canonical by default — Latin digits, plain decimals, ISO dates, the currency in the heading — quoted per RFC 4180; the BOM and display values are options', () => {
    const [head, line, ...rest] = dataGridToCsv(source).split('\r\n')
    expect([head, line, rest]).toEqual(['الاسم,المبلغ (EGP),الكمية,التاريخ,الهاتف,مدفوع', '"أحمد ""Khaled"", الابن",-1234.50,1250.5,2026-02-03,+201012345678,true', []])
    expect(dataGridToCsv(source).charCodeAt(0)).not.toBe(0xfeff)
    expect([...new TextEncoder().encode(dataGridToCsv(source, { bom: true }))].slice(0, 3)).toEqual([0xef, 0xbb, 0xbf])
    const shown = dataGridToCsv(source, { values: 'display' }).split('\r\n')
    expect(shown[0]).toContain('المبلغ (ج.م)')
    expect(shown[1]).toContain(',-١\u202f٢٣٤٫٥٠,١\u202f٢٥٠٫٥,٠٣/٠٢/٢٠٢٦,')
    expect(shown[1]).not.toMatch(ISOLATES) // no invisible marks in a file
    expect(shown[1]!.endsWith('نعم')).toBe(true)
  })

  test('DG-24 text that a spreadsheet would run as a formula is guarded, typed values never are, and `keep` writes it untouched', () => {
    const rows = [{ ...row, name: '=HYPERLINK("http://x")' }, { ...row, name: '@SUM(A1)' }, { ...row, name: '' }]
    const lines = dataGridToTsv({ ...source, rows, columns: columns.slice(0, 2) }).split('\r\n')
    expect(lines).toEqual(['"\'=HYPERLINK(""http://x"")"', "'@SUM(A1)", ''].map((name) => `${name}\t-1234.50`))
    expect(dataGridToTsv({ ...source, rows, columns: columns.slice(0, 1) }, { formulas: 'keep' }).split('\r\n')[1]).toBe('@SUM(A1)')
    expect(dataGridToTsv({ ...source, rows: [{ ...row, name: 'سطر\nثانٍ\tهنا' }], columns: columns.slice(0, 1) })).toBe('"سطر\nثانٍ\tهنا"')
  })

  const copy = () => {
    const setData = vi.fn()
    const event = createEvent.copy(document.activeElement!)
    Object.defineProperty(event, 'clipboardData', { value: { setData } })
    fireEvent(document.activeElement!, event)
    return setData.mock.calls[0]?.[1] as string | undefined
  }

  test('DG-25 copying gives the selected rows as canonical TSV in the order on screen, those the search now hides included, or else the focused cell', () => {
    show({ selectionMode: 'multiple', defaultState: { sort: [{ column: 'total', dir: 'asc' }] } })
    focus(within(bodyRows()[1]!).getByRole('rowheader'))
    press('ArrowLeft')
    press('ArrowLeft')
    expect(copy()).toBe('99.00')
    fireEvent.click(screen.getByRole('checkbox', { name: 'تحديد أحمد' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'تحديد آدم' }))
    expect([copy(), status()]).toEqual(['آدم\tالقاهرة\t3.00\r\nأحمد\tالقاهرة\t1250.50', 'نُسخ صفّان'])
    search('احمد')
    focus(within(bodyRows()[0]!).getByRole('rowheader'))
    expect(copy()).toBe('أحمد\tالقاهرة\t1250.50\r\nآدم\tالقاهرة\t3.00')
  })

  test('DG-26 the Export menu downloads an Excel-ready file named after the grid, and copies through the clipboard, saying when it could not', async () => {
    const blobs: Blob[] = []
    const files: string[] = []
    URL.createObjectURL = (blob) => (blobs.push(blob as Blob), 'blob:x')
    URL.revokeObjectURL = () => {}
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      files.push(this.download)
    })
    show({ selectionMode: 'multiple', defaultSelectedKeys: ['a'] })
    const choose = (name: string) => {
      fireEvent.click(screen.getByRole('button', { name: 'تصدير' }))
      fireEvent.click(screen.getByRole('menuitem', { name }))
    }
    choose('ملف CSV')
    choose('ملف CSV للصفوف المحددة')
    expect(files).toEqual(['العملاء.csv', 'العملاء.csv'])
    const text = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as ArrayBuffer)
      reader.readAsArrayBuffer(blobs[1]!)
    })
    expect([...new Uint8Array(text)].slice(0, 3)).toEqual([0xef, 0xbb, 0xbf])
    expect(new TextDecoder().decode(text)).toBe('العميل,المدينة,المبلغ (EGP)\r\nأحمد,القاهرة,1250.50')
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    choose('نسخ الصفوف المحددة')
    await act(async () => {}) // the clipboard answers
    expect([writeText.mock.lastCall![0], status()]).toEqual(['أحمد\tالقاهرة\t1250.50', 'نُسخ صف واحد'])
    choose('نسخ الصفوف المحددة')
    await act(async () => {}) // the clipboard answers
    expect(status()).toContain('تعذّر النسخ')
  })

  test('DG-27 printing puts every row and column in the page up to the limit, says what was left out, and goes back to a window afterwards', () => {
    show({ rows: many(500), printRows: 300, selectionMode: 'multiple' })
    const before = bodyRows().length
    act(() => void window.dispatchEvent(new Event('beforeprint')))
    expect([bodyRows().length, grid().querySelectorAll("tbody [data-slot='gap']").length, grid().querySelector('col'), grid().querySelector('thead button')]).toEqual([300, 0, null, null])
    expect(screen.getByText('طُبع أول ٣٠٠ من أصل ٥٠٠. للقائمة كاملة استخدم التصدير.')).toBeTruthy()
    act(() => void window.dispatchEvent(new Event('afterprint')))
    expect(bodyRows()).toHaveLength(before)
    const print = recipe.slice(recipe.indexOf('@media print'))
    for (const rule of ['overflow: visible', 'max-block-size: none', 'display: table-header-group', 'break-inside: avoid', 'display: table-row-group']) expect(print).toContain(rule)
  })
})

describe('DataGrid — scale', () => {
  test('DG-28 both axes are windows: a wide grid renders the columns in view, the RTL scroll offset is read as a distance from the inline start, and gaps keep every width', () => {
    const columns = Array.from({ length: 60 }, (_, i): DataGridColumn<Row> => ({ key: `c${i}`, header: `عمود ${i}`, width: 150, accessor: (row) => `${row.id}/${i}`, ...(i === 0 ? { pin: 'start' as const } : {}) }))
    for (const [language, sign] of [['ar', -1], ['en', 1]] as const) {
      show({ rows: many(1000), columns }, { language })
      const shown = () => [...grid().querySelectorAll<HTMLElement>('thead [data-column]')].map((th) => th.dataset.column)
      const sum = () => [...grid().querySelectorAll<HTMLElement>('col')].reduce((total, col) => total + parseFloat(col.style.inlineSize), 0)
      expect([shown().length < 12, shown()[0], sum(), grid().getAttribute('aria-colcount')]).toEqual([true, 'c0', 9000, '60'])
      scroller().scrollLeft = 4500 * sign
      fireEvent.scroll(scroller())
      // 4500px past the pinned column: c31 is the first in view, with the overscan before it.
      expect([shown()[0], shown().includes('c31'), shown().includes('c10'), shown().length < 14, sum()]).toEqual(['c0', true, false, true, 9000])
      expect(header('عمود 31').getAttribute('aria-colindex')).toBe('32')
      cleanup()
    }
  })

  test('DG-29 100,000 rows: about a screenful in the DOM at any offset, and the first render, a sort and a select-all each stay inside a generous budget', { timeout: 60_000 }, () => {
    const rows = many(100_000)
    const timed = (work: () => void) => {
      const start = performance.now()
      work()
      return performance.now() - start
    }
    expect(timed(() => void show({ rows, selectionMode: 'multiple' }))).toBeLessThan(10_000)
    expect([grid().getAttribute('aria-rowcount'), bodyRows().length < 40]).toEqual(['100002', true])
    for (const top of [400_000, 3_999_999, 20_000]) {
      scroller().scrollTop = top
      fireEvent.scroll(scroller())
      expect(bodyRows().length).toBeLessThan(40)
      expect(bodyRows().length).toBeGreaterThan(12)
    }
    const gaps = [...grid().querySelectorAll<HTMLElement>("tbody > [data-slot='gap'] > td")].reduce((sum, td) => sum + parseFloat(td.style.blockSize), 0)
    expect(gaps + bodyRows().length * 40).toBe(4_000_000)
    expect(timed(() => fireEvent.click(sortButton('المبلغ')))).toBeLessThan(10_000)
    expect(timed(() => fireEvent.click(screen.getByRole('checkbox', { name: /كل الصفوف/ })))).toBeLessThan(10_000)
    expect(status()).toBe('١٠٠\u202f٠٠٠ صف محدد')
  })

  test('DG-30 seeded property (mulberry32, seed 20261223, 600 cases): the slots always hold the window and the kept item once, in order, and together with the gaps fill the whole length', () => {
    let seed = 20261223
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const int = (max: number) => Math.floor(random() * (max + 1))
    for (let i = 0; i < 600; i++) {
      const sizes = Array.from({ length: int(40) }, () => 1 + int(200))
      const start = int(sizes.length)
      const end = start + int(sizes.length - start)
      const keep = int(sizes.length + 1) - 1
      const extra = int(50)
      const slots = slotsOf(sizeCache(sizes), sizes.length, { start, end }, keep, extra)
      const items = slots.flatMap((slot) => (slot.kind === 'item' ? [slot.index] : []))
      const expected = sizes.map((_, index) => index).filter((index) => (index >= start && index < end) || index === keep)
      expect(items).toEqual(expected)
      expect(slots.reduce((sum, slot) => sum + (slot.kind === 'gap' ? slot.size : sizes[slot.index]!), 0)).toBe(sizes.reduce((a, b) => a + b, 0) + extra)
      // Every item starts where it would if nothing were left out.
      let offset = 0
      for (const slot of slots) {
        if (slot.kind === 'item') expect(offset).toBe(sizes.slice(0, slot.index).reduce((a, b) => a + b, 0))
        offset += slot.kind === 'gap' ? slot.size : sizes[slot.index]!
      }
    }
  })
})

describe('DataGrid — adoption', () => {
  test('DG-31 useDataGrid drives a bare <input> and a bare <table> with no hayzo component and no scope: Arabic by default, options override', () => {
    function Bare({ locale }: { locale?: string }) {
      const grid = useDataGrid({ label: 'Clients', rows: PEOPLE, columns: COLUMNS, locale })
      return (
        <>
          <input {...grid.getSearchInputProps()} />
          <div {...grid.getScrollProps()}>
            <table {...grid.getGridProps()}>
              <thead>
                <tr {...grid.getHeaderRowProps()}>{grid.visibleColumns.map((c) => <th key={c.key} {...grid.getHeaderCellProps(c)}><button {...grid.getSortButtonProps(c)}>{c.column.header}</button></th>)}</tr>
              </thead>
              <tbody>
                {grid.rowSlots.map((slot) => (slot.kind === 'gap' ? null : <tr key={slot.key} {...grid.getRowProps(slot)}>{grid.visibleColumns.map((c) => <td key={c.key} {...grid.getCellProps(slot, c)}>{grid.formatCell(c.column, slot.item.row[c.key as keyof Row]).text}</td>)}</tr>))}
              </tbody>
            </table>
          </div>
          <p {...grid.getHintProps()}>{grid.text.hint}</p>
          <p {...grid.getStatusProps()}>{grid.status}</p>
        </>
      )
    }
    render(<Bare />)
    const input = screen.getByRole<HTMLInputElement>('searchbox', { name: 'بحث في الجدول' })
    fireEvent.change(input, { target: { value: 'ابراهيم' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(bodyRows().map((r) => r.textContent)).toEqual(['إبراهيمطنطا٩٩٫٠٠'])
    focus(screen.getByRole('button', { name: 'العميل' }))
    press('ArrowLeft') // rtl without a scope
    press('ArrowDown')
    expect(at()).toEqual([2, 2])
    cleanup()
    render(<Bare locale="en-US" />)
    expect([screen.getByRole('searchbox', { name: 'Search the table' }) !== null, bodyRows()[0]!.lastElementChild!.textContent]).toEqual([true, '1,250.50'])
  })

  test('DG-32 root passthrough, ref to the grid, rows without an id are told apart by position with one warning, and inline columns do not reset anything', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const ref = createRef<HTMLTableElement>()
    const ui = (n: number) => <DataGrid ref={ref} id="g" className="x" data-testid="t" data-n={n} label="بلا معرّف" selectionMode="multiple" rows={LOOSE} columns={[{ key: 'name', header: 'الاسم', cell: (row) => row.name }]} />
    let bump = () => {}
    function Host() {
      const [n, set] = useState(0)
      bump = () => set(n + 1)
      return ui(n)
    }
    inScope(<Host />)
    const root = screen.getByTestId('t')
    expect([root.id, root.className, root.dataset.hz, ref.current === grid(), warn.mock.calls.length]).toEqual(['g', 'x', 'data-grid', true, 1])
    expect(warn.mock.calls[0]![0]).toContain('rowKey')
    fireEvent.click(screen.getByRole('checkbox', { name: 'تحديد ب' }))
    act(() => bump())
    expect([root.dataset.n, screen.getByRole<HTMLInputElement>('checkbox', { name: 'تحديد ب' }).checked]).toEqual(['1', true])
  })
  const LOOSE = [{ name: 'أ' }, { name: 'ب' }]
})

describe('DataGrid — review', () => {
  const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: `تحديد ${name}` })

  test('DG-36 a controlled grid whose parent refuses a change stays where it was: the same action asks for the same change again', () => {
    const onStateChange = vi.fn()
    const onSelectionChange = vi.fn()
    show({ state: DEFAULT_DATA_GRID_STATE, onStateChange, selectionMode: 'multiple', selectedKeys: [], onSelectionChange })
    fireEvent.click(box('أحمد'))
    fireEvent.click(box('أحمد'))
    expect(onSelectionChange.mock.calls.map((c) => c[0])).toEqual([['a'], ['a']])
    focus(sortButton('المدينة'))
    press('ArrowLeft', { shiftKey: true, ctrlKey: true })
    press('ArrowLeft', { shiftKey: true, ctrlKey: true })
    expect(onStateChange.mock.calls.map((c) => c[0].columnOrder)).toEqual([['name', 'total', 'city'], ['name', 'total', 'city']])
    cleanup()
    // An action that says nothing in the status region.
    onStateChange.mockClear()
    show({ state: { ...DEFAULT_DATA_GRID_STATE, groupBy: ['city'] }, onStateChange })
    const toggle = screen.getByRole('button', { name: 'توسيع المدينة: القاهرة' })
    fireEvent.click(toggle)
    fireEvent.click(toggle)
    expect(onStateChange.mock.calls.map((c) => [...c[0].expanded])).toEqual([['group:city=القاهرة'], ['group:city=القاهرة']])
  })

  test('DG-37 searching again for the same thing is not a change, and a saved view that brings back an earlier search shows it in the field', () => {
    const onStateChange = vi.fn()
    let apply: (state: DataGridState) => void = () => {}
    function Host() {
      const [state, setState] = useState<DataGridState>(DEFAULT_DATA_GRID_STATE)
      apply = setState
      return <DataGrid label="العملاء" rows={PEOPLE} columns={COLUMNS} state={state} onStateChange={(next, details) => (onStateChange(next, details), setState(next))} />
    }
    inScope(<Host />)
    const field = () => screen.getByRole<HTMLInputElement>('searchbox').value
    search('احمد')
    search('احمد')
    expect(onStateChange).toHaveBeenCalledTimes(1)
    act(() => apply(DEFAULT_DATA_GRID_STATE))
    expect([field(), names().length]).toEqual(['', 4])
    act(() => apply({ ...DEFAULT_DATA_GRID_STATE, filters: [{ type: 'global', query: 'احمد' }] }))
    expect([field(), names()]).toEqual(['احمد', ['أحمد']])
    cleanup()
    // A parent that answers late does not take back what was typed meanwhile.
    let answer = () => {}
    function Slow() {
      const [state, setState] = useState<DataGridState>(DEFAULT_DATA_GRID_STATE)
      return <DataGrid label="العملاء" rows={PEOPLE} columns={COLUMNS} state={state} onStateChange={(next) => void (answer = () => setState(next))} />
    }
    inScope(<Slow />)
    search('ا')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ابت' } })
    act(() => answer())
    expect(field()).toBe('ابت')
  })

  test('DG-38 the browser pulls the scroll back when a filter shortens the list; when the list is long again the rows in the DOM are the ones on screen', () => {
    show({ rows: many(5000), toolbar: true })
    // jsdom has no layout: an offset that never exceeds the length of the list, as in a browser.
    let offset = 0
    const longest = () => Math.max(0, Number(grid().getAttribute('aria-rowcount')) * 40 - 480)
    Object.defineProperty(scroller(), 'scrollTop', { configurable: true, get: () => (offset = Math.min(offset, longest())), set: (value: number) => void (offset = Math.min(value, longest())) })
    scroller().scrollTop = 100_000
    fireEvent.scroll(scroller())
    search('عميل 4999')
    expect(names()).toEqual(['عميل 4999'])
    fireEvent.scroll(scroller())
    search('')
    expect(Number(bodyRows()[0]!.getAttribute('aria-rowindex'))).toBe(2)
  })

  test('DG-39 on a narrow screen, where pinning stops, a column still moves only inside its own zone, and Home brings the selection column into view', () => {
    const onStateChange = vi.fn()
    show({ onStateChange, initialWidth: 360, selectionMode: 'multiple', columns: [{ ...COLUMNS[0]!, width: 200, pin: 'start' }, { ...COLUMNS[1]!, width: 200 }, { ...COLUMNS[2]!, width: 200 }] })
    focus(sortButton('العميل'))
    press('ArrowLeft', { shiftKey: true, ctrlKey: true })
    expect([onStateChange.mock.calls.length, status()]).toEqual([0, ''])
    focus(within(bodyRows()[0]!).getByRole('rowheader'))
    press('End')
    expect(scroller().scrollLeft).toBeLessThan(0)
    press('Home')
    expect([at(), scroller().scrollLeft + 0]).toEqual([[2, 1], 0])
  })

  test('DG-40 clearing the selection takes its button away, and focus goes to the grid instead of the page', () => {
    show({ selectionMode: 'multiple', defaultSelectedKeys: ['a'] })
    const clear = screen.getByRole('button', { name: 'إلغاء التحديد' })
    focus(clear)
    fireEvent.click(clear)
    expect(document.activeElement).not.toBe(document.body)
    expect(grid().contains(document.activeElement)).toBe(true)
  })

  test('DG-41 exportOptions hold for the downloaded file, the clipboard never carries a BOM, and copying one cell does not claim a row', async () => {
    const blobs: Blob[] = []
    URL.createObjectURL = (blob) => (blobs.push(blob as Blob), 'blob:x')
    URL.revokeObjectURL = () => {}
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    show({ exportOptions: { bom: false } })
    fireEvent.click(screen.getByRole('button', { name: 'تصدير' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'ملف CSV' }))
    const first = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as ArrayBuffer)
      reader.readAsArrayBuffer(blobs[0]!)
    })
    expect(new Uint8Array(first)[0]).not.toBe(0xef)
    cleanup()
    show({ exportOptions: { bom: true }, selectionMode: 'multiple' })
    const copy = () => {
      const setData = vi.fn()
      const event = createEvent.copy(document.activeElement!)
      Object.defineProperty(event, 'clipboardData', { value: { setData } })
      fireEvent(document.activeElement!, event)
      return setData.mock.calls[0]?.[1] as string
    }
    focus(within(bodyRows()[0]!).getByRole('rowheader'))
    expect([copy(), status()]).toEqual(['أحمد', 'نُسخت الخلية'])
    press(' ')
    expect([copy(), status()]).toEqual(['أحمد\tالقاهرة\t1250.50', 'نُسخ صف واحد'])
  })

  test('DG-42 a formula hiding in a typed column is guarded too; every real amount, number and phone is still written untouched', () => {
    const typed: DataGridColumn<Record<string, unknown>>[] = [{ key: 'qty', header: 'ك', type: 'number' }, { key: 'phone', header: 'ه', type: 'phone' }, { key: 'date', header: 'ت', type: 'date' }, { key: 'total', header: 'م', type: 'money' }, { key: 'ok', header: 'د', type: 'boolean' }]
    const source = { columns: typed, format: { locale: 'ar-EG', numerals: 'arab' as const, calendar: 'gregory' as const, currency: 'EGP' }, yes: 'نعم', no: 'لا' }
    const evil = '=1+cmd|A1'
    const attack = { qty: evil, phone: '+20+cmd|A1', date: '@SUM(A1)', total: '-A1', ok: evil }
    for (const values of ['canonical', 'display'] as const) {
      expect(dataGridToTsv({ ...source, rows: [attack] }, { values }).split('\t').every((cell) => cell.startsWith("'")), values).toBe(true)
      expect(dataGridToTsv({ ...source, rows: [{ qty: -1250.5, phone: '+201012345678', date: '2026-12-23', total: -123450, ok: true }] }, { values })).not.toContain("'")
    }
    expect(dataGridToTsv({ ...source, rows: [{ qty: '-0.5', phone: '+20 10-1234 (5)', date: null, total: -5, ok: null }] })).toBe('-0.5\t+20 10-1234 (5)\t\t-0.05\t')
  })

  test('DG-43 StrictMode and leaving in the middle of a drag: no listener stays on the window, and nothing moves afterwards', () => {
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    const onStateChange = vi.fn()
    const { unmount } = inScope(<StrictMode><DataGrid label="العملاء" rows={PEOPLE} columns={COLUMNS} onStateChange={onStateChange} /></StrictMode>)
    fireEvent.click(sortButton('العميل'))
    expect([onStateChange.mock.calls.length, names()[0]]).toEqual([1, 'آدم'])
    pointerDown(header('المدينة').querySelector("[data-slot='resizer']")!, 500)
    pointer('pointermove', 460)
    unmount()
    const ours = (calls: readonly (readonly unknown[])[]) => calls.filter(([type]) => ['pointermove', 'pointerup', 'pointercancel', 'beforeprint', 'afterprint'].includes(type as string)).map(([type]) => type).sort()
    expect(ours(removed.mock.calls)).toEqual(ours(added.mock.calls))
    const before = onStateChange.mock.calls.length
    act(() => void window.dispatchEvent(new MouseEvent('pointermove', { clientX: 300 })))
    expect(onStateChange).toHaveBeenCalledTimes(before)
  })

  test('DG-44 search takes Extended digits, tashkeel, tatweel, NBSP and direction marks; Shift+arrow back takes rows out of the range again', () => {
    const rows = [...PEOPLE, { id: 'e', name: 'مُصطفى علي', total: 1, phone: '+201098765432' }]
    const onSelectionChange = vi.fn()
    show({ rows, selectionMode: 'multiple', onSelectionChange, columns: [...COLUMNS, { key: 'phone', header: 'الهاتف', type: 'phone' }] })
    for (const query of ['۰۱۰۹۸۷', '\u200f٠١٠\u00a0٩٨٧', 'مصـــطفي', 'مُصْطَفى\u00a0علي']) {
      search(query)
      expect(names(), JSON.stringify(query)).toEqual(['مُصطفى علي'])
    }
    search('')
    focus(within(bodyRows()[0]!).getByRole('rowheader'))
    press('ArrowDown', { shiftKey: true })
    press('ArrowDown', { shiftKey: true })
    press('ArrowUp', { shiftKey: true })
    expect(onSelectionChange.mock.lastCall![0]).toEqual(['a', 'b'])
  })

  test('DG-45 props that change later are obeyed: rows follow the selection mode, and a reload does not repeat what the status said before it', () => {
    let set: (props: Partial<DataGridProps<Row>>) => void = () => {}
    function Host() {
      const [props, setProps] = useState<Partial<DataGridProps<Row>>>({ selectionMode: 'multiple' })
      set = setProps
      return <DataGrid label="العملاء" rows={PEOPLE} columns={COLUMNS} {...props} />
    }
    inScope(<Host />)
    fireEvent.click(sortButton('العميل'))
    expect(status()).toBe('ترتيب تصاعدي حسب العميل')
    act(() => set({ selectionMode: 'multiple', loading: true }))
    expect(status()).toBe('جارٍ التحميل…')
    act(() => set({ selectionMode: 'multiple' }))
    expect(status()).toBe('')
    act(() => set({ selectionMode: 'single' }))
    expect([screen.queryAllByRole('checkbox').length, screen.getAllByRole('radio').length]).toEqual([0, 4])
  })
})

describe('DataGrid — gates', () => {
  const Sample = () => (
    <>
      <DataGrid label="الكل" rows={PEOPLE} columns={[{ ...COLUMNS[0]!, pin: 'start' }, COLUMNS[1]!, { ...COLUMNS[2]!, aggregate: 'avg' }, { key: 'date', header: 'التاريخ', type: 'date', sortable: false }, { key: 'id', header: 'رقم', type: 'code', pin: 'end' }]} selectionMode="multiple" defaultSelectedKeys={['a']} rowDisabled={(row) => row.id === 'c'} defaultState={{ sort: [{ column: 'total', dir: 'desc' }, { column: 'id', dir: 'asc' }] }} />
      <DataGrid label="مجموعات" rows={many(60)} columns={COLUMNS} defaultState={{ groupBy: ['city'], expanded: new Set(['group:city=القاهرة']) }} toolbar={false} />
      <DataGrid label="خطأ" rows={[]} columns={COLUMNS} error="تعذّر" onRetry={() => {}} toolbar={false} />
    </>
  )

  test('DG-33 identical behaviour DOM in every experience selection', { timeout: EVERY_SELECTION_TIMEOUT }, () => {
    const shape = expectIdenticalBehaviorDom(<Sample />)
    for (const hook of ['role=grid', 'aria-sort=ascending', 'aria-selected=true', 'data-pin=end', 'data-group=', 'aria-expanded=true', 'data-slot=resizer', 'role=alert']) expect(shape, hook).toContain(hook)
  })

  test('DG-34 data-grid.css is layered, colour-free and reads only its own tokens; text keeps 4.5:1 and boundaries 3:1 on every fill, light and dark', () => {
    const used = expectRecipeReadsOnlyOwnTokens(recipe, 'data-grid', layer)
    expect(used).toEqual(layer.tokens.map((t) => `--hz-${t.path.replace(/\./g, '-')}`).sort())
    expectTokenNamesFollowOwnership(layer)
    const v = (name: string) => `--hz-component-data-grid-${name}`
    const fills = ['background', 'row-hover', 'row-selected', 'header-background', 'group-background']
    for (const { variables, selection } of resolveWithComponentLayer(layer)) {
      const ratio = (a: string, b: string) => contrastRatio(parseColor(variables[v(a)]!)!, parseColor(variables[v(b)]!)!)
      const where = JSON.stringify(selection)
      for (const fill of fills) {
        expect(ratio('foreground', fill), `foreground on ${fill} ${where}`).toBeGreaterThanOrEqual(4.5)
        expect(ratio('muted', fill), `muted on ${fill} ${where}`).toBeGreaterThanOrEqual(4.5)
        expect(ratio('focus-color', fill), `focus on ${fill} ${where}`).toBeGreaterThanOrEqual(3)
      }
      for (const [ink, fill, least] of [['header-color', 'header-background', 4.5], ['danger', 'background', 4.5], ['accent', 'header-background', 4.5], ['pin-edge-color', 'background', 3]] as const) expect(ratio(ink, fill), `${ink} on ${fill} ${where}`).toBeGreaterThanOrEqual(least)
      // The selection count and the print note sit on the page, not on the grid.
      for (const ink of ['foreground', 'muted']) expect(contrastRatio(parseColor(variables[v(ink)]!)!, parseColor(variables['--hz-color-surface-canvas']!)!), `${ink} on canvas ${where}`).toBeGreaterThanOrEqual(4.5)
    }
    for (const font of ['IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro']) for (const [, line] of recipe.matchAll(/line-height: ([\d.]+)/g)) expect(Number(line), font).toBeGreaterThanOrEqual(safeLineHeight(font, { lines: 'multi' }))
    expect(recipe).not.toMatch(/letter-spacing|overflow: hidden/)
    expect(recipe).toMatch(/@media \(hover: hover\)/)
    expect(recipe).toMatch(/@media \(forced-colors: active\)/)
  })

  test('DG-35 the contract anatomy is exactly the rendered slots, each has a selector in the recipe or is structure, and its tests exist', () => {
    const { container } = inScope(<Sample />)
    expectContractMatchesDom(DATA_GRID_CONTRACT, container.querySelectorAll("[data-hz='data-grid']"), { notRendered: ['print-note'] })
    // Styled through their element (`th`, `tfoot`) or by the component they come from.
    const structure = ['trigger', 'header-cell', 'totals']
    expect(DATA_GRID_CONTRACT.anatomy.filter((slot) => slot !== 'root' && !recipe.includes(`[data-slot='${slot}']`))).toEqual(structure)
    expect(DATA_GRID_CONTRACT.tests).toHaveLength(45)
  })
})
