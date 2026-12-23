import { useMemo, useState } from 'react'
import { formatNumber } from '@hayzo/arabic/number'
import { createTableModel, DEFAULT_TABLE_STATE, type ColumnDef } from '@hayzo/headless/table'
import { useSite } from '../prefs'
import { Canonical, Fact, Facts, PlainField, Samples } from '../ui/kit'
import { T } from '../ui/text'

export const code = `import { createTableModel, DEFAULT_TABLE_STATE } from '@hayzo/headless/table'

const model = createTableModel({ rows, rowKey: (r) => r.id, columns, locale: 'ar', availableWidth: 640,
  state: { ...DEFAULT_TABLE_STATE, sort: [{ column: 'name', dir: 'asc' }] } })`

interface Row { id: string; name: string; branch: string; minor: number }
const ROWS: readonly Row[] = [
  { id: '1', name: 'يوسف عادل', branch: 'فرع ١٠', minor: 125050 }, { id: '2', name: 'أحمد سمير', branch: 'فرع ٢', minor: 90000 }, { id: '3', name: 'بسمة علي', branch: 'فرع ١', minor: 4575 },
  { id: '4', name: 'احمد فؤاد', branch: 'فرع 3', minor: 310000 }, { id: '5', name: 'إيناس كريم', branch: 'فرع ١٠', minor: 72025 }, { id: '6', name: 'تامر حسن', branch: 'فرع ٢', minor: 1500 },
]
const COLUMNS: ColumnDef<Row>[] = [
  { key: 'name', header: 'name', accessor: (r) => r.name, type: 'text' },
  { key: 'branch', header: 'branch', accessor: (r) => r.branch, type: 'text' },
  { key: 'minor', header: 'minor', accessor: (r) => r.minor, type: 'money', aggregate: 'sum' },
]
const HEADS = { name: { ar: 'العميل', en: 'Customer' }, branch: { ar: 'الفرع', en: 'Branch' }, minor: { ar: 'المبلغ', en: 'Amount' } } as const

export default function TableDemo() {
  const { prefs, t, n } = useSite()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ column: string; dir: 'asc' | 'desc' }>({ column: 'name', dir: 'asc' })
  const model = useMemo(() => createTableModel({ rows: ROWS, rowKey: (r) => r.id, columns: COLUMNS, locale: 'ar', availableWidth: 640, state: { ...DEFAULT_TABLE_STATE, sort: [sort], filters: query ? [{ type: 'global', query }] : [] } }), [sort, query])
  const amount = (minor: number) => formatNumber(`${Math.trunc(minor / 100)}.${String(minor % 100).padStart(2, '0')}`, { numerals: prefs.numerals })
  const sum = model.aggregates.minor ?? 0
  return (
    <>
      <PlainField type="search" label={{ ar: 'تصفية', en: 'Filter' }} value={query} onValue={setQuery} dir="auto" />
      <Samples values={['احمد', 'ايناس', 'فرع 10']} onPick={setQuery} />
      <table className="hzs-table">
        <thead><tr>{COLUMNS.map(({ key }) => {
          const on = sort.column === key
          return (
            <th key={key} scope="col" data-numeric={key === 'minor' || undefined} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" onClick={() => setSort({ column: key, dir: on && sort.dir === 'asc' ? 'desc' : 'asc' })}><T text={HEADS[key as keyof typeof HEADS]} /><span aria-hidden="true">{on ? (sort.dir === 'asc' ? '↑' : '↓') : ''}</span></button>
            </th>
          )
        })}</tr></thead>
        <tbody>{model.rows.map(({ key, row }) => <tr key={key}><td><bdi>{row.name}</bdi></td><td>{t({ ar: row.branch, en: row.branch })}</td><td data-numeric=""><bdi dir="ltr">{amount(row.minor)}</bdi></td></tr>)}</tbody>
        <tfoot><tr><th scope="row" colSpan={2}><T text={{ ar: 'المجموع', en: 'Total' }} /></th><td data-numeric=""><bdi dir="ltr">{amount(sum)}</bdi></td></tr></tfoot>
      </table>
      <Facts live>
        <Fact label={{ ar: 'الصفوف', en: 'Rows' }}>{n(model.filteredRows)}</Fact>
        <Fact label={{ ar: 'المجموع المخزّن', en: 'Stored total' }} strong><Canonical value={String(sum)} /></Fact>
      </Facts>
    </>
  )
}
