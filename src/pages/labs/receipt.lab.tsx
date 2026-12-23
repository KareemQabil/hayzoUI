import { useState } from 'react'
import { useExperience } from '@hayzo/react'
import { Receipt } from '@hayzo/react/components/receipt'
import { encodeEscPos, renderReceiptText, type ReceiptDocument } from '@hayzo/arabic/escpos'
import { money } from '@hayzo/arabic/money'

/** A placeholder that is plainly not a code: drawing a QR code is the caller's part. */
const QrPlaceholder = ({ label }: { label: string }) => (
  <svg role="img" aria-label={label} viewBox="0 0 80 80" style={{ inlineSize: '24mm', blockSize: '24mm' }}>
    <rect x="1" y="1" width="78" height="78" fill="none" stroke="currentColor" strokeDasharray="4 3" />
    <text x="40" y="45" textAnchor="middle" fontSize="16" fill="currentColor">QR</text>
  </svg>
)

function ReceiptLab() {
  const { locale, defaultCurrency } = useExperience()
  const ar = locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  const [columns, setColumns] = useState<32 | 42 | 48>(48)
  const currency = defaultCurrency ?? 'EGP'
  const m = (minor: number) => money(minor, currency)
  const receipt: ReceiptDocument = {
    store: { name: t('مقهى الركن Corner Café', 'Corner Café مقهى الركن'), lines: [t('١٢ شارع التجربة، مدينة المثال', '12 Sample Street, Example City'), t('هاتف 0100 000 0000', 'Tel. 0100 000 0000')] },
    number: 'INV-2026/0042',
    meta: [
      { label: t('التاريخ', 'Date'), value: '2026-12-23 14:05', code: true },
      { label: t('الكاشير', 'Cashier'), value: 'أحمد Khaled' },
    ],
    lines: [
      { name: 'قهوة Espresso مزدوجة', quantity: 2, unitPrice: m(3500) },
      { name: 'Pepsi 330ml', quantity: 1, unitPrice: m(1500), taxRate: null },
      { name: 'سندوتش Club كبير بالدجاج المشوي والجبنة والخضار الطازجة', quantity: 3, unitPrice: m(125050), discount: 10, note: t('بدون بصل', 'No onion') },
      { name: 'جبنة رومي', quantity: '0.750', unit: t('كجم', 'kg'), unitPrice: m(28000) },
    ],
    discount: 5,
    tax: { rate: 14 },
    payments: [{ label: t('نقدًا', 'Cash'), amount: m(500000) }],
    footer: [t('شكرًا لزيارتكم!', 'Thank you for your visit!'), 'Wi-Fi: corner-guest'],
  }
  const text = renderReceiptText(receipt, { columns, language: ar ? 'ar' : 'en' })
  const { unsupported } = encodeEscPos(text)
  const qr = <QrPlaceholder label={t('مكان رمز QR', 'Place of the QR code')} />
  return (
    <div style={{ display: 'grid', gap: 32, inlineSize: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'flex-start' }}>
        <Receipt receipt={receipt} paper="58mm" qr={qr} words={currency === 'EGP' || currency === 'SAR'} />
        <Receipt receipt={receipt} paper="80mm" qr={qr} words={currency === 'EGP' || currency === 'SAR'} />
        <Receipt paper="80mm" receipt={{ store: { name: t('كشك', 'Kiosk') }, lines: [{ name: t('ماء', 'Water'), unitPrice: m(1000) }] }} />
      </div>
      <Receipt receipt={receipt} paper="a4" qr={qr} words />
      <section style={{ display: 'grid', gap: 8 }}>
        <label>
          {t('أعمدة الطابعة النصية', 'Text printer columns')}{' '}
          <select value={columns} onChange={(event) => setColumns(Number(event.target.value) as 32 | 42 | 48)}>
            <option>32</option>
            <option>42</option>
            <option>48</option>
          </select>
        </label>
        <p style={{ margin: 0 }}>
          {t('ما يُرسل إلى الطابعة، بالترتيب المرئي: كل خلية محرف. مطبوع هنا حرفًا حرفًا ليظهر كما ستطبعه.', 'What is sent to the printer, in visual order: one character a cell, drawn here cell by cell as it would print.')}{' '}
          {t('أحرف ليست في CP864:', 'Letters not in CP864:')} <bdi>{unsupported.join(' ') || '0'}</bdi>
        </p>
        {/* Visual-order text must not be ordered again by the browser, so it is forced left to right. */}
        <pre aria-hidden="true" style={{ margin: 0, direction: 'ltr', unicodeBidi: 'bidi-override', overflowX: 'auto', fontFamily: 'monospace', lineHeight: 1.7 }}>
          {text.map((line, y) => (
            <div key={y} style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1.1ch)`, blockSize: '1.7em' }}>
              {[...line].map((char, x) => (
                <span key={x}>{char}</span>
              ))}
            </div>
          ))}
        </pre>
      </section>
    </div>
  )
}

export const lab = { id: 'receipt', title: { ar: 'الإيصال', en: 'Receipt' }, component: ReceiptLab }
