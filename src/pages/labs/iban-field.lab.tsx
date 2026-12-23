import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { IbanField, type IbanFieldDetails } from '@hayzo/react/components/iban-field'

const GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(20rem, 100%), 1fr))', gap: 24, inlineSize: '100%' } as const

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  const [iban, setIban] = useState<string | null>(null)
  const [status, setStatus] = useState<IbanFieldDetails['status']>('empty')
  return (
    <div style={GRID}>
      <div>
        <IbanField label={ar ? 'آيبان المورّد' : 'Supplier IBAN'} value={iban} onValueChange={setIban} onStatusChange={setStatus} required description={ar ? 'من كشف الحساب أو تطبيق البنك. نفحص الصيغة فقط.' : 'From the statement or the banking app. Only the format is checked.'} />
        <code dir="ltr">{iban ?? 'null'} · {status}</code>
      </div>
      <IbanField label={ar ? 'حساب الرواتب (مصر)' : 'Payroll account (Egypt)'} defaultValue="EG380019000500000000263180002" />
      <IbanField label={ar ? 'حساب التحصيل لفرع Riyadh Park، ويُستخدم للتحويلات الواردة من نقاط البيع' : 'Collection account of the فرع الرياض branch, for transfers from the tills'} defaultValue="SA0380000000608010167519" error={ar ? 'رفض البنك التحويل إلى هذا الحساب. يلزم التأكد من المورّد.' : 'The bank refused a transfer to this account. Check with the supplier.'} />
      <IbanField label={ar ? 'حساب مغلق' : 'Closed account'} defaultValue="SA0380000000608010167519" disabled />
    </div>
  )
}

export const lab = { id: 'iban-field', title: { ar: 'حقل الآيبان', en: 'IBAN field' }, component: Lab }
