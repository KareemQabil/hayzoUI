/**
 * EmptyState — atomic.empty-state@0.1.0. Contract: ./contract.ts (EMPTY_STATE_CONTRACT).
 *
 *   <EmptyState title="لا توجد فواتير بعد" description="ستظهر هنا أول فاتورة تُصدرها." action={<Button>إنشاء فاتورة</Button>} />
 *   <EmptyState reason="no-results" />       // built-in words for a search that found nothing
 *
 * Says why there is nothing here and offers one way forward. "Nothing yet" and "nothing matches" are different
 * situations with different words, so `reason` chooses the defaults.
 *
 * Root passthrough: the <div data-hz="empty-state"> is root and primary element.
 */
import type { ReactNode, Ref } from 'react'
import { hasMessage } from '../../behavior/field'
import { pickLabels } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/empty-state/empty-state.css'
import { messageText } from '../../internal/message-text'

export const EMPTY_STATE_LABELS = {
  ar: { emptyTitle: 'لا يوجد شيء هنا بعد', emptyDescription: '', noResultsTitle: 'لا توجد نتائج مطابقة', noResultsDescription: 'يمكن تغيير كلمات البحث أو إزالة بعض عوامل التصفية.' },
  en: { emptyTitle: 'Nothing here yet', emptyDescription: '', noResultsTitle: 'No matching results', noResultsDescription: 'Try different words or remove some filters.' },
} as const
export type EmptyStateLabels = { [K in keyof (typeof EMPTY_STATE_LABELS)['ar']]: string }
export type EmptyStateReason = 'empty' | 'no-results'

interface EmptyStateOwnProps {
  /** `empty` (default): nothing was ever added. `no-results`: something exists, but not for this search or filter. */
  reason?: EmptyStateReason
  title?: ReactNode
  /** Why it is empty and what comes next. */
  description?: ReactNode
  /** The one primary way forward: a button or a link. */
  action?: ReactNode
  /** Decorative. Replaces the built-in drawing; `null` removes it. */
  icon?: ReactNode
  /** Makes the title a heading of this level, to fit the page outline. Default: a paragraph. */
  headingLevel?: 2 | 3 | 4 | 5 | 6
  labels?: Partial<EmptyStateLabels>
  ref?: Ref<HTMLDivElement>
}
export type EmptyStateProps = EmptyStateOwnProps & RootDomProps<'div', EmptyStateOwnProps>

const DRAWINGS: Record<EmptyStateReason, ReactNode> = {
  empty: <path d="M4 14.5 8 6h16l4 8.5V25a1.5 1.5 0 0 1-1.5 1.5h-21A1.5 1.5 0 0 1 4 25V14.5Zm0 0h7.2a1 1 0 0 1 1 .8 3.9 3.9 0 0 0 7.6 0 1 1 0 0 1 1-.8H28" />,
  'no-results': (
    <>
      <circle cx="14.5" cy="14.5" r="8.5" />
      <path d="m20.8 20.8 6.2 6.2M11.6 11.6l5.8 5.8M17.4 11.6l-5.8 5.8" />
    </>
  ),
}

export function EmptyState({ reason = 'empty', title, description, action, icon, headingLevel, labels, ref, ...rest }: EmptyStateProps) {
  const { locale } = useExperience()
  const copy: EmptyStateLabels = { ...pickLabels<EmptyStateLabels>(locale, EMPTY_STATE_LABELS), ...labels }
  const filtered = reason === 'no-results'
  const heading = title ?? (filtered ? copy.noResultsTitle : copy.emptyTitle)
  // The built-in description belongs to the built-in title; a title of your own is not explained by our words.
  const detail = description ?? (title === undefined ? (filtered ? copy.noResultsDescription : copy.emptyDescription) : null)
  const Title = headingLevel ? (`h${headingLevel}` as const) : 'p'
  const drawing = icon === undefined ? (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      {DRAWINGS[reason]}
    </svg>
  ) : icon
  return (
    <div {...rest} ref={ref} data-hz="empty-state" data-reason={reason} role={filtered ? (rest.role ?? 'status') : rest.role}>
      {drawing === null || drawing === false ? null : (
        <span data-slot="icon" aria-hidden="true">
          {drawing}
        </span>
      )}
      <Title data-slot="title">{messageText(heading)}</Title>
      {hasMessage(detail) ? <div data-slot="description">{messageText(detail)}</div> : null}
      {action ? <div data-slot="action">{action}</div> : null}
    </div>
  )
}
