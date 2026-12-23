import { useState, type CSSProperties } from 'react'
import { useExperience } from '@hayzo/react'
import { AmountText, AutoText, Counted, DateText, Heading, Highlight, Kbd, LtrIsland, Num, Text } from '@hayzo/react/components/text'

const order = {
  ar: { zero: 'لا طلبات', one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' },
  en: { zero: 'No orders', one: 'order', other: 'orders' },
}
const NAMES = ['أحمد Khaled', 'Dr. سامي الحلبي', 'Sara Haddad', 'شركة Next.js للبرمجيات (مصر).']
const column: CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, inlineSize: '100%', minInlineSize: 0 }
const box: CSSProperties = { inlineSize: 260, maxInlineSize: '100%', padding: 12, border: '1px dashed currentColor', boxSizing: 'border-box' }

function TextLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const [query, setQuery] = useState('محمد')
  return (
    <div style={{ ...column, gap: 28 }}>
      <section style={column}>
        <Heading level={1}>{t('فواتير شركة Acme لشهر ديسمبر', 'Invoices of شركة النور for December')}</Heading>
        <Heading>{t('ما ينتظر التحصيل', 'Waiting to be collected')}</Heading>
        <Heading level={3}>{t('هذا الأسبوع', 'This week')}</Heading>
        <Text>{t('اشتراك Pro ينتهي غدًا. جدِّده من صفحة Billing (الإعدادات)، أو اتصل على +20 10 1234 5678.', 'The Pro plan of أحمد خالد ends tomorrow. Renew it from Billing, or call +20 10 1234 5678.')}</Text>
        <Text tone="muted" size="sm">{t('آخر تحديث قبل دقيقتين', 'Updated two minutes ago')}</Text>
        <Text weight="medium" tone="accent">{t('تم إرسال التذكير', 'Reminder sent')}</Text>
        <Text tone="danger">{t('تعذّر الحفظ: انقطع الاتصال.', 'Not saved: the connection was lost.')}</Text>
        <Text>Ready to ship.</Text>
        <Text size="lg">إِنَّ الحِسَابَ المُرَاجَعَ لا يُعَدَّلُ بَعْدَ الإِقْفَالِ، وَيُمْكِنُ إِضَافَةُ قَيْدِ تَسْوِيَةٍ مُسْتَقِلٍّ يُوَضِّحُ السَّبَبَ.</Text>
      </section>

      <section style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <div style={box}><Text truncate>{t('محضر اجتماع مجلس الإدارة بخصوص التوسع في الإسكندرية', 'Minutes of the board meeting about the Alexandria branch')}</Text></div>
        <div style={box}><Text truncate>Quarterly report for the Alexandria branch, final version.</Text></div>
        <div style={box}><Text truncate>مُحْضَرُ الِاجْتِمَاعِ بِخُصُوصِ التَّوَسُّعِ فِي الإِسْكَنْدَرِيَّةِ وَضَوَاحِيهَا</Text></div>
        <div style={box}><Text lines={2}>إِنَّ الحِسَابَ المُرَاجَعَ لا يُعَدَّلُ بَعْدَ الإِقْفَالِ، وَيُمْكِنُ إِضَافَةُ قَيْدِ تَسْوِيَةٍ مُسْتَقِلٍّ يُوَضِّحُ السَّبَبَ لِلْمُرَاجِعِ.</Text></div>
        <div style={box}><Text lines={2}>{t('يُرسل النظام تذكيرًا إلى كل عميل تأخر عن السداد أكثر من أسبوع، ثم يخطر المسؤول عن حسابه إن لم يصل الرد.', 'The system reminds every customer who is more than a week late, then tells the account manager if nobody answers.')}</Text></div>
        <div style={box}><Text truncate={22} truncatePosition="middle">كشف-حساب-ديسمبر-2026-نهائي.pdf</Text></div>
        <div style={{ ...box, textAlign: 'center' }}><Text>{t('نص في الوسط', 'Centred text')}</Text><Text>Centered line.</Text></div>
      </section>

      <section style={column}>
        {NAMES.map((name) => <Text key={name} as="div"><AutoText as="div">{name}</AutoText></Text>)}
      </section>

      <section style={column}>
        <Text as="div">{t('رقم الفاتورة ', 'Invoice ')}<LtrIsland>INV-2026-0148#</LtrIsland>{t('، البريد ', ', email ')}<LtrIsland>billing@acme.com</LtrIsland>{t('، الهاتف ', ', phone ')}<LtrIsland>+٢٠ ١٠ ١٢٣٤ ٥٦٧٨</LtrIsland>.</Text>
        <Text as="div">{t('الملف في ', 'The file is in ')}<LtrIsland mono>/home/صور العائلة/ملف جديد.txt</LtrIsland>{t('، ونسخته ', ', its copy is ')}<LtrIsland>صور2/صورة (نسخة).jpg</LtrIsland>.</Text>
        <Text>{t('واتساب ٠١٠ ١٢٣٤ ٥٦٧٨ من التاسعة صباحًا', 'WhatsApp ٠١٠ ١٢٣٤ ٥٦٧٨ from nine o’clock')}</Text>
        <Text as="div">{t('للبحث اضغط ', 'To search press ')}<Kbd>Ctrl+Shift+K</Kbd>{t('، وللتكبير ', ', to zoom in ')}<Kbd>Ctrl++</Kbd>.</Text>
      </section>

      <div tabIndex={0} role="region" aria-label={t('القيم', 'Values')} style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', inlineSize: '100%' }}>
        <tbody>
          {[
            [t('الرصيد', 'Balance'), <AmountText value={{ minor: 123450050, currency: 'EGP' }} />, <AmountText value={{ minor: -75025, currency: 'SAR' }} />, <AmountText value={{ minor: -75025, currency: 'SAR' }} accounting currencyDisplay="code" />],
            [t('الكمية والتغير', 'Quantity and change'), <Num value="1250.5" />, <Num value={-3} />, <Num value="12.5" percent signDisplay="always" />],
            [t('الاستحقاق', 'Due'), <DateText value="2026-12-23" />, <DateText value="2026-12-23" format="short" />, <DateText value="2026-12-23" showOtherCalendar />],
            [t('الطلبات', 'Orders'), <Counted count={2} noun={order} />, <Counted count={5} noun={order} />, <Counted count={11} noun={order} />],
            [t('بلا قيمة', 'No value'), <AmountText value={null} fallback="—" />, <Counted count={0} noun={order} />, <Num value={null} fallback="—" />],
          ].map((row, i) => (
            <tr key={i}>{row.map((cell, j) => <td key={j} style={{ padding: 8, borderBlockEnd: '1px solid color-mix(in srgb, currentColor 20%, transparent)', textAlign: 'start' }}><Text as="div">{cell}</Text></td>)}</tr>
          ))}
        </tbody>
      </table>
      </div>

      <section style={column}>
        <label style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}><Text as="span">{t('ظلّل في الأسماء: ', 'Mark in the names: ')}</Text><input value={query} onChange={(e) => setQuery(e.target.value)} dir="auto" style={{ font: 'inherit' }} /></label>
        {['مُحَمَّد عبد الله', 'أحمد محمود المحمدي', 'Mohamed محمد (Cairo)', '٠١٠ ١٢٣٤ ٥٦٧٨'].map((name) => <Text key={name} as="div"><Highlight text={name} query={query} /></Text>)}
      </section>
    </div>
  )
}

export const lab = { id: 'text', title: { ar: 'النصوص والقيم', en: 'Text and values' }, component: TextLab }
