/** Lab: Form — a realistic "add customer" form, an order with rows, an inline filter and a disabled form. */
import { useState } from 'react'
import { DUPLICATE_CHECK, similarNames } from '@hayzo/arabic'
import { Button, Checkbox, RadioGroup, TextField, useExperience } from '@hayzo/react'
import { CurrencyField } from '@hayzo/react/components/currency-field'
import { DateField } from '@hayzo/react/components/date-field'
import { Form, FormField, FormSubmit, formRules, useFieldArray, useForm, useFormState, useFormValue, useUnsavedChanges, type FormValidator } from '@hayzo/react/components/form'
import { PhoneField } from '@hayzo/react/components/phone-field'

const CUSTOMERS = ['أحمد عبد الله', 'فاطمة الزهراء', 'Khaled Mansour']
const messages = {
  'customer.duplicate': { ar: 'يوجد عميل مسجّل باسم «{name}».', en: 'A customer named “{name}” already exists.' },
} as const
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** Like a server: slow, and it finds «احمد عبدالله» when the record says «أحمد عبد الله». */
const duplicate: FormValidator = async (name: string | null) => {
  if (!name) return null
  await wait(900)
  const [match] = similarNames(name, CUSTOMERS, (customer) => customer, DUPLICATE_CHECK)
  return match ? { code: 'customer.duplicate', params: { name: match } } : null
}

function TaxNumber({ ar }: { ar: boolean }) {
  return useFormValue('kind') === 'company' ? (
    <FormField name="tax" required validate={formRules.pattern(/^\d{9}$/)}>
      <TextField label={ar ? 'رقم التسجيل الضريبي' : 'Tax registration number'} description={ar ? 'تسعة أرقام، بأي نظام أرقام.' : 'Nine digits, in any numerals.'} contentDirection="ltr" inputMode="numeric" />
    </FormField>
  ) : null
}

function AddCustomer({ ar }: { ar: boolean }) {
  const form = useForm({ initialValues: { kind: 'person', vip: false } as Record<string, unknown> })
  const { dirty, submitted } = useFormState(form)
  const leaving = useUnsavedChanges(form)
  const [saved, setSaved] = useState<string | null>(null)
  return (
    <Form
      form={form}
      messages={messages}
      aria-label={ar ? 'إضافة عميل' : 'Add customer'}
      onSubmit={async (values) => {
        await wait(900)
        setSaved(JSON.stringify(values, null, 2))
      }}
    >
      <FormField name="name" required validate={[formRules.minLength(3), duplicate]}>
        <TextField label={ar ? 'اسم العميل' : 'Customer name'} description={ar ? 'للتجربة: «احمد عبدالله» مسجّل من قبل.' : 'Try “احمد عبدالله”: that customer exists.'} />
      </FormField>
      <FormField name="phone" required><PhoneField label={ar ? 'رقم الهاتف' : 'Phone number'} /></FormField>
      <FormField name="balance"><CurrencyField label={ar ? 'الرصيد الافتتاحي' : 'Opening balance'} /></FormField>
      <FormField name="since" required><DateField label={ar ? 'تاريخ التعاقد' : 'Contract date'} /></FormField>
      <FormField name="kind">
        <RadioGroup label={ar ? 'نوع العميل' : 'Customer type'} orientation="horizontal" options={[{ value: 'person', label: ar ? 'فرد' : 'Person' }, { value: 'company', label: ar ? 'شركة' : 'Company' }]} />
      </FormField>
      <TaxNumber ar={ar} />
      <FormField name="vip"><Checkbox label={ar ? 'عميل مميّز' : 'Priority customer'} /></FormField>
      <FormField name="note" label={ar ? 'ملاحظات (عنصر HTML عادي بلا مكوّن حيز)' : 'Notes (a plain HTML element)'} validate={formRules.maxLength(20)}>
        <textarea rows={2} style={{ font: 'inherit', padding: 8, border: '1px solid', borderRadius: 6 }} />
      </FormField>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <FormSubmit>{ar ? 'إضافة العميل' : 'Add customer'}</FormSubmit>
        <Button type="reset" tone="neutral" variant="outline">{ar ? 'مسح ما كُتب' : 'Clear'}</Button>
        <Button tone="neutral" variant="ghost" onPress={() => void leaving.guard(() => form.reset())}>{ar ? 'خروج' : 'Leave'}</Button>
        <span>{dirty ? (ar ? 'تغييرات لم تُحفظ' : 'Unsaved changes') : submitted ? (ar ? 'حُفظ' : 'Saved') : null}</span>
      </div>
      {leaving.pending ? (
        <p role="alert">{leaving.description} <Button size="sm" onPress={leaving.leave}>{ar ? 'مغادرة' : 'Leave'}</Button> <Button size="sm" variant="outline" onPress={leaving.stay}>{ar ? 'بقاء' : 'Stay'}</Button></p>
      ) : null}
      {saved ? <pre dir="ltr" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{saved}</pre> : null}
    </Form>
  )
}

function Lines({ ar }: { ar: boolean }) {
  const items = useFieldArray('items', { required: true, label: ar ? 'أصناف الطلب' : 'Order items' })
  return (
    <div {...items.getGroupProps()} style={{ display: 'grid', gap: 16 }}>
      {items.rows.map((row) => (
        <div key={row.key} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
          <FormField name={`${row.name}.title`} required style={{ flex: '2 1 12rem' }}><TextField label={ar ? 'الصنف' : 'Item'} /></FormField>
          <FormField name={`${row.name}.price`} required style={{ flex: '1 1 9rem' }}><CurrencyField label={ar ? 'السعر' : 'Price'} /></FormField>
          <Button tone="danger" variant="ghost" onPress={() => items.remove(row.key)} style={{ marginBlockStart: '1.75em' }}>{ar ? 'حذف' : 'Remove'}</Button>
        </div>
      ))}
      {items.error ? <p {...items.getErrorProps()} style={{ margin: 0 }}>{items.error}</p> : null}
      <div><Button tone="neutral" variant="outline" onPress={() => items.append()}>{ar ? 'إضافة صنف' : 'Add item'}</Button></div>
    </div>
  )
}

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  return (
    <div style={{ display: 'grid', gap: 48, maxInlineSize: 560 }}>
      <AddCustomer ar={ar} />
      <Form aria-label={ar ? 'طلب' : 'Order'} initialValues={{ items: [{ title: ar ? 'شاشة Dell 27 بوصة' : 'Dell 27" monitor', price: null }, { title: null, price: { minor: 125050, currency: 'EGP' } }] }}>
        <Lines ar={ar} />
        <div><FormSubmit>{ar ? 'إرسال الطلب' : 'Send order'}</FormSubmit></div>
      </Form>
      <Form layout="inline" aria-label={ar ? 'تصفية' : 'Filter'}>
        <FormField name="q"><TextField label={ar ? 'بحث' : 'Search'} type="search" /></FormField>
        <FormField name="city"><TextField label={ar ? 'المدينة' : 'City'} /></FormField>
        <FormSubmit tone="neutral" variant="outline">{ar ? 'تطبيق' : 'Apply'}</FormSubmit>
      </Form>
      <Form disabled aria-label={ar ? 'نموذج معطّل' : 'Disabled form'} initialValues={{ name: ar ? 'شركة النور للتجارة والتوريدات العمومية وفروعها بالقاهرة والإسكندرية' : 'Al Nour Trading and General Supplies' }}>
        <FormField name="name"><TextField label={ar ? 'اسم الشركة' : 'Company name'} /></FormField>
        <FormSubmit>{ar ? 'حفظ' : 'Save'}</FormSubmit>
      </Form>
    </div>
  )
}

export const lab = { id: 'form', title: { ar: 'النموذج', en: 'Form' }, component: Lab }
