import { useMemo, useState } from 'react'
import { Button, useExperience } from '@hayzo/react'
import { DataGrid, type DataGridColumn } from '@hayzo/react/components/data-grid'

interface Invoice {
  id: string
  customer: string
  branch: string
  phone: string
  date: string
  total: number
  balance: number
  items: number
  discount: number | null
  paid: boolean
  note: string | null
}

const PEOPLE = ['أحمد Khaled', 'إبراهيم عبد الله', 'فاطمة الزهراء', 'مُصطفى محمود', 'Sara Mansour', 'عبد الرحمن السيد', 'لمى يوسف', 'منى سالم', 'شركة Nile Foods للتوزيع', 'مؤسسة الأَمَل للتوريدات العمومية والمقاولات']
const BRANCHES = ['المعادي', 'مدينة نصر', 'سموحة', 'طنطا', 'City Stars']
const NOTES = [null, 'تسليم صباحي', 'Deliver to gate 3، من فضلكم', null, 'سَدَّدَ العميلُ نصفَ المبلغ']

/** A fixed sequence: the same rows on every load. */
function invoices(count: number): Invoice[] {
  let seed = 20261223
  const next = (max: number) => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % max
  }
  return Array.from({ length: count }, (_, i) => {
    const total = 1500 + next(9_000_000)
    return {
      id: `INV-2026-${String(i + 1).padStart(5, '0')}`,
      customer: PEOPLE[next(PEOPLE.length)]!,
      branch: BRANCHES[next(BRANCHES.length)]!,
      phone: `+2010${String(10_000_000 + next(89_999_999)).padStart(8, '0')}`,
      date: `2026-${String(1 + next(12)).padStart(2, '0')}-${String(1 + next(28)).padStart(2, '0')}`,
      total,
      balance: next(4) === 0 ? -next(total) : next(total),
      items: 1 + next(1400),
      discount: next(3) === 0 ? null : next(300) / 10,
      paid: next(3) > 0,
      note: NOTES[next(NOTES.length)]!,
    }
  })
}

const COLUMNS: { ar: DataGridColumn<Invoice>[]; en: DataGridColumn<Invoice>[] } = {
  ar: columns({ id: 'رقم الفاتورة', customer: 'العميل', total: 'المبلغ', balance: 'الرصيد', date: 'التاريخ', branch: 'الفرع', phone: 'الهاتف', items: 'الأصناف', discount: 'الخصم', paid: 'مدفوعة', note: 'ملاحظات' }),
  en: columns({ id: 'Invoice', customer: 'Customer', total: 'Amount', balance: 'Balance', date: 'Date', branch: 'Branch', phone: 'Phone', items: 'Items', discount: 'Discount', paid: 'Paid', note: 'Notes' }),
}
function columns(header: Record<string, string>): DataGridColumn<Invoice>[] {
  return [
    { key: 'customer', header: header.customer!, width: 200, pin: 'start' },
    { key: 'id', header: header.id!, type: 'code' },
    { key: 'date', header: header.date!, type: 'date' },
    { key: 'total', header: header.total!, type: 'money', currency: 'EGP', aggregate: 'sum' },
    { key: 'balance', header: header.balance!, type: 'money', currency: 'EGP', aggregate: 'sum' },
    { key: 'branch', header: header.branch! },
    { key: 'phone', header: header.phone!, type: 'phone' },
    { key: 'items', header: header.items!, type: 'number', aggregate: 'avg' },
    { key: 'discount', header: header.discount!, type: 'number', percent: true, fractionDigits: 1 },
    { key: 'paid', header: header.paid!, type: 'boolean' },
    { key: 'note', header: header.note!, width: 220 },
  ]
}

function DataGridLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const cols = ar ? COLUMNS.ar : COLUMNS.en
  const [many, setMany] = useState(false)
  const rows = useMemo(() => invoices(many ? 100_000 : 5_000), [many])
  const few = useMemo(() => rows.slice(0, 40), [rows])
  const [failed, setFailed] = useState(true)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 40 }}>
      <DataGrid
        label={t('الفواتير', 'Invoices')}
        rows={rows}
        columns={cols}
        selectionMode="multiple"
        rowDisabled={(row) => row.items > 1300}
        toolbarActions={<Button tone="neutral" variant="ghost" onPress={() => setMany(!many)}>{many ? t('٥ آلاف صف', '5,000 rows') : t('١٠٠ ألف صف', '100,000 rows')}</Button>}
      />
      <DataGrid
        label={t('الفواتير حسب الفرع', 'Invoices by branch')}
        rows={few}
        columns={cols.filter((column) => ['customer', 'date', 'total', 'balance', 'branch', 'paid'].includes(column.key))}
        visibleRows={7}
        toolbar={false}
        defaultState={{ groupBy: ['branch', 'paid'], expanded: new Set([`group:branch=${few[0]!.branch}`, `group:branch=${few[0]!.branch}/paid=true`]) }}
      />
      <DataGrid
        label={t('فواتير اليوم', "Today's invoices")}
        rows={failed ? [] : few}
        columns={cols.slice(0, 5)}
        visibleRows={5}
        error={failed ? t('تعذّر الوصول إلى الخادم. لم يُفقد شيء من بياناتك.', 'The server could not be reached. None of your data was lost.') : undefined}
        onRetry={() => setFailed(false)}
      />
      <DataGrid label={t('فواتير الأمس', "Yesterday's invoices")} rows={[]} columns={cols.slice(0, 5)} loading toolbar={false} />
      <DataGrid label={t('فواتير جديدة', 'New invoices')} rows={[] as Invoice[]} columns={cols.slice(0, 5)} toolbar={false} empty={t('أول فاتورة تصدرها ستظهر هنا.', 'The first invoice you issue will appear here.')} />
    </div>
  )
}

export const lab = { id: 'data-grid', title: { ar: 'شبكة بيانات', en: 'Data grid' }, component: DataGridLab }
