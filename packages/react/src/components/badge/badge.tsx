/**
 * Badge — atomic.badge@0.1.0. Contract: ./contract.ts (BADGE_CONTRACT).
 *
 *   <Badge tone="success">مدفوعة</Badge>        // a status word
 *   <Badge count={120} />                        // «٩٩+» in the scope's numerals
 *   <BadgeAnchor badge={<Badge count={3} noun={MESSAGES} />}><Button>الرسائل</Button></BadgeAnchor>
 *
 * Static. Status tones carry their own icon, so a status is never told by colour alone. A count is written short and
 * spoken exactly. Zero shows nothing unless `showZero`.
 *
 * Root passthrough: the <span data-hz="badge"> is root and primary element.
 */
import type { ReactNode, Ref } from 'react'
import { hasMessage } from '../../behavior/field'
import { displayNumerals } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/badge/badge.css'
import { messageText } from '../../internal/message-text'
import { ToneIcon } from '../alert/tone-icon'
import { formatBadgeCount, type BadgeNoun } from './badge-count'

export type BadgeTone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger'
export type BadgeVariant = 'solid' | 'soft' | 'outline'

interface BadgeOwnProps {
  /** Short text: «مدفوعة», «مسودة». Leave it out for a count. */
  children?: ReactNode
  /** A number of things. `null`, 0 and invalid numbers show nothing (0 only with `showZero`). */
  count?: number | null
  /** The largest count written out. Default 99, then «٩٩+». `null`: no limit. */
  max?: number | null
  showZero?: boolean
  /** What is counted, so assistive technology hears «٣ رسائل» and not only «٣». */
  noun?: BadgeNoun
  /** Default `neutral` for text, `danger` for a count. */
  tone?: BadgeTone
  /** Default `soft` for text, `solid` for a count. */
  variant?: BadgeVariant
  /** Replaces the icon of a status tone; `null` removes it. */
  icon?: ReactNode
  ref?: Ref<HTMLSpanElement>
}
export type BadgeProps = BadgeOwnProps & RootDomProps<'span', BadgeOwnProps>

export function Badge({ children, count, max = 99, showZero = false, noun, tone, variant, icon, ref, ...rest }: BadgeProps) {
  const experience = useExperience()
  const counting = count !== undefined
  if (counting && (count === null || !Number.isFinite(count) || count < 0 || (Math.floor(count) === 0 && !showZero))) return null
  const ownTone = tone ?? (counting ? 'danger' : 'neutral')
  const mark = icon !== undefined ? icon : counting || ownTone === 'neutral' || ownTone === 'accent' ? null : <ToneIcon tone={ownTone} />
  const figure = counting ? formatBadgeCount(count!, { max, noun, numerals: displayNumerals(experience) }) : null
  return (
    <span {...rest} ref={ref} data-hz="badge" data-kind={counting ? 'count' : 'text'} data-tone={ownTone} data-variant={variant ?? (counting ? 'solid' : 'soft')}>
      {hasMessage(mark) ? (
        <span data-slot="icon" aria-hidden="true">
          {mark}
        </span>
      ) : null}
      {figure ? (
        <>
          <bdi data-slot="count" dir="ltr" aria-hidden="true">
            {figure.text}
          </bdi>
          <VisuallyHidden data-slot="spoken">{figure.spoken}</VisuallyHidden>
        </>
      ) : (
        <span data-slot="label">{messageText(children)}</span>
      )}
    </span>
  )
}

interface BadgeAnchorOwnProps {
  badge: ReactNode
  /** What the badge belongs to: a button, an avatar, an icon. */
  children: ReactNode
  ref?: Ref<HTMLSpanElement>
}
export type BadgeAnchorProps = BadgeAnchorOwnProps & RootDomProps<'span', BadgeAnchorOwnProps>

/** Puts a badge on the top corner at the end of the line: the left corner in Arabic, the right one in English. */
export function BadgeAnchor({ badge, children, ref, ...rest }: BadgeAnchorProps) {
  return (
    <span {...rest} ref={ref} data-hz="badge-anchor">
      {children}
      <span data-slot="corner">{badge}</span>
    </span>
  )
}
