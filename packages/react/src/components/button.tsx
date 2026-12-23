/**
 * F3 atom: Button — atomic.button@0.2.0. Contract: ./contracts.ts (BUTTON_CONTRACT).
 * Behavior from usePress (F2); style from the button recipe (S3) through data-* hooks only.
 * Nothing here knows a color, size, radius or font: those arrive as resolved tokens on the experience scope.
 *
 * Root passthrough: the <button> is both root and primary element — `ref`, `className`, `style`, `id`, `data-*`,
 * `aria-*`, `name`, `value`, `form` and native event handlers all reach it. Native handlers run before the
 * component's own; `onClick` never fires while disabled or loading, and `event.preventDefault()` in it skips onPress.
 */
import type { ReactNode, Ref } from 'react'
import { usePress, type PressOptions } from '../behavior/press'
import { listSeparator } from '../internal/locale'
import { mergeProps, type RootDomProps } from '../internal/props'
import { VisuallyHidden } from '../internal/visually-hidden'
import { useExperience } from '../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/recipes/button.css'
import { labelsFor, type AtomLabels } from './labels'

export type ButtonTone = 'accent' | 'neutral' | 'danger'
export type ButtonVariant = 'solid' | 'outline' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonOwnProps extends PressOptions {
  children: ReactNode
  /** What the action means: `accent` (default) for the main action, `neutral`, or `danger` for destructive ones. */
  tone?: ButtonTone
  /** How loud it looks: `solid` (default), `outline` or `ghost`. */
  variant?: ButtonVariant
  size?: ButtonSize
  /** Decorative icons, placed on the inline start/end: they follow direction without props. */
  iconStart?: ReactNode
  iconEnd?: ReactNode
  type?: 'button' | 'submit' | 'reset'
  labels?: Partial<Pick<AtomLabels, 'loading'>>
  ref?: Ref<HTMLButtonElement>
}

/** `aria-label` is required when the visible label is an icon only. */
export type ButtonProps = ButtonOwnProps & RootDomProps<'button', ButtonOwnProps>

export function Button({ children, tone = 'accent', variant = 'solid', size = 'md', iconStart, iconEnd, type = 'button', labels, onPress, onClick, disabled, loading, ref, ...rest }: ButtonProps) {
  const { locale } = useExperience()
  const text = { ...labelsFor(locale), ...labels }
  const press = usePress({ onPress, onClick, disabled, loading })
  return (
    <button {...mergeProps(rest, { ...press.props, type, 'data-hz': 'button', 'data-tone': tone, 'data-variant': variant, 'data-size': size })} ref={ref}>
      {iconStart ? <span data-slot="icon-start" aria-hidden="true">{iconStart}</span> : null}
      <span data-slot="label">{children}</span>
      {iconEnd && !press.loading ? <span data-slot="icon-end" aria-hidden="true">{iconEnd}</span> : null}
      {press.loading ? (
        <>
          <span data-slot="spinner" aria-hidden="true" />
          {/* Announced with the label: «حفظ، جارٍ التنفيذ». */}
          <VisuallyHidden>{listSeparator(locale) + text.loading}</VisuallyHidden>
        </>
      ) : null}
    </button>
  )
}
