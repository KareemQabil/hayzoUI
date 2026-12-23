import { Checkbox, RadioGroup, Switch } from '@hayzo/react'
import { useSite } from '../prefs'

function ChoiceLab() {
  const { t } = useSite()
  return (
    <>
      <Checkbox label={t({ ar: 'موافقة العميل على الشروط', en: 'Customer accepted the terms' })} defaultChecked />
      <Switch label={t({ ar: 'إشعار بعد الدفع', en: 'Notify after payment' })} description={t({ ar: 'رسالة نصية للعميل.', en: 'A text message to the customer.' })} defaultChecked />
      <RadioGroup label={t({ ar: 'طريقة الدفع', en: 'Payment method' })} orientation="horizontal" defaultValue="cash" options={[{ value: 'cash', label: t({ ar: 'نقدًا', en: 'Cash' }) }, { value: 'card', label: t({ ar: 'بطاقة', en: 'Card' }) }, { value: 'later', label: t({ ar: 'آجل', en: 'On account' }), disabled: true }]} />
    </>
  )
}
export const lab = { id: 'choice', title: { ar: 'الاختيار', en: 'Choice controls' }, component: ChoiceLab }
