import { TextField } from '@hayzo/react'
import { useSite } from '../prefs'

function TextFieldLab() {
  const { t } = useSite()
  return (
    <>
      <TextField key={t({ ar: 'أ', en: 'a' })} label={t({ ar: 'اسم العميل', en: 'Customer name' })} defaultValue={t({ ar: 'أحمد Khaled', en: 'Ahmed خالد' })} description={t({ ar: 'يظهر على الفاتورة.', en: 'Shown on the invoice.' })} required />
      <TextField label={t({ ar: 'البريد الإلكتروني', en: 'Email' })} type="email" contentDirection="ltr" defaultValue="sara@" error={t({ ar: 'العنوان ناقص بعد علامة @.', en: 'The address is incomplete after the @ sign.' })} />
    </>
  )
}
export const lab = { id: 'text-field', title: { ar: 'حقل النص', en: 'Text field' }, component: TextFieldLab }
