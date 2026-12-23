import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { OtpField } from '@hayzo/react/components/otp-field'

const GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(18rem, 100%), 1fr))', gap: 24, inlineSize: '100%' } as const

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  const [code, setCode] = useState<string | null>(null)
  return (
    <div style={GRID}>
      <div>
        <OtpField label={ar ? 'رمز التحقق' : 'Verification code'} value={code} onValueChange={setCode} required description={ar ? 'أرسلناه إلى رقم ينتهي بـ 78. يُكتب أو يُلصق بأي أرقام.' : 'Sent to the number ending in 78. Type it or paste it.'} />
        <code dir="ltr">{code ?? 'null'}</code>
      </div>
      <OtpField label={ar ? 'رمز من أربع خانات' : 'Four-digit code'} length={4} defaultValue="48" />
      <OtpField label={ar ? 'رمز اعتماد تحويل Bank Transfer بمبلغ كبير، ويصل إلى هاتف المدير المالي' : 'Approval code for a large transfer, sent to سارة in finance'} defaultValue="482913" error={ar ? 'الرمز غير صحيح أو انتهت مدته. يمكن طلب رمز جديد.' : 'The code is wrong or has expired. Ask for a new one.'} />
      <OtpField label={ar ? 'رمز مستخدَم' : 'Used code'} defaultValue="482913" disabled />
    </div>
  )
}

export const lab = { id: 'otp-field', title: { ar: 'حقل رمز التحقق', en: 'One-time code field' }, component: Lab }
