import { useExperience } from '@hayzo/react'
import { TextArea } from '@hayzo/react/components/text-area'

const GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(18rem, 100%), 1fr))', gap: 24, alignItems: 'start', inlineSize: '100%' } as const

function Lab() {
  const ar = useExperience().locale.startsWith('ar')
  return (
    <div style={GRID}>
      <TextArea label={ar ? 'ملاحظة لمندوب التوصيل' : 'Note for the courier'} maxLength={60} autoGrow rows={2} maxRows={6} placeholder={ar ? 'مثال: الدور الثالث، بجوار الصيدلية' : 'Example: third floor, next to the pharmacy'} description={ar ? 'الحرف وتشكيله حرف واحد في العدّ.' : 'A letter and its marks count as one.'} />
      <TextArea label={ar ? 'نص مختلط وفيه تشكيل' : 'Mixed text with tashkeel'} maxLength={280} autoGrow defaultValue={'شُكرًا لِتَعامُلِكُم مَعَنا؛ مُحَمَّدٌ سَيَتَّصِلُ بِكُم.\nPlease call Ahmed before 5 pm.\nالطلب iPhone 16 Pro، والدفع عند الاستلام.'} />
      <TextArea label={ar ? 'سبب المرتجع كما كتبه العميل في تطبيق WhatsApp، قبل مراجعة خدمة العملاء' : 'Reason for the return as the customer wrote it, before review by خدمة العملاء'} defaultValue={ar ? 'المقاس لا يناسب' : 'Wrong size'} required error={ar ? 'يلزم ذكر رقم الصنف في السبب.' : 'Add the item number to the reason.'} />
      <TextArea label={ar ? 'ملاحظة أطول من الحد' : 'A note over the limit'} maxLength={10} rows={2} defaultValue={ar ? 'وصلت من النظام القديم' : 'Came from the old system'} />
      <TextArea label={ar ? 'ملاحظة مؤرشفة' : 'Archived note'} rows={2} defaultValue={ar ? 'أُغلق الطلب.' : 'The order is closed.'} disabled />
    </div>
  )
}

export const lab = { id: 'text-area', title: { ar: 'مربع النص', en: 'Text area' }, component: Lab }
