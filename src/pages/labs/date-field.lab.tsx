import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { DateField } from '@hayzo/react/components/date-field'

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  const [birth, setBirth] = useState<string | null>(null)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(17rem, 1fr))', gap: 24 }}>
      <div>
        <DateField label={ar ? 'تاريخ الميلاد' : 'Date of birth'} value={birth} onValueChange={setBirth} calendars={['gregory', 'islamic-umalqura']} required autoComplete="bday" description={ar ? 'يُكتب بأي أرقام، أو يُلصق كاملًا.' : 'Type it in any digits, or paste all of it.'} />
        <code dir="ltr">{birth ?? 'null'}</code>
      </div>
      <DateField label={ar ? 'تاريخ الإصدار (هجري)' : 'Date of issue (Hijri)'} defaultCalendar="islamic-umalqura" defaultValue="2026-12-16" dualDisplay />
      <DateField label={ar ? 'تاريخ التسليم لفرع New Cairo، الدور الثاني، بعد مراجعة الفاتورة مع Sara Haddad' : 'Delivery to the فرع التجمع branch, second floor, after the invoice is reviewed with سارة'} defaultValue="2026-12-16" min="2026-12-20" />
      <DateField label={ar ? 'تاريخ انتهاء البطاقة' : 'Card expiry'} defaultValue="2024-02-29" error={ar ? 'البطاقة منتهية. يلزم تجديدها قبل المتابعة.' : 'This card has expired. Renew it before you go on.'} />
      <DateField label={ar ? 'وثيقة قديمة بالهجري' : 'Old document in Hijri'} defaultCalendar="islamic-umalqura" defaultValue="1850-01-01" />
      <DateField label={ar ? 'تاريخ التسجيل' : 'Registered on'} defaultValue="2026-01-05" disabled />
      <DateField label={ar ? 'تاريخ الفاتورة' : 'Invoice date'} defaultValue="2026-01-05" readOnly />
    </div>
  )
}

export const lab = { id: 'date-field', title: { ar: 'حقل التاريخ', en: 'Date field' }, component: Lab }
