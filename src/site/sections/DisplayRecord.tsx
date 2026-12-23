/** One stored record under the control bar: the left column of the claim changes, the stored line never does. */
import type { ReactNode } from 'react'
import { formatNumber } from '@hayzo/arabic/number'
import { formatPhone } from '@hayzo/arabic/phone'
import { counted } from '@hayzo/arabic/plural'
import { useSite, type Bi } from '../prefs'
import { Canonical } from '../ui/kit'
import { T } from '../ui/text'
import { DateCell } from './DateCell'

export const RECORD = { amountMinor: 125050, currency: 'EGP', date: '2026-12-23', phone: '+201012345678', orders: 11 } as const
const ORDER = { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }

function Cell({ label, stored, children }: { label: Bi; stored: string; children: ReactNode }) {
  return (
    <div className="hzs-record__cell">
      <dt><T text={label} /></dt>
      <dd className="hzs-record__shown">{children}</dd>
      <dd className="hzs-record__stored"><Canonical value={stored} /></dd>
    </div>
  )
}

export function DisplayRecord() {
  const { prefs, t } = useSite()
  const { numerals } = prefs
  const ar = prefs.language === 'ar'
  const amount = formatNumber(`${Math.floor(RECORD.amountMinor / 100)}.${RECORD.amountMinor % 100}`, { numerals, isolate: true })
  return (
    <div className="hzs-record">
      <p className="hzs-record__intro"><T text={{ ar: 'سجل واحد مخزّن. شريط العرض أعلى الصفحة يغيّر السطر الكبير، ولا يغيّر السطر الصغير.', en: 'One stored record. The display bar at the top changes the large line; it never changes the small one.' }} /></p>
      <dl>
        <Cell label={{ ar: 'المبلغ', en: 'Amount' }} stored={`${RECORD.amountMinor} ${RECORD.currency}`}><span className="hzs-num">{amount}</span> <T text={{ ar: 'ج.م', en: 'EGP' }} /></Cell>
        <Cell label={{ ar: 'التاريخ', en: 'Date' }} stored={RECORD.date}><DateCell iso={RECORD.date} /></Cell>
        <Cell label={{ ar: 'الهاتف', en: 'Phone' }} stored={RECORD.phone}><bdi dir="ltr" className="hzs-num">{formatPhone(RECORD.phone, { numerals })}</bdi></Cell>
        <Cell label={{ ar: 'العدد', en: 'Count' }} stored={String(RECORD.orders)}>{ar ? counted(RECORD.orders, ORDER, { numerals }) : t({ ar: '', en: `${RECORD.orders} orders` })}</Cell>
      </dl>
    </div>
  )
}
