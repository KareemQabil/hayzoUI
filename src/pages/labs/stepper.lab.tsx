import { useState } from 'react'
import { TextField, useExperience } from '@hayzo/react'
import { Stepper } from '@hayzo/react/components/stepper'

function StepperLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const [address, setAddress] = useState<string | null>(null)
  return (
    <div style={{ display: 'grid', gap: 40 }}>
      <Stepper
        label={t('إتمام الطلب', 'Checkout')}
        canAdvance={({ from }) => (from === 'address' && !address ? { allowed: false, reason: t('اكتب العنوان أولًا.', 'Enter the address first.') } : true)}
        steps={[
          { key: 'address', label: t('العنوان', 'Address'), description: t('أين نسلّم؟', 'Where to?'), content: <TextField label={t('عنوان التوصيل', 'Delivery address')} value={address} onValueChange={setAddress} /> },
          { key: 'gift', label: t('التغليف', 'Gift wrap'), optional: true, content: <TextField label={t('رسالة على العلبة', 'Message on the box')} /> },
          { key: 'payment', label: t('الدفع عبر Visa', 'Pay by Visa'), content: t('ادفع ١٬٢٥٠ جنيهًا.', 'Pay EGP 1,250.') },
          { key: 'review', label: t('المراجعة', 'Review'), content: t('راجع الطلب ثم أنهِ.', 'Check the order, then finish.') },
        ]}
      />
      <div style={{ display: 'grid', gap: 32, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))' }}>
        <Stepper
          readOnly
          orientation="vertical"
          label={t('حالة الشحنة', 'Shipment')}
          defaultValue="way"
          steps={[
            { key: 'packed', label: t('جُهّزت الشحنة', 'Packed'), description: t('مخزن العاشر من رمضان، ثم فُحصت ووُزنت وأُلصقت بها البوليصة', '10th of Ramadan warehouse, then checked, weighed and labelled') },
            { key: 'way', label: t('في الطريق', 'On the way') },
            { key: 'done', label: t('سُلّمت', 'Delivered') },
          ]}
        />
        <Stepper
          linear={false}
          orientation="vertical"
          label={t('فتح حساب', 'Open an account')}
          defaultValue="files"
          validity={{ id: 'invalid' }}
          steps={[
            { key: 'id', label: t('بيانات الهوية', 'Identity') },
            { key: 'job', label: t('جهة العمل', 'Employer') },
            { key: 'files', label: t('المستندات', 'Documents') },
            { key: 'sign', label: t('التوقيع', 'Signature'), disabled: true, description: t('يُفتح بعد المراجعة', 'Opens after the review') },
          ]}
        />
      </div>
    </div>
  )
}

export const lab = { id: 'stepper', title: { ar: 'خطوات', en: 'Stepper' }, component: StepperLab }
