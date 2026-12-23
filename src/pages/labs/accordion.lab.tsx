import { useExperience } from '@hayzo/react'
import { Accordion } from '@hayzo/react/components/accordion'

function AccordionLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const items = [
    { value: 'shipping', label: t('متى يصل طلبي؟', 'When does my order arrive?'), content: t('يصل خلال يومين إلى القاهرة والجيزة، وخلال أربعة أيام إلى بقية المحافظات.', 'Within two days in Cairo and Giza, four days elsewhere.') },
    { value: 'returns', label: t('كيف أُرجِع منتجًا اشتريته من Hayzo Store؟', 'How do I return something bought at Hayzo Store?'), description: t('خلال ١٤ يومًا من الاستلام', 'Within 14 days of delivery'), content: t('افتح الطلب من صفحة «طلباتي»، ثم اختر «إرجاع» وحدّد السبب. يأتي المندوب لاستلام المنتج في الموعد الذي تختاره، ويُردّ المبلغ إلى وسيلة الدفع نفسها.', 'Open the order from “My orders”, choose “Return” and give a reason. The courier collects it when you choose, and the refund goes to the same card.') },
    { value: 'invoice', label: t('أين فاتورتي؟', 'Where is my invoice?'), extra: <span>{t('جديد', 'New')}</span>, content: t('تصلك على بريدك فور الدفع.', 'It is mailed to you as soon as you pay.') },
    { value: 'points', label: t('نقاط الولاء (قريبًا)', 'Loyalty points (soon)'), disabled: true, content: '—' },
  ]
  return (
    <div style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', alignItems: 'start' }}>
      <Accordion items={items} defaultValue="returns" />
      <Accordion variant="plain" multiple items={items.slice(0, 3)} defaultValue={['shipping', 'invoice']} />
      <Accordion collapsible={false} items={items.slice(0, 2)} defaultValue="shipping" />
    </div>
  )
}

export const lab = { id: 'accordion', title: { ar: 'أكورديون', en: 'Accordion' }, component: AccordionLab }
