import { useState, type CSSProperties } from 'react'
import { useExperience } from '@hayzo/react'
import { IconButton } from '@hayzo/react/components/icon-button'
import { Num, Text } from '@hayzo/react/components/text'

const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }

function IconButtonLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const [page, setPage] = useState(1)
  return (
    <div style={{ display: 'grid', gap: 20, inlineSize: '100%' }}>
      <div style={row} role="group" aria-label={t('إجراءات الفاتورة', 'Invoice actions')}>
        <IconButton icon="edit" label={t('تعديل الفاتورة', 'Edit invoice')} tooltip />
        <IconButton icon="print" label={t('طباعة', 'Print')} tooltip={t('تُطبع على الطابعة الحرارية', 'Prints on the thermal printer')} />
        <IconButton icon="copy" label={t('نسخ الرابط', 'Copy link')} tooltip />
        <IconButton icon="trash" tone="danger" label={t('حذف الفاتورة', 'Delete invoice')} tooltip />
      </div>
      {(['ghost', 'outline', 'solid'] as const).map((variant) => (
        <div key={variant} style={row}>
          {(['neutral', 'accent', 'danger'] as const).map((tone) => <IconButton key={tone} variant={variant} tone={tone} icon="plus" label={`${t('إضافة', 'Add')} ${variant} ${tone}`} />)}
          <IconButton variant={variant} icon="download" label={`${t('تنزيل', 'Download')} ${variant}`} disabled />
          <IconButton variant={variant} tone="accent" icon="refresh" label={`${t('تحديث', 'Refresh')} ${variant}`} loading />
        </div>
      ))}
      <div style={row}>
        <IconButton size="sm" variant="outline" icon="search" label={t('بحث صغير', 'Small search')} />
        <IconButton size="md" variant="outline" icon="search" label={t('بحث', 'Search')} />
        <IconButton size="lg" variant="outline" icon="search" label={t('بحث كبير', 'Large search')} />
      </div>
      <div style={row} role="group" aria-label={t('الصفحات', 'Pages')}>
        <IconButton variant="outline" icon="chevron-start" label={t('الصفحة السابقة', 'Previous page')} disabled={page === 1} onPress={() => setPage(page - 1)} />
        <Text as="span"><Num value={page} /></Text>
        <IconButton variant="outline" icon="chevron-end" label={t('الصفحة التالية', 'Next page')} onPress={() => setPage(page + 1)} />
        <IconButton icon="upload" label={t('رفع الملف (ثانيتان)', 'Upload (two seconds)')} tooltip onPress={() => new Promise((resolve) => setTimeout(resolve, 2000))} />
      </div>
    </div>
  )
}

export const lab = { id: 'icon-button', title: { ar: 'زر الأيقونة', en: 'Icon button' }, component: IconButtonLab }
