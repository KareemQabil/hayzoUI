import { Button, useExperience } from '@hayzo/react'
import { Badge, BadgeAnchor, type BadgeNoun, type BadgeTone } from '@hayzo/react/components/badge'

const ORDERS: { ar: BadgeNoun; en: BadgeNoun } = { ar: { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }, en: { one: 'order', other: 'orders' } }

function BadgeLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  const noun = ar ? ORDERS.ar : ORDERS.en
  const status: Array<[BadgeTone, string]> = [['neutral', t('مسودة', 'Draft')], ['accent', t('جديدة', 'New')], ['info', t('قيد المراجعة', 'In review')], ['success', t('مدفوعة', 'Paid')], ['warning', t('مستحقة قريبًا', 'Due soon')], ['danger', t('متأخرة', 'Overdue')]]
  const row = { display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', inlineSize: '100%' } as const
  return (
    <>
      {(['soft', 'solid', 'outline'] as const).map((variant) => <div key={variant} style={row}>{status.map(([tone, text]) => <Badge key={tone} tone={tone} variant={variant}>{text}</Badge>)}</div>)}
      <div style={row}>
        <span>{t('الطلبات', 'Orders')} <Badge count={7} noun={noun} /></span>
        <span>{t('المتأخرة', 'Late')} <Badge count={120} noun={noun} /></span>
        <span>{t('السجل', 'Archive')} <Badge count={12500} max={null} tone="neutral" variant="soft" noun={noun} /></span>
        <span>{t('لا شيء', 'None')} <Badge count={0} showZero tone="neutral" variant="soft" noun={noun} /></span>
      </div>
      <div style={{ ...row, gap: 28 }}>
        <BadgeAnchor badge={<Badge count={3} noun={noun} />}><Button variant="outline" tone="neutral">{t('الطلبات', 'Orders')}</Button></BadgeAnchor>
        <BadgeAnchor badge={<Badge count={120} noun={noun} />}><Button variant="outline" tone="neutral">{t('الإشعارات', 'Notifications')}</Button></BadgeAnchor>
      </div>
      <div style={{ inlineSize: 150 }}><Badge tone="warning" variant="outline">{t('بانتظار مُوافقةِ المُديرِ المالي Finance', 'Waiting for the finance manager موافقة')}</Badge></div>
    </>
  )
}
export const lab = { id: 'badge', title: { ar: 'الشارات والأعداد', en: 'Badges and counts' }, component: BadgeLab }
