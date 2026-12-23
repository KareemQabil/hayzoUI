import { useExperience } from '@hayzo/react'
import { Link } from '@hayzo/react/components/link'
import { Text } from '@hayzo/react/components/text'

function LinkLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const here = window.location.hash || '#'
  return (
    <div style={{ display: 'grid', gap: 20, inlineSize: '100%', maxInlineSize: 620 }}>
      <Text as="div">
        {t('راجع ', 'See ')}<Link href={here}>{t('فاتورة شهر ديسمبر', 'the December invoice')}</Link>{t(' ثم سجّلها في ', ', then register it on ')}
        <Link href="https://example.com" target="_blank">{t('منظومة الفاتورة الإلكترونية', 'the e-invoicing portal')}</Link>{t('، أو اقرأ ', ', or read ')}
        <Link href="https://example.com" external>API documentation</Link>.
      </Text>
      <nav aria-label={t('الأقسام', 'Sections')}><Text as="div" style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
        <Link href={here} tone="neutral" underline="hover" aria-current="page">{t('الفواتير', 'Invoices')}</Link>
        <Link href={here} tone="neutral" underline="hover">{t('العملاء', 'Customers')}</Link>
        <Link href={here} tone="neutral" underline="hover" disabled>{t('التقارير (قريبًا)', 'Reports (soon)')}</Link>
      </Text></nav>
      <Text as="div"><Link href={here}>{t('الشروط والأحكام المنظِّمة لاسترجاع المبالغ المدفوعة ببطاقات Visa وMastercard خلال أربعة عشر يومًا من تاريخ الشراء', 'Terms for refunding amounts paid with Visa and Mastercard cards within fourteen days of the purchase, كما تُنشر بالعربية')}</Link></Text>
      <Text as="div"><Link href={here} render={(props) => <a {...props} data-router="demo" />}>{t('رابط من موجّه التطبيق', 'A link from the application router')}</Link></Text>
    </div>
  )
}

export const lab = { id: 'link', title: { ar: 'الروابط', en: 'Links' }, component: LinkLab }
