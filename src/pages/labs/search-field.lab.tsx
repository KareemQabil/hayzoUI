import { useState } from 'react'
import { matchTokens } from '@hayzo/arabic'
import { useExperience } from '@hayzo/react'
import { SearchField } from '@hayzo/react/components/search-field'

const GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(18rem, 100%), 1fr))', gap: 24, alignItems: 'start', inlineSize: '100%' } as const
const ITEMS = ['قهوة عربية ٢٥٠ جم', 'قهوة تركية بالهيل', 'شاي أحمر Lipton', 'أرز بسمتي ٥ كجم', 'إبريق شاي زجاج', 'iPhone 16 Pro', 'مُربّى المشمش']

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  const [query, setQuery] = useState<string | null>(null)
  const found = query === null ? ITEMS : ITEMS.filter((item) => matchTokens(query, item).match)
  return (
    <div style={GRID}>
      <div>
        <SearchField label={ar ? 'بحث في الأصناف' : 'Search items'} placeholder={ar ? 'اسم الصنف أو رقمه' : 'Item name or number'} onSearch={setQuery} resultCount={query === null ? null : found.length} description={ar ? 'جرّب: ابريق، قهوه، 250، iphone' : 'Try: ابريق, قهوه, 250, iphone'} />
        <ul>{found.map((item) => <li key={item}><bdi>{item}</bdi></li>)}</ul>
      </div>
      <SearchField label={ar ? 'بحث بلا عنوان ظاهر' : 'Search with a hidden label'} hideLabel placeholder={ar ? 'ابحث في العملاء' : 'Search customers'} defaultValue="Ahmed" />
      <SearchField label={ar ? 'بحث جارٍ' : 'Search in progress'} loading defaultValue={ar ? 'مُحَمَّد عبد الرحمن' : 'محمد'} />
      <SearchField label={ar ? 'بحث في فواتير الموردين المسجّلين على نظام ERP منذ بداية السنة المالية' : 'Search the invoices of suppliers registered since بداية السنة'} defaultValue="INV-0042" error={ar ? 'تعذّر الوصول إلى الخادم. يمكن إعادة المحاولة بعد قليل.' : 'The server could not be reached. Try again in a moment.'} />
      <SearchField label={ar ? 'بحث متوقف' : 'Search unavailable'} defaultValue={ar ? 'قهوة' : 'Coffee'} disabled />
    </div>
  )
}

export const lab = { id: 'search-field', title: { ar: 'حقل البحث', en: 'Search field' }, component: Lab }
