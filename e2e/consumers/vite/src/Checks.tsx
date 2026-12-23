// A page made for e2e/specs: one of everything whose behaviour depends on the browser, in both directions.
import { useState } from 'react'
import { formatDate } from '@hayzo/arabic/date'
import { formatMoney, money } from '@hayzo/arabic/money'
import { formatPhone } from '@hayzo/arabic/phone'
import { Button, Checkbox, Dialog, ExperienceScope, RadioGroup, Switch, Table, Tabs, TextField } from '@hayzo/react'
import { useAmountInput } from './useAmountInput'

/** Final ع غ ج drop below the baseline and the marks rise above it: the first ink to be cut by a tight line box. */
const TALL = ['بَلَاغٌ', 'مَوْقِعٍ', 'مَخْرَجٌ', 'صِبْغٌ', 'إِيقَاعٌ', 'بُرْجٍ', 'لِلَّٰهِ', 'أُسْبُوعٌ']

const TABS = [
  { value: 'one', label: 'الأول', content: <p>محتوى الأول</p> },
  { value: 'two', label: 'الثاني', content: <p>محتوى الثاني</p> },
  { value: 'three', label: 'الثالث', content: <p>محتوى الثالث</p> },
]

const ROWS = [
  { id: 'a', name: 'شركة النور', total: 125050 },
  { id: 'b', name: 'مؤسسة الفجر', total: 98000 },
]

function Amount() {
  const amount = useAmountInput()
  return (
    <section aria-label="المبلغ">
      <label htmlFor="amount">المبلغ</label> <input id="amount" {...amount.inputProps} />
      <output data-testid="amount-value">{amount.value ?? 'null'}</output>
      <output data-testid="amount-error">{amount.error ?? 'none'}</output>
    </section>
  )
}

function Dialogs() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button data-testid="open-dialog" onPress={() => setOpen(true)}>فتح الحوار</Button>
      <Dialog open={open} onOpenChange={setOpen} title="تأكيد البلاغ" footer={<Button onPress={() => setOpen(false)}>تم</Button>}>
        <TextField label="السبب" />
      </Dialog>
    </>
  )
}

export function Checks() {
  return (
    <main>
      <ExperienceScope data-testid="rtl">
        <h1>صفحة الفحص</h1>
        <Amount />
        <Dialogs />
        <Tabs label="أقسام" items={TABS} />
        <RadioGroup label="طريقة الدفع" options={[{ value: 'cash', label: 'نقدًا' }, { value: 'card', label: 'بطاقة' }, { value: 'wallet', label: 'محفظة' }]} defaultValue="cash" />
        <Checkbox label="أوافق على الشروط" />
        <Switch label="الإشعارات" />
        <Table label="العملاء" rows={ROWS} rowKey={(row) => row.id} columns={[
          { key: 'name', header: 'الاسم', accessor: (row) => row.name },
          { key: 'total', header: 'الإجمالي', accessor: (row) => row.total, type: 'money' },
        ]} />
        <section aria-label="نصوص مشكولة" data-testid="tall">
          {TALL.map((word) => <Button key={word} variant="outline">{word}</Button>)}
          <TextField label="بَلَاغٌ" defaultValue="إِيقَاعٌ لِلَّٰهِ مَخْرَجٌ" />
        </section>
        <section aria-label="قيم معروضة">
          <p>الإجمالي <bdi data-testid="money">{formatMoney(money(125050000, 'EGP'), { numerals: 'arab' })}</bdi> فقط</p>
          <p>اتصل على <bdi data-testid="phone">{formatPhone('+201012345678')}</bdi> الآن</p>
          <p>بتاريخ <span data-testid="date">{formatDate('2026-12-23', { calendar: 'islamic-umalqura', numerals: 'arab' })}</span> م</p>
        </section>
      </ExperienceScope>
      <ExperienceScope data-testid="ltr" selection={{ language: 'en' }}>
        <Tabs label="Sections" items={[{ value: 'one', label: 'First', content: 'First panel' }, { value: 'two', label: 'Second', content: 'Second panel' }, { value: 'three', label: 'Third', content: 'Third panel' }]} />
      </ExperienceScope>
    </main>
  )
}
