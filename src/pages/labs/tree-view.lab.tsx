import { useExperience } from '@hayzo/react'
import { TreeView } from '@hayzo/react/components/tree-view'

const Folder = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"><path d="M2 4h4l1.5 1.5H14V13H2z" /></svg>
)

function TreeViewLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  let attempts = 0
  return (
    <div style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', alignItems: 'start' }}>
      <TreeView
        label={t('دليل الحسابات', 'Chart of accounts')}
        defaultExpanded={['assets', 'current']}
        defaultValue="cash"
        items={[
          { key: 'assets', label: t('الأصول', 'Assets'), children: [
            { key: 'current', label: t('أصول متداولة', 'Current assets'), children: [
              { key: 'cash', label: t('النقدية بالخزينة', 'Cash in hand') },
              { key: 'bank', label: t('البنك الأهلي — حساب USD', 'National Bank — USD account') },
              { key: 'clients', label: t('العملاء وأوراق القبض المستحقة خلال اثني عشر شهرًا من تاريخ الميزانية', 'Customers and notes receivable due within twelve months of the balance sheet date') },
            ] },
            { key: 'fixed', label: t('أصول ثابتة', 'Fixed assets'), children: [t('مبانٍ', 'Buildings'), t('سيارات', 'Vehicles')] },
          ] },
          { key: 'liabilities', label: t('الخصوم', 'Liabilities'), children: [t('الموردون', 'Suppliers')] },
          { key: 'closed', label: t('حسابات مقفلة', 'Closed accounts'), disabled: true },
        ]}
      />
      <TreeView
        selectionMode="multiple"
        label={t('الأقسام المشمولة بالعرض', 'Categories on offer')}
        defaultExpanded={['food']}
        defaultValue={['dairy', 'home']}
        items={[
          { key: 'food', label: t('الأغذية', 'Food'), children: [{ key: 'dairy', label: t('ألبان', 'Dairy') }, { key: 'bakery', label: t('مخبوزات', 'Bakery') }] },
          { key: 'home', label: t('المنزل', 'Home') },
          { key: 'gifts', label: t('الهدايا', 'Gifts') },
        ]}
      />
      <TreeView
        selectionMode="none"
        label={t('ملفات الفرع', 'Branch files')}
        description={t('تُجلب المجلدات عند فتحها، ويفشل أول طلب للتجربة.', 'Folders are fetched when opened; the first request fails on purpose.')}
        loadChildren={(key) => new Promise((done, fail) => setTimeout(() => (attempts++ === 0 ? fail(new Error('offline')) : done([{ key: `${key}-1`, label: t('فاتورة ١١٨.pdf', 'Invoice 118.pdf') }, { key: `${key}-2`, label: 'Report.xlsx' }])), 700))}
        items={[
          { key: 'invoices', label: t('الفواتير', 'Invoices'), icon: <Folder />, hasChildren: true },
          { key: 'contracts', label: t('العقود', 'Contracts'), icon: <Folder />, hasChildren: true },
        ]}
      />
      <TreeView label={t('المفضلة', 'Favourites')} items={[]} />
    </div>
  )
}

export const lab = { id: 'tree-view', title: { ar: 'عرض شجري', en: 'Tree view' }, component: TreeViewLab }
