import { useState } from 'react'
import { Button, useExperience } from '@hayzo/react'
import { OrderLine, OrderSummary, type OrderSummaryLine } from '@hayzo/react/components/order-line'
import { money } from '@hayzo/arabic/money'

function OrderLineLab() {
  const { locale, defaultCurrency } = useExperience()
  const ar = locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  const currency = defaultCurrency ?? 'EGP'
  const m = (minor: number) => money(minor, currency)
  const [lines, setLines] = useState<OrderSummaryLine[]>(() => [
    { id: 1, name: 'قهوة Espresso مزدوجة', quantity: 2, unitPrice: m(3500) },
    { id: 2, name: 'Pepsi 330ml', quantity: 1, unitPrice: m(1500), taxRate: null },
    { id: 3, name: 'سندوتش Club كبير بالدجاج المشوي والجبنة والخضار الطازجة وصوص الثوم', quantity: 3, unitPrice: m(125050), discount: 10, note: t('بدون بصل، صوص إضافي', 'No onion, extra sauce') },
    { id: 4, name: 'جبنة رومي', quantity: '0.750', unit: t('كجم', 'kg'), unitPrice: m(28000) },
  ])
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 32, alignItems: 'start', inlineSize: '100%' }}>
      <OrderSummary
        lines={lines}
        tax={{ rate: 14 }}
        discount={5}
        renderActions={(line) => (
          <Button size="sm" variant="ghost" tone="danger" onPress={() => setLines((all) => all.filter((l) => l.id !== line.id))}>
            {t('حذف', 'Remove')}
          </Button>
        )}
      />
      <OrderSummary label={t('طلب بلا ضريبة', 'An order with no tax stated')} lines={lines.slice(0, 2)} />
      <OrderSummary label={t('طاولة ٧', 'Table 7')} lines={[]} />
      <ul style={{ margin: 0, padding: 0 }}>
        <OrderLine name={t('صنف وحده في قائمة', 'A line in a list of its own')} unitPrice={m(999)} />
      </ul>
    </div>
  )
}

export const lab = { id: 'order-line', title: { ar: 'سطر الطلب وملخصه', en: 'Order line and summary' }, component: OrderLineLab }
