/**
 * Spinner — atomic.spinner@0.1.0. Contract: ./contract.ts (SPINNER_CONTRACT).
 *
 *   <Spinner />                                  // role="status", «جارٍ التحميل»
 *   <Spinner label="جارٍ حساب الضريبة" showLabel delay={300} />
 *
 * Work of unknown length. The live region is in the page from the first render and its text arrives with the drawing,
 * so `delay` also delays the announcement. The turn is clockwise in both directions, like a clock.
 *
 * Root passthrough: the <span data-hz="spinner"> is root and primary element.
 */
import { useEffect, useState, type Ref } from 'react'
import { pickLabels } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/spinner/spinner.css'
import { messageText } from '../../internal/message-text'

export const SPINNER_LABELS = { ar: { loading: 'جارٍ التحميل' }, en: { loading: 'Loading' } } as const
export type SpinnerLabels = { loading: string }
export type SpinnerSize = 'sm' | 'md' | 'lg'

interface SpinnerOwnProps {
  /** What is happening. Default «جارٍ التحميل» / "Loading". */
  label?: string
  /** Shows the label beside the drawing. Default: only assistive technology reads it. */
  showLabel?: boolean
  size?: SpinnerSize
  /** Milliseconds before anything appears, so quick work does not flash. Default 0. */
  delay?: number
  /** The text beside it already says it: hidden from assistive technology. */
  decorative?: boolean
  labels?: Partial<SpinnerLabels>
  ref?: Ref<HTMLSpanElement>
}
export type SpinnerProps = SpinnerOwnProps & RootDomProps<'span', SpinnerOwnProps>

export function Spinner({ label, showLabel = false, size = 'md', delay = 0, decorative = false, labels, ref, ...rest }: SpinnerProps) {
  const { locale } = useExperience()
  const copy = label ?? { ...pickLabels<SpinnerLabels>(locale, SPINNER_LABELS), ...labels }.loading
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    if (delay <= 0) return
    const timer = setTimeout(() => setWaited(true), delay)
    return () => clearTimeout(timer)
  }, [delay])
  const shown = delay <= 0 || waited
  return (
    <span {...rest} ref={ref} data-hz="spinner" data-size={size} data-state={shown ? 'visible' : 'waiting'} role={decorative ? undefined : 'status'} aria-hidden={decorative ? true : undefined}>
      {shown ? (
        <>
          <svg data-slot="indicator" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" focusable="false">
            <circle cx="10" cy="10" r="8" opacity="0.22" />
            <path d="M10 2a8 8 0 0 1 8 8" />
          </svg>
          {decorative ? null : showLabel ? (
            <span data-slot="label">
              {messageText(copy)}
            </span>
          ) : (
            <VisuallyHidden data-slot="label">{copy}</VisuallyHidden>
          )}
        </>
      ) : null}
    </span>
  )
}
