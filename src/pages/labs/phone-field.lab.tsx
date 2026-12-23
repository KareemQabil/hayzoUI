import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { PhoneField, type PhoneFieldDetails } from '@hayzo/react/components/phone-field'

const GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(17rem, 100%), 1fr))', gap: 24, inlineSize: '100%' } as const

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  const { region: scopeRegion } = useExperience()
  // The English scope of the site is en-US, a region without a numbering plan: this shop is in Egypt.
  const region = scopeRegion === 'SA' ? 'SA' : 'EG'
  const [phone, setPhone] = useState<string | null>(null)
  const [status, setStatus] = useState<PhoneFieldDetails['status']>('empty')
  return (
    <div style={GRID}>
      <div>
        <PhoneField label={ar ? 'رقم العميل' : 'Customer phone'} region={region} value={phone} onValueChange={setPhone} onStatusChange={setStatus} required description={ar ? 'بأي أرقام، محليًا أو بمفتاح الدولة.' : 'Any digits, national or with a country code.'} />
        <code dir="ltr">{phone ?? 'null'} · {status}</code>
      </div>
      <PhoneField label={ar ? 'جوال الفرع في جدة' : 'Jeddah branch mobile'} region="SA" types={['mobile']} defaultValue="+966512345678" />
      <PhoneField label={ar ? 'مورّد خارج المناطق المدعومة' : 'Supplier outside the supported regions'} defaultValue="+971501234567" description={ar ? 'تظهر الملاحظة بعد مغادرة الحقل، وليست خطأ.' : 'A note appears after leaving the field. It is not an error.'} />
      <PhoneField label={ar ? 'رقم مندوب التوصيل Uber Eats في التجمع الخامس، للتواصل قبل موعد التسليم بنصف ساعة' : 'Courier for التجمع الخامس, to call half an hour before the delivery'} defaultValue="+201012345678" error={ar ? 'الرقم مسجّل لعميل آخر. يمكن فتح ملفه أو كتابة رقم مختلف.' : 'This number belongs to another customer. Open that record or type a different number.'} />
      <PhoneField label={ar ? 'رقم موقوف' : 'Suspended number'} defaultValue="+201112345678" disabled />
      <PhoneField label={ar ? 'رقم الشركة' : 'Company number'} defaultValue="+20223456789" readOnly />
    </div>
  )
}

export const lab = { id: 'phone-field', title: { ar: 'حقل الهاتف', en: 'Phone field' }, component: Lab }
