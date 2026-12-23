/**
 * The four message icons, shared by Alert, Toast and Badge. Each tone has its own outline (circle, tick, triangle,
 * octagon), so a tone is recognised without colour. Decorative: the component writes the tone as text beside it.
 */
import type { ComponentPropsWithRef, ReactNode } from 'react'

export type AlertTone = 'info' | 'success' | 'warning' | 'danger'

const SHAPES: Record<AlertTone, ReactNode> = {
  info: (
    <>
      <circle cx="10" cy="10" r="7.6" />
      <path d="M10 9.3v4.6M10 6.1v.4" />
    </>
  ),
  success: (
    <>
      <circle cx="10" cy="10" r="7.6" />
      <path d="m6.6 10.3 2.3 2.3 4.6-4.9" />
    </>
  ),
  warning: <path d="M10 2.9 18 16.8H2L10 2.9ZM10 8.2v4M10 14.4v.3" />,
  danger: <path d="M6.8 2.4h6.4l4.4 4.4v6.4l-4.4 4.4H6.8l-4.4-4.4V6.8l4.4-4.4ZM7.4 7.4l5.2 5.2M12.6 7.4l-5.2 5.2" />,
}

export function ToneIcon({ tone, ...props }: { tone: AlertTone } & Omit<ComponentPropsWithRef<'svg'>, 'children'>) {
  return (
    <svg {...props} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {SHAPES[tone]}
    </svg>
  )
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
    </svg>
  )
}
