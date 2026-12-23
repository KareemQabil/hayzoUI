import { useExperience } from '@hayzo/react'
import { Breadcrumb } from '@hayzo/react/components/breadcrumb'

const Home = () => (
  <svg viewBox="0 0 16 16" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"><path d="M2.5 7 8 2.5 13.5 7v6.5h-4v-4h-3v4h-4z" /></svg>
)

function BreadcrumbLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const path = [
    { label: t('الرئيسية', 'Home'), href: '#/', icon: <Home /> },
    { label: t('المشتريات', 'Purchasing'), href: '#/purchasing' },
    { label: t('الموردون', 'Suppliers'), href: '#/suppliers' },
    { label: t('شركة Nile Foods للتوريد', 'Nile Foods شركة'), href: '#/suppliers/nile' },
    { label: t('أوامر الشراء', 'Purchase orders'), href: '#/orders' },
    t('أمر الشراء PO-2026/118', 'Purchase order PO-2026/118'),
  ]
  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <Breadcrumb items={path} />
      <Breadcrumb items={path} maxItems={3} aria-label={t('مسار مختصر', 'Shortened path')} />
      <Breadcrumb items={path.slice(0, 3)} separator="/" aria-label={t('بفاصل نصي', 'Text separator')} />
      <div style={{ maxInlineSize: 260 }}>
        <Breadcrumb aria-label={t('مساحة ضيقة', 'Narrow space')} items={[path[0]!, { label: t('التقارير', 'Reports'), href: '#/reports' }, t('مُلخّص مبيعات الربع الأخير مقارنةً بالعام الماضي لكل فروع القاهرة والإسكندرية', 'Last quarter sales against last year for every Cairo and Alexandria branch')]} />
      </div>
    </div>
  )
}

export const lab = { id: 'breadcrumb', title: { ar: 'مسار التنقل', en: 'Breadcrumb' }, component: BreadcrumbLab }
