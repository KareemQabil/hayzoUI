import { Table } from '@hayzo/react'
import { useSite } from '../prefs'

const ROWS = [
  { id: 'INV-104', name: { ar: 'أحمد سمير', en: 'Ahmed Samir' }, minor: 125050 },
  { id: 'INV-105', name: { ar: 'إيناس كريم', en: 'Enas Karim' }, minor: 4575 },
  { id: 'INV-106', name: { ar: 'يوسف عادل', en: 'Youssef Adel' }, minor: 310000 },
]

function TableLab() {
  const { t } = useSite()
  return (
    <Table label={t({ ar: 'الفواتير', en: 'Invoices' })} rows={ROWS} rowKey={(r) => r.id} selectionMode="multiple" pageSizes={[10]} columns={[
      { key: 'id', header: t({ ar: 'الرقم', en: 'Number' }), accessor: (r) => r.id, type: 'text' },
      { key: 'name', header: t({ ar: 'العميل', en: 'Customer' }), accessor: (r) => t(r.name), type: 'text' },
      { key: 'minor', header: t({ ar: 'المبلغ (قرش)', en: 'Amount (piastres)' }), accessor: (r) => r.minor, type: 'number' },
    ]} />
  )
}
export const lab = { id: 'table', title: { ar: 'الجدول', en: 'Table' }, component: TableLab }
