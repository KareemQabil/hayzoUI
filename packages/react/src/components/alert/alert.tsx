/**
 * Alert and InlineMessage — atomic.alert@0.1.0. Contract: ./contract.ts (ALERT_CONTRACT).
 *
 *   <Alert title="تم حفظ الفاتورة" />
 *   <Alert tone="danger" title="تعذّر الحفظ" description="انقطع الاتصال." actions={<Button>إعادة المحاولة</Button>} />
 *   <InlineMessage tone="warning">الرصيد أقل من الحد</InlineMessage>
 *
 * A message that stays in the page. It never takes focus and never disappears on a timer. `danger` is role="alert",
 * the other tones role="status"; the tone is also written as text («تحذير:») so neither colour nor icon carries it alone.
 *
 * Root passthrough: the <div data-hz="alert"> is root and primary element.
 */
import { useCallback, useId, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react'
import { getTabbables, nextTabbableAfter } from '../../behavior/overlay'
import { hasMessage } from '../../behavior/field'
import { pickLabels } from '../../internal/locale'
import { useMergedRefs, type RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useControllableState } from '../../platform/controllable'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/alert/alert.css'
import { messageText } from '../../internal/message-text'
import { CloseIcon, ToneIcon, type AlertTone } from './tone-icon'

export const ALERT_LABELS = {
  ar: { info: '', success: 'نجاح:', warning: 'تحذير:', danger: 'خطأ:', dismiss: 'إغلاق الرسالة' },
  en: { info: '', success: 'Success:', warning: 'Warning:', danger: 'Error:', dismiss: 'Dismiss message' },
} as const
/** `info`, `success`, `warning`, `danger`: the word spoken before the message (empty = none). */
export type AlertLabels = { [K in keyof (typeof ALERT_LABELS)['ar']]: string }

export type AlertVariant = 'box' | 'banner' | 'inline'

interface AlertOwnProps {
  tone?: AlertTone
  /** `box` (default) in the flow of a page, `banner` edge to edge above it, `inline` one quiet line beside a control. */
  variant?: AlertVariant
  title?: ReactNode
  /** What happened and what can be done about it. `children` is the same slot, for longer content. */
  description?: ReactNode
  children?: ReactNode
  /** Buttons or links, after the text. */
  actions?: ReactNode
  /** Replaces the tone's icon; `null` removes it. The tone is still written as text. */
  icon?: ReactNode
  /** How it is announced when it appears. Default: `assertive` for danger, `polite` otherwise. `off` for a message that was always there. */
  live?: 'polite' | 'assertive' | 'off'
  /** Shows a close button. */
  dismissible?: boolean
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean, details: { reason: 'dismiss' }) => void
  labels?: Partial<AlertLabels>
  ref?: Ref<HTMLDivElement>
}

export type AlertProps = AlertOwnProps & RootDomProps<'div', AlertOwnProps>

export function Alert({ tone = 'info', variant = 'box', title, description, children, actions, icon, live, dismissible = false, open: openProp, defaultOpen = true, onOpenChange, labels, ref, ...rest }: AlertProps) {
  const { locale } = useExperience()
  const copy: AlertLabels = { ...pickLabels<AlertLabels>(locale, ALERT_LABELS), ...labels }
  const [open, setOpen] = useControllableState(openProp, defaultOpen, onOpenChange)
  const root = useRef<HTMLDivElement>(null)
  const rootRef = useMergedRefs(root, ref)
  const contentId = `hz-${useId().replace(/:/g, '')}-content`

  // The close button disappears with the message. Whoever had focus in it continues from the same place in the page,
  // whether the message closes itself or the host stops rendering it.
  const next = useRef<HTMLElement | null>(null)
  const continueFrom = useCallback(() => {
    const target = next.current
    next.current = null
    const active = document.activeElement
    if (target?.isConnected && (!active || active === document.body || root.current?.contains(active))) target.focus()
  }, [])
  useLayoutEffect(() => {
    if (!open) continueFrom()
  }, [open, continueFrom])
  useLayoutEffect(() => continueFrom, [continueFrom])

  if (!open) return null

  const dismiss = () => {
    const el = root.current
    if (el?.contains(document.activeElement)) {
      const before = getTabbables(document.body).filter((t) => t.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
      next.current = nextTabbableAfter(el, [el]) ?? before[before.length - 1] ?? null
    }
    setOpen(false, { reason: 'dismiss' })
  }
  const politeness = live ?? (tone === 'danger' ? 'assertive' : 'polite')
  const word = copy[tone]
  const mark = icon === undefined ? <ToneIcon tone={tone} /> : icon

  return (
    <div {...rest} ref={rootRef} data-hz="alert" data-tone={tone} data-variant={variant} role={politeness === 'off' ? rest.role : politeness === 'assertive' ? 'alert' : 'status'}>
      {mark === null || mark === false ? null : (
        <span data-slot="icon" aria-hidden="true">
          {mark}
        </span>
      )}
      <div data-slot="content" id={contentId}>
        {word ? <VisuallyHidden data-slot="tone">{`${word} `}</VisuallyHidden> : null}
        {hasMessage(title) ? <div data-slot="title">{messageText(title)}</div> : null}
        {hasMessage(description) ? <div data-slot="description">{messageText(description)}</div> : null}
        {hasMessage(children) ? <div data-slot="body">{messageText(children)}</div> : null}
        {actions ? <div data-slot="actions">{actions}</div> : null}
      </div>
      {dismissible ? (
        <button type="button" data-slot="dismiss" aria-label={copy.dismiss} aria-describedby={contentId} onClick={dismiss}>
          <CloseIcon />
        </button>
      ) : null}
    </div>
  )
}

export type InlineMessageProps = Omit<AlertProps, 'variant'>

/** Alert with `variant="inline"`: one quiet line under a control or a section. Same behaviour, same semantics. */
export function InlineMessage(props: InlineMessageProps) {
  return <Alert {...props} variant="inline" />
}
