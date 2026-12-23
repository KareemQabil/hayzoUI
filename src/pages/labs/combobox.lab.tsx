/** Lab: Combobox — realistic Arabic data for people and browser checks. The page chooses the experience scope. */
import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { Combobox, useCombobox, type ComboboxOption } from '@hayzo/react/components/combobox'

const CUSTOMERS: ComboboxOption[] = [
  { value: 'c1', label: 'أحمد عبد الرحمن', description: '+20 100 123 4567' },
  { value: 'c2', label: 'مُحَمَّد الحلبي', description: '+20 111 222 3344' },
  { value: 'c3', label: 'فاطمة الزهراء مصطفى', description: '+966 55 123 4567' },
  { value: 'c4', label: 'علاء هناء', description: 'CUS-0008' },
  { value: 'c5', label: 'علا يحيى', description: 'CUS-0009' },
  { value: 'c6', label: 'أحمد Khaled', description: '+20 122 987 6543' },
  { value: 'c7', label: 'شركة Delta للتوريدات (فرع الإسكندرية)', description: 'سجل تجاري 45821' },
  { value: 'c8', label: 'Sara Haddad', description: '+20 106 555 0101', disabled: true },
]
const CITIES: ComboboxOption[] = [
  { value: 'cai', label: 'القاهرة', group: 'مصر', keywords: ['Cairo'] },
  { value: 'alx', label: 'الإسكندرية', group: 'مصر', keywords: ['Alexandria'] },
  { value: 'asw', label: 'أسوان', group: 'مصر', keywords: ['Aswan'] },
  { value: 'ruh', label: 'الرياض', group: 'السعودية', keywords: ['Riyadh'] },
  { value: 'jed', label: 'جدة', group: 'السعودية', keywords: ['Jeddah'] },
  { value: 'mak', label: 'مكة المكرمة', group: 'السعودية', keywords: ['Makkah'] },
]
const LONG: ComboboxOption[] = [
  { value: 'l1', label: 'وزارة التجارة والصناعة — الإدارة المركزية لشؤون التسجيل التجاري والتراخيص بمحافظة الإسكندرية' },
  { value: 'l2', label: 'الهيئة العامة للرقابة على الصادرات والواردات' },
]

const search = (query: string, { signal }: { signal: AbortSignal }) =>
  new Promise<ComboboxOption[]>((resolve, reject) => {
    const timer = setTimeout(() => (query === '!' ? reject(new Error('offline')) : resolve(query === '' ? CUSTOMERS.slice(0, 4) : CUSTOMERS.filter((c) => c.label.includes(query)))), 700)
    signal.addEventListener('abort', () => clearTimeout(timer))
  })

/** The hook alone: a plain input and a plain list, as in an app built on another component library. */
function BareInput({ label }: { label: string }) {
  const box = useCombobox({ options: CITIES })
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <label {...box.getLabelProps()}>{label}</label>
      <input {...box.getInputProps()} style={{ padding: 8, border: '1px solid currentColor', background: 'transparent', color: 'inherit' }} />
      {box.open ? (
        <div {...box.getListProps()} style={{ border: '1px solid currentColor' }}>
          {box.rows.map((row) => (row.kind === 'option' ? <div key={row.id} {...box.getOptionProps(row)} style={{ padding: 6, textDecoration: row.active ? 'underline' : undefined }}>{row.option.label}</div> : null))}
        </div>
      ) : null}
    </div>
  )
}

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  const [tags, setTags] = useState<ComboboxOption[]>([{ value: 'vip', label: 'عميل مميز' }, { value: 'late', label: 'متأخر السداد' }])
  const [tag, setTag] = useState<string | null>(null)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 24, alignItems: 'start' }}>
      <Combobox label={t('العميل', 'Customer')} options={CUSTOMERS} placeholder={t('الاسم أو الهاتف أو الكود', 'Name, phone or code')} description={ar ? 'جرّب: احمد، فاطمه، 0100' : <>Try: <bdi>احمد</bdi>, <bdi>فاطمه</bdi>, 0100</>} />
      <Combobox label={t('المدينة', 'City')} options={CITIES} defaultValue="jed" required />
      <Combobox label={t('العميل من الخادم', 'Customer from the server')} loadOptions={search} description={t('اكتب ! لترى خطأ التحميل', 'Type ! to see a loading error')} />
      <Combobox label={t('الوسم', 'Tag')} options={tags} value={tag} onValueChange={setTag} onCreate={(text) => { const option = { value: `t${tags.length}`, label: text }; setTags((all) => [...all, option]); return option }} description={t('نص جديد يضيف وسمًا', 'New text adds a tag')} />
      <Combobox label={t('المسمى الوظيفي', 'Job title')} options={['محاسب', 'مدير مشتريات', 'Product Manager']} allowCustomValue defaultValue="مدير Marketing" description={t('يقبل أي نص', 'Any text is accepted')} />
      <Combobox label={t('الجهة', 'Authority')} options={LONG} defaultValue="l1" />
      <Combobox label={t('الفرع', 'Branch')} options={CITIES} error={t('الفرع مطلوب لإصدار الفاتورة.', 'A branch is needed to issue the invoice.')} />
      <Combobox label={t('المخزن', 'Warehouse')} options={CITIES} defaultValue="cai" disabled />
      <Combobox label={t('المنطقة', 'Region')} options={CITIES} defaultValue="ruh" readOnly />
      <Combobox label={t('صغير', 'Small')} size="sm" options={CITIES} />
      <Combobox label={t('كبير', 'Large')} size="lg" options={CITIES} />
      <BareInput label={t('حقل عادي مع useCombobox', 'Plain input with useCombobox')} />
    </div>
  )
}

export const lab = { id: 'combobox', title: { ar: 'مربع البحث والاختيار', en: 'Combobox' }, component: Lab }
