/**
 * IconButton — atomic.icon-button@0.1.0. Contract: ./contract.ts (ICON_BUTTON_CONTRACT).
 *
 *   <IconButton icon="trash" label="حذف الفاتورة" onPress={remove} />
 *
 * `label` is the only name the control has, so it is required by the type and warned about when it is empty. The press
 * behaviour is Button's (usePress): a promise from `onPress` keeps the button busy, and a double click acts once.
 *
 * Root passthrough: the <button> is both root and primary element.
 */
import { useEffect, type ReactElement, type ReactNode, type Ref } from 'react'
import { usePress, type PressOptions } from '../../behavior/press'
import { listSeparator } from '../../internal/locale'
import { mergeProps, type RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/icon-button/icon-button.css'
import { Icon } from '../icon/icon'
import type { IconName } from '../icon/icons'
import { labelsFor, type AtomLabels } from '../labels'
import { Tooltip } from '../tooltip'

interface IconButtonOwnProps extends PressOptions {
  /** A name from the set, or your own <Icon> / <svg>. It is always decorative: the label names the button. */
  icon: IconName | ReactElement
  /** What the button does: «حذف الفاتورة», "Delete invoice". */
  label: string
  /** `ghost` (default), `outline` or `solid`. */
  variant?: 'solid' | 'outline' | 'ghost'
  /** `neutral` (default), `accent`, or `danger` for destructive actions. */
  tone?: 'accent' | 'neutral' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  /** `true` shows the label on hover and keyboard focus. Any other content is shown and announced as a description. */
  tooltip?: boolean | ReactNode
  type?: 'button' | 'submit' | 'reset'
  labels?: Partial<Pick<AtomLabels, 'loading'>>
  ref?: Ref<HTMLButtonElement>
}

export type IconButtonProps = IconButtonOwnProps & RootDomProps<'button', IconButtonOwnProps>

type ElementProps = Omit<IconButtonProps, 'tooltip'> & {
  /** The caller's own description. Set only under a tooltip that repeats the label, to drop the id Tooltip adds. */
  describedBy?: { ids: string | undefined }
}

function IconButtonElement({ icon, label, variant = 'ghost', tone = 'neutral', size = 'md', type = 'button', labels, onPress, onClick, disabled, loading, describedBy, ref, ...rest }: ElementProps) {
  const { locale } = useExperience()
  const press = usePress({ onPress, onClick, disabled, loading })
  const name = press.loading ? `${label}${listSeparator(locale)}${labels?.loading ?? labelsFor(locale).loading}` : label
  return (
    <button
      {...mergeProps(rest, { ...press.props, type, 'data-hz': 'icon-button', 'data-variant': variant, 'data-tone': tone, 'data-size': size })}
      {...(describedBy ? { 'aria-describedby': describedBy.ids } : {})}
      aria-label={name}
      ref={ref}
    >
      {press.loading ? (
        <span data-slot="spinner" aria-hidden="true" />
      ) : (
        <span data-slot="icon" aria-hidden="true">{typeof icon === 'string' ? <Icon name={icon} /> : icon}</span>
      )}
    </button>
  )
}

export function IconButton({ tooltip = false, ...props }: IconButtonProps) {
  const unnamed = typeof props.label !== 'string' || props.label.trim() === ''
  useEffect(() => {
    if (unnamed) console.warn('[hz] IconButton needs a `label`: it is the only name of the button. Example: <IconButton icon="trash" label="حذف الفاتورة" />.')
  }, [unnamed])
  if (tooltip === false || tooltip === null || tooltip === undefined || tooltip === '') return <IconButtonElement {...props} />
  const repeatsLabel = tooltip === true || tooltip === props.label
  return (
    <Tooltip content={repeatsLabel ? props.label : tooltip}>
      <IconButtonElement {...props} describedBy={repeatsLabel ? { ids: props['aria-describedby'] } : undefined} />
    </Tooltip>
  )
}
